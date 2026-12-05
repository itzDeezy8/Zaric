export interface SagaCharacterProfile {
  id: string;
  name: string;
  role: string;
  faction: 'Core Cast' | 'The Seven' | "Malakai's Eight" | 'Divine & Parental';
  species: string;
  element: string;
  sinArc: string;
  familiar?: {
    name: string;
    description: string;
  };
  image?: string;
  accentHex: string;
  summary: string;
  appearance?: string;
  roots?: string;
  personality: string;
  abilities: string[];
  storyArc: string;
}

export interface SagaSevenMember {
  id: string;
  rank: number;
  name: string;
  speciesNote?: string;
  element: string;
  sinReclaimed: string;
  familiarName: string;
  familiarDesc: string;
  image: string;
  accentHex: string;
}

export interface SagaEightMember {
  id: string;
  rank: number;
  name: string;
  sinCorrupted: string;
  power: string;
  counters: string;
  familiarName: string;
  familiarDesc: string;
  image: string;
  accentHex: string;
}

export interface SagaPartBeat {
  id: string;
  partLabel: string;
  title: string;
  summary: string;
  keyBeats: string[];
  povFocus: string[];
}

export const SAGA_BOOK_META = {
  title: 'Where Lightning Learns to Stay',
  bookNumber: 'Book One',
  subtitle: 'Rural Mississippi faith, hard streets, and an unscripted storm between realms.',
  premise:
    'Grounded in a fictional town inspired by rural Mississippi — Black, mixed, deeply Christian, farming community by day, hard streets after dark. Family loyalty sits above almost everything. Magic does not erase that reality; it grows out of it. The divine and the streets exist on the same block.',
  prophecyTwist:
    'An ancient prophecy names Solene — radiant, blessed by lineage, Light-elemental — as the chosen one destined to save the world. The world believes in her and builds statues in her honor. Zaric is not the prophesied one. He is a mistake the gods made personal — blood-marked directly by Ra-Sekhem with no scripture to explain it.',
  heroImage: '/api/book-series/art/anchor_zaric.jpg',
  ferrothynImage: '/api/book-series/art/anchor_ferrothyn.jpg',
  marinaImage: '/api/book-series/art/anchor_marina.jpg',
  malakaiImage: '/api/book-series/art/anchor_malakai.jpg',
  soleneImage: '/api/book-series/art/anchor_solene.jpg',
  kaelImage: '/api/book-series/art/anchor_kael.jpg',
  ignissImage: '/api/book-series/art/anchor_igniss.jpg',
  terranImage: '/api/book-series/art/anchor_terran.jpg',
  galeImage: '/api/book-series/art/anchor_gale.jpg',
  malzarethImage: '/api/book-series/art/anchor_malzareth.jpg',
};

export const ZARIC_FIVE_POINTS = [
  {
    number: 1,
    name: 'Faith',
    detail: 'Trust in Ra-Sekhem’s plan even when the mission costs him everything.',
  },
  {
    number: 2,
    name: 'Love',
    detail: 'Even for people who have hurt him — the point he is actively learning in real time.',
  },
  {
    number: 3,
    name: 'Truth',
    detail: 'Does not lie, does not front, even when honesty is costly.',
  },
  {
    number: 4,
    name: 'Peace',
    detail: 'Fights when forced, never wants war; always searches for the ending that avoids bloodshed.',
  },
  {
    number: 5,
    name: 'Sacrifice',
    detail: 'Willing to give himself up for the people he loves.',
  },
];

export const ZARIC_POWER_PROGRESSION = [
  { stage: 'Stage 01', title: 'Lightning-Fueled Speed', detail: 'Outpaces eyes and bends before he can even strike with it.' },
  { stage: 'Stage 02', title: 'Direct Hand Strikes', detail: 'Crackling galaxy-purple discharges channeled from his palms and conductive iron rods.' },
  { stage: 'Stage 03', title: 'Command Over Storms', detail: 'Calls down sky-wide pressure and weather under the weight of Part III.' },
  { stage: 'Stage 04', title: 'Become Lightning', detail: 'Mastery across the saga: turning into living lightning to travel as light.' },
];

export const FERROTHYN_ABILITIES = [
  {
    name: 'Pure Light Orbs',
    detail: 'Breath weapon is not fire — concentrated orbs of pure light, dense and explosive on impact.',
  },
  {
    name: 'Scale-Metal Projection',
    detail: 'Sheds, shapes, and projects metal from his own iron scales for shields, barriers, or projectiles.',
  },
  {
    name: 'On-the-Fly Forge-Craft',
    detail: 'Shapes scale-metal directly into custom weapons and armor for Zaric mid-fight.',
  },
  {
    name: 'Conductive Lightning Rods',
    detail: 'Forges metal conduits Zaric grips to direct chaotic early-stage lightning with lethal precision.',
  },
];

export const SAGA_REALMS = [
  {
    name: 'Earth — Rural Mississippi Block',
    ruler: 'Human communities, faith & streets',
    description:
      'Farming community by day, hard streets after dark. Permanent war-cracks tether the block to two hidden planes.',
  },
  {
    name: 'The Divine Realm',
    ruler: 'Ra-Sekhem (Storm-aspect of Ra) & Pantheon',
    description:
      'Home to the gods. Ra-Sekhem speaks to Zaric sparingly and respectfully—more guidance than command, always leaving the choice with Zaric.',
  },
  {
    name: 'The Time Realm',
    ruler: 'Malzareth, Lord of the Time Realm',
    description:
      'Outside linear time, home to Time Demons. Malzareth reaches patiently and possessively for Malakai, waiting for him to grow and grieve before claiming him.',
  },
];

export const SAGA_SPECIES = [
  { name: 'Humans', detail: 'Earth-born baseline. Zaric’s people, his community, his faith.' },
  { name: 'Elves', detail: 'Long-lived, nature and elemental-tied dwellers beyond the veil.' },
  {
    name: 'Dark Elves',
    detail: 'Marina’s people. Shadow-touched, not evil; historically exiled and misjudged by surface elves.',
  },
  { name: 'Dwarves', detail: 'Grounded, craft-and-earth-bound builders.' },
  { name: 'Demigods', detail: 'Mortal children of the Divine Realm’s pantheon — Zaric’s hidden true nature.' },
  { name: 'Demi-humans', detail: 'Mixed-blood beings adding texture across communities and realms.' },
  { name: 'Time Demons', detail: 'Beings born of the Time Realm — Malakai’s true inheritance.' },
  {
    name: 'The Demon Realm’s Ranks',
    detail:
      'Corrupts across every species: fallen humans, corrupted elves, broken dwarves, warped demi-humans, true Time Demons, and disposable lesser demons.',
  },
];

export const CORE_CHARACTERS: SagaCharacterProfile[] = [
  {
    id: 'zaric',
    name: 'Zaric',
    role: 'Protagonist · The Unscripted Storm',
    faction: 'Core Cast',
    species: 'Demigod (hidden)',
    element: 'Galaxy-Purple Lightning / Storm',
    sinArc: 'Wrath → Righteous Conviction',
    familiar: {
      name: 'Ferrothyn',
      description:
        'Iron-scaled dragon kept manifested near-permanently; shrinks to fit homes or vehicles and eventually speaks directly to Zaric.',
    },
    image: SAGA_BOOK_META.heroImage,
    accentHex: '#a855f7',
    summary:
      'A boy who wanted to save his brother and couldn’t, now carrying a destiny the world doesn’t know is his.',
    appearance:
      '5’11”, lean build (~165 lbs), crisp coiled fade, near-black eyes with a purple undertone, fresh streetwear that ends fights storm-torn. Galaxy-purple starlight-dense lightning.',
    roots: 'Raised Christian in a rural Mississippi-inspired farming-and-street community.',
    personality:
      'Calm under most conflict, slow to rage over himself—yet wild and unfamiliar when family is threatened. Learning how to love in real time.',
    abilities: [
      'Galaxy-purple lightning speed, hand strikes, and emerging storm-command',
      'Rare demigod summoning bond with iron-scaled dragon Ferrothyn',
      'Channels wild lightning through Ferrothyn’s forged conductive iron rods',
    ],
    storyArc:
      'Grows from protecting his block and brother to surviving the break with Malakai while Ra-Sekhem’s unscripted calling deepens.',
  },
  {
    id: 'marina',
    name: 'Marina',
    role: 'Mentor of the Seven · Elder Dark Elf',
    faction: 'Core Cast',
    species: 'Dark Elf (~300 years old)',
    element: 'Water (Specialty) + All Elements',
    sinArc: 'Envy → Protective Empathy',
    familiar: {
      name: 'Vaelira',
      description: 'Serpentine water drake that moves like a living current.',
    },
    image: SAGA_BOOK_META.marinaImage,
    accentHex: '#06b6d4',
    summary:
      'Calm and still as a lake most days, capable of turning into a raging storm without warning when pushed.',
    appearance:
      'Ageless youthful elven bearing, coastal/river steadiness, shadow-touched Dark Elf presence.',
    roots: 'Outside the block entirely—coastal/river-born, three centuries spent hunting barrier tears.',
    personality:
      'Leo-coded: proud, bold, warm, fiercely loyal, quick-tempered when crossed, zero patience for nonsense, deeply generous once she chooses you.',
    abilities: [
      'Master of Water in every mood—from lake stillness to tidal storm',
      'Trained across all elements at a lesser degree—only mentor able to train all Seven',
      'Survives Malakai’s murder attempt, turning the war deeply personal',
    ],
    storyArc:
      'Never meant to come between two brothers-in-everything-but-blood; becomes Zaric’s anchor and the Seven’s trainer.',
  },
  {
    id: 'malakai',
    name: 'Malakai',
    role: 'Antagonist · Brother Turned Conqueror',
    faction: 'Core Cast',
    species: 'Time Demon (raised human)',
    element: 'Time Manipulation',
    sinArc: 'Wrath → Destruction',
    familiar: {
      name: 'Chronoveth',
      description: 'Serpentine wyrm existing slightly out of sync with time, flickering in and out of visibility.',
    },
    image: SAGA_BOOK_META.malakaiImage,
    accentHex: '#ef4444',
    summary:
      'A brother who chose fear over faith when it mattered most — and a son who inherited a war he never agreed to fight.',
    roots:
      'Same block, same hardship as Zaric. Secretly hidden from Malzareth by his mother Denise at huge personal cost.',
    personality:
      'Magnetic, hood-hardened, values respect and riches over rules. Wants to be feared because being loved never protected him.',
    abilities: [
      'Slows, warps, and rewinds time—dangerous specifically because mastery is still raw',
      'Commands Malakai’s Eight and answers Malzareth’s patient claim in Part II/III',
    ],
    storyArc:
      'Reads Zaric meeting Marina as abandonment, attacks Marina to sever the bond, and embraces conquest after Malzareth’s reveal.',
  },
  {
    id: 'ferrothyn',
    name: 'Ferrothyn',
    role: 'Standing Bond · Iron-Scaled Dragon',
    faction: 'Divine & Parental',
    species: 'Dragon (Realm Convergence Herald)',
    element: 'Iron / Pure Light Orbs',
    sinArc: 'Companion Bond → True Voice',
    image: SAGA_BOOK_META.ferrothynImage,
    accentHex: '#94a3b8',
    summary:
      'Kept manifested nearly permanently rather than called only in emergencies; first hint of the multi-mythology Realm Convergence.',
    personality:
      'Steadfast, protective, shrinks to enter homes or trucks, and gains direct speech with Zaric as their bond matures.',
    abilities: [
      'Concentrated explosive orbs of pure light (not fire)',
      'Metal scale projection for shields, barriers, and projectiles',
      'On-the-fly custom armor & conductive lightning rods for Zaric',
    ],
    storyArc:
      'Bridges Zaric’s raw unscripted power to precision combat and heralds creatures crossing from all mythologies.',
  },
  {
    id: 'solene',
    name: 'Solene',
    role: 'The Prophesied One · World’s Hero on Paper',
    faction: 'The Seven',
    species: 'Lineage-blessed Hero',
    element: 'Light',
    sinArc: 'Sloth → Stillness & Strategic Patience',
    familiar: {
      name: 'Lumeth',
      description: 'A radiant stag whose antlers glow brighter with Solene’s resolve.',
    },
    image: SAGA_BOOK_META.soleneImage,
    accentHex: '#fde047',
    summary:
      'Believes in the prophecy completely while the real war and love story unfold around Zaric.',
    personality: 'Composed, radiant, earnest in carrying a public mantle the world built statues for.',
    abilities: ['Pure Light channeling', 'Strategic stillness', 'Bonded with Lumeth'],
    storyArc:
      'Represents the widening gap between public scripture and private truth across the saga.',
  },
  {
    id: 'kael',
    name: 'Kael Nyros',
    role: 'The Defector · Shield in the Dark',
    faction: 'The Seven',
    species: 'Shadow-wielder',
    element: 'Darkness',
    sinArc: 'Lust → Obsession → Genuine Devotion',
    familiar: {
      name: 'Umbros',
      description: 'Shade-panther, invisible in darkness; transfers loyalty with Kael when he defects.',
    },
    image: SAGA_BOOK_META.kaelImage,
    accentHex: '#6366f1',
    summary:
      'Craves belonging the way Malakai once did; finds hollow loyalty in Malakai’s crew before slow-burn doubt turns him toward the Seven.',
    personality: 'Watchful, conflicted, starving for real family rather than fear-based allegiance.',
    abilities: ['Darkness cover & shielding', 'Bonded with shade-panther Umbros'],
    storyArc:
      'Planting seeds of doubt in Book One; eventual defection turns his Darkness from a void into a shield.',
  },
  {
    id: 'malzareth',
    name: 'Malzareth',
    role: 'Lord of the Time Realm · Patient Architect',
    faction: 'Divine & Parental',
    species: 'Primordial Time Sovereign',
    element: 'Absolute Chronos / Realm Rift',
    sinArc: 'Sovereign Claim → Fatherhood Denied',
    image: SAGA_BOOK_META.malzarethImage,
    accentHex: '#be123c',
    summary:
      'Rules the Time Realm outside linear clocks, reaching patiently and possessively for Malakai until the break with Earth forces open.',
    personality: 'Ageless, commanding, eerily unhurried; speaks as if every war has already concluded in his favor.',
    abilities: ['Linear time suspension', 'Realm barrier tearing', 'Time Demon bloodline awakening'],
    storyArc:
      'Steps directly into Malakai’s life during Part III, shattering Denise’s decades of sacrifice.',
  },
];

export const THE_SEVEN: SagaSevenMember[] = [
  {
    id: 'zaric',
    rank: 1,
    name: 'Zaric',
    speciesNote: 'Demigod (hidden)',
    element: 'Lightning',
    sinReclaimed: 'Wrath → Conviction',
    familiarName: 'Ferrothyn',
    familiarDesc: 'Iron-scaled dragon; kept manifested near-permanently',
    image: '/api/book-series/art/anchor_zaric.jpg',
    accentHex: '#a855f7',
  },
  {
    id: 'marina',
    rank: 2,
    name: 'Marina',
    speciesNote: 'Dark Elf (~300 yrs)',
    element: 'Water (+ all lesser)',
    sinReclaimed: 'Envy → Empathy',
    familiarName: 'Vaelira',
    familiarDesc: 'Serpentine water drake, moves like a living current',
    image: '/api/book-series/art/anchor_marina.jpg',
    accentHex: '#06b6d4',
  },
  {
    id: 'igniss',
    rank: 3,
    name: 'Igniss',
    element: 'Fire',
    sinReclaimed: 'Pride → Self-worth',
    familiarName: 'Solvane',
    familiarDesc: 'Young phoenix; rebirth tied to Igniss’s own resilience',
    image: '/api/book-series/art/anchor_igniss.jpg',
    accentHex: '#f97316',
  },
  {
    id: 'terran',
    rank: 4,
    name: 'Terran',
    speciesNote: 'Likely Dwarf',
    element: 'Earth',
    sinReclaimed: 'Gluttony → Provision',
    familiarName: 'Bulwark',
    familiarDesc: 'Stone-hide golem, slow but nearly unstoppable',
    image: '/api/book-series/art/anchor_terran.jpg',
    accentHex: '#d97706',
  },
  {
    id: 'gale',
    rank: 5,
    name: 'Gale',
    element: 'Air',
    sinReclaimed: 'Greed → Hope',
    familiarName: 'Skyreach',
    familiarDesc: 'Giant storm-roc carrying the team through the sky',
    image: '/api/book-series/art/anchor_gale.jpg',
    accentHex: '#38bdf8',
  },
  {
    id: 'solene',
    rank: 6,
    name: 'Solene',
    speciesNote: 'Prophesied One',
    element: 'Light',
    sinReclaimed: 'Sloth → Patience',
    familiarName: 'Lumeth',
    familiarDesc: 'Radiant stag whose antlers brighten with her resolve',
    image: '/api/book-series/art/anchor_solene.jpg',
    accentHex: '#fde047',
  },
  {
    id: 'kael',
    rank: 7,
    name: 'Kael Nyros',
    speciesNote: 'Joins later',
    element: 'Darkness',
    sinReclaimed: 'Lust → Devotion',
    familiarName: 'Umbros',
    familiarDesc: 'Shade-panther, invisible in darkness, fiercely loyal once bonded',
    image: '/api/book-series/art/anchor_kael.jpg',
    accentHex: '#6366f1',
  },
];

export const MALAKAIS_EIGHT: SagaEightMember[] = [
  {
    id: 'malakai',
    rank: 1,
    name: 'Malakai',
    sinCorrupted: 'Wrath → Destruction',
    power: 'Time',
    counters: 'Zaric — speed means nothing if time itself bends',
    familiarName: 'Chronoveth',
    familiarDesc: 'Serpentine wyrm out of sync with time, flickering in and out of sight',
    image: '/api/book-series/art/anchor_malakai.jpg',
    accentHex: '#ef4444',
  },
  {
    id: 'vexa',
    rank: 2,
    name: 'Vexa',
    sinCorrupted: 'Envy → Sabotage',
    power: 'Poison / Corrosion',
    counters: 'Marina — turns water toxic',
    familiarName: 'Hyssia',
    familiarDesc: 'Many-headed basilisk-kin, each head a different toxin',
    image: '/api/book-series/art/anchor_vexa.jpg',
    accentHex: '#10b981',
  },
  {
    id: 'drayce',
    rank: 3,
    name: 'Drayce',
    sinCorrupted: 'Pride → Tyranny',
    power: 'Ice',
    counters: 'Igniss — freezes fire before it catches',
    familiarName: 'Rimefang',
    familiarDesc: 'Frost wyvern cold enough to crack stone on landing',
    image: '/api/book-series/art/anchor_drayce.jpg',
    accentHex: '#60a5fa',
  },
  {
    id: 'morrik',
    rank: 4,
    name: 'Morrik',
    sinCorrupted: 'Gluttony → Consumption',
    power: 'Acid / Decay',
    counters: 'Terran — eats through earth and stone',
    familiarName: 'Gorewell',
    familiarDesc: 'Bloated ooze-beast growing larger with every kill',
    image: '/api/book-series/art/anchor_morrik.jpg',
    accentHex: '#84cc16',
  },
  {
    id: 'fennik',
    rank: 5,
    name: 'Fennik',
    sinCorrupted: 'Greed → Mercenary Loyalty',
    power: 'Gravity',
    counters: 'Gale — grounds anything airborne',
    familiarName: 'Maulk',
    familiarDesc: 'Hulking ogre-kin bound in chains, sold to the highest bidder',
    image: '/api/book-series/art/anchor_fennik.jpg',
    accentHex: '#f59e0b',
  },
  {
    id: 'corbin',
    rank: 6,
    name: 'Corbin',
    sinCorrupted: 'Sloth → Nihilism',
    power: 'Shadow / Eclipse',
    counters: 'Solene — smothers light entirely',
    familiarName: 'Hollow',
    familiarDesc: 'Nightmare horse with no rider it hasn’t thrown',
    image: '/api/book-series/art/anchor_corbin.jpg',
    accentHex: '#8b5cf6',
  },
  {
    id: 'kael',
    rank: 7,
    name: 'Kael Nyros',
    sinCorrupted: 'Lust → Obsession (pre-defection)',
    power: 'Darkness',
    counters: 'Mirrors the Seven’s future 7th',
    familiarName: 'Umbros',
    familiarDesc: 'Same shade-panther; loyalty transfers with Kael upon defection',
    image: '/api/book-series/art/anchor_kael.jpg',
    accentHex: '#6366f1',
  },
  {
    id: 'nyx',
    rank: 8,
    name: 'Nyx',
    sinCorrupted: 'Demon-born (not human)',
    power: 'Void / Summoning',
    counters: 'No direct counter — summons lesser demons as shock troops',
    familiarName: 'Lesser Demon Ranks',
    familiarDesc: 'Commands disposable shock troops directly from the Time/Demon Realm',
    image: '/api/book-series/art/anchor_nyx.jpg',
    accentHex: '#ec4899',
  },
];

export const BOOK_ONE_PARTS: SagaPartBeat[] = [
  {
    id: 'part-1',
    partLabel: 'Part I',
    title: 'The Ones Who Have Never Been Chosen',
    summary:
      'Zaric’s Mississippi roots and unscripted calling, his brotherhood with Malakai, first meeting with Marina, and early hints of the Seven assembling.',
    keyBeats: [
      'Establish the block: Christian faith by day, hard streets after dark, loyalty above all.',
      'Brothers in everything but blood: Zaric and Malakai surviving side by side.',
      'First spark of galaxy-purple speed and Ferrothyn’s iron presence.',
      'Marina enters from beyond the block, steady and unreadable.',
    ],
    povFocus: ['Zaric', 'Marina'],
  },
  {
    id: 'part-2',
    partLabel: 'Part II',
    title: 'Lightning Learns to Land',
    summary:
      'Zaric and Marina’s bond deepens while Zaric’s speed evolves into hand strikes. Malakai’s jealousy curdles, Kael’s doubt begins, and the first Zaric/Malakai clash erupts.',
    keyBeats: [
      'Marina trains Zaric; Ferrothyn forges conductive rods so chaotic lightning lands true.',
      'First Zaric vs. Malakai confrontation: rage unlocks Malakai’s controlled time/shadow powers, yet Zaric’s speed still slips the slow.',
      'Lesser demons surge in to shield Malakai; Zaric cuts through them while Malakai vanishes.',
      'Unresolved loss: brothers torn wider apart, Zaric left standing alone with heavier questions.',
    ],
    povFocus: ['Zaric', 'Marina', 'Malakai Interlude'],
  },
  {
    id: 'part-3',
    partLabel: 'Part III',
    title: 'What the Storm Leaves Standing',
    summary:
      'Malakai attacks Marina and makes the break final. Malzareth reveals the truth of Malakai’s blood. Zaric’s storm-command emerges in the climax, closing Book One while planting seeds for the wider saga.',
    keyBeats: [
      'Malakai’s attempt on Marina’s life — she survives, making the war deeply personal.',
      'Malzareth’s reveal: everything Denise sacrificed to hide Malakai breaks open.',
      'Climactic storm battle: Zaric commands the sky under pressure for the first time.',
      'Book One closes without prematurely solving the demigod reveal, Solene’s prophecy gap, or Kael’s defection.',
    ],
    povFocus: ['Zaric', 'Marina', 'Malakai Interlude'],
  },
];

export const FUTURE_BOOK_SEEDS = [
  {
    title: 'Zaric’s Demigod Parentage',
    horizon: 'Book Two / Three Reveal',
    detail: 'His lightning is not merely divine favor — it is literal blood parentage from Ra-Sekhem.',
  },
  {
    title: 'Prophecy Reckoning (Solene vs. Zaric)',
    horizon: 'Series Escalation',
    detail: 'The chasm between statues built for Solene and the boy actually carrying the storm widens toward public truth.',
  },
  {
    title: 'Kael Nyros’s Defection',
    horizon: 'Slow-Burn Payoff',
    detail: 'Unresolved doubt in Malakai’s crew matures until Kael and Umbros cross over to shield the Seven.',
  },
  {
    title: 'Malakai’s Time Mastery & Nyx’s Hordes',
    horizon: 'Escalating Antagonism',
    detail: 'Malzareth’s active training sharpens Malakai’s time-warping while Nyx scales demon summons.',
  },
  {
    title: 'The Realm Convergence',
    horizon: 'Major Future Arc',
    detail: 'Weakening barriers pull dragons, ogres, and creatures from every mythological tradition onto Earth — Ferrothyn is only the first.',
  },
];
