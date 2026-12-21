import { SessionStats } from '../types';

export interface HeadChefEvaluation {
  score: number;
  title: string;
  comment: string;
  outcomeCategory: string;
}

import { SPEED_TEST_TEXTS } from '../constants';
import { EXTRA_SPEED_TEST_TEXTS } from './speedTestTexts';

export const DIVERSE_SPEED_TEXTS: string[] = [
  ...SPEED_TEST_TEXTS,
  ...EXTRA_SPEED_TEST_TEXTS,
  "Simple number systems with a clear zero symbol helped ancient scholars track calendars, trade, and stars.",
  "Coiled deep inside living cells, slender chemical strands carry the blueprint for every growing plant and animal.",
  "High snow ridges continue rising slowly each year as massive plates press steadily together beneath the ground.",
  "Bright eclipse measurements once proved that heavy stars slightly bend passing beams of distant light.",
  "Warm coral reefs shelter over a quarter of all ocean life across bright shallow sunlit lagoons.",
  "Fresh corn tortillas pressed to order with charred onions and lime turn simple street food into craft.",
  "Stone sundials and steady water clocks helped early travelers measure the passing hours long before gears.",
  "Scout bees dance in dark hives to share both the distance and direction of rich summer flowers.",
  "Tiny pocket processors and bright screens turned bulky room-sized computers into everyday creative tools.",
  "Brass and woodwind players listen for clean sound waves until every chord locks into crisp tune.",
  "Tall coastal redwoods drink summer fog through high needles and stand strong for thousands of years.",
  "Active pieces and an open king often outweigh an extra pawn when time ticks low in chess.",
  "Fine bamboo screens lifted soaked plant fibers into smooth paper sheets that preserved maps and songs.",
  "High tailwinds race east across open oceans, shaving hours off long flights while saving fuel.",
  "Slow heat turns green coffee beans from grassy seeds into rich aromatic flavors within minutes.",
  "Sweeping steel cables anchor long roadway spans cleanly over wide tidal bays and deep river gorges.",
  "Small arctic terns fly from pole to pole each year, following ocean winds across the whole globe.",
  "Clean spacing, balanced weight, and steady line height let readers glide smoothly across every page.",
  "Crisp autumn frost halts green leaf growth and reveals bright gold and amber shades across whole valleys.",
  "Backcountry hikers check true north on paper maps before stepping into thick morning ridge fog.",
  "Touch typing builds smooth muscle memory so whole words flow quickly without glancing down at keys.",
  "Toasting whole cumin and dried chilies in a warm skillet wakes up deep earthy scents right away.",
  "Atomic clocks high above Earth keep exact time so street maps stay accurate down to a few feet.",
  "Quiet public libraries welcome curious readers with repair guides, novels, and sunlit wooden tables.",
  "Tall canvas sails wait patiently on calm equatorial water until steady trade winds fill the rigging.",
  "Glassblowers spin glowing molten crystal on steel pipes, shaping delicate bowls before the heat fades.",
  "Alpine marmots sleep beneath deep winter snow until warm spring melt wakes colonies on sunny rocks.",
  "Careful debugging checks one clue at a time until strange glitches become clear and easy fixes.",
  "Sea salt, sun drying, and crisp glass jars preserved summer harvests cleanly long before cold storage.",
  "Far from city glare, the silver arch of the Milky Way glows clearly across quiet desert skies."
];

const SPEED_DECK_KEY = 'taco_speed_test_deck_v1';
let lastTextIndex = -1;
let speedDeck: number[] = [];

function normalizeTypeableAscii(text: string): string {
  return text
    .replace(/[—–]/g, ' - ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function shuffleIndices(length: number, avoidFirst?: number): number[] {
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

function loadDeck(key: string, poolLength: number): number[] {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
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

function saveDeck(key: string, deck: number[]): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, JSON.stringify(deck));
    }
  } catch {
    // Ignore storage quota/availability errors
  }
}

export function getDeterministicSpeedText(excludeTexts?: Set<string>): string {
  const normalizedPool = DIVERSE_SPEED_TEXTS.map((text) => normalizeTypeableAscii(text));
  const total = normalizedPool.length;
  if (total === 0) return '';

  if (speedDeck.length === 0) {
    speedDeck = loadDeck(SPEED_DECK_KEY, total);
  }
  if (speedDeck.length === 0) {
    speedDeck = shuffleIndices(total, lastTextIndex);
  }

  let pickedIdx = -1;
  const skipped: number[] = [];

  while (speedDeck.length > 0) {
    const candidateIdx = speedDeck.pop()!;
    const candidateText = normalizedPool[candidateIdx];
    const isExcluded = Boolean(excludeTexts && excludeTexts.has(candidateText));
    if (!isExcluded && (candidateIdx !== lastTextIndex || total === 1)) {
      pickedIdx = candidateIdx;
      break;
    }
    skipped.push(candidateIdx);
  }

  // Keep any skipped items for later draws so they aren't lost
  if (skipped.length > 0) {
    speedDeck.unshift(...skipped);
  }

  // If every remaining item in the deck was excluded, reshuffle a fresh deck
  if (pickedIdx === -1) {
    speedDeck = shuffleIndices(total, lastTextIndex);
    const freshIdx = speedDeck.findIndex(
      (idx) => !excludeTexts || !excludeTexts.has(normalizedPool[idx])
    );
    if (freshIdx !== -1) {
      pickedIdx = speedDeck.splice(freshIdx, 1)[0];
    } else {
      pickedIdx = speedDeck.pop() ?? 0;
    }
  }

  lastTextIndex = pickedIdx;
  saveDeck(SPEED_DECK_KEY, speedDeck);
  return normalizedPool[pickedIdx];
}

const CHEF_CRITIQUES = {
  michelinVirtuoso: [
    "Gordon Ramsay is weeping tears of joy! The tortillas are flying, the salsa is singing, and you just earned three Michelin stars in sixty seconds flat!",
    "Absolute perfection, Chef! Your knife speed broke the sound barrier and not a single cilantro leaf was out of place. Sensational work!",
    "Magnífico! The entire kitchen froze just to watch you prep. That wasn't just typing, that was culinary poetry!",
    "Three Michelin stars! Customers are standing up and applauding your prep line right now. Take the rest of the night off as kitchen royalty!"
  ],
  executiveChef: [
    "Outstanding line work! Your fingers move faster than a veteran sous chef during a brutal Friday dinner rush. Immaculate plating!",
    "Now THAT is how a professional runs a service! Razor-sharp precision, blistering tempo, and pure swagger. Take a bow!",
    "Incredible rhythm, Chef! Every taco was folded to golden ratio precision at lightning speed. You run this kitchen now!",
    "Flawless execution! You prepped orders before the ticket machine even finished printing. Keep this up and you'll own the restaurant!"
  ],
  sousChef: [
    "Solid shift on the line! Quick hands, crisp carnitas, and zero dropped orders. The head chef actually smiled—a true miracle!",
    "Impressive technique! You handled that dinner rush with cool confidence and sharp timing. Very respectable service!",
    "Great speed and clean execution! The grill didn't smoke, the guests are satisfied, and your prep station is shining. Good work!",
    "Hot plate, coming through! Dependable, fast, and accurate. You're the backbone of this kitchen tonight!"
  ],
  lineCook: [
    "Order up! You survived the dinner rush without setting the kitchen on fire. Keep your elbows tucked and sharpen those knives!",
    "Not bad at all! You got the tacos out on time. Work on shaving half a second off your chop and you'll be unstoppable.",
    "Respectable effort! The flavors are good and the plates are moving. Keep building that muscle memory!",
    "A steady shift! You didn't crack under the heat. A little more fire in your fingers and you'll climb to Sous Chef in no time."
  ],
  prepCook: [
    "You're still chopping onions while the dining room is packed! Decent accuracy, but you need a double espresso and faster hands!",
    "The technique is there, rookie, but the customers are checking their watches! Pick up the tempo before the guac turns brown!",
    "Steady, but too slow for a Friday night rush! Put some rhythm in your wrists and don't double-guess every key!",
    "You didn't drop the tray, which is something. Now let's see you double that prep speed before the dinner rush hits!"
  ],
  panicInKitchen: [
    "IT'S RAW! You typed faster than your brain was cooking! We ordered street tacos and you sent out alphabet confetti! Slow down and read the ticket!",
    "Look at this kitchen disaster! You flew through the orders like a tornado and spilled sour cream over everyone! Speed means nothing without precision!",
    "Who taught you how to prep?! You're moving at eighty miles an hour in the wrong direction! Slow down, check your seasoning, and respect the ingredients!",
    "Stop! Just stop! You chopped through the cutting board, the table, and the customer's napkin! Take a breath and aim for accuracy!"
  ],
  guacamoleStalling: [
    "Meticulous presentation, Chef... but Table 4 has been waiting for their chips and salsa since last Tuesday! Pick up the tempo!",
    "Your accuracy is majestic, but snails are passing your station! Food needs to be delicious AND hot. Move those fingers!",
    "Museum-grade precision, but this is a street taco stand, not the Louvre! Don't spend twenty seconds arranging a single coriander leaf!",
    "Every letter was pristine, but the entire restaurant fell asleep waiting for the entree! Let's inject some adrenaline into that typing!"
  ],
  kitchenCatastrophe: [
    "Shut it down! Even the microwave cooks faster than this, and with better spelling! Put down the spatula, wipe your station, and let's restart!",
    "Disaster! You burned the tortillas, misspelled the salsa, and locked the head chef in the freezer! Deep breath, wash your hands, and try again!",
    "My grandmother chops jalapenos faster than this, and she's legally blind! Drink a glass of water, shake out your fingers, and step back up to the line!",
    "The smoke alarm is going off and the ticket machine is jammed! Today is not your day on the line, but every great chef starts with a burnt taco. Back to practice!"
  ]
};

function pickRandom(arr: string[]): string {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getDeterministicSpeedComment(wpm: number, accuracy: number): { comment: string, category: string } {
  // Case 1: Ultra High Performance (Michelin Virtuoso)
  if (wpm >= 95 && accuracy >= 95) {
    return { comment: pickRandom(CHEF_CRITIQUES.michelinVirtuoso), category: 'Michelin Virtuoso' };
  }

  // Case 2: Executive Head Chef (80+ WPM, 90%+ Accuracy)
  if (wpm >= 80 && accuracy >= 90) {
    return { comment: pickRandom(CHEF_CRITIQUES.executiveChef), category: 'Executive Chef' };
  }

  // Case 3: Panic in the Kitchen (High speed, sloppy accuracy)
  if (wpm >= 60 && accuracy < 78) {
    return { comment: pickRandom(CHEF_CRITIQUES.panicInKitchen), category: 'Panic in Kitchen' };
  }

  // Case 4: Seasoned Sous Chef (60-79 WPM, 85%+ Accuracy)
  if (wpm >= 60 && accuracy >= 85) {
    return { comment: pickRandom(CHEF_CRITIQUES.sousChef), category: 'Sous Chef' };
  }

  // Case 5: Guacamole Stalling (Very slow, but ultra high accuracy)
  if (wpm < 35 && accuracy >= 95) {
    return { comment: pickRandom(CHEF_CRITIQUES.guacamoleStalling), category: 'Guacamole Stalling' };
  }

  // Case 6: Reliable Line Cook (45-59 WPM, 80%+ Accuracy)
  if (wpm >= 45 && accuracy >= 78) {
    return { comment: pickRandom(CHEF_CRITIQUES.lineCook), category: 'Line Cook' };
  }

  // Case 7: Kitchen Catastrophe (Under 35 WPM, Low Accuracy)
  if (wpm < 35 && accuracy < 75) {
    return { comment: pickRandom(CHEF_CRITIQUES.kitchenCatastrophe), category: 'Kitchen Catastrophe' };
  }

  // Case 8: Prep Cook in Training (Catch-all for 30-44 WPM or medium accuracy)
  if (wpm >= 30) {
    return { comment: pickRandom(CHEF_CRITIQUES.prepCook), category: 'Prep Cook' };
  }

  // Case 9: Low speed catch-all
  return { comment: pickRandom(CHEF_CRITIQUES.kitchenCatastrophe), category: 'Kitchen Catastrophe' };
}

export function getDeterministicCompetitiveScore(
  stats?: SessionStats,
  speedTest?: { wpm: number; accuracy: number }
): { score: number; title: string } {
  if (speedTest) {
    const safeWpm = Math.max(0, speedTest.wpm);
    const safeAcc = Math.max(0, Math.min(100, speedTest.accuracy));
    // Score exponential curve: WPM scaled by accuracy^2.2
    const accFactor = Math.pow(safeAcc / 100, 2.2);
    const calculatedScore = Math.round(Math.min(100, safeWpm * accFactor));

    let title = "Dishwasher Apprentice";
    if (calculatedScore >= 95) title = "Executive Chef";
    else if (calculatedScore >= 85) title = "Chef de Cuisine";
    else if (calculatedScore >= 75) title = "Sous Chef";
    else if (calculatedScore >= 60) title = "Senior Line Cook";
    else if (calculatedScore >= 45) title = "Line Cook";
    else if (calculatedScore >= 30) title = "Prep Cook";

    return { score: calculatedScore, title };
  }

  if (stats) {
    let score = 50;
    const mistakes = stats.mistakes || 0;
    const rotten = stats.rottenWordsTyped || 0;
    const missed = stats.ingredientsMissed || 0;
    const level = stats.levelReached || 1;

    score += Math.min(30, level * 5);
    score -= mistakes * 2;
    score -= rotten * 4;
    score -= missed * 3;
    score = Math.max(10, Math.min(100, Math.round(score)));

    let title = "Line Cook";
    if (score >= 90) title = "Master Chef";
    else if (score >= 80) title = "Sous Chef";
    else if (score >= 65) title = "Station Chef";
    else if (score >= 50) title = "Line Cook";
    else if (score >= 35) title = "Prep Cook";
    else title = "Dishwasher Apprentice";

    return { score, title };
  }

  return { score: 70, title: "Line Cook" };
}
