const manual = ['zh','ja','en'];

function textBody(body) {
  return String(body || '').replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[^\n]*(?:\n|$)/gm,'')
    .replace(/<!--[\s\S]*?-->/g,'');
}

export function auditLocaleBody(body,locale) {
  const content = textBody(body);
  const headings = [...content.matchAll(/^ {0,3}#{2,3}[ \t]+\S.*$/gm)].length;
  const prose = content.replace(/<(?:rt|rp)\b[^>]*>[\s\S]*?<\/(?:rt|rp)>/gi,'')
    .replace(/<[^>]+>|\{\{[^}]+\}\}|https?:\/\/[^\s)>]+|[\d:]+/g,' ');
  const han = (prose.match(/\p{Script=Han}/gu) || []).length;
  const kana = (prose.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu) || []).length;
  const words = (prose.match(/\p{Script=Latin}+(?:['’]\p{Script=Latin}+)?/gu) || []).length;
  return {headings,length:words+Math.round(han/(locale==='ja'?1.7:1.9)+kana/3)};
}

function normalizedUrl(value) {
  try {
    const url = new URL(value,'https://wiki.invalid');
    for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_') || ['si','fbclid'].includes(key)) url.searchParams.delete(key);
    url.searchParams.sort();
    return url.hostname.replace(/^www\./,'')+url.pathname.replace(/\/$/,'')+url.search;
  } catch { return ''; }
}

function metadata(data) {
  const media = [
    ...(data.officialLinks || []).map(link=>normalizedUrl(link.url)),
    ...(data.media || []).map(link=>link.url ? normalizedUrl(link.url) : link.platform+':'+link.id),
    ...(data.lyricsSources || []).map(link=>normalizedUrl(link.href)),
  ].filter(Boolean);
  const setlist = (data.setlist || []).map((row,index)=>[row.order || row.number || index+1,row.songSlug || row.songId || '',row.part || 'main'].join(':'));
  const credits = (data.credits || []).map(credit=>credit.role.toLowerCase()+':'+(credit.entity || credit.name?.normalize('NFKC').toLowerCase() || ''));
  return [media,setlist,credits,(data.performers || []).map(p=>p.role+':'+p.entity)];
}

function parity(a,b) {
  return a.reduce((delta,group,index)=>{
    const left = new Set(group),right = new Set(b[index]);
    return delta + [...left].filter(value=>!right.has(value)).length + [...right].filter(value=>!left.has(value)).length;
  },0);
}

export function localeDriftMetrics(variants) {
  const units = manual.flatMap(locale=>{
    const entry = variants.get(locale);
    return entry && !entry.data.generated ? [{locale,data:entry.data,body:auditLocaleBody(entry.body,locale)}] : [];
  });
  const pairs = [];
  for (const [index,a] of units.entries()) for (const b of units.slice(index+1)) {
    const statusMismatch = (a.data.contentStatus || 'published') !== (b.data.contentStatus || 'published');
    const headingCountDelta = Math.abs(a.body.headings-b.body.headings);
    const longer = Math.max(a.body.length,b.body.length);
    const bodyLengthRatio = longer ? Number((Math.min(a.body.length,b.body.length)/longer).toFixed(3)) : 1;
    const metadataParityDelta = parity(metadata(a.data),metadata(b.data));
    const headingsFlag = headingCountDelta>=3 || (headingCountDelta>=2 && headingCountDelta>=Math.max(a.body.headings,b.body.headings)/2);
    const bodyFlag = longer>=80 && bodyLengthRatio<0.5;
    const score = 3*Number(statusMismatch) + Number(headingsFlag) + (bodyFlag ? (bodyLengthRatio<.25 ? 2 : 1) : 0)
      + (metadataParityDelta ? Math.min(3,metadataParityDelta) : 0);
    pairs.push({locales:[a.locale,b.locale],statusMismatch,headingCountDelta,bodyLengthRatio,metadataParityDelta,score,
      level:score>=4 ? 'high' : score>=2 ? 'medium' : score ? 'low' : null});
  }
  return pairs.sort((a,b)=>b.score-a.score);
}

export function buildLocaleDriftIndex(registry,locale) {
  const result = new Map();
  for (const [id,variants] of registry.entities) {
    const strongest = localeDriftMetrics(variants)[0];
    if (!strongest?.level) continue;
    const entry = registry.resolveEntity(id,locale);
    const base = strongest.locales.includes(entry?.sourceLocale) ? entry : registry.resolveEntity(id,strongest.locales[0]);
    const other = strongest.locales.find(lang=>lang!==base.sourceLocale);
    result.set(id,{...strongest,comparePath:base.url,compareLocale:other});
  }
  return result;
}
