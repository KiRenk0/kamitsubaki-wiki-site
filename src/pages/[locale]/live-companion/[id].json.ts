import type { APIRoute } from 'astro';
import { supportedLocales } from '../../../lib/i18n.mjs';
import { getEntityRegistry } from '../../../lib/entityRegistry.mjs';
import { loadFeatureData } from '../../../lib/featureData.mjs';
import { buildLiveCompanionPack } from '../../../lib/liveCompanionData.mjs';

export async function getStaticPaths() {
  const registry = await getEntityRegistry();
  const feature = await loadFeatureData();
  const lives = registry.list('zh').filter(entry=>entry.data.entityType==='live-event');
  return supportedLocales.flatMap(locale=>lives.map(entry=>({
    params:{locale,id:entry.data.id},
    props:{pack:buildLiveCompanionPack(registry.resolveEntity(entry.data.id,locale),registry,feature,locale)},
  })));
}

export const GET: APIRoute = ({props}) => new Response(JSON.stringify(props.pack),{
  headers:{'Content-Type':'application/json; charset=utf-8'},
});
