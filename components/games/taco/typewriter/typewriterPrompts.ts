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

let lastPassageIndex = -1;

export function pickTypewriterPassage(exclude?: Set<string>): string {
  const candidates = exclude
    ? TYPEWRITER_PASSAGES.filter((p) => !exclude.has(p))
    : TYPEWRITER_PASSAGES;
  const pool = candidates.length > 0 ? candidates : TYPEWRITER_PASSAGES;

  let idx = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && TYPEWRITER_PASSAGES.indexOf(pool[idx]) === lastPassageIndex) {
    idx = (idx + 1) % pool.length;
  }

  const picked = pool[idx];
  lastPassageIndex = TYPEWRITER_PASSAGES.indexOf(picked);
  return picked;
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
