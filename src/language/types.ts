// 语言理解与场景语法核心类型定义，对应 docs/scene-grammar.md 第九章。

export type ConceptCategory =
  | 'color'
  | 'number'
  | 'quantifier'
  | 'size'
  | 'shape'
  | 'animal'
  | 'food'
  | 'clothing'
  | 'body'
  | 'toy_school'
  | 'home_item'
  | 'feeling'
  | 'weather_nature'
  | 'ability'
  | 'feature'
  | 'preposition'
  | 'polite';

export type ConceptId = `${string}:${string}`;

export interface Concept {
  /** 全局唯一概念 ID，格式 "<category>:<slug>"，例如 "animal:cat"、"color:red"。 */
  id: ConceptId;
  category: ConceptCategory;
  /** 标准英文单数/原形（用于复述生成）。 */
  canonical: string;
  /** 复数形式；不可数或无复数概念可省略。 */
  plural?: string;
  /** 是否不可数名词（影响复述时的 a/an 与量词选择）。 */
  uncountable?: boolean;
  /** 同义词或等价表达（含多词短语，小写去撇号）。 */
  synonyms: readonly string[];
  /** 常见 ASR 误识别词表（小写去撇号）。 */
  asrAliases: readonly string[];
  /** 语义标签，用于“帮帮忙”合适性匹配或“猜猜我是谁”特征过滤。 */
  traits?: Readonly<Record<string, boolean | string>>;
  /** 数词概念对应的数值（仅 number 类别使用，如 0–20、30…90、100）。 */
  numericValue?: number;
}

export interface Lexicon {
  version: string;
  concepts: readonly Concept[];
}

export type GameType = 'lost_and_found' | 'magic_shop' | 'who_am_i' | 'lend_a_hand' | 'grand_quest';

export type IntentId =
  | 'describe'
  | 'refine'
  | 'exclude'
  | 'request'
  | 'modify_request'
  | 'cancel_request'
  | 'ask_yes_no'
  | 'guess'
  | 'offer'
  | 'ask_need'
  | 'greet'
  | 'bye'
  | 'thank'
  | 'affirm'
  | 'deny'
  | 'repeat'
  | 'help'
  | 'self_correct';

export interface SlotSpec {
  name: string;
  allowedCategories: readonly ConceptCategory[];
  required: boolean;
  multiple?: boolean;
}

export interface IntentSpec {
  id: IntentId;
  slots: readonly SlotSpec[];
  /** 触发加分的句式前缀/关键词线索（已归一化）。 */
  cuePhrases: readonly string[];
  /** 允许只靠词槽 + 场景先验无需固定句式识别。 */
  allowBareSlots: boolean;
}

export interface AppropriatenessRule {
  need: string;
  /** 满足需求的属性键，例如 "warmth"。 */
  requiredTrait: string;
  /** 触发特定搞笑误会的物品属性（可选，未列出的非满足物品走通用误会模板）。 */
  funnyTraps?: Readonly<Record<string, string>>;
}

export interface HintLadder {
  /** 第 1 级：画面引导（高亮区域、属性对比图或需求气泡图标 ID）。 */
  visualCueId: string;
  /** 第 2 级：关键词气泡（1–3 个核心英文词，如 ['small', 'red', 'cat']）。 */
  keywords: readonly string[];
  /** 第 3 级：伙伴悄悄示范的一句完整英文（供沉默或连续 2 次没听懂时使用）。 */
  modelSentence: string;
}

export interface SceneCandidate {
  id: string;
  entity: string;
  color?: string;
  colors?: readonly string[];
  size?: string;
  accessories?: readonly string[];
  features?: readonly string[];
}

export interface SceneGrammar {
  sceneId: string;
  gameType: GameType;
  /** 当前轮主要期望的业务意图（优先级依次递减）。 */
  expectedIntents: readonly IntentId[];
  /** 当前委托可能用到的概念 ID 白名单（用于 ASR hints 与上下文消歧加权）。 */
  vocabulary: readonly string[];
  /** 场景内具体候选实体（如失物招领的 4 只宠物、猜猜我是谁的隐藏生物集合）。 */
  candidates?: readonly SceneCandidate[];
  /** “帮帮忙”适用的需求×属性匹配规则。 */
  appropriateness?: readonly AppropriatenessRule[];
  /** 玩家当前在界面上高亮选中的物品概念 ID（用于“帮帮忙”的 "Take this!" 等指示词兜底）。 */
  selectedItem?: string;
  /** 三级提示阶梯。 */
  hints: HintLadder;
}

export interface Alternative {
  transcript: string;
  confidence: number;
}

export type UnderstandingResult = 'understood' | 'partial' | 'unknown' | 'silence';

export interface Understanding {
  result: UnderstandingResult;
  /** 选中的最佳原始识别文本。 */
  heard: string;
  intent?: IntentId;
  /** 归一化与绑定后的结构化词槽。 */
  slots: Readonly<Record<string, unknown>>;
  /** 半懂时缺失的必需词槽列表。 */
  missingSlots?: readonly string[];
  /** 没听懂时的细分原因。 */
  unknownReason?: 'non_english' | 'out_of_scope' | 'low_confidence';
  /** 未能归类到概念的有效 token，供日志和语料扩充。 */
  unknownTokens: readonly string[];
  /** 是否使用了当前委托未在提示示范里出现过的新词槽搭配。 */
  novelCombination?: boolean;
}

/** 语言理解统一接口（ADR-0004：第一版规则实现，后续可在背后接入受限大模型）。 */
export interface Understander {
  understand(alternatives: readonly Alternative[], scene: SceneGrammar): Understanding;
}
