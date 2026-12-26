import { DateTime } from 'luxon';
import { toHiragana, toRomaji } from 'wanakana';
import { entityBody } from './entityRegistry.mjs';
import { getLiveSetlistIndex } from './liveSetlists.mjs';
import { parseLyricsBlock, safeUrl } from './visualEditor.mjs';
import { featureText } from './featureData.mjs';

const colorPattern = /^#[\da-f]{6}$/i;

export function companionLyrics(body) {
  const blocks = body.split(/<div\s+class=["']my-lyric-box["'][^>]*>/).slice(1);
  const reading = /<\/?(?:ruby|rt|rp)\b/i;
  const timestamp = /\[\d{1,3}:[0-5]\d(?:\.\d+)?\]/g;
  const clean = (text,keepRuby) => text.replace(/<!--[\s\S]*?-->|<[^>]*>/g,tag=>
    /^<br\b/i.test(tag) ? ' ' : keepRuby && reading.test(tag) ? tag : '');
  return blocks.flatMap(block => block.split(/<div\s+class=["']lyric-line["'][^>]*>/).slice(1).flatMap(segment=>{
    const original = segment.match(/<div\s+class=["']jp-lyric["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
    if (!original) return [];
    const translation = segment.match(/<div\s+class=["'](?:cn-lyric|trans-lyric|en-lyric)["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] || '';
    const markup = clean(original,true).replace(timestamp,'').trim();
    const translated = clean(translation,false).replace(timestamp,'').trim();
    const row = parseLyricsBlock('<div class="lyric-line"><div class="jp-lyric">'+markup
      +'</div><div class="trans-lyric">'+translated+'</div></div>')?.rows[0];
    if (!row?.original.trim()) return [];
    return [{
      units:row.units.map(unit => ({
        text:unit.original,
        kana:unit.kana || (/[ァ-ヶ]/u.test(unit.original) ? toHiragana(unit.original) : ''),
        romaji:unit.romaji || (/[\u3040-\u30ff]/u.test(unit.kana || unit.original) ? toRomaji(unit.kana || unit.original) : ''),
      })),
      translation:row.translation,
    }];
  }));
}

function memberReferences(registry, ids, locale) {
  const seen = new Set();
  const members = [];
  function add(id) {
    if (seen.has(id)) return;
    seen.add(id);
    const entry = registry.resolveEntity(id,locale);
    if (!entry) return;
    if (entry.data.entityType === 'unit') {
      for (const edge of registry.getRelations(id)) if (edge.type === 'has-member' && !edge.endDate) add(edge.target);
    }
    members.push(entry);
  }
  for (const id of ids) add(id);
  return members;
}

function showTime(data, locale) {
  const start = data.dateRange?.start;
  const end = data.dateRange?.end;
  if (!start) return {};
  const zone = data.timeZone || 'Asia/Tokyo';
  if (start.length < 10) return { label:[start,end].filter(Boolean).join(' – ') };
  const dateTime = DateTime.fromISO(data.startTime ? start + 'T' + data.startTime : start, {zone}).setLocale(locale);
  if (!dateTime.isValid) return { label:start };
  const label = dateTime.toLocaleString(data.startTime ? DateTime.DATETIME_MED_WITH_WEEKDAY : DateTime.DATE_MED_WITH_WEEKDAY);
  return { label:[label, end && end!==start && end].filter(Boolean).join(' – '), zone:data.startTime ? zone : undefined };
}

const performanceCandidates = new WeakMap();
function representativeSongs(registry, locale, artists) {
  if (!performanceCandidates.has(registry)) performanceCandidates.set(registry,new Map());
  const locales = performanceCandidates.get(registry);
  if (!locales.has(locale)) {
    const byArtist = new Map();
    for (const entry of registry.list(locale)) {
      if (entry.data.entityType !== 'work-track' || !entry.body?.includes('my-lyric-box')) continue;
      for (const {entity} of entry.data.performers || []) {
        if (!byArtist.has(entity)) byArtist.set(entity,[]);
        byArtist.get(entity).push(entry);
      }
    }
    for (const tracks of byArtist.values()) tracks.sort((a,b) =>
      Number(Boolean(b.data.lyricsSources?.length))-Number(Boolean(a.data.lyricsSources?.length))
      || (a.data.releaseDate || '9999').localeCompare(b.data.releaseDate || '9999')
      || a.data.id.localeCompare(b.data.id));
    locales.set(locale,byArtist);
  }
  const byArtist = locales.get(locale);
  return [...new Set(artists.flatMap(artist => (byArtist.get(artist) || []).slice(0,2)))].slice(0,10);
}

export function buildLiveCompanionPack(entry, registry, feature, locale) {
  const data = entry.data;
  const rows = getLiveSetlistIndex(registry,locale).byLive.get(data.id) || [];
  const lineup = memberReferences(registry, [...(data.headliners || []),...(data.guestPerformers || []),
    ...rows.flatMap(row=>row.performers.flatMap(person=>person.id ? [person.id] : []))],locale);
  const artists = lineup.map(({data,url})=>{
    const palette = data.presentation?.theme?.palette?.find(item => /penlight|サイリウム|ペンライト|应援色|應援色/iu.test(item.label));
    const fromTag = data.tags?.find(tag=>/^penlight:#[\da-f]{6}$/i.test(tag))?.slice('penlight:'.length);
    const color = data.penlightColor || fromTag || palette?.value;
    return {title:data.name || data.title || data.id,url,color:colorPattern.test(color || '') ? color : undefined,note:data.cheerNote};
  });
  const songs = rows.length ? rows.map(row=>({title:row.title,entry:row.song && registry.resolveEntity(row.song.id,locale)}))
    : representativeSongs(registry,locale,lineup.map(entry=>entry.data.id)).map(entry=>({title:entry.data.title,entry}));
  const uniqueSongs = new Map();
  for (const song of songs) uniqueSongs.set(song.entry?.data.id || song.title,song);
  const lyrics = [...uniqueSongs.values()].map(song=>({
    title:song.title, url:song.entry?.url, lines:song.entry ? companionLyrics(entityBody(song.entry)) : [],
  }));
  const city = data.venue?.city;
  const date = data.dateRange?.start;
  const activities = feature.events.filter(event=>city && date && event.city===city
    && event.date.start.slice(0,10) === date && event.eventTypes?.some(type=>/^(?:community|fan)(?:-|$)/.test(type)))
    .map(event=>({title:featureText(event.text,locale).title, summary:featureText(event.text,locale).summary,
      url:`/${locale}/chronicle/#${event.id}`}));
  return {
    version:1, id:data.id, locale, date, title:data.title || data.name || data.id, url:entry.url,
    time:showTime(data,locale), venue:data.venue, artists, lyrics, representative:!rows.length, activities,
    links:(data.officialLinks || []).filter(link=>safeUrl(link.url)).map(link=>({title:link.label || link.platform || link.url,url:link.url})),
  };
}
