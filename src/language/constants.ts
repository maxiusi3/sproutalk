// 语言理解引擎共用的词汇集合、停用词与场景规则常量。

import type { IntentId } from './types';

export const FILLERS = new Set(['um', 'uh', 'er', 'ah', 'eh', 'hmm', 'mm', 'erm', 'oh']);
export const CLAUSE_INITIAL_FILLERS = new Set(['well', 'so']);
export const KEEP_LIKE_PREV = new Set([
  'i', 'you', 'we', 'they', 'it', 'he', 'she',
  'would', 'id', 'dont', 'doesnt', 'didnt', 'do', 'does', 'did', 'not', 'to',
]);
export const KEEP_ADJACENT_REPEAT = new Set(['very', 'bye']);

export const REPAIR_MARKERS = new Set(['wait', 'actually', 'sorry', 'no']);
export const REPAIR_CATEGORIES = new Set(['color', 'number', 'size', 'animal', 'food', 'clothing']);

export const MULTI_SYLLABLE_PINYIN = new Set([
  'zhidao', 'buzhidao', 'pingguo', 'xiexie', 'meiyou', 'shenme', 'yige', 'liangge',
  'sange', 'xiangjiao', 'xigua', 'putao', 'caomei', 'dongwu', 'yanse', 'duibuqi',
  'meiguanxi', 'zenmeban', 'nihao', 'zaijian', 'duoshao', 'weishenme', 'zenmeyang',
]);

export const SINGLE_SYLLABLE_PINYIN = new Set([
  'wo', 'ni', 'ta', 'shi', 'bu', 'de', 'le', 'ma', 'zhe', 'hong', 'lan', 'lv',
  'huang', 'bai', 'hei', 'se', 'mao', 'gou', 'niao', 'ge', 'yi', 'san', 'si', 'wu',
  'liu', 'qi', 'ba', 'jiu', 'yao', 'gei', 'xie', 'nide', 'wode',
]);

export const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
  'it', 'its', 'he', 'she', 'they', 'them', 'i', 'you', 'we', 'me', 'us', 'him', 'her',
  'my', 'your', 'his', 'our', 'their', 'this', 'that', 'these', 'those', 'one', 'ones',
  'do', 'does', 'did', 'has', 'have', 'had', 'got', 'can', 'could', 'may', 'might', 'would', 'will',
  'there', 'here', 'very', 'really', 'so', 'too', 'just', 'only', 'even',
  'look', 'see', 'at', 'of', 'to', 'than', 'because', 'if', 'about',
  'wearing', 'wear', 'wears', 'put', 'give', 'take', 'try', 'use', 'make', 'change',
  'something', 'thing', 'things', 'get', 'want', 'need', 'like', 'think', 'guess', 'mean',
  'im', 'id', 'youre', 'hes', 'shes', 'thats', 'heres', 'whats', 'whos',
  'dont', 'doesnt', 'isnt', 'arent', 'cant', 'didnt', 'not', 'no', 'yes', 'ok', 'okay', 'please',
  'wait', 'sorry', 'actually', 'well', 'uh', 'um', 'oh', 'and', 'or', 'but', 'with', 'without',
]);

export const COMPARATIVE_SIZE_TOKENS: Readonly<Record<string, { conceptId: string; comparative: string }>> = {
  bigger: { conceptId: 'size:big', comparative: 'bigger' },
  smaller: { conceptId: 'size:small', comparative: 'smaller' },
  taller: { conceptId: 'size:tall', comparative: 'taller' },
  shorter: { conceptId: 'size:short', comparative: 'shorter' },
  longer: { conceptId: 'size:long', comparative: 'longer' },
};

export const POSITIONAL_NUMBER_TOKENS = new Set(['for', 'to', 'too', 'tree', 'ate', 'fine', 'won']);
export const COUNTABLE_NOUN_CATEGORIES = new Set(['food', 'animal', 'clothing', 'toy_school', 'home_item', 'body', 'feature']);
export const ITEM_CATEGORIES = new Set(['food', 'clothing', 'toy_school', 'home_item']);
export const DESCRIBE_ENTITY_CATEGORIES = new Set(['animal', 'toy_school', 'home_item', 'food', 'clothing']);
export const ACCESSORY_CATEGORIES = new Set(['clothing', 'toy_school', 'home_item']);

export const NEGATION_TRIGGERS = new Set(['not', 'no', 'isnt', 'doesnt', 'dont', 'cant', 'without']);
export const REPAIR_START_TRIGGERS = new Set(['i mean', 'no i mean', 'sorry i mean', 'sorry', 'wait', 'actually', 'change to']);
export const WH_START_WORDS = new Set(['what', 'who', 'where', 'which']);
export const GENERIC_QUESTION_TOKENS = new Set(['color', 'colour', 'size', 'animal', 'food', 'thing', 'item']);

export const BUSINESS_INTENTS = new Set<IntentId>([
  'describe',
  'refine',
  'exclude',
  'request',
  'modify_request',
  'cancel_request',
  'ask_yes_no',
  'guess',
  'offer',
  'ask_need',
]);
