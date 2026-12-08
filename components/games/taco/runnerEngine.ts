import { UNIVERSAL_DICTIONARY } from '../../../constants';
import { UniversalConfig, WordEntity, WordType } from '../../../types';

export interface SpawnContext {
  fallingWords: WordEntity[];
  consecutivePerfectWords: number;
  recentWords: string[];
  speedMult: number;
  universalConfig: UniversalConfig;
}

export function spawnRunnerWord(ctx: SpawnContext): WordEntity | null {
  const width = window.visualViewport ? window.visualViewport.width : window.innerWidth;
  const lastWord = ctx.fallingWords[ctx.fallingWords.length - 1];
  if (lastWord && lastWord.y < 50) return null;

  let type: WordType = 'normal';
  let text = '';

  if (ctx.consecutivePerfectWords >= 5 && Math.random() < 0.7) {
    type = 'heart';
    text = 'heart';
    ctx.consecutivePerfectWords = 0;
  } else {
    let pool: string[];
    if (ctx.universalConfig.forcedWordsLeft > 0) {
      pool = UNIVERSAL_DICTIONARY.filter((w) => w.length === ctx.universalConfig.maxWordLength);
      if (pool.length > 0) ctx.universalConfig.forcedWordsLeft--;
      else pool = UNIVERSAL_DICTIONARY.filter((w) => w.length <= ctx.universalConfig.maxWordLength);
    } else {
      pool = UNIVERSAL_DICTIONARY.filter((w) => w.length <= ctx.universalConfig.maxWordLength);
    }

    const availablePool = pool.filter((w) => !ctx.recentWords.includes(w));
    const finalPool = availablePool.length > 0 ? availablePool : pool;
    text = finalPool[Math.floor(Math.random() * finalPool.length)];

    ctx.recentWords.push(text);
    if (ctx.recentWords.length > 5) ctx.recentWords.shift();
  }

  const isMobileView = width < 768;
  const charWidth = isMobileView ? 16 : 24;
  const basePadding = isMobileView ? 28 : 36;
  const wordWidth = Math.ceil(text.length * charWidth * 1.12 + basePadding);

  const containerBorder = 15;
  const safeMargin = isMobileView ? 12 : 24;
  const availableWidth = width - containerBorder * 2 - safeMargin * 2;
  const maxSpawnX = Math.max(0, availableWidth - wordWidth);
  const x = Math.floor(Math.random() * (maxSpawnX + 1)) + safeMargin;

  const baseSpeed = 1.05 * ctx.speedMult;
  const randomVariation = Math.random() * 0.35 - 0.175;
  const speed = Math.max(0.7, baseSpeed + randomVariation);

  return {
    id: Math.random().toString(36).substr(2, 9),
    text,
    typed: '',
    x,
    y: 0,
    speed,
    type,
  };
}
