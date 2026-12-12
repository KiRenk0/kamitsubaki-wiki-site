import test from 'node:test';
import assert from 'node:assert/strict';
import sample from '../src/data/cipher-archives/observation-test.json' with {type:'json'};
import { validateCipherArchive, caesarShift, decodeCipherText, mapMusicCipher } from '../src/lib/cipherVault.mjs';
import { buildEgoBuckets, unpackEgoSlice } from '../src/lib/egoGraph.mjs';

test('Cipher demonstration validates and transformations preserve case and UTF-8',()=>{
  assert.equal(validateCipherArchive(sample).stages.length,4);
  assert.throws(()=>validateCipherArchive({...sample,stages:[]}));
  assert.equal(caesarShift('Ab-Z!',-1),'Za-Y!');
  assert.equal(decodeCipherText('e6 a4 bf','hex'),'椿');
  assert.equal(decodeCipherText('5qS/','base64'),'椿');
  assert.throws(()=>decodeCipherText('ff','hex'));
  assert.equal(mapMusicCipher(120,'C').letter,'S');
});

test('Ego graph slices cap neighbors and response bytes while retaining a two-hop bridge',()=>{
  const ids = ['root','a','b','bridge',...Array.from({length:20},(_,i)=>'song-'+i)];
  const entries = ids.map(id=>({data:{id,title:id,entityType:'work-track'},url:'/zh/'+id+'/'}));
  const edge = (target,type='member-of')=>({target,type});
  const neighbors = new Map([
    ['root',[edge('a'),edge('b'),...ids.slice(4).map(id=>edge(id,'performed-track'))]],
    ['a',[edge('bridge')]],['b',[edge('bridge')]],
  ]);
  const {paths,buckets} = buildEgoBuckets(entries,neighbors,1800);
  assert.ok(buckets.every(bucket=>Buffer.byteLength(bucket.json)<=1800));
  const root = unpackEgoSlice(JSON.parse(buckets.find(bucket=>'songs/'+bucket.bucket+'.json'===paths.get('root')).json),'root');
  assert.equal(root.nodes.length,9);
  assert.equal(root.edges.filter(edge=>edge[1]==='bridge').length,2);
  assert.equal(root.edges.filter(edge=>edge[0]==='root').length,7);
});
