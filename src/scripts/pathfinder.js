import { readBoundedJson } from '../lib/boundedJson.mjs';
import { pathfinderQuestions, readPathfinderQuery, writePathfinderQuery, selectPathfinderRoute } from '../lib/pathfinderFlow.mjs';
import { readLibrary, writeLibrary, mergeLibraries, safeLibraryPath } from '../lib/personalLibrary.mjs';

for (const root of document.querySelectorAll('[data-pathfinder]')) {
  const keys = Object.keys(pathfinderQuestions);
  const c = JSON.parse(root.dataset.copy);
  const form = root.querySelector('form');
  const steps = [...form.querySelectorAll('[data-pathfinder-step]')];
  const next = form.querySelector('[data-pathfinder-next]');
  const prev = form.querySelector('[data-pathfinder-prev]');
  const result = root.querySelector('[data-pathfinder-result]');
  const status = root.querySelector('[data-pathfinder-status]');
  const query = () => readPathfinderQuery(location.search);
  let step = 0, choices = query(), index, route, generation = 0;
  function showStep(focus = false) {
    for (const [i,field] of steps.entries()) {
      field.hidden = step !== i;
      for (const input of field.querySelectorAll('input')) input.checked = choices[input.name]===input.value;
    }
    next.textContent = step===keys.length-1 ? next.dataset.generate : next.dataset.next;
    next.disabled = !choices[keys[step]];
    prev.hidden = step===0;
    if (focus) steps[step].querySelector('legend').focus();
  }
  function syncUrl() {
    const url = new URL(location.href);
    url.search = writePathfinderQuery(url.search,choices);
    if (url.href!==location.href) history.replaceState(history.state,'',url);
  }
  function makeLink(entry) {
    const link = document.createElement('a');
    link.textContent = entry.title;
    const href = safeLibraryPath(entry.url);
    if (href) link.href = href;
    return link;
  }
  async function generate(focus = true) {
    const current = ++generation;
    next.disabled = true;
    status.textContent = '';
    try {
      if (!index) {
        const response = await fetch(root.dataset.endpoint,{signal:AbortSignal.timeout(12000)});
        if (!response.ok) throw Error('Unavailable');
        index = await readBoundedJson(response,131072);
      }
      if (current!==generation) return;
      route = selectPathfinderRoute(index,choices);
      if (route.songs.length!==5 || !route.live || !route.reading) throw Error('Incomplete');
      result.querySelector('[data-pathfinder-songs]').replaceChildren(...route.songs.map(song=>{
        const item = document.createElement('li');
        item.append(makeLink(song));
        return item;
      }));
      result.querySelector('[data-pathfinder-live]').replaceChildren(makeLink(route.live));
      result.querySelector('[data-pathfinder-reading]').replaceChildren(makeLink(route.reading));
      form.hidden = true;
      result.hidden = false;
      if (focus) result.querySelector('h2').focus();
    } catch {
      if (current===generation) status.textContent = c.error;
    } finally {
      if (current===generation) next.disabled = false;
    }
  }
  form.addEventListener('change',event=>{
    choices[event.target.name] = event.target.value;
    status.textContent = '';
    syncUrl();
    next.disabled = false;
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if (!choices[keys[step]]) return;
    if (step===keys.length-1) void generate();
    else {step++;showStep(true);}
  });
  prev.addEventListener('click',()=>{
    generation++;
    status.textContent = '';
    step--;
    showStep(true);
  });
  root.querySelector('[data-pathfinder-reset]').addEventListener('click',()=>{
    generation++;
    choices = {};
    step = 0;
    status.textContent = '';
    form.hidden = false;
    result.hidden = true;
    syncUrl();
    showStep(true);
  });
  root.querySelector('[data-pathfinder-save]').addEventListener('click',()=>{
    if (!route) return;
    try {
      const items = [...route.songs,route.live,route.reading].map(item=>({path:item.url,title:item.title,savedAt:Date.now()}));
      const id = 'pathfinder-'+keys.map(key=>choices[key]).join('-')+'-'+location.pathname.split('/')[1];
      const imported = {version:1,items,lists:[{id,name:c.route,paths:items.map(item=>item.path)}]};
      writeLibrary(localStorage,mergeLibraries(readLibrary(localStorage),imported));
      status.textContent = c.saved;
    } catch {status.textContent = c.saveError;}
  });
  function restore() {
    generation++;
    choices = query();
    const firstMissing = keys.findIndex(key=>!choices[key]);
    step = firstMissing < 0 ? keys.length-1 : firstMissing;
    form.hidden = false;
    result.hidden = true;
    showStep();
    if (firstMissing<0) void generate(false);
  }
  window.addEventListener('popstate',restore);
  restore();
}
