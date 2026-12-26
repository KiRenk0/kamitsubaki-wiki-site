import type { APIRoute } from 'astro';
import { getEntityRegistry } from '../../../lib/entityRegistry.mjs';
import { readerFragmentPacks } from '../../../lib/readerFragmentPacks.mjs';

export async function getStaticPaths() {
  const {packs} = await readerFragmentPacks(await getEntityRegistry());
  return packs.map(({locale,bucket,json}: {locale:string;bucket:string;json:string})=>({params:{locale,bucket},props:{json}}));
}
export const GET: APIRoute = ({props}) => new Response(props.json,{
  headers:{'Content-Type':'application/json; charset=utf-8'},
});
