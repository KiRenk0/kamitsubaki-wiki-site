import type { APIRoute } from 'astro';
import { supportedLocales } from '../../../../lib/i18n.mjs';
import { getEgoGraphs } from '../../../../lib/egoGraphRegistry.mjs';

export async function getStaticPaths() {
  const locales = await Promise.all(supportedLocales.map(async locale => {
    const { buckets } = await getEgoGraphs(locale);
    return buckets.map(({collection,bucket,json}: {collection:string;bucket:string;json:string}) =>
      ({params:{locale,collection,bucket},props:{json}}));
  }));
  return locales.flat();
}

export const GET: APIRoute = ({ props }) => new Response(props.json, {
  headers:{'Content-Type':'application/json; charset=utf-8'},
});
