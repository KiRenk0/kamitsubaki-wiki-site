import { readBoundedJson } from '../lib/boundedJson.mjs';
import { stageMicroPatchDraft } from '../lib/editorDraftStorage.mjs';

for (const root of document.querySelectorAll('[data-micro-patch]')) {
  const $ = name => root.querySelector('[data-micro-'+name+']');
  const copy = JSON.parse(root.dataset.copy);
  const form = $('fields');
  const status = $('status');
  const result = $('result');
  const fallback = $('text');
  let source, apply, patched, pending = false;

  async function load() {
    if (!root.open || source || pending) return;
    pending = true;
    $('retry').hidden = true;
    status.textContent = copy.loading;
    try {
      const [response,logic] = await Promise.all([
        fetch(root.dataset.endpoint,{signal:AbortSignal.timeout(15000)}),
        import('../lib/microPatch.mjs'),
      ]);
      if (!response.ok) throw Error('Source unavailable');
      const {files} = await readBoundedJson(response,4*1024*1024);
      if (!Object.hasOwn(files,root.dataset.target) || typeof files[root.dataset.target]!=='string') throw Error('Entry unavailable');
      source = files[root.dataset.target];
      apply = logic.microPatchSource;
      form.hidden = false;
      status.textContent = '';
    } catch {
      status.textContent = copy.error;
      $('retry').hidden = false;
    } finally {
      pending = false;
    }
  }
  function update() {
    patched = undefined;
    fallback.hidden = true;
    result.hidden = true;
    for (const field of form.elements) field.removeAttribute('aria-invalid');
    status.textContent = '';
    if (!source) return;
    try {
      const next = apply(source,Object.fromEntries(new FormData(form)));
      result.hidden = !next.diff.length;
      if (result.hidden) return;
      patched = next.source;
      $('diff').textContent = next.diff.map(line=>(line.type==='added'?'+ ':'− ')+line.line+' '+line.text).join('\n');
    } catch (error) {
      form.elements.namedItem(error.message)?.setAttribute('aria-invalid','true');
      status.textContent = copy.invalid;
    }
  }
  root.addEventListener('toggle',load);
  void load();
  $('retry').addEventListener('click',load);
  form.addEventListener('submit',event=>event.preventDefault());
  form.addEventListener('input',update);
  $('copy').addEventListener('click',async()=>{
    if (!patched) return;
    try {await navigator.clipboard.writeText(patched);status.textContent = copy.copied;}
    catch {fallback.value = patched;fallback.hidden = false;fallback.select();status.textContent = copy.manual;}
  });
  $('editor').addEventListener('click',()=>{
    if (!patched) return;
    try {
      const id = stageMicroPatchDraft(sessionStorage,{path:root.dataset.target,source:patched,baseSource:source});
      const query = new URLSearchParams({target:root.dataset.target,microPatch:id});
      location.assign('/'+root.dataset.locale+'/contribute/edit/?'+query);
    } catch {status.textContent = copy.storage;}
  });
}
