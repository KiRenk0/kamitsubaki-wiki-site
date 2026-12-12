import { gzipSync } from 'node:zlib';
import { renderMarkdownDocument } from './markdown.mjs';
import { prepareResearchMarkdown } from './researchMarkdown.mjs';
import { renderWikiLinks } from './wikiLinks.mjs';
import { entityPresentationKind } from './entityPresentation.mjs';
import { prepareEntityReaderHtml } from './entityReaderNavigation.mjs';
import { editorLocales } from './editorSource.mjs';

const targetBytes = 1024 * 1024;
const maxBytes = 1024 * 1024;
const packed = new WeakMap();
const compare = (a,b) => a < b ? -1 : Number(a > b);

export function readerFragmentPacks(registry) {
  if (!packed.has(registry)) packed.set(registry, buildPacks(registry));
  return packed.get(registry);
}

async function buildPacks(registry) {
  const paths = new Map();
  const packs = [];
  const ids = [...registry.entities].filter(([,variants])=>
    editorLocales.filter(locale=>variants.has(locale) && !variants.get(locale).data.generated).length>=2
  ).map(([id])=>id).sort(compare);

  for (const locale of editorLocales) {
    let chunks = [], byteLength = 2, bucket = 0;
    function flush() {
      if (!chunks.length) return;
      packs.push({locale,bucket:String(bucket++),json:'{'+chunks.join(',')+'}'});
      chunks = [];
      byteLength = 2;
    }
    for (const id of ids) {
      const raw = registry.entities.get(id).get(locale);
      if (!raw || raw.data.generated) continue;
      const entry = registry.resolveEntity(id,locale);
      const rendered = await renderMarkdownDocument(prepareResearchMarkdown(entry,registry));
      const linked = renderWikiLinks(rendered.html,registry,locale);
      const html = entityPresentationKind(entry.data)==='music' ? prepareEntityReaderHtml(linked.html) : linked.html;
      if (Buffer.byteLength(html)>maxBytes) throw Error('Parallel reader fragment exceeds the byte limit: '+id+'/'+locale);
      const compressed = gzipSync(html);
      compressed[9] = 255; // Keep the gzip header independent of the build OS.
      const part = JSON.stringify(id)+':'+JSON.stringify(compressed.toString('base64'));
      const size = Buffer.byteLength(part)+1;
      if (size+2>maxBytes) throw Error('Parallel reader fragment exceeds the byte limit: '+id+'/'+locale);
      if (byteLength+size>targetBytes) flush();
      paths.set(locale+':'+id,`/${locale}/reader-fragment/${bucket}.json`);
      chunks.push(part);
      byteLength += size;
    }
    flush();
  }
  return {paths,packs};
}
