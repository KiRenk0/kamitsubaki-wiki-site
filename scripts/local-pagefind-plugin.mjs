import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const PACKED_ROUTE_PATTERN =
  /^\/pagefind\/(zh|zh-tw|zh-hk|ja|en)\/(fragment|index)\/((?:zh|ja|en)_([a-f0-9]{7,64})\.pf_\2)$/u;
const PACK_DIRECTORIES = { fragment: 'pagefind-packs', index: 'pagefind-index-packs' };

function contentTypeFor(pathname) {
  if (pathname.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (pathname.endsWith('.json')) return 'application/json; charset=utf-8';
  if (pathname.endsWith('.wasm')) return 'application/wasm';
  return 'application/octet-stream';
}

async function resolvePackedAsset(pathname) {
  const match = PACKED_ROUTE_PATTERN.exec(pathname);
  if (!match) return null;
  const [, locale, kind, assetName, hash] = match;
  const packPath = resolve('dist', PACK_DIRECTORIES[kind], locale, `${hash.slice(0, 1)}.json`);
  const pack = JSON.parse(await readFile(packPath, 'utf8'));
  const encoded = pack?.[assetName];
  if (typeof encoded !== 'string') return null;
  return Buffer.from(encoded, 'base64');
}

function createMiddleware() {
  return async (request, response, next) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (!pathname.startsWith('/pagefind/')) return next();
    if (pathname.split('/').includes('..')) {
      response.statusCode = 400;
      response.end();
      return;
    }

    try {
      const data = await readFile(resolve('dist', '.' + pathname));
      response.setHeader('Content-Type', contentTypeFor(pathname));
      response.setHeader('Cache-Control', 'no-store');
      response.end(data);
      return;
    } catch {
      try {
        const unpacked = await resolvePackedAsset(pathname);
        if (unpacked) {
          response.setHeader('Content-Type', 'application/octet-stream');
          response.setHeader('Cache-Control', 'no-store');
          response.end(unpacked);
          return;
        }
      } catch {
        // Fall through to Astro dev/preview default handler.
      }
      return next();
    }
  };
}

export default function localPagefind() {
  return {
    name: 'wiki-local-pagefind',
    configureServer(server) {
      server.middlewares.use(createMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMiddleware());
    },
  };
}
