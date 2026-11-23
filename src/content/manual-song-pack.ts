import { tokenize } from '../judge/judge.ts';

export const SONG_SLOTS = [
  { id: 'twinkle', theme: '星星', tower: 'star', special: 'ghost' },
  { id: 'pumpkins', theme: '南瓜', tower: 'pumpkin', special: 'witch' },
  { id: 'farm', theme: '农场', tower: 'animal', special: 'scarecrow' },
  { id: 'boat', theme: '小船', tower: 'boat', special: 'sailor' },
  { id: 'lamb', theme: '绵羊', tower: 'lamb', special: 'moth' },
  { id: 'bridge', theme: '石桥', tower: 'bridge', special: 'gargoyle' },
] as const;

export interface ManualSong {
  id: typeof SONG_SLOTS[number]['id'];
  title: string;
  version: string;
  source: string;
  usageConfirmed: true;
  lines: readonly string[];
}

export interface ManualSongPack {
  schemaVersion: 1;
  songs: readonly ManualSong[];
}

export type SongPackCheck = { ok: true; pack: ManualSongPack } | { ok: false; errors: string[] };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 只校验结构和人工确认字段，不判断法律授权，也不改写原始文件。 */
export function validateSongPack(value: unknown): SongPackCheck {
  if (!record(value) || value.schemaVersion !== 1) return { ok: false, errors: ['schemaVersion: must be 1'] };
  if (!Array.isArray(value.songs) || value.songs.length !== SONG_SLOTS.length) {
    return { ok: false, errors: ['songs: exactly six entries required'] };
  }
  const errors: string[] = [];
  const songs: ManualSong[] = [];
  const seen = new Set<string>();
  for (const [index, entry] of value.songs.entries()) {
    const path = `songs[${index}]`;
    if (!record(entry)) { errors.push(`${path}: object required`); continue; }
    const slot = SONG_SLOTS.find((item) => item.id === entry.id);
    if (!slot || seen.has(slot.id)) errors.push(`${path}.id: known, unique id required`);
    if (slot) seen.add(slot.id);
    const text = (key: string, limit: number) => {
      const field = entry[key];
      if (typeof field !== 'string' || !field.trim() || field.length > limit || /[\x00-\x1f\x7f]/.test(field)) {
        errors.push(`${path}.${key}: nonblank text required, maximum ${limit} characters, no control characters`);
        return '';
      }
      return field.trim();
    };
    const title = text('title', 80);
    const version = text('version', 80);
    const source = text('source', 1000);
    if (entry.usageConfirmed !== true) errors.push(`${path}.usageConfirmed: explicit true required`);
    const lines: string[] = [];
    if (!Array.isArray(entry.lines) || entry.lines.length < 4 || entry.lines.length > 8) {
      errors.push(`${path}.lines: four to eight player lines required`);
    } else for (const [lineIndex, line] of entry.lines.entries()) {
      const linePath = `${path}.lines[${lineIndex}]`;
      if (typeof line !== 'string' || line.length > 120 || /[\x00-\x1f\x7f]/.test(line)) {
        errors.push(`${linePath}: text required, maximum 120 characters, no control characters`);
        continue;
      }
      const words = tokenize(line);
      if (words.length < 1 || words.length > 7) errors.push(`${linePath}: one to seven recognizable words required`);
      lines.push(line.trim());
    }
    if (slot) songs.push({ id: slot.id, title, version, source, usageConfirmed: true, lines });
  }
  return errors.length ? { ok: false, errors } : { ok: true, pack: { schemaVersion: 1, songs } };
}
