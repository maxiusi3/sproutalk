import type { RecordedClip } from './recorder';

type ObjectUrls = Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;

/** 一个预览 URL 和导出文件共享同一段本机数据，页面离开时显式释放。 */
export class ClipAsset {
  readonly file: File;
  readonly url: string;
  private disposed = false;

  constructor(readonly clip: RecordedClip, levelId: number, private readonly urls: ObjectUrls = URL) {
    const extension = clip.blob.type.startsWith('video/mp4') ? 'mp4' : clip.blob.type.startsWith('video/webm') ? 'webm' : undefined;
    if (!extension || clip.blob.size === 0) throw new Error('unsupported clip');
    this.file = new File([clip.blob], `sing-zombies-level-${levelId}.${extension}`, { type: clip.blob.type });
    this.url = urls.createObjectURL(clip.blob);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.urls.revokeObjectURL(this.url);
  }
}

export type ShareOutcome = 'shared' | 'cancelled' | 'unsupported' | 'failed';

/** 必须直接从点击事件调用，不能先等待家长验证或其他异步操作。 */
export async function shareClip(file: File, transport: Partial<Pick<Navigator, 'canShare' | 'share'>> = navigator): Promise<ShareOutcome> {
  try {
    if (!transport.share || !transport.canShare?.({ files: [file] })) return 'unsupported';
    await transport.share({ files: [file], title: '唱儿歌打僵尸' });
    return 'shared';
  } catch (error) {
    return error instanceof Error && error.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
