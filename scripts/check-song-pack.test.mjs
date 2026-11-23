import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { testSongPack } from '../src/content/testing/song-pack.ts';

const command = fileURLToPath(new URL('./check-song-pack.mjs', import.meta.url));
let directory;
beforeEach(() => { directory = mkdtempSync(join(tmpdir(), 'justalk-content-check-')); });
afterEach(() => { rmSync(directory, { recursive: true, force: true }); });

function run(contents) {
  const file = join(directory, 'manual.json');
  writeFileSync(file, contents);
  const result = spawnSync(process.execPath, [command, file], { encoding: 'utf8', timeout: 5000 });
  assert.equal(readFileSync(file, 'utf8'), contents, 'checker must not modify the supplied file');
  return result;
}

test('accepts a complete fixture without printing its text or changing the file', () => {
  const result = run(JSON.stringify(testSongPack()));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /6 songs.*24 player lines/);
  assert.match(result.stdout, /not activated/);
  assert.doesNotMatch(result.stdout + result.stderr, /test input/);
});

test('rejects incomplete manual content with field paths', () => {
  const pack = testSongPack();
  pack.songs[0].lines[0] = '';
  pack.songs[1].usageConfirmed = false;
  const result = run(JSON.stringify(pack));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /songs\[0\]\.lines\[0\]/);
  assert.match(result.stderr, /songs\[1\]\.usageConfirmed/);
});

test('rejects malformed JSON without echoing its contents', () => {
  const result = run('{private text');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /JSON/);
  assert.doesNotMatch(result.stderr, /private/);
});

test('rejects oversized input before trying to validate it', () => {
  const result = run(' '.repeat(65537));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /64 KiB/);
});

test('rejects malformed UTF-8 even when replacement decoding would produce valid JSON', () => {
  const file = join(directory, 'invalid-utf8.json');
  const json = JSON.stringify(testSongPack());
  const split = json.indexOf('Fixture');
  assert.ok(split >= 0);
  const bytes = Buffer.concat([Buffer.from(json.slice(0, split)), Buffer.from([0xff]), Buffer.from(json.slice(split))]);
  writeFileSync(file, bytes);
  const result = spawnSync(process.execPath, [command, file], { encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /UTF-8/);
  assert.deepEqual(readFileSync(file), bytes);
});

test('rejects directories without trying to read them', () => {
  const result = spawnSync(process.execPath, [command, directory], { encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /readable/);
});

test('rejects named pipes without waiting for a writer', { skip: process.platform === 'win32' }, () => {
  const file = join(directory, 'pipe.json');
  const created = spawnSync('mkfifo', [file], { encoding: 'utf8', timeout: 5000 });
  assert.equal(created.status, 0, created.stderr);
  const result = spawnSync(process.execPath, [command, file], { encoding: 'utf8', timeout: 5000 });
  assert.equal(result.error, undefined, 'checker must not hang while opening non-files');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /readable/);
});

test('rejects a missing input file', () => {
  const result = spawnSync(process.execPath, [command, join(directory, 'missing.json')], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /readable/);
});

test('rejects unexpected arguments', () => {
  const result = spawnSync(process.execPath, [command, 'a', 'b'], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Usage/);
});
