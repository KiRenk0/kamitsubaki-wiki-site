import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

// Exercise the installed pnpm patch through Astro's real content store.
const { MutableDataStore } = await import(new URL(
  './dist/content/mutable-data-store.js', import.meta.resolve('astro/package.json'),
));

async function fixture(t) {
  const root = await fs.mkdtemp(join(tmpdir(), 'wiki-astro-cache-'));
  t.after(async () => {
    assert(resolve(root).startsWith(resolve(join(tmpdir(), 'wiki-astro-cache-'))));
    await fs.rm(root, { recursive: true, force: true });
  });
  const file = pathToFileURL(join(root, 'data-store.json'));
  const store = await MutableDataStore.fromFile(file);
  store.set('probe', 'message', 'original');
  await store.waitUntilSaveComplete();
  return { file, store, original: await fs.readFile(file, 'utf8') };
}

test('content cache saves after a real Windows reader releases its rename lock', {
  skip: process.platform !== 'win32', timeout: 15000,
}, async t => {
  const { file, store } = await fixture(t);
  const holder = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `
    $ErrorActionPreference = 'Stop'
    $stream = [System.IO.File]::Open($env:WIKI_CACHE_LOCK_FILE, 'Open', 'Read', 'ReadWrite')
    try {
      [Console]::Out.WriteLine('locked')
      [Console]::Out.Flush()
      Start-Sleep -Milliseconds 400
    } finally { $stream.Dispose() }
  `], {
    windowsHide: true,
    env: { ...process.env, WIKI_CACHE_LOCK_FILE: fileURLToPath(file) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const released = once(holder, 'exit');
  let stderr = '';
  holder.stderr.on('data', chunk => { stderr += chunk; });
  t.after(() => { if (holder.exitCode === null) holder.kill(); });
  try {
    const [message] = await Promise.race([
      once(holder.stdout, 'data'),
      released.then(() => { throw new Error(`Lock holder exited early: ${stderr}`); }),
    ]);
    assert.equal(message.toString().trim(), 'locked');
    store.set('probe', 'message', 'saved after lock');
    await store.waitUntilSaveComplete();
    const reloaded = await MutableDataStore.fromFile(file);
    assert.equal(reloaded.get('probe', 'message'), 'saved after lock');
  } finally {
    const [code] = await released;
    assert.equal(code, 0, stderr);
  }
});

test('temporary Windows cache rename errors recover without losing the update', {
  skip: process.platform !== 'win32',
}, async t => {
  for (const code of ['EPERM', 'EACCES', 'EBUSY']) {
    await t.test(code, async t => {
      const { file, store } = await fixture(t);
      const rename = fs.rename;
      let attempts = 0;
      t.mock.method(fs, 'rename', async (...args) => {
        if (++attempts <= 2) throw Object.assign(new Error('temporarily locked'), { code });
        return rename(...args);
      });
      store.set('probe', 'message', code);
      await store.waitUntilSaveComplete();
      assert.equal((await MutableDataStore.fromFile(file)).get('probe', 'message'), code);
      assert.equal(attempts, 3);
    });
  }
});

test('a persistent Windows lock still fails and preserves the previous cache', {
  skip: process.platform !== 'win32', timeout: 10000,
}, async t => {
  const { file, store, original } = await fixture(t);
  let attempts = 0;
  t.mock.method(fs, 'rename', async () => {
    attempts++;
    throw Object.assign(new Error('permanently locked'), { code: 'EPERM' });
  });
  store.set('probe', 'message', 'must not replace the cache');
  await assert.rejects(store.waitUntilSaveComplete(), error => error.cause?.code === 'EPERM');
  assert.equal(attempts, 9);
  assert.equal(await fs.readFile(file, 'utf8'), original);
});

test('unrelated filesystem errors fail immediately and preserve the previous cache', async t => {
  const { file, store, original } = await fixture(t);
  let attempts = 0;
  t.mock.method(fs, 'rename', async () => {
    attempts++;
    throw Object.assign(new Error('I/O failure'), { code: 'EIO' });
  });
  store.set('probe', 'message', 'must not replace the cache');
  await assert.rejects(store.waitUntilSaveComplete(), error => error.cause?.code === 'EIO');
  assert.equal(attempts, 1);
  assert.equal(await fs.readFile(file, 'utf8'), original);
});
