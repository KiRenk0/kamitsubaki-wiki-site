import test from 'node:test';
import assert from 'node:assert/strict';
import { getEntityRegistry } from '../src/lib/entityRegistry.mjs';
import { createEntityRegistry } from '../src/lib/entityRegistryCore.mjs';
import { loadFeatureData } from '../src/lib/featureData.mjs';
import { resolveFormGenealogy } from '../src/lib/formGenealogy.mjs';
import { buildLiveCompanionPack } from '../src/lib/liveCompanionData.mjs';
import { buildLiveSetlistIndex, getLiveSetlistIndex, matchesLiveFilter } from '../src/lib/liveSetlists.mjs';
import { buildMusicAtlas, filterMusicAtlas } from '../src/lib/musicAtlas.mjs';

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
  assert.equal(matchesLiveFilter({ encoreCount:1 }, 'frequent-encore'), true);
  assert.equal(matchesLiveFilter({ encoreCount:0 }, 'frequent-encore'), false);
  assert.equal(matchesLiveFilter(undefined, 'frequent-encore'), false);
  assert.equal(matchesLiveFilter(undefined, 'live-unperformed'), true);
});

test('Flagship setlists populate the catalog filters and offline packs from real content', async () => {
  const [registry, feature] = await Promise.all([getEntityRegistry(), loadFeatureData()]);
  const locale = 'zh';
  const index = getLiveSetlistIndex(registry, locale);
  const shows = [
    ['fukakai', 20, '19:00'],
    ['vwp-phenomenon', 20, '18:00'],
    ['fukakai-san-kyou', 30, '18:00'],
    ['fukakai-4-kaika', 24, '17:30'],
    ['kamitsubaki-wars-2026-yokohama-kessen-vwp', 28, '18:00'],
    ['kamitsubaki-wars-2026-yokohama-kessen-kaf', 29, '17:30'],
  ];
  const sourceRows = data => data.setlist.map(({ note, ...row }) => row);
  assert.ok(index.byLive.size >= shows.length);

  for (const [id, count, startTime] of shows) {
    const entry = registry.resolveEntity(id, locale);
    const rows = index.byLive.get(id);
    assert.deepEqual(rows.map(row => row.order), Array.from({ length: count }, (_, order) => order + 1), id);
    assert.ok(rows.some(row => row.song?.url), id);
    assert.ok(rows.every(row => row.title && row.performers.every(person => person.id)), id);
    for (const lang of ['zh', 'ja', 'en']) {
      const data = registry.entities.get(id).get(lang).data;
      assert.equal(data.contentStatus, 'published', id);
      assert.equal(data.startTime, startTime, id);
      assert.equal(data.timeZone, 'Asia/Tokyo', id);
      assert.ok(data.sources.length, id);
      assert.deepEqual(data.sources, entry.data.sources, id);
      assert.deepEqual(sourceRows(data), sourceRows(entry.data), id);
    }

    const pack = buildLiveCompanionPack(entry, registry, feature, locale);
    assert.equal(pack.representative, false, id);
    assert.equal(pack.time.zone, 'Asia/Tokyo', id);
    assert.ok(pack.lyrics.some(song => song.url && song.lines.length), id);
  }

  const lineup = registry.resolveEntity('kamitsubaki-wars-2026-yokohama-kessen-vwp', locale);
  const pack = buildLiveCompanionPack(lineup, registry, feature, locale);
  for (const id of ['kaf', 'rim', 'harusaruhi', 'isekaijoucho', 'koko']) {
    const artist = registry.resolveEntity(id, locale);
    const record = pack.artists.find(item => item.url === artist.url);
    assert.match(record?.color || '', /^#[0-9A-F]{6}$/i, id);
    assert.equal(record.color, artist.data.penlightColor, id);
    for (const lang of ['zh', 'ja', 'en']) {
      const data = registry.entities.get(id).get(lang).data;
      assert.equal(data.penlightColor, record.color, id);
      assert.ok(data.cheerNote?.trim(), id);
    }
  }

  const atlas = buildMusicAtlas(registry, locale);
  const matching = filter => filterMusicAtlas(atlas, { liveFilter: filter }).map(track => track.id);
  const performed = matching('live-performed');
  const unperformed = matching('live-unperformed');
  assert.ok(performed.includes('shi-kaf'));
  assert.ok(unperformed.length);
  assert.equal(performed.length + unperformed.length, atlas.tracks.length);
  assert.ok(unperformed.every(id => !index.bySong.has(id)));
  assert.ok(matching('cross-member-live').includes('kaf-suites-track-1688524557'));

  const encores = new Map();
  for (const rows of index.byLive.values()) {
    for (const row of rows) {
      if (row.part === 'encore' && row.song) {
        encores.set(row.song.id, (encores.get(row.song.id) || 0) + 1);
      }
    }
  }
  assert.ok(encores.get('kaf-majo') >= 1);
  const encoreMatches = matching('frequent-encore');
  assert.ok(encoreMatches.length >= 12);
  assert.deepEqual(encoreMatches.sort(), [...encores.keys()].sort());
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
