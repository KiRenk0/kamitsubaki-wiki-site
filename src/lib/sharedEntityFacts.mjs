/** Fact identity is independent of narrative language. Chinese is the authored master
 * where it exists; otherwise use Japanese, English, then the first authored version.
 * Raw translations stay available for drift review and source editing.
 */
export const sharedFactFields=['roles','lifecycle','affiliations','relations','sources','releaseDate','duration','performers','credits','genres','tags','media','lyricsSources','releaseType','primaryArtist','label','catalogNumber','tracks','editions','status','subProjects','orgType','parentOrg','eventType','dateRange','venue','headliners','guestPerformers','organizer','setlist','setlistStatus','loreCategory','belongToUniverse','relatedEntities','voiceEngines','genome','versions','visualHistory','evidence','liveInfo','license','sourceHistory'];
export function canonicalEntityEntry(translations) {
 return translations.get('zh') || translations.get('ja') || translations.get('en') || translations.values().next().value;
}
export function sharedEntityFacts(translations) {
 const canonical=canonicalEntityEntry(translations),facts={};
 for(const key of sharedFactFields)if(canonical.data[key]!==undefined)facts[key]=canonical.data[key];
 return {facts,locale:canonical.data.locale,filePath:canonical.filePath};
}

export function licenseIdentity(license) {
 if(!license)return null;
 const {code,sourceTitle,sourceUrl}=license;
 return {code,sourceTitle,sourceUrl};
}

const songOf=row=>row.songSlug||row.songId||'';
function localizedSetlist(facts,narrative) {
 if(!Array.isArray(facts)||!Array.isArray(narrative)||facts.length!==narrative.length
  ||facts.some((row,index)=>songOf(row)!==songOf(narrative[index])))return facts;
 return facts.map((row,index)=>{
  const {title=row.title,note=row.note}=narrative[index];
  return {...row,...(title===undefined?{}:{title}),...(note===undefined?{}:{note})};
 });
}
function localizedVenue(facts,narrative) {
 if(!facts||!narrative)return facts;
 const wording=Object.fromEntries(['name','city','country'].flatMap(key=>narrative[key]?[[key,narrative[key]]]:[]));
 return {...facts,...wording};
}

export function resolveSharedEntityData(translations,narrative) {
 const {facts}=sharedEntityFacts(translations),data={...narrative};
 const license=narrative.license;
 if(facts.license&&license&&facts.license.code===license.code&&facts.license.sourceTitle===license.sourceTitle&&facts.license.sourceUrl===license.sourceUrl){
  facts.license={...facts.license,...license};
 }
 if(facts.setlist)facts.setlist=localizedSetlist(facts.setlist,narrative.setlist);
 if(facts.venue)facts.venue=localizedVenue(facts.venue,narrative.venue);
 for(const key of sharedFactFields)delete data[key];
 return {...data,...facts};
}
