const root = document.querySelector('[data-reader]');
const { locale, db:dbName, store, limit, bucketLimit } = root.dataset;
const copy = JSON.parse(root.dataset.copy);
const sources = JSON.parse(root.dataset.sources || '{}');
const $ = name => root.querySelector('[data-'+name+']');
const status = $('reader-status');
const dialog = $('pack');
const feedback = $('pack-status');
const list = $('packs');
const reading = $('reading');
const translations = $('translation');
const back = $('reader-back') || root.querySelector('header a');
const libraryHref = back.getAttribute('href');
const requestedId = new URLSearchParams(location.search).get('live');
let selected;
let busy = false;

function element(tag,text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}
function linkOrText(title,url) {
  const node = element('span',title);
  if (typeof url !== 'string' || !/^(?:https?:\/\/|\/(?!\/))[^\\\s]+$/i.test(url)) return node;
  const link = element('a',title);
  link.href = url;
  return link;
}

function transact(mode, action) {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open(dbName);
    request.onerror = ()=>reject(request.error);
    request.onblocked = ()=>reject(Error('Database blocked'));
    request.onupgradeneeded = ()=>request.transaction.abort();
    request.onsuccess = ()=>{
      const db = request.result;
      if (!db.objectStoreNames.contains(store)) {
        db.close();
        resolve(undefined);
        return;
      }
      const tx = db.transaction(store,mode);
      const operation = action(tx.objectStore(store));
      tx.oncomplete = ()=>{ db.close();resolve(operation.result); };
      tx.onabort = tx.onerror = ()=>{ db.close();reject(tx.error); };
    };
  });
}

function addList(parent,title,entries,render) {
  if (!entries?.length) return;
  parent.append(element('h3',title));
  const ul = element('ul');
  for (const entry of entries) {
    const li = element('li');
    render(li,entry);
    ul.append(li);
  }
  parent.append(ul);
}

function render(record) {
  const {pack} = record;
  $('pack-title').textContent = pack.title;
  $('pack-meta').textContent = copy.cached + ' · ' + new Date(record.cachedAt).toLocaleString(locale)
    + '   /   ' + copy.size + ' · ' + (record.size/1024).toLocaleString(locale,{maximumFractionDigits:1}) + ' KiB';
  const content = $('pack-content');
  content.replaceChildren();
  if (pack.time?.label) content.append(element('p',[pack.time.label,pack.time.zone].filter(Boolean).join(' · ')));
  if (pack.venue) content.append(element('p',copy.venue + ' · '+[pack.venue.name,pack.venue.city,pack.venue.country].filter(Boolean).join(' · ')));
  addList(content,copy.lineup,pack.artists,(li,person)=>{
    li.append(linkOrText(person.title,person.url));
    if (/^#[\da-f]{6}$/i.test(person.color || '')) {
      const chip = element('span');
      chip.className = 'penlight-chip';
      chip.style.backgroundColor = person.color;
      chip.setAttribute('aria-hidden','true');
      li.append(' · ',chip,element('span',copy.penlight+' '+person.color));
    }
    if (person.note) li.append(' · '+person.note);
  });
  addList(content,copy.official,pack.links,(li,item)=>li.append(linkOrText(item.title,item.url)));
  addList(content,copy.activities,pack.activities,(li,item)=>{
    li.append(linkOrText(item.title,item.url));
    if (item.summary) li.append(element('p',item.summary));
  });
  content.append(element('h3',pack.representative ? copy.representative : copy.lyrics));
  if (!pack.lyrics.length) content.append(element('p',copy.noLyrics));
  for (const song of pack.lyrics) {
    const details = element('details');
    details.append(element('summary',song.title));
    if (!song.lines.length) details.append(element('p',copy.noLyrics));
    for (const row of song.lines) {
      const {units,translation} = Array.isArray(row) ? {units:row} : row;
      const line = element('div');
      line.className = 'lyric';
      for (const unit of units) {
        if (!unit.kana && !unit.romaji) line.append(unit.text);
        else {
          const ruby = element('ruby');
          ruby.append(unit.text);
          for (const mode of ['kana','romaji']) if (unit[mode]) {
            const rt = element('rt',unit[mode]);
            rt.dataset.mode = mode;
            ruby.append(rt);
          }
          line.append(ruby);
        }
      }
      details.append(line);
      if (translation) {
        const translated = element('p',translation);
        translated.className = 'lyric-trans';
        details.append(translated);
      }
    }
    if (song.url) details.append(linkOrText(song.title,song.url));
    content.append(details);
  }
  applyReading();
  applyTranslations();
}

function applyReading() {
  for (const rt of dialog.querySelectorAll('rt')) rt.hidden = rt.dataset.mode !== reading.value;
}
function applyTranslations() {
  for (const line of dialog.querySelectorAll('.lyric-trans')) line.hidden = translations?.checked===false;
}

function open(record) {
  selected = record;
  feedback.textContent = '';
  render(record);
  if (!dialog.open) dialog.showModal();
}

async function load(id) {
  list.replaceChildren();
  let records;
  try {
    records = await transact('readonly', table=>table.getAll());
  } catch (error) {
    if (error?.name !== 'AbortError') { status.textContent = copy.error;return; }
  }
  const packs = (records || []).filter(record=>record.locale===locale)
    .sort((a,b)=>b.cachedAt-a.cachedAt);
  status.textContent = packs.length ? '' : copy.empty;
  for (const record of packs) {
    const item = element('li');
    const button = element('button',record.pack.title);
    button.type = 'button';
    button.dataset.uiCustom = '';
    button.addEventListener('click',()=>open(record));
    item.append(button);
    list.append(item);
  }
  const match = packs.find(record=>record.pack.id===id);
  const linked = packs.find(record=>record.pack.id===requestedId)?.pack.url;
  back.setAttribute('href',typeof linked==='string' && /^\/(?!\/)[^\\\s]+$/.test(linked) ? linked : libraryHref);
  if (match) open(match);
}
reading.addEventListener('change',applyReading);
translations?.addEventListener('change',applyTranslations);

async function edit(action) {
  if (!selected || busy) return;
  busy = true;
  $('pack-update').disabled = $('pack-clear').disabled = true;
  try { await action(selected); }
  catch { feedback.textContent = copy.error; }
  finally {
    busy = false;
    $('pack-update').disabled = $('pack-clear').disabled = false;
  }
}

$('pack-clear').addEventListener('click',()=>void edit(async record=>{
  await transact('readwrite', table=>table.delete(record.key));
  if (selected?.key===record.key) { dialog.close();selected = undefined; }
  await load();
}));

$('pack-update').addEventListener('click',()=>void edit(async record=>{
  feedback.textContent = copy.updating;
  const id = record.pack.id;
  const source = Object.hasOwn(sources,id) && sources[id];
  if (!source) throw Error('Missing companion bucket');
  const response = await fetch(source,{cache:'reload',signal:AbortSignal.timeout(15000)});
  if (!response.ok || !/^application\/json/i.test(response.headers.get('content-type') || '')) throw Error('No pack');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let size = 0, data = '';
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > Number(bucketLimit)) { await reader.cancel();throw Error('Pack too large'); }
    data += decoder.decode(value,{stream:true});
  }
  const payload = JSON.parse(data+decoder.decode());
  const pack = payload.version===1 && payload.locale===locale && payload.packs && Object.hasOwn(payload.packs,id)
    ? payload.packs[id] : null;
  if (pack?.locale!==locale || pack.version!==1 || pack.id!==record.pack.id || !Array.isArray(pack.lyrics)
      || !Array.isArray(pack.artists) || typeof pack.title!=='string') throw Error('Wrong pack');
  pack.activities = [...new Map([...(record.pack.activities || []),...(pack.activities || [])].map(item=>[item.url,item])).values()];
  size = new TextEncoder().encode(JSON.stringify(pack)).length;
  if (size > Number(limit)) throw Error('Pack too large');
  const next = {...record,source,pack,size,cachedAt:Date.now()};
  await transact('readwrite',table=>table.put(next));
  await load();
  if (selected?.key===record.key && dialog.open) { open(next);feedback.textContent = copy.saved; }
}));

void load(requestedId);
