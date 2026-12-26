import type { APIRoute } from 'astro';
import { getBuildCollection as getCollection } from '../../../../lib/contentAuditContext';
import { entrySourcePath, readEditorSource } from '../../../../lib/editorSourceServer.mjs';
import { editorCollections, editorLocales, sourceBucket, sourceSliceBucket } from '../../../../lib/editorSource.mjs';
export const prerender = true;
export async function getStaticPaths() {
  const buckets = editorLocales.flatMap(locale => editorCollections.filter(c=>!['artists','albums'].includes(c)).flatMap(collection => Array.from({length:8},(_,bucket)=>({params:{locale,collection,bucket:String(bucket)}}))));
  const shards = new Map<string,{params:{locale:string;collection:string;bucket:string};props:{paths:string[]}}>();
  for (const entry of await getCollection('songs')) {
    const locale = entry.data.locale;
    if (!editorLocales.includes(locale)) continue;
    const path = entrySourcePath(entry);
    if (!path.startsWith('src/content/songs/')) continue;
    const bucket = sourceSliceBucket(path);
    const key = locale+'/'+bucket;
    if (!shards.has(key)) shards.set(key,{params:{locale,collection:'songs',bucket},props:{paths:[]}});
    shards.get(key)!.props.paths.push(path);
  }
  for (const shard of shards.values()) shard.props.paths.sort();
  return [...buckets,...shards.values()];
}
export const GET: APIRoute = async ({params,props}) => {
  const collection = params.collection as import('astro:content').CollectionKey;
  const files: Record<string,string> = {};
  let selected: string[] = props.paths;
  if (!Array.isArray(selected)) {
    const entries = (await getCollection(collection)).filter(entry => entry.data.locale === params.locale);
    selected = entries.map(entrySourcePath).filter(path => sourceBucket(path) === params.bucket && path.startsWith(`src/content/${collection}/`)).sort();
  }
  for (let i = 0; i < selected.length; i += 16) {
    const batch = selected.slice(i,i+16);
    const contents = await Promise.all(batch.map(path=>readEditorSource(path)));
    for (const [index,path] of batch.entries()) files[path] = contents[index];
  }
  return new Response(JSON.stringify({files}),{headers:{'Content-Type':'application/json; charset=utf-8'}});
};
