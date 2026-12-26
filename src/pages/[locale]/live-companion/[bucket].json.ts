import type { APIRoute } from 'astro';
import { supportedLocales } from '../../../lib/i18n.mjs';
import { getEntityRegistry } from '../../../lib/entityRegistry.mjs';
import { loadFeatureData } from '../../../lib/featureData.mjs';
import { buildLiveCompanionPack } from '../../../lib/liveCompanionData.mjs';
import { companionBucket, companionBucketLimit, companionPackLimit } from '../../../lib/liveCompanion.mjs';

const encoder = new TextEncoder();

export async function getStaticPaths() {
  const registry = await getEntityRegistry();
  const feature = await loadFeatureData();
  const lives = registry.list('zh').filter(entry=>entry.data.entityType==='live-event')
    .sort((a,b)=>a.data.id < b.data.id ? -1 : Number(a.data.id > b.data.id));
  return supportedLocales.flatMap(locale=>{
    const buckets = new Map<string,Record<string,unknown>>();
    for (const {data:{id}} of lives) {
      const bucket = companionBucket(id);
      const pack = buildLiveCompanionPack(registry.resolveEntity(id,locale),registry,feature,locale);
      if (encoder.encode(JSON.stringify(pack)).byteLength > companionPackLimit) throw Error('Companion pack too large: '+id);
      if (!buckets.has(bucket)) buckets.set(bucket,Object.create(null));
      buckets.get(bucket)![id] = pack;
    }
    return [...buckets].map(([bucket,packs])=>{
      const json = JSON.stringify({version:1,locale,packs});
      if (encoder.encode(json).byteLength > companionBucketLimit) throw Error('Companion bucket too large: '+locale+'/'+bucket);
      return {params:{locale,bucket},props:{json}};
    });
  });
}

export const GET: APIRoute = ({props}) => new Response(props.json,{
  headers:{'Content-Type':'application/json; charset=utf-8'},
});
