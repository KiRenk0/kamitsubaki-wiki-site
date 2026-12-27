import {setIconLabel} from '../lib/icons.mjs';
import {filterDatabaseRecords,sortDatabaseRecords,readDatabaseQuery,writeDatabaseQuery} from '../lib/databaseBrowse.mjs';
import {unpackDatabaseRecords} from '../lib/packedDatabaseRecords.mjs';
import {updateLocaleQueries} from '../lib/localeQuery.mjs';
import {DATABASE_PLACEHOLDER_IMAGE} from '../lib/databaseArtwork.mjs';

const PAGE_SIZE=24;

function textElement(tag,className,text) {
  const element=document.createElement(tag);
  element.className=className;
  setIconLabel(element,text);
  return element;
}

const readRecords=value=>Array.isArray(value)?value:value?.rows?unpackDatabaseRecords(value):[];

function bindArtworkFallback(item) {
  const image=item.querySelector('.database-record-image'),placeholder=item.querySelector('[data-database-placeholder-label]');
  image.addEventListener('error',()=>{
    if(item.dataset.recordVisual==='placeholder')return;
    item.dataset.recordVisual='placeholder';placeholder.hidden=false;
    image.removeAttribute('srcset');image.removeAttribute('sizes');image.dataset.gridSizes='';
    for(const [name,value] of Object.entries(DATABASE_PLACEHOLDER_IMAGE))image.setAttribute(name,String(value));
  },{once:true});
}

function renderRecord(record,view='grid',placeholderLabel='') {
  const item=textElement('li','database-record','');
  item.dataset.recordId=record.id;
  item.dataset.recordCollection=record.collection;
  item.dataset.recordVisual=record.imageProps?'image':'placeholder';
  const link=document.createElement('a');
  link.href=record.url;
  link.dataset.cardKind='entity';
  const placeholder=textElement('span','database-record-placeholder-label',placeholderLabel);
  placeholder.dataset.databasePlaceholderLabel='';
  placeholder.hidden=Boolean(record.imageProps);placeholder.setAttribute('aria-hidden','true');
  const imageProps=record.imageProps||DATABASE_PLACEHOLDER_IMAGE;
  const image=document.createElement('img');
  for(const [name,value] of Object.entries(imageProps))if(value!=null)image.setAttribute(name,String(value));
  image.dataset.gridSizes=imageProps.sizes||'';
  if(view==='list'&&image.srcset)image.sizes='(max-width:760px) 56px, 64px';
  image.className='database-record-image';
  image.alt='';image.loading='lazy';image.decoding='async';
  const media=textElement('div','database-record-media','');
  media.append(image);link.append(media);
  link.append(placeholder);
  const caption=textElement('div','database-record-caption','');
  const main=textElement('div','database-record-main','');
  const heading=textElement('div','database-record-heading','');
  heading.append(textElement('h3','',record.title));
  if(record.summary)heading.append(textElement('p','',record.summary));
  main.append(heading);
  const arrow=textElement('span','database-record-arrow','↗');
  arrow.setAttribute('aria-hidden','true');
  caption.append(main,textElement('span','database-record-type',record.typeLabel),textElement('span','database-record-artist',record.artistNames.join(' / ')||'—'),textElement('span','database-record-year',record.year||'—'),arrow);
  link.append(caption);
  item.append(link);
  bindArtworkFallback(item);
  return item;
}

// Folding the search text takes tens of milliseconds, so spread it over idle time before the first keystroke.
function warmSearch(records,index=0) {
  if(typeof requestIdleCallback!=='function')return;
  requestIdleCallback(deadline=>{
    while(index<records.length&&deadline.timeRemaining()>1)void records[index++].searchText;
    if(index<records.length)warmSearch(records,index);
  });
}

export function initDatabaseBrowse(scope=document) {
  scope.querySelectorAll('[data-database-catalog]').forEach(root=>{
    if(root.dataset.databaseReady)return;
    const form=root.querySelector('[data-database-form]');
    const data=root.querySelector('[data-database-record-data]');
    if(!form||!data)return;
    const parsed=JSON.parse(data.textContent);
    let records=readRecords(parsed.records);
    const {facets,copy,recordsUrl}=parsed;
    const totalCount=Number(parsed.total||records.length);
    let fullLoaded=!recordsUrl||records.length>=totalCount;
    let loadingFull=null;
    const ensureFullRecords=()=>{
      if(fullLoaded||!recordsUrl)return Promise.resolve(records);
      if(loadingFull)return loadingFull;
      loadingFull=fetch(recordsUrl,{headers:{Accept:'application/json'}})
        .then(res=>{if(!res.ok)throw new Error(`HTTP ${res.status}`);return res.json();})
        .then(payload=>{
          const full=readRecords(payload.records||payload);
          if(full.length){records=full;fullLoaded=true;warmSearch(full);}
          return records;
        })
        .catch(()=>records)
        .finally(()=>{loadingFull=null;});
      return loadingFull;
    };
    const list=root.querySelector('[data-database-records]');
    const count=root.querySelector('[data-database-count]');
    const more=root.querySelector('[data-database-more]');
    const retry=root.querySelector('[data-database-retry]');
    const empty=root.querySelector('[data-database-empty]');
    const clear=root.querySelector('[data-database-clear]');
    const tree=root.querySelector('[data-database-classification]');
    const collections=[...root.querySelectorAll('[data-database-collection]')];
    const views=[...root.querySelectorAll('[data-database-view]')];
    const controls=[...form.querySelectorAll('input[name],select[name]')];
    const typeControl=form.querySelector('select[name=type]');
    const filterToggle=root.querySelector('[data-database-filter-toggle]');
    const activeFiltersRoot=root.querySelector('[data-database-active-filters]');
    let state=readDatabaseQuery(location.search,facets);
    let limit=PAGE_SIZE;
    let matched=[];
    let serverRows=[...list.children];
    root.dataset.databaseReady='true';

    const normalizeType=()=>{
      // The first page alone cannot tell which types a collection holds.
      if(fullLoaded&&state.type&&state.collection&&!records.some(record=>record.collection===state.collection&&record.type===state.type))state.type='';
    };

    const syncControls=()=>{
      controls.forEach(control=>{
        control.value=state[control.name]||'';
        const chip=control.closest?.('.database-filter-chip');
        if(chip)chip.dataset.active=String(Boolean(control.value));
      });
      collections.forEach(link=>{
        if(link.dataset.databaseCollection===state.collection)link.setAttribute('aria-current','true');
        else link.removeAttribute('aria-current');
      });
      root.dataset.view=state.view;
      list.querySelectorAll('img[srcset]').forEach(image=>{image.sizes=state.view==='list'?'(max-width:760px) 56px, 64px':image.dataset.gridSizes;});
      const activeFilters=['type','artist','year','genre','project'].filter(key=>state[key]).length;
      const filterLabel=filterToggle?.querySelector('span');
      if(filterLabel)filterLabel.textContent=`${copy.filters}${activeFilters?` (${activeFilters})`:''}`;
      views.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.databaseView===state.view)));
      [...typeControl.options].forEach(option=>{
        option.disabled=Boolean(fullLoaded&&option.value&&state.collection&&!records.some(record=>record.collection===state.collection&&record.type===option.value));
      });
      updateLocaleQueries(root.ownerDocument,writeDatabaseQuery(state,location.search).toString());
    };
    const saveUrl=(mode='replace')=>{
      const url=new URL(location.href);
      url.search=writeDatabaseQuery(state,url.search).toString();
      if(url.href!==location.href)history[mode==='push'?'pushState':'replaceState'](null,'',url);
    };
    const renderActiveFilters=()=>{
      if(!activeFiltersRoot)return;
      const keys=['q','collection','type','artist','year','genre','project'].filter(key=>state[key]);
      const buttons=keys.map(key=>{
        let value=state[key];
        if(key==='artist'||key==='project')value=facets[key==='artist'?'artists':'projects'].find(item=>item.id===value)?.label||value;
        else if(key==='collection')value=copy.collections[value]||value;
        else if(key==='type'||key==='genre')value=[...form.querySelectorAll(`select[name="${key}"] option`)].find(option=>option.value===value)?.textContent||value;
        else if(key==='year'&&value==='unknown')value=copy.unknownYear;
        const label=`${copy[key==='q'?'search':key]}: ${value}`;
        const button=document.createElement('button');button.type='button';button.dataset.databaseRemoveFilter=key;
        const text=document.createElement('span');text.textContent=label;
        const icon=textElement('span','','×');icon.setAttribute('aria-hidden','true');
        button.append(text,icon);button.setAttribute('aria-label',copy.removeFilter.replace('{label}',label));
        return button;
      });
      activeFiltersRoot.replaceChildren(...buttons);activeFiltersRoot.hidden=!keys.length;
    };
    const updateCount=()=>{
      const visibleTotal=fullLoaded?matched.length:Math.max(matched.length,totalCount);
      count.textContent=`${copy.shown} ${Math.min(limit,matched.length).toLocaleString(root.dataset.locale)} / ${visibleTotal.toLocaleString(root.dataset.locale)} ${copy.records}`;
      more.hidden=fullLoaded?matched.length<=limit:limit>=totalCount;
      empty.hidden=matched.length>0;
      clear.hidden=!['q','type','artist','year','genre','project','collection'].some(key=>state[key]);
    };
    const hasActiveFilter=()=>['q','type','artist','year','genre','project','collection'].some(key=>state[key]);
    // Sorting needs every record too, so anything but the server order loads the full catalogue.
    const needsFullRecords=()=>hasActiveFilter()||Boolean(state.sort&&state.sort!=='catalog');
    const matchRecords=()=>sortDatabaseRecords(filterDatabaseRecords(records,state),state.sort,root.dataset.locale);
    const renderRows=()=>{
      const next=matched.slice(0,limit);
      const current=[...list.children];
      if(current.length!==next.length||next.some((record,index)=>record.id!==current[index].dataset.recordId)){
        list.replaceChildren(...next.map(record=>renderRecord(record,state.view,copy.imagePending)));
      }else if(serverRows.length){
        // The server already drew these rows; only one whose image may have failed before now is redrawn.
        serverRows.forEach((row,index)=>{
          const image=row.querySelector('.database-record-image');
          if(image.complete&&!image.naturalWidth)row.replaceWith(renderRecord(next[index],state.view,copy.imagePending));
          else bindArtworkFallback(row);
        });
      }
      serverRows=[];
    };
    const showResults=()=>{
      matched=matchRecords();
      list.removeAttribute('aria-busy');
      renderRows();syncControls();updateCount();renderActiveFilters();
      // Only a failed download leaves a query answered from the first page alone.
      const failed=!fullLoaded&&needsFullRecords();
      if(retry)retry.hidden=!failed;
      if(failed){count.textContent=copy.loadFailed;empty.hidden=true;more.hidden=true;}
    };
    const apply=(save=false,mode='replace')=>{
      if(save)saveUrl(mode);
      if(fullLoaded||!needsFullRecords()){showResults();return;}
      // Keep the current rows until the whole catalogue can answer; a failed load falls back to the first page.
      list.setAttribute('aria-busy','true');
      syncControls();renderActiveFilters();
      count.textContent=copy.loading;if(retry)retry.hidden=true;
      clear.hidden=!hasActiveFilter();
      void ensureFullRecords().then(()=>{
        const {type}=state;
        normalizeType();
        if(type!==state.type)saveUrl();
        showResults();
      });
    };
    const clearFilters=()=>{
      const {view,sort}=state;
      state=readDatabaseQuery('',facets);state.view=view;state.sort=sort;limit=PAGE_SIZE;apply(true,'push');
    };
    const restore=()=>{
      state=readDatabaseQuery(location.search,facets);limit=PAGE_SIZE;
      normalizeType();
      const section=new URLSearchParams(location.search).get('section');
      if(section&&[...tree.querySelectorAll('[data-root-choice],[data-choose]')].some(button=>(button.dataset.rootChoice||button.dataset.choose)===section)) {
        tree.open=true;
        if(!location.hash)requestAnimationFrame(()=>tree.scrollIntoView({block:'start'}));
      }
      apply();
    };
    collections.forEach(link=>link.addEventListener('click',event=>{
      if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      state.collection=link.dataset.databaseCollection;
      normalizeType();
      limit=PAGE_SIZE;apply(true,'push');
    }));
    views.forEach(button=>button.addEventListener('click',()=>{
      state.view=button.dataset.databaseView;syncControls();saveUrl('push');
    }));
    filterToggle?.addEventListener('click',()=>{
      const open=filterToggle.getAttribute('aria-expanded')!=='true';
      filterToggle.setAttribute('aria-expanded',String(open));root.dataset.filtersOpen=String(open);
    });
    const readControls=(mode)=>{
      controls.forEach(control=>{state[control.name]=control.value;});
      normalizeType();limit=PAGE_SIZE;apply(true,mode);
    };
    form.addEventListener('input',event=>{
      if(event.isComposing||event.target.tagName==='SELECT')return;
      readControls('replace');
    });
    form.addEventListener('change',event=>{if(event.target.tagName==='SELECT')readControls('push');});
    form.addEventListener('compositionend',()=>readControls('replace'));
    form.addEventListener('submit',event=>event.preventDefault());
    form.addEventListener('reset',event=>{event.preventDefault();clearFilters();});
    root.querySelector('[data-database-empty-clear]').addEventListener('click',clearFilters);
    activeFiltersRoot?.addEventListener('click',event=>{
      const button=event.target.closest('[data-database-remove-filter]');if(!button)return;
      state[button.dataset.databaseRemoveFilter]='';normalizeType();limit=PAGE_SIZE;apply(true,'push');
      (activeFiltersRoot.querySelector('button')||form.querySelector('input[name=q]')).focus({preventScroll:true});
    });
    retry?.addEventListener('click',()=>{form.querySelector('input[name=q]').focus({preventScroll:true});apply();});
    more.addEventListener('click',async()=>{
      if(!fullLoaded){
        await ensureFullRecords();
        matched=matchRecords();
      }
      const start=limit;limit+=PAGE_SIZE;
      const additions=matched.slice(start,limit).map(record=>renderRecord(record,state.view,copy.imagePending));
      list.append(...additions);updateCount();
      // The button follows the new rows: keep keyboard users at the first added record.
      additions[0]?.querySelector('a')?.focus({preventScroll:true});
    });
    window.addEventListener('popstate',restore);
    window.addEventListener('pageshow',event=>{if(event.persisted)restore();});
    restore();
  });
}

initDatabaseBrowse();
document.addEventListener('astro:page-load',()=>initDatabaseBrowse());
