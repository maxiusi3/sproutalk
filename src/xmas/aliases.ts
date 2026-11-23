/** 圣诞词汇在语音识别里常见的同音/近似误识别词表（全部小写）。 */
export const XMAS_ALIASES: Readonly<Record<string, readonly string[]>> = {
  bell: ['belle', 'bel', 'bill'],
  ball: ['bowl', 'bull', 'paul'],
  gold: ['goal', 'cold'],
  bow: ['bo', 'boat'],
  candle: ['handle', 'kendall'],
  kite: ['kate', 'cat'],
  drum: ['drums', 'strum'],
  robot: ['robert'],
  teddy: ['eddie', 'ted', 'betty'],
  merry: ['mary', 'marry', 'very'],
  christmas: ['chris', 'crisis'],
  star: ['stuck', 'start'],
  jingle: ['jungle', 'single'],
};
