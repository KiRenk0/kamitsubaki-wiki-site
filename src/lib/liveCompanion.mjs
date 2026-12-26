import Dexie from 'dexie';
import { readBoundedJson } from './boundedJson.mjs';

export const companionDatabaseName = 'kamitsubaki-live-companion';
export const companionStore = 'liveCompanionPacks';
export const companionCache = 'kamitsubaki-live-companion-v1';
export const companionPackLimit = 2 * 1024 * 1024;
export const companionBucketLimit = 4 * 1024 * 1024;
export function companionBucket(id) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0),16777619);
  return String((hash >>> 0) % 8);
}
export const companionPath = locale => '/live-companion/' + locale + '/';
export const companionEndpoint = (locale,id) => '/' + locale + '/live-companion/' + companionBucket(id) + '.json';

export function createLiveCompanionDatabase(name = companionDatabaseName) {
  const db = new Dexie(name);
  db.version(1).stores({[companionStore]:'&key, locale, cachedAt'});
  return db;
}

export function serializeCompanionPack(pack, source, cachedAt = Date.now()) {
  if (pack?.version !== 1 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pack.id || '')
      || !['zh','ja','en','zh-tw','zh-hk'].includes(pack.locale) || typeof pack.title !== 'string'
      || !Array.isArray(pack.lyrics) || !Array.isArray(pack.artists)
      || source !== companionEndpoint(pack.locale,pack.id)) throw Error('Invalid companion pack');
  const size = new TextEncoder().encode(JSON.stringify(pack)).length;
  if (size > companionPackLimit) throw Error('Companion pack too large');
  return {key:pack.locale + ':' + pack.id, locale:pack.locale, source, cachedAt, size, pack};
}

export async function cacheCompanionReader(locale) {
  if (!('serviceWorker' in navigator) || !('caches' in globalThis)) throw Error('Offline storage unavailable');
  const scope = '/live-companion/';
  const cache = await caches.open(companionCache);
  await cache.addAll([companionPath(locale), scope + 'reader.js', scope + 'reader.css']);
  const registration = await navigator.serviceWorker.register(scope + 'worker.js',{scope});
  if (registration.active) return;
  const worker = registration.installing || registration.waiting;
  if (!worker) throw Error('Worker installation failed');
  await new Promise((resolve,reject)=>{
    const timer = setTimeout(()=>{worker.removeEventListener('statechange',done);reject(Error('Reader installation timed out'));},10000);
    const done = () => {
      if (!['activated','redundant'].includes(worker.state)) return;
      clearTimeout(timer);
      worker.removeEventListener('statechange',done);
      if (worker.state === 'activated') resolve(undefined);
      else reject(Error('Reader installation failed'));
    };
    worker.addEventListener('statechange',done);
    done();
  });
}

export async function saveCompanionPack(source, locale, id) {
  const response = await fetch(source,{cache:'reload',signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error('Companion data unavailable');
  const payload = await readBoundedJson(response,companionBucketLimit);
  const pack = payload.version===1 && payload.locale===locale && payload.packs && Object.hasOwn(payload.packs,id)
    ? payload.packs[id] : null;
  if (pack?.locale !== locale || pack.id !== id) throw Error('Unexpected companion pack');
  if (pack.venue?.city && pack.date) {
    const {cachedActivitiesForVenue} = await import('./activityClient.js');
    const cached = cachedActivitiesForVenue({city:pack.venue.city,date:pack.date,locale});
    pack.activities = [...new Map([...(pack.activities || []),...cached].map(item=>[item.url,item])).values()];
  }
  const record = serializeCompanionPack(pack,source);
  const db = createLiveCompanionDatabase();
  try { await db.table(companionStore).put(record); } finally { db.close(); }
  try {
    await cacheCompanionReader(locale);
    return {...record,offlineShellReady:true};
  } catch {
    return {...record,offlineShellReady:false};
  }
}
