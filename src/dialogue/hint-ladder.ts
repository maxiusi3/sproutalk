// 三级提示阶梯状态管理：图片提示（1）→ 关键词气泡（2）→ 伙伴示范句（3）。

import type { HintLadder } from '../language/types';
import type { HintLevel, HintState } from './types';

export class HintLadderTracker {
  private currentLevel: HintLevel = 0;
  private consecutiveUnknowns = 0;
  private highestLevelUsed: HintLevel = 0;
  private modelSentenceUsed = false;

  get level(): HintLevel {
    return this.currentLevel;
  }

  get maxLevelUsed(): HintLevel {
    return this.highestLevelUsed;
  }

  get usedModelSentence(): boolean {
    return this.modelSentenceUsed;
  }

  private advance(): HintLevel {
    if (this.currentLevel < 3) {
      this.currentLevel = (this.currentLevel + 1) as HintLevel;
      if (this.currentLevel > this.highestLevelUsed) {
        this.highestLevelUsed = this.currentLevel;
      }
    }
    return this.currentLevel;
  }

  /** 玩家沉默（5 秒未开口）时立即升级一级提示。 */
  onSilence(): HintLevel {
    return this.advance();
  }

  /** 玩家主动求助（"Help!" / "I don't know"）时立即升级一级提示。 */
  onHelp(): HintLevel {
    return this.advance();
  }

  /**
   * 玩家开口但没听懂时：连续 2 次触发升级；
   * 若识别出中文或拼音（non_english）且当前尚无提示，立即给出第 1 级图片提示。
   */
  onUnknown(reason?: 'non_english' | 'out_of_scope' | 'low_confidence'): HintLevel {
    this.consecutiveUnknowns += 1;
    if (reason === 'non_english' && this.currentLevel === 0) {
      this.advance();
      return this.currentLevel;
    }
    if (this.consecutiveUnknowns >= 2) {
      this.consecutiveUnknowns = 0;
      this.advance();
    }
    return this.currentLevel;
  }

  /** 玩家本轮被听懂或半懂时清零连续没听懂计数；若在第 3 级提示下完成则记录示范句依赖。 */
  onProgress(resolved: boolean): void {
    this.consecutiveUnknowns = 0;
    if (resolved && this.currentLevel === 3) {
      this.modelSentenceUsed = true;
    }
  }

  /** 进入下一子步骤或新问题时重置当前提示等级，但保留整场委托的历史最高等级与示范句记录。 */
  resetTurn(): void {
    this.currentLevel = 0;
    this.consecutiveUnknowns = 0;
  }

  snapshot(hints: HintLadder): HintState {
    return {
      level: this.currentLevel,
      ...(this.currentLevel >= 1 ? { visualCueId: hints.visualCueId } : {}),
      ...(this.currentLevel >= 2 ? { keywords: hints.keywords } : {}),
      ...(this.currentLevel >= 3 ? { modelSentence: hints.modelSentence } : {}),
      usedModelSentence: this.modelSentenceUsed,
    };
  }
}
