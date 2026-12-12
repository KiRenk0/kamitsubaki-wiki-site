import { foldCjkSearchText } from './cjkSearch.mjs';

export const setlistParts = ['opening', 'main', 'interlude', 'encore'];
export const liveFilters = ['live-performed', 'live-unperformed', 'frequent-encore', 'cross-member-live'];
const performerTypes = new Set(['person', 'virtual-avatar', 'unit', 'software-voice']);
const vocalRoles = new Set(['lead-vocal', 'guest-vocal', 'backing-vocal', 'vocal', 'vocals', 'singer']);
const ordered = (a, b) => a < b ? -1 : Number(a > b);

function reference(entry) {
  return { id: entry.data.id, title: entry.data.title || entry.data.name || entry.data.id, url: entry.url };
}

function performerResolver(registry, entries, byId) {
  const aliases = new Map();
  for (const entry of entries) {
    if (!performerTypes.has(entry.data.entityType)) continue;
    const variants = registry.entities.get(entry.data.id)?.values() || [entry];
    for (const { data } of variants) {
      for (const name of [data.name, data.romanizedName, ...(data.aliases || [])].filter(Boolean)) {
        const key = foldCjkSearchText(name);
        if (!aliases.has(key)) aliases.set(key, entry);
        else if (aliases.get(key)?.data.id !== entry.data.id) aliases.set(key, null);
      }
    }
  }
  return value => {
    const entry = byId.get(value) || aliases.get(foldCjkSearchText(value));
    return entry && performerTypes.has(entry.data.entityType) ? reference(entry) : { title: value };
  };
}

export function buildLiveSetlistIndex(registry, locale, entries = registry.list(locale)) {
  const byId = new Map(entries.map(entry => [entry.data.id, entry]));
  const resolvePerformer = performerResolver(registry, entries, byId);
  const byLive = new Map();
  const bySong = new Map();
  for (const { data, url } of entries) {
    if (data.entityType !== 'live-event') continue;
    const variants = registry.entities.get(data.id);
    const localized = data.setlist?.length ? data.setlist : undefined;
    const canonical = variants?.get('zh')?.data.setlist;
    const rows = localized || (canonical?.length ? canonical : undefined)
      || [...(variants?.values() || [])].find(entry => entry.data.setlist?.length)?.data.setlist || [];
    const setlist = rows.map((item, index) => {
      const candidate = byId.get(item.songSlug || item.songId);
      const song = candidate?.data.entityType === 'work-track' ? reference(candidate) : undefined;
      const explicit = item.performers?.length > 0;
      const lineup = [...new Set(explicit ? item.performers : [...(data.headliners || []), ...(data.guestPerformers || [])])];
      const performers = lineup.map(resolvePerformer);
      const part = item.part || 'main';
      const order = item.order ?? (Number(item.number) || index + 1);
      const row = { order, song, title: item.title || song?.title || item.songSlug || item.songId || item.number,
        performers, part, isDebut: item.isDebut === true, note: item.note };
      if (song) {
        const credits = candidate.data.performers || [];
        const vocs = credits.filter(p => vocalRoles.has(p.role.toLowerCase()));
        const original = new Set((vocs.length ? vocs : credits).map(p => p.entity));
        const crossMember = original.size > 0 && (explicit || lineup.length === 1)
          && performers.some(p => !original.has(p.id));
        if (!bySong.has(song.id)) bySong.set(song.id, []);
        bySong.get(song.id).push({ id: data.id, url, title: data.title || data.name, date: data.dateRange?.start || variants?.get('zh')?.data.dateRange?.start,
          order, performers, part, isDebut: row.isDebut, crossMember });
      }
      return row;
    }).sort((a, b) => a.order - b.order);
    if (setlist.length) byLive.set(data.id, setlist);
  }
  for (const [id, records] of bySong) {
    records.sort((a, b) => ordered(a.date || '9999', b.date || '9999') || ordered(a.id, b.id) || a.order - b.order);
    bySong.set(id, {
      count: records.length, records,
      debut: (records.find(record => record.isDebut) || records[0]).id,
      encoreCount: records.filter(record => record.part === 'encore').length,
      crossMember: records.some(record => record.crossMember),
    });
  }
  return { byLive, bySong };
}

const indexes = new WeakMap();
export function getLiveSetlistIndex(registry, locale = 'zh') {
  if (!indexes.has(registry)) indexes.set(registry, new Map());
  const locales = indexes.get(registry);
  if (!locales.has(locale)) locales.set(locale, buildLiveSetlistIndex(registry, locale));
  return locales.get(locale);
}

export function matchesLiveFilter(stats, filter) {
  switch (filter) {
    case 'live-performed': return Boolean(stats?.count);
    case 'live-unperformed': return !stats?.count;
    case 'frequent-encore': return (stats?.encoreCount || 0) >= 2;
    case 'cross-member-live': return Boolean(stats?.crossMember);
    default: return true;
  }
}
