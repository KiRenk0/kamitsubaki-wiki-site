import type { APIRoute } from 'astro';
import { buildLocaleDriftIndex } from '../../../lib/localeDrift.mjs';
import { buildRadarIndex } from '../../../lib/completionRadar.mjs';
import { entityLocales, getEntityRegistry } from '../../../lib/entityRegistry.mjs';

export function getStaticPaths() {
  return entityLocales.map(locale => ({ params: { locale } }));
}

export const GET: APIRoute = async ({ params }) => {
  const registry = await getEntityRegistry();
  const locale = params.locale || 'zh';
  const index = buildRadarIndex(registry.list(locale),{drift:buildLocaleDriftIndex(registry,locale)});
  return new Response(JSON.stringify(index), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
