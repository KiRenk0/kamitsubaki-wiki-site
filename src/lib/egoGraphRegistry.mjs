import { getEntityRegistry } from './entityRegistry.mjs';
import { buildTypedEntityNeighbors } from './aiIndex.mjs';
import { buildEgoBuckets } from './egoGraph.mjs';

const indexes = new WeakMap();
/** @param {string} locale @param {Awaited<ReturnType<typeof getEntityRegistry>> | null} [registry] */
export async function getEgoGraphs(locale, registry = null) {
  registry ??= await getEntityRegistry();
  if (!indexes.has(registry)) indexes.set(registry,new Map());
  const locales = indexes.get(registry);
  if (!locales.has(locale)) {
    const entries = registry.list(locale);
    locales.set(locale,buildEgoBuckets(entries, buildTypedEntityNeighbors(registry,entries)));
  }
  return locales.get(locale);
}
