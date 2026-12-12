import DOMPurify from 'dompurify';
import { readBoundedJson, readBoundedText } from './boundedJson.mjs';
import { namespaceDocumentAnchors, parallelSectionPairs } from './documentAnchors.mjs';
import { initializeReaderInteractions } from './readerInteractions.mjs';
import { initializeMediaSwitchers } from '../scripts/mediaSwitcher.js';
import { enhanceReader, hasMeaningfulNodes, splitReaderSections } from './readerEnhancements.mjs';

const element = (tag,className) => {
  const node = document.createElement(tag);
  node.className = className;
  return node;
};

export function sanitizeParallelFragment(html,purifier = DOMPurify) {
  return purifier.sanitize(html,{
    RETURN_DOM_FRAGMENT:true,
    FORBID_TAGS:['iframe','object','embed','form','input','select','textarea','video','audio','style','script'],
    FORBID_ATTR:['data-entity-id','data-page-context-root'],
  });
}

export function mountParallelReader(root, startChecked = false) {
  const reader = root.closest('[data-reader]');
  const article = reader.querySelector('[data-parallel-source]');
  if (!article) return;
  const toggle = root.querySelector('[data-parallel-toggle]');
  const picker = root.querySelector('[data-parallel-locale]');
  const status = root.querySelector('[data-parallel-status]');
  const retry = root.querySelector('[data-parallel-retry]');
  const copy = JSON.parse(root.dataset.copy);
  const cache = new Map();
  let serial = 0;
  let original;
  let request;
  const cleanups = [];

  function restore() {
    for (const cleanup of cleanups.splice(0)) cleanup();
    if (original) article.replaceChildren(...original);
    original = undefined;
    reader.removeAttribute('data-parallel-active');
  }
  function align(translation,locale) {
    original = [...article.childNodes];
    const safe = sanitizeParallelFragment(translation);
    namespaceDocumentAnchors(safe,'parallel-'+locale+'-');
    const pairs = parallelSectionPairs(splitReaderSections(original),splitReaderSections([...safe.childNodes]));
    const grouped = element('div','parallel-rows');
    for (const [left,right] of pairs) {
      const row = element('section','parallel-row');
      const primary = element('div','parallel-cell');
      const translated = element('div','parallel-cell parallel-translated');
      primary.lang = root.dataset.primary;
      translated.lang = locale;
      if (hasMeaningfulNodes(left)) primary.append(...left.nodes);
      else primary.textContent = copy.empty;
      if (hasMeaningfulNodes(right)) translated.append(...right.nodes);
      else translated.textContent = copy.empty;
      row.append(primary,translated);
      grouped.append(row);
    }
    article.replaceChildren(grouped);
    reader.setAttribute('data-parallel-active','');
    for (const cell of grouped.querySelectorAll('.parallel-translated')) {
      enhanceReader(cell,locale);
      cleanups.push(initializeReaderInteractions(cell));
      initializeMediaSwitchers(cell);
    }
  }
  async function update() {
    const current = ++serial;
    request?.abort();
    restore();
    status.textContent = '';
    retry.hidden = true;
    picker.disabled = !toggle.checked;
    if (!toggle.checked) return;
    const locale = picker.value;
    status.textContent = copy.loading;
    try {
      if (!cache.has(locale)) {
        request = new AbortController();
        const endpoint = picker.selectedOptions[0].dataset.endpoint;
        const response = await fetch(endpoint,{signal:AbortSignal.any([request.signal,AbortSignal.timeout(12000)])});
        if (!response.ok) throw Error('Comparison unavailable');
        const payload = await readBoundedJson(response,1024*1024);
        const id = article.dataset.entityId;
        if (!Object.hasOwn(payload,id) || typeof payload[id]!=='string') throw Error('Invalid comparison');
        const compressed = Uint8Array.from(atob(payload[id]),character=>character.charCodeAt(0));
        const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
        cache.set(locale,await readBoundedText(stream,1024*1024));
      }
      if (current!==serial) return;
      align(cache.get(locale),locale);
      status.textContent = '';
      scrollPair();
    } catch {
      if (current===serial) { status.textContent = copy.error;retry.hidden = false; }
    }
  }
  function scrollPair() {
    if (!reader.hasAttribute('data-parallel-active') || !location.hash) return;
    try {
      const anchor = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      anchor?.closest('.parallel-row')?.scrollIntoView();
    } catch {}
  }
  function choose() {
    const url = new URL(location.href);
    if (toggle.checked) url.searchParams.set('compare',picker.value);
    else {
      url.searchParams.delete('compare');
      if (url.hash.startsWith('#parallel-')) url.hash = '';
    }
    history.replaceState(history.state,'',url);
    void update();
  }
  function restoreQuery() {
    const code = new URLSearchParams(location.search).get('compare');
    toggle.checked = [...picker.options].some(option=>option.value===code);
    if (toggle.checked) picker.value = code;
    void update();
  }
  toggle.addEventListener('change',choose);
  picker.addEventListener('change',choose);
  retry.addEventListener('click',update);
  window.addEventListener('popstate',restoreQuery);
  window.addEventListener('hashchange',scrollPair);
  if (startChecked) choose();
  else restoreQuery();
}
