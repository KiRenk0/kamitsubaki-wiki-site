import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('the mature controls migration respects custom components and marked subtrees', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'wiki-mature-controls-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const components = join(cwd, 'src', 'components');
  await mkdir(components, { recursive: true });
  await writeFile(join(components, 'WorkspaceControl.astro'), '<input type="text">');
  await writeFile(join(components, 'WorkspaceButton.astro'), '<button type="button">Control</button>');
  for (const name of ['HomeCommandBar', 'HomeAiStage', 'ObserverDashboard', 'HelpTip', 'SupportHero', 'Reader', 'TableOfContents']) {
    await writeFile(join(components, `${name}.astro`), '<button type="button">Custom</button>');
  }
  const script = fileURLToPath(new URL('../scripts/complete-ui-controls.mjs', import.meta.url));
  const check = () => spawnSync(process.execPath, [script, '--check'], { cwd, encoding: 'utf8' });
  const definitionsOnly = check();
  assert.equal(definitionsOnly.status, 0, definitionsOnly.stdout + definitionsOnly.stderr);

  const custom = '<div data-ui-custom><button>Native</button></div><input data-ui-custom={true} type="search" /><a data-ui-custom class="button" href="/">Link</a>';
  const example = join(components, 'Example.astro');
  await writeFile(example, '<p>觀測</p>' + custom + '<button type="button">Check me</button>');
  const withExample = check();
  assert.equal(withExample.status, 1, withExample.stderr);
  assert.deepEqual(JSON.parse(withExample.stdout).report, [
    { file: join('src', 'components', 'Example.astro'), buttons: 1, controls: 0 },
  ]);
  const migration = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
  assert.equal(migration.status, 0, migration.stdout + migration.stderr);
  const source = await readFile(example, 'utf8');
  assert.ok(source.includes(custom));
  assert.match(source, /<WorkspaceButton type="button">Check me<\/WorkspaceButton>/);
});
