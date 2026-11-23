import { describe, expect, it, vi } from 'vitest';
import { ClipAsset, shareClip } from './clip';

describe('local clip ownership', () => {
  it('keeps the actual MIME extension and revokes its preview URL exactly once', () => {
    const urls = { createObjectURL: vi.fn(() => 'blob:local'), revokeObjectURL: vi.fn() };
    const asset = new ClipAsset({ blob: new Blob(['video'], { type: 'video/webm;codecs=vp8' }), audio: 'none' }, 2, urls);
    expect(asset.file.name).toBe('sing-zombies-level-2.webm');
    expect(asset.url).toBe('blob:local');
    asset.dispose(); asset.dispose();
    expect(urls.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:local');
  });
  it('uses mp4 only for real mp4 content', () => {
    const urls = { createObjectURL: () => 'blob:local', revokeObjectURL: () => undefined };
    expect(new ClipAsset({ blob: new Blob(['v'], { type: 'video/mp4' }), audio: 'none' }, 1, urls).file.name).toMatch(/\.mp4$/);
  });
});

describe('share outcomes', () => {
  const file = new File(['video'], 'clip.webm', { type: 'video/webm' });
  it('does not call Web Share when file sharing is unsupported', async () => {
    const share = vi.fn();
    expect(await shareClip(file, { canShare: () => false, share })).toBe('unsupported');
    expect(share).not.toHaveBeenCalled();
  });
  it('invokes Web Share synchronously in the click call stack', async () => {
    const share = vi.fn(async () => undefined);
    const result = shareClip(file, { canShare: () => true, share });
    expect(share).toHaveBeenCalledWith({ files: [file], title: '唱儿歌打僵尸' });
    expect(await result).toBe('shared');
  });
  it('distinguishes cancellation from failure and successful sharing', async () => {
    expect(await shareClip(file, { canShare: () => true, share: async () => { throw new DOMException('', 'AbortError'); } })).toBe('cancelled');
    expect(await shareClip(file, { canShare: () => true, share: async () => { throw Error(); } })).toBe('failed');
  });
});
