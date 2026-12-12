export const egoBucketBytes = 12288;

const collectionFor = {
  person:'people','virtual-avatar':'people',unit:'units','software-voice':'isotopes','work-track':'songs',
  'work-release':'releases','live-event':'lives',project:'projects','lore-concept':'lore',
  organization:'organizations','editorial-article':'articles',
};
const priority = { 'member-of':9,'has-member':9,'related-project':8,'related-release':8,
  'based-on-voice':8,'persona-related':8,'character-designed-by':8,'credited-to':7,
  'performed-by':7,'headlined-by':7,'guest-performer':7,'performed-track':6,
  'includes-track':6,'belongToUniverse':8,'discusses':6 };
const cmp = (a,b) => a < b ? -1 : Number(a > b);
const rank = e => e.weight || priority[e.type] || 4;
const edgeTuple = (from,to,type,role) => role ? [from,to,type,role] : [from,to,type];
const bytes = value => new TextEncoder().encode(value).length;

export function sliceEgoGraph(center, nodes, neighbors) {
  const direct = (neighbors.get(center) || []).filter(edge => edge.target !== center && nodes.has(edge.target));
  direct.sort((a,b) => rank(b) - rank(a) || cmp(a.target,b.target) || cmp(a.type,b.type));
  const uniqueTargets = new Set();
  const first = direct.filter(edge => {
    if (uniqueTargets.has(edge.target)) return false;
    uniqueTargets.add(edge.target);
    return true;
  }).slice(0,7);
  const blocked = new Set([center,...direct.map(edge => edge.target)]);
  const candidates = new Map();
  for (const edge of first) {
    for (const next of neighbors.get(edge.target) || []) {
      if (blocked.has(next.target) || !nodes.has(next.target)) continue;
      if (!candidates.has(next.target)) candidates.set(next.target, []);
      candidates.get(next.target).push({ source:edge.target, target:next.target, type:next.type, role:next.role, score:Math.min(rank(edge),rank(next)) });
    }
  }
  const bridges = [...candidates].map(([id, connections]) => {
    const bySource = new Map();
    for (const e of connections) if (!bySource.has(e.source) || e.score > bySource.get(e.source).score) bySource.set(e.source,e);
    return [id,[...bySource.values()].sort((a,b)=>b.score-a.score || cmp(a.source,b.source))];
  }).filter(([,edges]) => edges.length > 1 || edges[0].score >= 7)
    .sort(([id,a],[jd,b]) => b.length-a.length || b[0].score-a[0].score || cmp(id,jd)).slice(0,3);
  return {
    nodes:[center,...first.map(e=>e.target),...bridges.map(([id])=>id)].map(id=>nodes.get(id)),
    edges:[...first.map(({target,type,role})=>edgeTuple(center,target,type,role)),...bridges.flatMap(([,edges])=>edges.slice(0,2).map(e=>edgeTuple(e.source,e.target,e.type,e.role)))],
  };
}

export function buildEgoBuckets(entries, neighbors, maxBytes = egoBucketBytes) {
  const nodes = new Map(entries.map(({data,url}) => [data.id, {
    id:data.id, title:Array.from(data.name || data.title || data.id).slice(0,96).join(''),
    collection: collectionFor[data.entityType], url,
  }]));
  const buckets = [];
  const paths = new Map();
  for (const collection of new Set([...nodes.values()].map(node=>node.collection))) {
    let shared = new Map();
    let slices = Object.create(null);
    let index = 0;
    const encode = (dictionary,records) => JSON.stringify({nodes:[...dictionary.values()],slices:records});
    const flush = () => {
      if (!Object.keys(slices).length) return;
      buckets.push({collection,bucket:String(index++),json:encode(shared,slices)});
      shared = new Map();
      slices = Object.create(null);
    };
    const ids = [...nodes.values()].filter(node=>node.collection===collection).map(node=>node.id).sort(cmp);
    for (const id of ids) {
      const graph = sliceEgoGraph(id,nodes,neighbors);
      if (!graph.edges.length) continue;
      function append() {
        const added = [];
        for (const node of graph.nodes) {
          if (shared.has(node.id)) continue;
          shared.set(node.id,[shared.size,node.id,node.title,node.collection,node.url]);
          added.push(node.id);
        }
        const indices = graph.nodes.map(node=>shared.get(node.id)[0]);
        const position = new Map(graph.nodes.map((node,index)=>[node.id,index]));
        slices[id] = [indices,graph.edges.map(([from,to,...edge])=>[position.get(from),position.get(to),...edge])];
        if (bytes(encode(shared,slices))<=maxBytes) return true;
        for (const key of added) shared.delete(key);
        delete slices[id];
        return false;
      }
      if (!append()) {
        flush();
        if (!append()) throw Error('Ego graph exceeds byte limit for ' + id);
      }
      paths.set(id, collection + '/' + index + '.json');
    }
    flush();
  }
  return {paths,buckets};
}

export function unpackEgoSlice(bucket,id) {
  if (!bucket?.slices || !Object.hasOwn(bucket.slices,id)) return;
  const [indexes,edges] = bucket.slices[id];
  const nodes = indexes.map(index=>{
    const [,id,title,collection,url] = bucket.nodes[index];
    return {id,title,collection,url};
  });
  return {nodes,edges:edges.map(([from,to,...edge])=>[nodes[from].id,nodes[to].id,...edge])};
}
