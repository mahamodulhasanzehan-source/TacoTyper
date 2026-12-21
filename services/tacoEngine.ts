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
  "The concept of zero as both a placeholder and a numerical value emerged independently across ancient civilizations, notably in Babylonian astronomical tables and Mayan calendars. However, its formalization into mathematical arithmetic occurred in seventh-century India with mathematician Brahmagupta, paving the way for algebra and calculus.",
  "Deep in the heart of our cells, deoxyribonucleic acid coils into elegant double-helix structures. Encoded within just four chemical bases is the molecular blueprint for every protein that sustains life, testifying to billions of years of biological evolution.",
  "Mount Everest, standing at over eight thousand eight hundred meters above sea level, was formed by the violent collision of the Indian and Eurasian tectonic plates fifty million years ago. Even today, the mighty range continues to climb several millimeters each year as the continental landmasses grind together.",
  "In 1915, Albert Einstein published his general theory of relativity, proposing that gravity is not a traditional force, but rather the curvature of spacetime produced by mass and energy. The historic theory was dramatically confirmed four years later during a total solar eclipse.",
  "Coral reefs represent some of the most biodiverse and fragile ecosystems on Earth. Though they cover less than one percent of the ocean floor, these bustling marine cities provide shelter, breeding grounds, and sustenance for more than a quarter of all known marine species.",
  "Street food traditions around the world turn simple local ingredients into unforgettable meals within minutes. From sizzling corn tortillas pressed fresh to order to charred onions and bright lime juice, the balance of heat, crunch, and acidity turns a quick bite into an art form shared on busy corners everywhere.",
  "Before mechanical clocks ticked in town squares, people measured the passing day by watching shadows stretch across stone sundials or listening to water drip steadily from calibrated bronze vessels. Reliable timekeeping transformed navigation, astronomy, and daily commerce across continents.",
  "The honeybee performs an intricate figure-eight dance inside the dark hive to tell fellow foragers both the direction and distance of blooming flowers. By referencing the angle of the sun, a single scout can guide hundreds of workers straight to a rich patch of nectar miles away.",
  "Early personal computers forced enthusiasts to memorize cryptic command prompts and store programs on magnetic cassette tapes. Over a few short decades, graphical interfaces, fiber-optic cables, and pocket-sized processors turned room-sized calculating machines into everyday tools for writing, music, and global connection.",
  "When woodwind and brass musicians tune together before a concert, they rely on sound waves aligning cleanly in the air. Two notes that sit almost at the same pitch create audible beats, guiding players to adjust their breath and embouchure until the harmony locks into crisp focus.",
  "Coastal redwood trees soar more than one hundred meters into foggy northern skies, drinking moisture directly through their needles when summer rain grows scarce. Their thick, tannin-rich bark shields them from insects and wildfire, allowing individual giants to stand for over two millennia.",
  "In chess, the value of a single tempo can outweigh an extra pawn when the king sits exposed in the center. Grandmasters weigh quiet developing moves against sharp sacrifices, searching for hidden tactical motifs ten ply deep while the clock ticks down.",
  "Paper manufacturing began nearly two thousand years ago using pounded mulberry bark, hemp fibers, and old fishing nets suspended in clear water. Once lifted onto a fine bamboo screen and pressed dry, those humble sheets preserved poetry, legal codes, and maps for generations.",
  "Jet streams race high in the upper atmosphere like invisible rivers of wind, steering storm systems and shaping seasonal weather patterns below. Airline pilots riding an eastward tailwind can shave more than an hour off long transoceanic flights while burning considerably less fuel.",
  "Roasting green coffee beans triggers hundreds of complex chemical reactions that transform grassy seeds into rich aromatic flavors. Just thirty seconds of extra heat separates bright citrus acidity from smoky caramel bitterness, rewarding careful attention to temperature and sound.",
  "A suspension bridge hangs its entire roadway from sweeping steel cables anchored deep into solid bedrock. Because the tension distributes weight gracefully across tall towers, engineers can span wide tidal straits and deep mountain gorges where traditional stone piers could never stand.",
  "Migrating arctic terns travel from the frozen edge of the North Pole all the way to Antarctic pack ice and back again every single year. Following ocean winds and coastal landmarks, one small seabird may log enough miles in a lifetime to reach the moon and return.",
  "Typography quietly shapes how effortlessly we read everything from street signs to dense technical manuals. Subtle choices in letter spacing, stroke contrast, and line height guide the eye smoothly across a page without calling attention to themselves.",
  "In late autumn, deciduous forests stage a brilliant farewell before winter frost arrives. As shorter days halt chlorophyll production, hidden yellow carotenoids and crisp red anthocyanins emerge across maple and oak canopies, painting entire hillsides in warm amber light.",
  "The compass needle never points truly straight without understanding magnetic declination, the shifting angle between geographic north and Earth's wandering magnetic pole. Skilled backcountry navigators adjust their bearings carefully before setting out across fog-bound ridges.",
  "Modern touch typing trains muscle memory so thoughts flow onto the screen almost as fast as speech. Keeping wrists relaxed, eyes on the copy ahead, and fingers anchored lightly on the home row builds steady rhythm that outlasts frantic bursts of speed.",
  "Freshly ground spices release volatile oils the moment they hit a warm skillet. Toasting whole cumin, coriander, and dried chilies for half a minute unlocks deep earthy warmth that pre-ground jars sitting on a pantry shelf can rarely match.",
  "Satellites orbiting thousands of kilometers overhead rely on atomic clocks accurate to billionths of a second to pinpoint a receiver on the street below. Even tiny relativistic shifts in gravity and speed must be corrected continuously so maps remain precise down to a few meters.",
  "Public libraries stand as quiet crossroads in bustling neighborhoods, offering free access to novels, repair manuals, archival newspapers, and calm study tables. Generations of curious readers have discovered lifelong passions simply by wandering down an unfamiliar aisle.",
  "Sailing ships once waited weeks in calm equatorial waters known as the doldrums for a faint breeze to fill their canvas sails. Understanding global trade winds allowed captains to chart sweeping arcs across open oceans rather than fighting headwinds head-on.",
  "Glassblowers gather molten silica at more than a thousand degrees onto the tip of a hollow steel pipe, turning gravity and steady breath into delicate vessels. Timing every rotation matters because the glowing mass cools from honey-soft to rigid crystal in mere seconds.",
  "Alpine marmots survive harsh mountain winters by lowering their body temperature and slowing their heartbeat to just a few beats per minute inside deep burrows. When warm spring snowmelt reaches their tunnels, whole colonies emerge to sunbathe on granite boulders.",
  "Good software debugging resembles detective work more than guesswork. Reproducing an elusive issue reliably, isolating variables one step at a time, and reading exact state transitions turns mysterious glitches into clear, permanent fixes.",
  "Long before refrigeration existed, cooks preserved crisp harvests through fermentation, sun-drying, and curing with sea salt. Those practical survival methods gave us tangy pickles, aged cheeses, and rich sourdough loaves still prized on modern tables.",
  "Standing on a quiet desert plateau far from city glare, the band of the Milky Way arches overhead like spilled silver dust. Within minutes of dark adaptation, faint star clusters and passing meteors reveal how vast the night sky truly is."
];

let lastTextIndex = -1;

function normalizeTypeableAscii(text: string): string {
  return text
    .replace(/[—–]/g, ' - ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function getDeterministicSpeedText(excludeTexts?: Set<string>): string {
  const normalizedPool = DIVERSE_SPEED_TEXTS.map((text, index) => ({
    index,
    text: normalizeTypeableAscii(text),
  }));

  const available = excludeTexts
    ? normalizedPool.filter((item) => !excludeTexts.has(item.text))
    : normalizedPool;

  const candidates = available.length > 0 ? available : normalizedPool;
  let pick = candidates[Math.floor(Math.random() * candidates.length)];

  if (pick.index === lastTextIndex && candidates.length > 1) {
    const pickPos = candidates.indexOf(pick);
    pick = candidates[(pickPos + 1) % candidates.length];
  }

  lastTextIndex = pick.index;
  return pick.text;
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
