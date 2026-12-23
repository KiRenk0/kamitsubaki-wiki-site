export { auditLocaleBody, localeDriftMetrics } from '../../src/lib/localeDrift.mjs';
import {hash,parseDocument} from './io.mjs';

export function migratedBody(text) {
  const body = parseDocument(text).body.replaceAll('\r\n','\n');
  const marker = body.indexOf('\n\n<!-- V3 RESEARCH SUPPLEMENT');
  return marker < 0 ? body : body.slice(0, marker);
}

function validSource(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function auditReviewedBodies({files=[],readText}) {
  const errors = [];
  const seen = new Set();
  const digest = /^[a-f0-9]{64}$/;
  let registered = 0;
  for (const row of files) {
    const path = row?.path;
    const date = Date.parse(row?.reviewedAt);
    const valid = typeof path === 'string' && /^src\/content\/(?:[\w-]+\/)+(?:en|ja|zh)\.md$/.test(path) &&
      digest.test(row.originalHash) && digest.test(row.revisedHash) && row.originalHash !== row.revisedHash &&
      typeof row.reason === 'string' && row.reason.trim().length > 0 &&
      Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === row.reviewedAt &&
      Array.isArray(row.sourceUrls) && row.sourceUrls.length > 0 && row.sourceUrls.every(validSource);
    if (!valid || seen.has(path)) {
      errors.push(`Invalid reviewed body amendment ${path || '(missing path)'}`);
      continue;
    }
    seen.add(path);
    try {
      const actual = hash(migratedBody(await readText(path)));
      if (actual === row.revisedHash) registered++;
      else errors.push(`Reviewed body changed ${path}`);
    } catch (error) {
      errors.push(`Reviewed body unavailable ${path}: ${error.message}`);
    }
  }
  return {registered,errors};
}

export async function auditMigratedBodies({files, moves, amendments, readText}) {
  const baseline = new Map(files.map(({path,bodyHash}) => [path,bodyHash]));
  const relocated = new Map(moves.map(({from,to}) => [from,to]));
  const revisions = new Map();
  const errors = [];
  const digest = /^[a-f0-9]{64}$/;
  for (const row of amendments) {
    const date = Date.parse(row?.reviewedAt);
    const valid = baseline.has(row?.path) && row.originalHash === baseline.get(row.path) &&
      digest.test(row.revisedHash) && row.revisedHash !== row.originalHash &&
      typeof row.reason === 'string' && row.reason.trim().length > 0 &&
      Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === row.reviewedAt &&
      Array.isArray(row.sourceUrls) && row.sourceUrls.length > 0 && row.sourceUrls.every(validSource);
    if (!valid) errors.push(`Invalid body amendment ${row?.path || '(missing path)'}`);
    else if (revisions.has(row.path)) errors.push(`Duplicate body amendment ${row.path}`);
    else revisions.set(row.path, row.revisedHash);
  }

  let preserved = 0;
  let amended = 0;
  for (const {path,bodyHash} of files) {
    let current = path;
    const visited = new Set();
    while (relocated.has(current) && !visited.has(current)) {
      visited.add(current);
      current = relocated.get(current);
    }
    try {
      const actual = hash(migratedBody(await readText(current)));
      const replacement = revisions.get(path);
      if (replacement && actual === replacement) amended++;
      else if (!replacement && actual === bodyHash) preserved++;
      else errors.push(`${replacement ? 'Amended' : 'Original'} body changed ${path}`);
    } catch (error) {
      errors.push(`Migration body unavailable ${current}: ${error.message}`);
    }
  }
  return {preserved,amended,errors};
}

const hashPattern=/^[a-f0-9]{64}$/;

function hasReviewMetadata(row){
 return typeof row?.reason==='string'&&row.reason.trim().length>0
  &&/^\d{4}-\d{2}-\d{2}$/.test(row.reviewedAt||'')&&Number.isFinite(Date.parse(row.reviewedAt))&&new Date(row.reviewedAt).toISOString().slice(0,10)===row.reviewedAt
  &&Array.isArray(row.sourceUrls)&&row.sourceUrls.length>0&&row.sourceUrls.every(validSource);
}

export async function auditSourceFiles({files=[],readText}){
 const errors=[],seen=new Set();
 let registered=0;
 for(const row of files){
  const path=row?.path;
  if(typeof path!=='string'||!/^(?:src\/content\/.+\.md|src\/data\/(?:chronicle\/\d{4}\.yml|physical-items\.json))$/u.test(path)
   ||path.includes('\\')||path.split('/').some(part=>part==='..'||part==='.')
   ||seen.has(path)||!(row.originalHash===null||hashPattern.test(row.originalHash))
   ||!hashPattern.test(row.revisedHash)||row.originalHash===row.revisedHash||!hasReviewMetadata(row)){
   errors.push('Invalid source file amendment '+(path||'(missing path)'));
   continue;
  }
  seen.add(path);
  try{
   if(hash((await readText(path)).replaceAll('\r\n','\n'))===row.revisedHash)registered++;
   else errors.push('Audited source file changed '+path);
  }catch(error){errors.push('Audited source file unavailable '+path+': '+error.message);}
 }
 return {registered,errors};
}
