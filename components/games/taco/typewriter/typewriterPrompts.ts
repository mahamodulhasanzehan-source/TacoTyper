import { EXTRA_TYPEWRITER_PASSAGES } from './typewriterPassagesExtra';

export const TYPEWRITER_PASSAGES: string[] = [
  'The morning sun came up fast and warmed the quiet street.',
  'She picked up her warm coffee and looked out the window.',
  'He kept typing at a steady pace until the page felt full.',
  'A cool wind moved through the trees behind the old house.',
  'We walked down to the corner shop to get some fresh bread.',
  'Good typing is all about keeping a calm and even rhythm.',
  'The bus arrived right on time as the light rain stopped.',
  'They sat near the park bench and talked about their week.',
  'Simple words help your hands move fast across every line.',
  'I left my blue notebook on the desk next to the red lamp.',
  'The little dog ran across the yard to chase a yellow ball.',
  'Take a deep breath and let your fingers find the home row.',
  'Warm tacos and cold lime make a great meal after work.',
  'She turned the page and smiled at the short note inside.',
  'Evening lights turned on one by one along the busy road.',
  'He cleaned his desk and put the old folders in a neat box.',
  'Every small step gets easier when you do it every day.',
  'The train slowed down as it came into the bright station.',
  'Fresh fruit and sweet tea waited on the wooden table.',
  'My friend sent a quick message saying he would be late.',
  'Stay light on the keys and look ahead to the next word.',
  'Bright stars came out once the dark clouds moved away.',
  'We found a quiet seat in the back of the small cafe.',
  'The timer started to tick as soon as he hit the first key.',
  'Soft music played in the room while they finished dinner.',
  'Keep your wrists relaxed and try not to rush the hard spots.',
  'Her keys sat right by the door next to a small green plant.',
  'The boat moved slowly over the calm water toward the shore.',
  'Most errors happen when you start to race ahead of your eyes.',
  'We drove past the tall hills just before the sun went down.',
  'Clear focus beats frantic speed on almost every single test.',
  'The clock on the wall struck noon as people left for lunch.',
  'He folded the clean shirt and placed it inside his travel bag.',
  'Fast hands come from smooth habits built one word at a time.',
  'Rain tapped softly on the glass while the house stayed warm.',
  'She opened the front door and saw a bright blue sky outside.',
  ...EXTRA_TYPEWRITER_PASSAGES,
];

const TYPEWRITER_DECK_KEY = 'taco_typewriter_deck_v1';
let lastPassageIndex = -1;
let passageDeck: number[] = [];

function shufflePassageIndices(length: number, avoidFirst?: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (avoidFirst !== undefined && arr.length > 1 && arr[arr.length - 1] === avoidFirst) {
    const swapIdx = Math.floor(Math.random() * (arr.length - 1));
    [arr[arr.length - 1], arr[swapIdx]] = [arr[swapIdx], arr[arr.length - 1]];
  }
  return arr;
}

function loadPassageDeck(poolLength: number): number[] {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(TYPEWRITER_DECK_KEY) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<number>();
    return parsed.filter((n): n is number => {
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n >= poolLength || seen.has(n)) {
        return false;
      }
      seen.add(n);
      return true;
    });
  } catch {
    return [];
  }
}

function savePassageDeck(deck: number[]): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TYPEWRITER_DECK_KEY, JSON.stringify(deck));
    }
  } catch {
    // Ignore storage quota/availability errors
  }
}

export function pickTypewriterPassage(exclude?: Set<string>): string {
  const total = TYPEWRITER_PASSAGES.length;
  if (total === 0) return '';

  if (passageDeck.length === 0) {
    passageDeck = loadPassageDeck(total);
  }
  if (passageDeck.length === 0) {
    passageDeck = shufflePassageIndices(total, lastPassageIndex);
  }

  let pickedIdx = -1;
  const skipped: number[] = [];

  while (passageDeck.length > 0) {
    const candidateIdx = passageDeck.pop()!;
    const candidateText = TYPEWRITER_PASSAGES[candidateIdx];
    const isExcluded = Boolean(exclude && exclude.has(candidateText));
    if (!isExcluded && (candidateIdx !== lastPassageIndex || total === 1)) {
      pickedIdx = candidateIdx;
      break;
    }
    skipped.push(candidateIdx);
  }

  if (skipped.length > 0) {
    passageDeck.unshift(...skipped);
  }

  if (pickedIdx === -1) {
    passageDeck = shufflePassageIndices(total, lastPassageIndex);
    const freshIdx = passageDeck.findIndex(
      (idx) => !exclude || !exclude.has(TYPEWRITER_PASSAGES[idx])
    );
    if (freshIdx !== -1) {
      pickedIdx = passageDeck.splice(freshIdx, 1)[0];
    } else {
      pickedIdx = passageDeck.pop() ?? 0;
    }
  }

  lastPassageIndex = pickedIdx;
  savePassageDeck(passageDeck);
  return TYPEWRITER_PASSAGES[pickedIdx];
}

export function wrapPassageToLines(text: string, maxCharsPerLine: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  const contentLimit = Math.max(1, maxCharsPerLine - 1);

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= contentLimit) {
      current += ' ' + word;
    } else {
      lines.push(current + ' ');
      current = word;
    }
  }
  if (current) lines.push(current + ' ');
  return lines;
}
