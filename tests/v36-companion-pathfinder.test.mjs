import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { openBrowserDatabase } from '../src/lib/browserDatabase.mjs';
import { createLiveCompanionDatabase, serializeCompanionPack, companionStore, companionEndpoint, companionBucket, companionBucketLimit } from '../src/lib/liveCompanion.mjs';
import { JSDOM } from 'jsdom';
import { cachedActivitiesForVenue } from '../src/lib/activityClient.js';
import { companionLyrics } from '../src/lib/liveCompanionData.mjs';
import { readPathfinderQuery, writePathfinderQuery, selectPathfinderRoute } from '../src/lib/pathfinderFlow.mjs';

test('Companion persists full typed data and leaves the legacy Dexie-adopted store intact',async()=>{
  const name='v36-test-companion';
  const existing = await openBrowserDatabase('v36-test-legacy','drafts');
  await existing.table('drafts').put({text:'saved draft'},'old');
  existing.close();
  const db = createLiveCompanionDatabase(name);
  const lines = companionLyrics('<div class="my-lyric-box"><div class="lyric-line"><div class="jp-lyric">[00:13.830]<ruby>椿<rt class="furi">つばき</rt></ruby></div></div></div>');
  assert.deepEqual(lines,[[{text:'椿',kana:'つばき',romaji:'tsubaki'}]]);
  const pack = {version:1,id:'show',locale:'ja',title:'椿',artists:[],lyrics:[{title:'Song',lines}]};
  const record = serializeCompanionPack(pack, companionEndpoint('ja','show'),42);
  assert.equal(record.size,Buffer.byteLength(JSON.stringify(pack)));
  assert.throws(()=>serializeCompanionPack(pack,'/wrong.json'));
  await db.table(companionStore).put(record);
  db.close();
  const reopened = createLiveCompanionDatabase(name);
  assert.deepEqual(await reopened.table(companionStore).get('ja:show'),record);
  await reopened.delete();
  const legacy = await openBrowserDatabase('v36-test-legacy','drafts');
  assert.deepEqual(await legacy.table('drafts').get('old'), {text:'saved draft'});
  await legacy.delete();
});

test('Companion assigns deterministic bounded bucket routes',()=>{
  assert.match(companionBucket('show'),/^[0-7]$/);
  assert.equal(companionEndpoint('en','show'),'/en/live-companion/'+companionBucket('show')+'.json');
  assert.equal(companionBucketLimit,4*1024*1024);
  assert.equal(new Set(Array.from({length:100},(_,i)=>companionBucket('show-'+i))).size,8);
});

test('Companion takes same-city community activities from a recent public cache',()=>{
  const {window} = new JSDOM('',{url:'https://wiki.example'});
  const storage = window.localStorage;
  const example = {source:'community',id:'fan-meet',city:'Tokyo',title:'Fan meet',summary:'Meet after the show',
    mode:'offline',schedule:{kind:'timed',startAt:'2026-12-12T19:00:00Z',timeZone:'Asia/Tokyo'}};
  storage.setItem('activity-center:v1:https://example.invalid/api/activity-center',JSON.stringify({
    at:new Date().toISOString(),data:{items:[example,{...example,id:'other',city:'Osaka'},{...example,id:'online',mode:'online'}]},
  }));
  assert.deepEqual(cachedActivitiesForVenue({city:'Tokyo',date:'2026-12-13',locale:'en'},storage),[
    {title:'Fan meet',summary:'Meet after the show',url:'/en/community/activities/fan-meet/'},
  ]);
});

test('Pathfinder choices round-trip and connected ranking is stable under input order changes',()=>{
  const make = (id,signals={},related=[])=>({id,title:id,url:'/en/database/'+id+'/',signals,related});
  const songs = [make('match',{narrative:3},['artist']),...Array.from({length:6},(_,i)=>make('song-'+i))];
  const lives = [make('other-show'),make('show',{live:2},['artist'])];
  const readings = [make('other-read'),make('read',{},['show'])];
  const query = writePathfinderQuery('?other=1',{taste:'narrative',angle:'live',period:'classic'});
  assert.equal(new URLSearchParams(query).get('other'),'1');
  const choices = readPathfinderQuery(query+'&bogus=visual');
  const route = selectPathfinderRoute({songs,lives,readings},choices);
  assert.equal(route.songs.length,5);
  assert.equal(route.songs[0].id,'match');
  assert.equal(route.live.id,'show');
  assert.equal(route.reading.id,'read');
  assert.deepEqual(selectPathfinderRoute({songs:songs.slice().reverse(),lives:lives.slice().reverse(),readings},choices),route);
});
