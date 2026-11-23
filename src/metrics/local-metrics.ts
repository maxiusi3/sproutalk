export const MAX_EXPORT_COUNT = 100;

export interface MetricsContext {
  input: 'keys' | 'voice';
  unlockAll: boolean;
}

export interface MetricsReport extends MetricsContext {
  schemaVersion: 1;
  scope: 'local-diagnostic';
  testData: boolean;
  counts: {
    consented_game_opened: number;
    first_level_started: number;
    first_level_completed: number;
    all_levels_completed: number;
    video_download_requested: number;
    video_share_handoff: number;
  };
  truncated: boolean;
}

type ExportOutcome = 'download-requested' | 'shared' | 'cancelled' | 'unsupported' | 'failed';

/** 只保留有界计数，不存事件日志、识别内容、标识或网络待发队列。 */
export class LocalMetrics {
  private consented = false;
  private report?: MetricsReport;
  private readonly levels: Set<number>;
  private readonly firstLevel: number;
  private started = new Set<number>();
  private completed = new Set<number>();

  constructor(levelIds: readonly number[]) {
    if (!levelIds.length || levelIds.some((id) => !Number.isSafeInteger(id) || id < 1)) throw new Error('invalid level IDs');
    this.levels = new Set(levelIds);
    this.firstLevel = levelIds[0];
  }

  get allowed(): boolean { return this.consented; }

  grant(): void { this.consented = true; }

  revoke(): void {
    this.consented = false;
    this.report = undefined;
    this.started.clear();
    this.completed.clear();
  }

  begin(context: MetricsContext): void {
    if (!this.consented || this.report || !['keys', 'voice'].includes(context.input) || typeof context.unlockAll !== 'boolean') return;
    this.report = {
      schemaVersion: 1, scope: 'local-diagnostic', input: context.input, unlockAll: context.unlockAll,
      testData: context.input === 'keys' || context.unlockAll,
      counts: { consented_game_opened: 1, first_level_started: 0, first_level_completed: 0,
        all_levels_completed: 0, video_download_requested: 0, video_share_handoff: 0 },
      truncated: false,
    };
  }

  levelStarted(levelId: number): void {
    if (!this.report || !this.levels.has(levelId)) return;
    this.started.add(levelId);
    if (levelId === this.firstLevel) this.report.counts.first_level_started = 1;
  }

  levelCompleted(levelId: number): void {
    if (!this.report || !this.started.has(levelId)) return;
    this.completed.add(levelId);
    if (levelId === this.firstLevel) this.report.counts.first_level_completed = 1;
    if (this.completed.size === this.levels.size) this.report.counts.all_levels_completed = 1;
  }

  exportObserver(): (outcome: ExportOutcome) => void {
    // 绑定本次同意，防止异步分享在撤回或重新同意后补记事件。
    const observed = this.report;
    return (outcome) => {
      if (!observed || this.report !== observed) return;
      const key = outcome === 'download-requested' ? 'video_download_requested' : outcome === 'shared' ? 'video_share_handoff' : undefined;
      if (!key) return;
      if (observed.counts[key] < MAX_EXPORT_COUNT) observed.counts[key]++;
      else observed.truncated = true;
    };
  }

  snapshot(): MetricsReport | undefined {
    return this.report ? { ...this.report, counts: { ...this.report.counts } } : undefined;
  }
}
