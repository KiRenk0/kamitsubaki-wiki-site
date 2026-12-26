import { isMap, isSeq, parseDocument } from 'yaml';
import { z } from 'astro/zod';
import { createEntitySchema } from './entitySchema.mjs';
import { stableIdPattern } from './entityContract.mjs';
import { detectExternalPlatform } from './externalPlatforms.mjs';
import { diffLines } from './editorPrDemo.mjs';
import { microPatchFields } from './missingData.mjs';

const schema = createEntitySchema(z);
const headerPattern = /^(\uFEFF?---(\r?\n))([\s\S]*?)(^---(?:\r?\n|$))/m;
const platforms = new Set(['youtube','bilibili','spotify','apple-music']);

function isoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value+'T00:00:00.000Z');
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0,10)===value;
}
function convert(field,value) {
  if (field==='releaseDate' || field==='liveDate' || field==='publishDate') {
    if (!isoDate(value)) throw Error(field);
    return field==='liveDate' ? {start:value} : value;
  }
  if (field==='duration') {
    if (!/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(value) || (value.split(':').length===3 && Number(value.split(':')[1])>=60)) throw Error(field);
    return value;
  }
  if (field==='bpm') {
    if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(value) || +value<=0 || +value>400) throw Error(field);
    return +value;
  }
  if (field==='primaryArtist' || field==='composer') {
    if (!stableIdPattern.test(value)) throw Error(field);
    return field==='composer' ? {role:'composer',entity:value} : value;
  }
  if (platforms.has(field)) {
    const url = URL.canParse(value) && new URL(value);
    if (!url || url.protocol!=='https:' || url.username || url.password || detectExternalPlatform({href:url.href}).id!==field) throw Error(field);
    return {url:url.href,platform:field};
  }
  if (value.length>300 || /[\x00-\x1f\x7f]/.test(value)) throw Error(field);
  return field==='venue' ? {name:value} : value;
}

function sequenceAppend(yaml,node,values,eol) {
  const text = values.map(value=>JSON.stringify(value));
  const end = node.range[1];
  if (node.flow) {
    const tail = yaml.slice(node.items.at(-1).range[1],end-1).replace(/#[^\r\n]*/g,'').trim();
    return {start:end-1,end:end-1,text:(tail.endsWith(',')?' ':', ')+text.join(', ')};
  }
  const indent = yaml.slice(yaml.lastIndexOf('\n',node.range[0]-1)+1,node.range[0]).match(/^ */)[0];
  const needsBreak = !yaml.slice(0,end).endsWith(eol);
  return {start:end,end,text:(needsBreak?eol:'')+text.map(value=>indent+'- '+value+eol).join('')};
}

function itemIdentity(item) {
  if (!item.url) return item.role?.toLowerCase()+':'+item.entity;
  return URL.canParse(item.url) ? new URL(item.url).href : item.url;
}

export function microPatchSource(source, values) {
  const match = headerPattern.exec(source);
  if (!match || match.index!==0) throw Error('Invalid frontmatter');
  const [,opening,eol,rawYaml,closing] = match;
  let yaml = rawYaml;
  let doc = parseDocument(yaml);
  const repaired = new Set();
  if (doc.errors.length || !isMap(doc.contents)) {
    // YAML treats a colon immediately followed by a hash as plain text.
    yaml = rawYaml.replace(/^([A-Za-z][\w-]*):(?=#)/gm,(_,key)=>{
      repaired.add(key);
      return key+': ';
    });
    doc = parseDocument(yaml);
  }
  if (doc.errors.length || !isMap(doc.contents) || doc.contents.flow) throw Error('Invalid frontmatter');
  const data = doc.toJS();
  const allowed = new Map(microPatchFields(data).map(field=>[field.id,field]));
  const changes = new Map();
  const additions = new Map();
  for (const [id,input] of Object.entries(values)) {
    const value = typeof input==='string' ? input.trim() : '';
    if (!value) continue;
    const field = allowed.get(id);
    if (!field) throw Error(id);
    const converted = convert(id,value);
    if (platforms.has(id) || id==='composer') {
      const items = additions.get(field.key) || [];
      const item = field.key==='media' ? {...converted,type:['youtube','bilibili'].includes(id)?'mv':'streaming'} : converted;
      if (![...(data[field.key] || []),...items].some(existing=>itemIdentity(existing)===itemIdentity(item))) {
        additions.set(field.key,[...items,item]);
      }
    } else changes.set(field.key,converted);
  }
  for (const [key,items] of additions) changes.set(key,[...(data[key] || []),...items]);
  if ([...repaired].some(key=>!changes.has(key))) throw Error('Invalid frontmatter');
  if (!changes.size) return { source, diff:[] };
  const patches = [];
  for (const [key,value] of changes) {
    const entry = doc.contents.items.find(pair=>pair.key?.value===key);
    const node = entry?.value;
    // Insert structured values in flow style when replacing an empty value. This
    // leaves inline comments, surrounding whitespace and neighboring keys intact.
    const asFlow = JSON.stringify(value);
    if (additions.has(key) && isSeq(node) && node.items.length) {
      patches.push(sequenceAppend(yaml,node,additions.get(key),eol));
    } else if (entry && node?.range && node.range[0]!==node.range[1]) {
      const [start,end] = node.range;
      patches.push({start,end,text:asFlow});
    } else if (entry && entry.key?.range) {
      const line = yaml.indexOf('\n',entry.key.range[1]);
      const endOfLine = line<0 ? yaml.length : line;
      const colon = yaml.indexOf(':',entry.key.range[1]);
      if (colon<0 || colon>=endOfLine) throw Error(key);
      patches.push({start:colon+1,end:colon+1,text:' '+asFlow+(/[^\s]/.test(yaml[colon+1] || '')?' ':'')});
    } else {
      const addition = key + ': ' + asFlow + eol;
      patches.push({start:yaml.length,end:yaml.length,text:addition});
    }
  }
  const sorted = patches.slice().sort((a,b)=>a.start-b.start);
  let output = '';
  let cursor = 0;
  let lineOffset = 0;
  const diff = [];
  for (const patch of sorted) {
    const line = yaml.slice(0,patch.start).split(eol).length + 1;
    const previousBreak = yaml.lastIndexOf(eol,patch.start-1);
    const startOfLine = previousBreak<0 ? 0 : previousBreak+eol.length;
    const nextBreak = yaml.indexOf(eol,patch.end);
    const endOfLine = nextBreak<0 ? yaml.length : nextBreak;
    const before = yaml.slice(startOfLine,endOfLine);
    const after = yaml.slice(startOfLine,patch.start)+patch.text+yaml.slice(patch.end,endOfLine);
    if (patch.start===yaml.length) {
      diff.push(...patch.text.trimEnd().split(eol).map((text,index)=>({type:'added',line:line+lineOffset+index,text})));
    } else {
      diff.push(...diffLines(before,after).map(change=>({...change,line:change.line+line-1+(change.type==='added'?lineOffset:0)})));
    }
    lineOffset += (after.split(eol).length-before.split(eol).length);
    output += yaml.slice(cursor,patch.start) + patch.text;
    cursor = patch.end;
  }
  output += yaml.slice(cursor);
  const updated = parseDocument(output);
  if (updated.errors.length || !schema.safeParse(updated.toJS()).success) throw Error('Invalid entity metadata');
  return { source:opening+output+closing+source.slice(match[0].length),
    diff:repaired.size ? diffLines(rawYaml,output).map(line=>({...line,line:line.line+1})) : diff };
}
