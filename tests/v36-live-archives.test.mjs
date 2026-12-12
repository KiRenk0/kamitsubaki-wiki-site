import test from 'node:test';
import assert from 'node:assert/strict';
import { createEntityRegistry } from '../src/lib/entityRegistryCore.mjs';
import { buildLiveSetlistIndex, matchesLiveFilter } from '../src/lib/liveSetlists.mjs';
import { resolveFormGenealogy } from '../src/lib/formGenealogy.mjs';

const entry = (id, entityType, metadata, locale = 'zh') => ({
  data: { schemaVersion:2, id, entityType, title:id, locale, ...metadata },
});

test('Live setlists preserve cover titles and aggregate localized and legacy appearances', () => {
  const registry = createEntityRegistry([
    entry('song', 'work-track', {performers:[{entity:'artist',role:'vocal'}]}),
    entry('artist', 'virtual-avatar', {name:'Lead',roles:['virtual-singer']}),
    entry('guest', 'virtual-avatar', {name:'Guest',romanizedName:'Other Singer',roles:['virtual-singer']}),
    entry('live-b', 'live-event', {dateRange:{start:'2024-01-01'},setlist:[{songId:'song',number:'3',part:'encore'}]}),
    entry('live-a', 'live-event', {dateRange:{start:'2023-01-01'},setlist:[
      {order:2,title:'Uncatalogued cover'},
      {order:1,songSlug:'song',part:'encore',isDebut:true,performers:['Other Singer']},
    ]}),
    entry('live-a', 'live-event', {title:'Localized show',dateRange:{start:'2023-01-01'}}, 'en'),
  ]);
  const {byLive,bySong} = buildLiveSetlistIndex(registry, 'en');
  assert.deepEqual(byLive.get('live-a').map(row => row.title), ['song','Uncatalogued cover']);
  const song = bySong.get('song');
  assert.deepEqual(song.records.map(record => [record.id,record.order]), [['live-a',1],['live-b',3]]);
  assert.equal(song.records[0].title, 'Localized show');
  assert.equal(song.records[0].performers[0].id, 'guest');
  assert.deepEqual([song.count, song.debut, song.encoreCount, song.crossMember], [2,'live-a',2,true]);
  assert.equal(matchesLiveFilter(song, 'frequent-encore'), true);
  assert.equal(matchesLiveFilter(undefined, 'live-unperformed'), true);
});

test('Form cards unite taxonomy, authored refs, chronicle date and published images', () => {
  const artist = entry('artist', 'virtual-avatar', {
    forms:[{formId:'artist-special', label:'Special', representativeSongs:['song']}],
  });
  const registry = createEntityRegistry([artist, entry('song','work-track',{}), entry('live','live-event',{})]);
  const forms = resolveFormGenealogy({
    entry:artist, registry, locale:'en', taxonomy:{values:['artist-special','artist-default','other-default']},
    feature:{
      eras:[{id:'era',start:'2020',end:'2030'}], gallery:[],
      footprints:() => [{date:{start:'2025'},tags:['artist-special'],related:[{entity:'live'}]}],
    },
    publication:[{sourceUrl:'/images/cover.jpg',metadata:{entityIds:['artist'],tags:['artist-special']}}],
  });
  assert.deepEqual(forms.map(form => form.id), ['artist-special','artist-default']);
  assert.equal(forms[0].date, '2025');
  assert.equal(forms[0].era, 'era');
  assert.match(forms[0].live.url, /live\/$/);
  assert.equal(forms[0].songs[0].name, 'song');
  assert.equal(forms[0].pictures[0].src, '/images/cover.jpg');
});
