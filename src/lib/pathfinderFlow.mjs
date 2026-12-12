export const pathfinderPath = '/explore/pathfinder/';
export const pathfinderQuestions = {
  taste:['electronic','narrative','experimental','synthetic'],
  angle:['visual','live','world'],
  period:['classic','ensemble','recent'],
};

export function readPathfinderQuery(search) {
  const params = new URLSearchParams(search);
  return Object.fromEntries(Object.entries(pathfinderQuestions).flatMap(([key,options])=>
    options.includes(params.get(key)) ? [[key,params.get(key)]] : []));
}

export function writePathfinderQuery(search, choices) {
  const params = new URLSearchParams(search);
  for (const [key,options] of Object.entries(pathfinderQuestions)) {
    if (options.includes(choices[key])) params.set(key,choices[key]);
    else params.delete(key);
  }
  return params.toString();
}

const compareId = (a,b) => a.id < b.id ? -1 : Number(a.id > b.id);
const matchCount = (left, right) => (left || []).filter(item => right.has(item)).length;
const score = (row, choices) => (row.signals[choices.taste] || 0)*4
  + (row.signals[choices.angle] || 0)*3 + (row.signals[choices.period] || 0)*2;

export function selectPathfinderRoute(index, choices) {
  const sorted = index.songs.slice().sort((a,b)=>score(b,choices)-score(a,choices)||compareId(a,b));
  const songs = [];
  const artistCounts = new Map();
  while (songs.length<5 && sorted.length) {
    const penalty = row => Math.max(0,...(row.related || []).map(id=>artistCounts.get(id)||0))*3;
    sorted.sort((a,b)=>score(b,choices)-penalty(b)-score(a,choices)+penalty(a)||compareId(a,b));
    const song = sorted.shift();
    songs.push(song);
    for (const id of song.related || []) artistCounts.set(id,(artistCounts.get(id)||0)+1);
  }
  const connections = new Set(songs.flatMap(row=>[row.id,...(row.related || [])]));
  function best(rows, linked = connections) {
    const total = entry => score(entry,choices) + matchCount(entry.related,linked)*4;
    return rows.slice().sort((a,b)=>total(b)-total(a)||compareId(a,b))[0];
  }
  const live = best(index.lives);
  for (const id of [...(live?.related || []),live?.id].filter(Boolean)) connections.add(id);
  return { songs, live, reading:best(index.readings) };
}
