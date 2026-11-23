import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { validateSongPack } from '../src/content/manual-song-pack.ts';

const MAX_BYTES = 64 * 1024;

async function readJson(path) {
  // Reach the file-type check without waiting for a named pipe's writer.
  const file = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    if (!(await file.stat()).isFile()) throw new Error('regular file required');
    const buffer = Buffer.alloc(MAX_BYTES + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length, length);
      if (!bytesRead) break;
      length += bytesRead;
    }
    if (length > MAX_BYTES) throw new Error('oversized file');
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length)));
  } finally {
    await file.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1) {
    console.error('Usage: npm run content:check -- [path-to-song-pack.json]');
    process.exitCode = 2;
    return;
  }
  const path = args[0] ?? fileURLToPath(new URL('../.scratch/songs/manual-song-pack.json', import.meta.url));
  let input;
  try { input = await readJson(path); }
  catch {
    // Do not echo JSON parser messages: they can contain supplied lyric text.
    console.error('Content check failed: expected a readable UTF-8 JSON file up to 64 KiB.');
    process.exitCode = 1;
    return;
  }
  const checked = validateSongPack(input);
  if (!checked.ok) {
    console.error(checked.errors.join('\n'));
    process.exitCode = 1;
    return;
  }
  const lineCount = checked.pack.songs.reduce((sum, song) => sum + song.lines.length, 0);
  console.log(`Validated ${checked.pack.songs.length} songs, ${lineCount} player lines.`);
  console.log('No files changed; game content was not activated. Usage rights still require human verification.');
}

await main();
