import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { ART_LIST } from '../src/art/manifest.ts';
import { XMAS_ART_LIST } from '../src/art/xmas-manifest.ts';

const root = fileURLToPath(new URL('../', import.meta.url));

test('the public iPad build contains only the game and allowlisted runtime assets', async () => {
  const out = await mkdtemp(join(tmpdir(), 'justalk-ipad-build-'));
  try {
    execFileSync(process.execPath, [
      'node_modules/vite/bin/vite.js', 'build', '--mode', 'ipad-test', '--outDir', out, '--emptyOutDir',
    ], { cwd: root, stdio: 'pipe' });
    const files = (await readdir(out, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(out.length + 1));
    const runtimeAssets = [...ART_LIST, ...XMAS_ART_LIST];
    const staticFiles = new Set(['index.html', 'robots.txt', '.nojekyll', ...runtimeAssets.map((asset) => asset.file)]);
    const unexpected = files.filter((file) => !staticFiles.has(file) && !/^assets\/[\w.-]+\.(js|css)$/.test(file));
    assert.deepEqual(unexpected, [], 'private material or an unapproved entry reached the public build');
    for (const file of staticFiles) assert.ok(files.includes(file), `missing runtime file: ${file}`);
    const html = await readFile(join(out, 'index.html'), 'utf8');
    assert.match(html, /name="robots" content="noindex, nofollow"/);
    assert.match(html, /src="\.\/assets\//, 'entry scripts must resolve below the Pages project path');
    assert.equal(await readFile(join(out, 'robots.txt'), 'utf8'), 'User-agent: *\nDisallow: /\n');
    for (const asset of runtimeAssets) {
      assert.deepEqual(await readFile(join(out, asset.file)), await readFile(join(root, 'public', asset.file)));
    }
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});
