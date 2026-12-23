import test from 'node:test';
import assert from 'node:assert/strict';
import {createEntityRegistry,getEntityRegistry} from '../src/lib/entityRegistry.mjs';
import {buildArchiveSnapshot} from '../src/lib/archiveSnapshot.mjs';
import {resolveSharedEntityData,sharedEntityFacts} from '../src/lib/sharedEntityFacts.mjs';
test('localized narratives cannot replace shared facts, and unknown canonical values remain unknown',()=>{
 const translations=new Map([['zh',{data:{id:'song',locale:'zh',entityType:'work-track',title:'歌',releaseDate:'2024',credits:[]}}],['en',{data:{id:'song',locale:'en',entityType:'work-track',title:'Song',releaseDate:'2025',credits:[{name:'Unverified',role:'composer'}],duration:'99:99'}}]]);
 const resolved=resolveSharedEntityData(translations,translations.get('en').data);
 assert.equal(resolved.title,'Song');assert.equal(resolved.locale,'en');assert.equal(resolved.releaseDate,'2024');
 assert.deepEqual(resolved.credits,[]);assert.equal(resolved.duration,undefined);
 assert.equal(translations.get('en').data.releaseDate,'2025');
 assert.equal(sharedEntityFacts(translations).locale,'zh');
});
test('the real entity registry uses shared facts in all supported routes',()=>{
 const entries=['zh','en'].map(locale=>({filePath:'src/content/songs/song/'+locale+'.md',body:'',data:{schemaVersion:2,id:'song',entityType:'work-track',locale,title:locale==='zh'?'歌':'Song',romanizedTitle:'Song',releaseDate:locale==='zh'?'2024':'2025',performers:[],credits:[]}}));
 const registry=createEntityRegistry(entries);
 assert.equal(registry.resolveEntity('song','en').data.releaseDate,'2024');
 assert.equal(registry.resolveEntity('song','en').data.title,'Song');
 assert.equal(registry.resolveEntity('song','en').factsLocale,'zh');
 assert.equal(registry.resolveEntity('song','zh-hk').data.releaseDate,'2024');
});

test('license notices keep localized wording and flag a different source identity',async()=>{
 const source={code:'CC-BY-NC-SA-4.0',sourceTitle:'Original',sourceUrl:'https://example.com/original'};
 const registry=createEntityRegistry([
  {locale:'zh',license:{...source,attribution:'贡献者',modifications:'改编'}},
  {locale:'en',license:{...source,attribution:'Contributors',modifications:'Translated'}},
  {locale:'ja',license:{...source,sourceUrl:'https://example.com/other',attribution:'寄稿者'}},
 ].map(({locale,license})=>({
  filePath:'src/content/songs/song/'+locale+'.md',body:'',
  data:{schemaVersion:2,id:'song',entityType:'work-track',locale,title:'Song',romanizedTitle:'Song',performers:[],credits:[],license},
 })));
 assert.equal(registry.resolveEntity('song','en').data.license.modifications,'Translated');
 assert.equal(registry.resolveEntity('song','ja').data.license.sourceUrl,source.sourceUrl);
 const {entities}=await getEntityRegistry();
 const snapshot=await buildArchiveSnapshot({entities:new Map([...entities,...registry.entities])},{events:[]});
 assert.deepEqual(snapshot.issues.filter(issue=>issue.id==='song').map(issue=>[issue.kind,issue.field,issue.locale]),[['fact-drift','license','ja']]);
});
