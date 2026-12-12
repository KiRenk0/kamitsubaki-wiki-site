import { getEntityRegistry } from './entityRegistry.mjs';
import { getMusicAtlas } from './musicAtlasRegistry.mjs';
import { loadFeatureData, loadTaxonomy } from './featureData.mjs';
import { eventEra } from './chronicleTimeline.mjs';
import { pathfinderQuestions } from './pathfinderFlow.mjs';

const unique = values => [...new Set(values.filter(Boolean))];
const textSignals = {
  electronic:/electro|rock|future.?bass|edm|摇滚|搖滾|电子|ロック|エレクトロ/i,
  narrative:/lyricism|cinematic|ballad|literature|soundtrack|抒情|叙事|敘事|映画|バラード|文学/i,
  experimental:/hip.?hop|\brap\b|spoken.word|experimental|说唱|說唱|实验|實驗|ラップ|実験/i,
};

function period(d,feature) {
  const date = d.releaseDate || d.dateRange?.start || d.publishDate;
  const era = date && eventEra({date:{start:date}},feature.eras);
  return { classic:era==='era1-founding'?3:era==='era2-expansion'?1:0, recent:era==='era4-new-era'?3:era==='era3-transmedia'?1:0 };
}
function compact(rows, limits) {
  const keys = Object.values(pathfinderQuestions).flat();
  const compare = (a,b) => a.id < b.id ? -1 : Number(a.id > b.id);
  const kept = new Map();
  for (const signal of keys) {
    const ranked = rows.slice().sort((a,b) => (b.signals[signal] || 0) - (a.signals[signal] || 0)
      || b.quality - a.quality || compare(a,b));
    for (const row of ranked.slice(0, limits)) kept.set(row.id,row);
  }
  return [...kept.values()].sort(compare).map(({quality,...row})=>row);
}
export async function buildPathfinderIndex(locale) {
  const registry = await getEntityRegistry();
  const [atlas,feature,taxonomy] = await Promise.all([getMusicAtlas(locale,registry),loadFeatureData(),loadTaxonomy('genres')]);
  const genres = new Set(taxonomy.values);
  const entries = registry.list(locale);
  const indexed = new Map(entries.map(entry=>[entry.data.id,entry.data]));
  const authoredBody = id => registry.entities.get(id)?.get('zh')?.body || '';
  const showArtists = new Set(entries.filter(entry=>entry.data.entityType==='live-event')
    .flatMap(({data})=>[...(data.headliners || []),...(data.guestPerformers || [])]));
  const intro = id => authoredBody(id).split(/<div\s+class=["']my-lyric-box|\{\{lyrics-controls::/i,1)[0].slice(0,3000);
  const tasteByArtist = new Map(entries.filter(entry=>['person','virtual-avatar','software-voice','unit'].includes(entry.data.entityType))
    .map(({data})=>[data.id,[data.summary,intro(data.id),...(data.tags || [])].filter(Boolean).join(' ')]));
  const songRows = [];
  const liveRows = [];
  const readings = [];
  for (const track of atlas.tracks) {
    const d = indexed.get(track.id);
    if (!d || d.contentStatus==='stub') continue;
    const canonical = registry.entities.get(d.id)?.get('zh')?.data || d;
    const related = unique(track.performers.map(([artist])=>artist));
    const tags = [...(canonical.tags || []),...(d.tags || []),...(d.genres || canonical.genres || []).filter(genre=>genres.has(genre))];
    const seed = [canonical.summary,d.summary,...tags,intro(d.id)].filter(Boolean).join(' ');
    const artistSeed = related.map(id=>tasteByArtist.get(id)).filter(Boolean).join(' ');
    const video = /@\[(?:youtube|bilibili|niconico)\]/i.test(seed);
    const media = [...(d.media || []),...(canonical.media || [])];
    const descriptionScores = Object.fromEntries(Object.entries(textSignals).map(([key,pattern])=>[key,pattern.test(seed)?3:pattern.test(artistSeed)?1:0]));
    const signals = {...descriptionScores,...period(d,feature),
      synthetic:related.some(id=>indexed.get(id)?.entityType==='software-voice')?3:0,
      visual:media.some(item=>/music.video|\bmv\b|animation/i.test(item.type)) || video && /\bMV\b|music video|ミュージックビデオ|音乐视频/i.test(seed)?3:video || media.length?1:0,
      live:track.liveLineage?.count ? Math.min(3,track.liveLineage.count+1) : media.some(item=>/live/i.test(item.type)) || /live (?:performance|version)|ライブ映像|现场版|現場版/i.test(seed)?2:related.some(id=>showArtists.has(id))?1:0,
      world:(d.relations || []).some(r=>['soundtrack-for','theme-song-for','related-project'].includes(r.type)) || /soundtrack|theme song|主題歌|主题曲|世界观|世界観/i.test(seed)?3:0,
      ensemble:related.length>1 || related.some(id=>indexed.get(id)?.entityType==='unit')?3:0,
    };
    songRows.push({id:track.id,title:track.title,url:track.url,related,signals,quality:Number(Boolean(d.releaseDate))+Number(Boolean(d.credits?.length))+Number(Boolean(d.lyricsSources?.length))});
  }
  for (const {data:d,url,body} of entries) {
    if (d.contentStatus==='stub') continue;
    const base = {id:d.id,title:d.title || d.name || d.id,url};
    if (d.entityType==='live-event') {
      const related = unique([...(d.headliners || []),...(d.guestPerformers || []),...(d.setlist || []).map(row=>row.songSlug || row.songId)]);
      liveRows.push({...base,related,signals:{...period(d,feature),live:3,
        visual:d.eventType==='xr-sinka-live'?3:0,ensemble:d.eventType==='joint-live'||related.some(id=>indexed.get(id)?.entityType==='unit')?3:0,
        world:(d.relations || []).some(r=>r.type==='related-project')?3:0},quality:Number(Boolean(d.venue))+Number(Boolean(d.setlist?.length))});
    }
    if (d.entityType==='lore-concept' || d.entityType==='editorial-article') {
      const related = unique(registry.getRelations(d.id).map(edge=>edge.target)).slice(0,24);
      readings.push({...base,related,signals:{...period(d,feature),
        world:d.entityType==='lore-concept'?3:1,visual:d.articleCategory==='art-philosophy'?3:0,
        live:related.some(id=>indexed.get(id)?.entityType==='live-event')?3:0},
        quality:Math.min(5,Math.floor((body || '').length/700))});
    }
  }
  return {version:1,songs:compact(songRows,11),lives:compact(liveRows,7),readings:compact(readings,7)};
}
