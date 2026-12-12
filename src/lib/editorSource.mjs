export const editorCollections = ['songs', 'projects', 'logs', 'people', 'units', 'isotopes', 'releases', 'lives', 'organizations', 'lore'];
export const editorLocales = ['zh', 'ja', 'en'];

export function entityEditTarget(filePath) {
  const path = filePath.replaceAll('\\', '/');
  const start = path.search(/(?:^|\/)src\/content\//);
  if (start < 0) return '';
  const target = path.slice(start).replace(/^\//, '').replace(/\/(zh-tw|zh-hk)\.md$/, '/zh.md');
  return sourceRequest(target) ? target : '';
}

export function sourceBucket(path) {
  let hash = 0;
  for (const ch of path.normalize('NFC')) hash = (Math.imul(hash, 31) + ch.codePointAt(0)) >>> 0;
  return String(hash % 8);
}
/** Smaller on-demand source shards for the quick contribution drawer. */
export function sourceSliceBucket(path) {
  let hash = 2166136261;
  for (const ch of path.normalize('NFC')) hash = Math.imul(hash ^ ch.codePointAt(0),16777619);
  return 'slice-' + ((hash >>> 0) % 64);
}
export function microSourceRequest(path) {
  const endpoint = sourceRequest(path);
  return endpoint && path.startsWith('src/content/songs/')
    ? endpoint.replace(/\/\d\.json$/,'/'+sourceSliceBucket(path)+'.json')
    : endpoint;
}

export function sourceRequest(path) {
  const match = path.match(/^src\/content\/(artists|songs|albums|projects|logs|people|units|isotopes|releases|lives|organizations|lore)\/(.+)\/(zh|ja|en)\.md$/);
  if (!match || path.split('/').some(p => p === '..' || p === '.') || /[\\\u0000]/.test(path)) return null;
  return `/${match[3]}/editor-source/${match[1]}/${sourceBucket(path)}.json`;
}
