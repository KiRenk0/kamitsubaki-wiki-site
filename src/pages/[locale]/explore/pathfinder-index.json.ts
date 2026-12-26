import type { APIRoute } from 'astro';
import { supportedLocales } from '../../../lib/i18n.mjs';
import { buildPathfinderIndex } from '../../../lib/pathfinderIndex.mjs';
export function getStaticPaths() {
  return supportedLocales.map(locale=>({params:{locale}}));
}
export const GET: APIRoute = async ({params}) => new Response(JSON.stringify(await buildPathfinderIndex(params.locale || 'zh')),{
  headers:{'Content-Type':'application/json; charset=utf-8'},
});
