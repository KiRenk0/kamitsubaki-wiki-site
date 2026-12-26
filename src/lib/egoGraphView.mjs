import { readBoundedJson } from './boundedJson.mjs';
import { egoBucketBytes, unpackEgoSlice } from './egoGraph.mjs';

const ns = 'http://www.w3.org/2000/svg';
const colors = { people:'#e8849c',units:'#caaaff',isotopes:'#78d5c0',songs:'#63baf5',
  releases:'#efb865',lives:'#f58d6b',projects:'#82d37d',lore:'#c1a4ef',articles:'#c1c9df',organizations:'#a6cacf' };
function svgElement(name, attrs = {}) {
  const node = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key,String(value));
  return node;
}

function render(root, graph) {
  const labels = JSON.parse(root.dataset.labels);
  const list = root.querySelector('[data-ego-list]');
  const svg = svgElement('svg',{viewBox:'0 0 280 232','aria-hidden':'true',focusable:'false'});
  const nodes = graph.nodes;
  const positions = new Map(nodes.map(({id},index) => {
    if (!index) return [id,[140,108]];
    const angle = (index - 1) * 2 * Math.PI / (nodes.length - 1) - Math.PI / 2;
    return [id,[140 + 96*Math.cos(angle),108 + 81*Math.sin(angle)]];
  }));
  const edgeLabel = (type,role) => labels[role] || labels[type] || type;
  const edgeNodes = graph.edges.map(([from,to,type,role]) => {
    const [x1,y1] = positions.get(from);
    const [x2,y2] = positions.get(to);
    const line = svgElement('line',{x1,y1,x2,y2,class:'ego-edge'});
    const title = svgElement('title');
    title.textContent = edgeLabel(type,role);
    line.append(title);
    svg.append(line);
    return {from,to,line};
  });
  const circles = new Map();
  const links = new Map();
  const descriptions = new Map();
  const hint = root.querySelector('[data-ego-focus]');
  let touchedId;
  function focus(id) {
    hint.textContent = descriptions.get(id) || '';
    hint.hidden = !hint.textContent;
    for (const [key,circle] of circles) circle.toggleAttribute('data-active',key===id);
    for (const [key,link] of links) link.toggleAttribute('data-active',key===id);
    for (const {from,to,line} of edgeNodes) line.toggleAttribute('data-active',from===id || to===id);
  }
  for (const [index,node] of nodes.entries()) {
    const [cx,cy] = positions.get(node.id);
    const circle = svgElement('circle',{cx,cy,r:index ? 9 : 14,fill:colors[node.collection] || '#aaa',stroke:'var(--ui-color-canvas)','stroke-width':1.5});
    circles.set(node.id,circle);
    const title = svgElement('title');
    title.textContent = node.title;
    circle.append(title);
    const text = svgElement('text',{x:Math.max(46,Math.min(234,cx)),y:cy+(index?20:26),
      'text-anchor':'middle','font-size':9.5,fill:'currentColor','pointer-events':'none'});
    const chars = Array.from(node.title);
    text.textContent = chars.length>9 ? chars.slice(0,9).join('')+'…' : node.title;
    const relations = [...new Set(graph.edges.filter(([from,to]) => from===node.id || to===node.id)
      .map(([, ,type,role]) => edgeLabel(type,role)))];
    descriptions.set(node.id,[node.title,...relations].join(' · '));
    if (index && /^\/(?!\/)/.test(node.url)) {
      const link = svgElement('a',{href:node.url,tabindex:-1});
      link.append(circle,text);
      link.addEventListener('click',event=>{
        if (event.pointerType!=='touch' || touchedId===node.id) return;
        event.preventDefault();
        touchedId = node.id;
        focus(node.id);
      });
      svg.append(link);
      const item = document.createElement('li');
      const anchor = document.createElement('a');
      anchor.href = node.url;
      anchor.textContent = node.title;
      links.set(node.id,anchor);
      item.append(anchor, document.createTextNode(relations.length ? ' · ' + relations.join(' · ') : ''));
      list.append(item);
      for (const target of [anchor,link]) {
        target.addEventListener('pointerenter',()=>focus(node.id));
        target.addEventListener('pointerleave',event=>{if (event.pointerType!=='touch') focus('');});
        target.addEventListener('focus',()=>focus(node.id));
        target.addEventListener('blur',()=>focus(''));
      }
    } else {
      svg.append(circle,text);
      circle.addEventListener('pointerenter',()=>focus(node.id));
      circle.addEventListener('pointerleave',event=>{if (event.pointerType!=='touch') focus('');});
    }
  }
  root.querySelector('[data-ego-svg]').replaceChildren(svg);
}

export function mountEgoGraph(root) {
  let loaded = false;
  let pending = false;
  const status = root.querySelector('[data-ego-status]');
  const retry = root.querySelector('[data-ego-retry]');
  async function load() {
    if (!root.open || loaded || pending) return;
    pending = true;
    retry.hidden = true;
    status.textContent = status.dataset.loading;
    try {
      const response = await fetch(root.dataset.endpoint,{signal:AbortSignal.timeout(12000)});
      if (!response.ok) throw Error('Ego graph unavailable');
      const bucket = await readBoundedJson(response,egoBucketBytes);
      const graph = unpackEgoSlice(bucket,root.dataset.id);
      if (!graph) throw Error('Missing ego graph');
      render(root,graph);
      loaded = true;
      status.textContent = '';
    } catch {
      root.querySelector('[data-ego-list]').replaceChildren();
      status.textContent = status.dataset.error;
      retry.hidden = false;
    } finally {
      pending = false;
    }
  }
  root.addEventListener('toggle',load);
  retry.addEventListener('click',load);
}
