import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { parse } from 'yaml';
import createDOMPurify from 'dompurify';
import { sanitizeParallelFragment } from '../src/lib/parallelReader.mjs';
import { splitReaderSections } from '../src/lib/readerEnhancements.mjs';
import { microPatchFields } from '../src/lib/missingData.mjs';
import { microSourceRequest, sourceRequest } from '../src/lib/editorSource.mjs';
import { microPatchSource } from '../src/lib/microPatch.mjs';
import { stageMicroPatchDraft, readMicroPatchDraft, clearMicroPatchDraft } from '../src/lib/editorDraftStorage.mjs';
import { auditLocaleBody, localeDriftMetrics } from '../src/lib/localeDrift.mjs';
import { namespaceDocumentAnchors, parallelSectionPairs } from '../src/lib/documentAnchors.mjs';

const source = '\uFEFF---\r\nschemaVersion: 2\r\nentityType: work-track\r\nlocale: zh\r\nid: original\r\ntitle: "歌" # keep\r\nromanizedTitle: Uta\r\nreleaseDate: # unset\r\nperformers: []\r\ncredits: []  # keep this too\r\n---\r\n## 正文\r\n\r\nKeep  trailing spaces  \r\n';
test('Micro patch only changes requested YAML values and preserves BOM, line endings and body',()=>{
  const patched = microPatchSource(source,{releaseDate:'2026-12-13',composer:'known-composer',duration:'3:45'});
  const expected = source.replace('releaseDate: #','releaseDate: "2026-12-13" #')
    .replace('credits: []','credits: [{"role":"composer","entity":"known-composer"}]')
    .replace('\r\n---\r\n##','\r\nduration: "3:45"\r\n---\r\n##');
  assert.equal(patched.source,expected);
  assert.ok(patched.diff.every(line=>!line.text.includes('正文')));
  assert.throws(()=>microPatchSource(source,{releaseDate:'2026-02-30'}));
  assert.throws(()=>microPatchSource(source,{youtube:'https://youtube.com.fake.example/watch?v=x'}));
  assert.throws(()=>microPatchSource(source,{composer:'../composer'}));
  assert.throws(()=>microPatchSource(patched.source,{releaseDate:'2027-01-01'}));
});

test('Micro patch fills missing platforms and roles with lossless sequence appends',()=>{
  const existing = source.replace('releaseDate: #','releaseDate:#')
    .replace('credits: []  # keep this too','credits:\r\n  - role: Lyricist # existing credit\r\n    entity: artist')
    .replace('\r\n---\r\n##','\r\nmedia: [{ platform: YouTube, type: mv, url: "https://youtu.be/test" }] # existing video\r\nofficialLinks: [{ url: "https://open.spotify.com/track/test" }]\r\n---\r\n##');
  const raw = text=>parse(text.split(/\r\n---\r\n/)[0].replace(/^\uFEFF?---\r\n/,''));
  const fields = microPatchFields(raw(existing.replace('releaseDate:#','releaseDate: #')));
  assert.ok(fields.some(({id,key})=>id==='bilibili'&&key==='media'));
  assert.ok(fields.some(({id})=>id==='composer'));
  assert.ok(!fields.some(({id})=>id==='youtube'||id==='spotify'));
  const next = microPatchSource(existing,{releaseDate:'2026-12-13',bilibili:'https://www.bilibili.com/video/BV123',composer:'artist'});
  assert.match(next.source,/releaseDate: "2026-12-13" # unset/);
  assert.match(next.source,/- role: Lyricist # existing credit/);
  assert.match(next.source,/# existing video/);
  assert.equal(next.source.split('\r\n---\r\n')[1],existing.split('\r\n---\r\n')[1]);
  assert.deepEqual(raw(next.source).media,[
    {platform:'YouTube',type:'mv',url:'https://youtu.be/test'},
    {platform:'bilibili',type:'mv',url:'https://www.bilibili.com/video/BV123'},
  ]);
  assert.deepEqual(raw(next.source).credits,[{role:'Lyricist',entity:'artist'},{role:'composer',entity:'artist'}]);
});

test('Song quick patches use a smaller static source shard and preserve the editor route',()=>{
  const path = 'src/content/songs/singer/track/en.md';
  assert.match(sourceRequest(path),/^\/en\/editor-source\/songs\/[0-7]\.json$/);
  assert.match(microSourceRequest(path),/^\/en\/editor-source\/songs\/slice-\d+\.json$/);
  const live = 'src/content/lives/show/en.md';
  assert.equal(microSourceRequest(live),sourceRequest(live));
});

test('Micro patch handoff is path-bound and leaves separate drafts intact',()=>{
  const {window} = new JSDOM('',{url:'https://wiki.example'});
  const storage = window.sessionStorage;
  const path = 'src/content/songs/singer/original/zh.md';
  const id = stageMicroPatchDraft(storage,{path,source,baseSource:source});
  assert.equal(readMicroPatchDraft(storage,id,path).source,source);
  assert.equal(readMicroPatchDraft(storage,id,path.replace('zh.md','ja.md')),null);
  clearMicroPatchDraft(storage,id);
  assert.equal(readMicroPatchDraft(storage,id,path),null);
});

test('Drift compares authored locales and normalizes heading, script and metadata evidence',()=>{
  const variants = new Map([
    ['zh',{data:{contentStatus:'published',officialLinks:[{url:'https://www.youtube.com/watch?v=id&utm_source=test'}]},body:'## 一\n'.concat('观察者'.repeat(90),'\n### 二\n### 三')}],
    ['en',{data:{contentStatus:'stub',officialLinks:[{url:'https://youtube.com/watch?v=id'}],credits:[{role:'composer',entity:'artist'}]},body:'## One\nFour words here today'}],
    ['zh-tw',{data:{},body:'More words'}],
  ]);
  const [pair] = localeDriftMetrics(variants);
  assert.deepEqual(pair.locales,['zh','en']);
  assert.equal(pair.statusMismatch,true);
  assert.equal(pair.headingCountDelta,2);
  assert.ok(pair.bodyLengthRatio<.25);
  assert.equal(pair.metadataParityDelta,1);
  assert.equal(pair.level,'high');
  assert.equal(auditLocaleBody('~~~md\n## Code\n~~~\n## Heading','en').headings,1);
});

test('Parallel sections align at chapter boundaries and namespace internal references',()=>{
  const row = (depth,text)=>({depth,nodes:[{nodeType:3,textContent:text}]});
  const matrix = parallelSectionPairs([row(2,'A'),row(3,'B'),row(2,'C')],[row(2,'a'),row(2,'c')]);
  assert.deepEqual(matrix.map(pair=>pair.map(section=>section?.nodes[0].textContent)),[['A','a'],['B',undefined],['C','c']]);
  const {window} = new JSDOM('<h2 id="章">章</h2><a href="#%E7%AB%A0" aria-labelledby="章">Go</a>');
  const root = window.document.body;
  namespaceDocumentAnchors(root,'parallel-ja-');
  assert.equal(root.querySelector('h2').id,'parallel-ja-章');
  assert.equal(decodeURIComponent(root.querySelector('a').getAttribute('href')),'#parallel-ja-章');
  assert.equal(root.querySelector('a').getAttribute('aria-labelledby'),'parallel-ja-章');
});

test('Parallel reader ignores whitespace-only sections and preserves sanitized controls',()=>{
  const {window} = new JSDOM('<article>\n<!-- comment -->\n<h2>Heading</h2><p>Content</p></article>');
  const purifier = createDOMPurify(window);
  const fragment = sanitizeParallelFragment('\n<!-- comment -->\n<h2>見出し</h2>'
    +'<div class="my-lyric-controls"><button data-lyric-action="translation" onclick="alert(1)">Lyrics</button></div>'
    +'<div data-media-switcher><button data-media-switcher-tab aria-controls="media-a">Video</button><div id="media-a" data-media-switcher-panel></div></div>'
    +'<img style="width:3em" srcset="/a.png 1x, /b.png 2x"><script>alert(1)</script>',purifier);
  const primary = splitReaderSections([...window.document.querySelector('article').childNodes]);
  const secondary = splitReaderSections([...fragment.childNodes]);
  assert.equal(parallelSectionPairs(primary,secondary).length,1);
  namespaceDocumentAnchors(fragment,'parallel-ja-');
  assert.ok(fragment.querySelector('button[data-lyric-action]'));
  assert.equal(fragment.querySelector('button[data-media-switcher-tab]').getAttribute('aria-controls'),'parallel-ja-media-a');
  assert.ok(fragment.querySelector('img[style][srcset]'));
  assert.equal(fragment.querySelector('[onclick],script'),null);
});
