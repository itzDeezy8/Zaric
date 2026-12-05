import type { CharacterVisualAnchor } from './types.ts';

export interface SeedChapterInput {
  bookNumber: number;
  chapterNumber: number;
  partLabel: string;
  title: string;
  povCharacter: string;
  content: string;
}

const NOW = new Date().toISOString();

export const DEFAULT_CHARACTER_ANCHORS: CharacterVisualAnchor[] = [
  {
    id: 'zaric',
    characterName: 'Zaric',
    canonicalImageUrl: '/api/book-series/art/anchor_zaric.jpg',
    faceAndBodyLock:
      'Black young man, 5\'11", lean athletic slim build (~165 lbs), narrow shoulders that fill neatly, short tightly coiled fade haircut, sharp expressive jawline, deep near-black eyes with a subtle violet-purple undertone under intensity, warm rich brown skin tone.',
    defaultWardrobe: 'Clean fitted streetwear jacket or utility work shirt, subtle galaxy-purple static shimmer when charged.',
    preferredPose: 'standing',
    moodKeywords: ['determined', 'storm-charged', 'grounded'],
    paletteTheme: 'Galaxy Stormlight',
    paletteColors: ['#a855f7', '#6d28d9', '#f59e0b'],
    lockedFromNote: 'Locked to first canonical Zaric portrait (face & build preserved across all outfits/sceneries).',
    updatedAt: NOW,
  },
  {
    id: 'marina',
    characterName: 'Marina',
    canonicalImageUrl: '/api/book-series/art/anchor_marina.jpg',
    faceAndBodyLock:
      'Dark Elf woman, tall slender agile athletic build, deep cool river-stone complexion, long heavy dark hair, pointed elven ears, composed dark eyes catching violet/moonlit glints, poised calm facial symmetry.',
    defaultWardrobe: 'Sleek fitted dark traveler coat or river-runner attire, faint water sheen around hands.',
    preferredPose: 'standing',
    moodKeywords: ['serene', 'tidal-poise', 'watchful'],
    paletteTheme: 'Moonlit Tide',
    paletteColors: ['#06b6d4', '#0f766e', '#a5f3fc'],
    lockedFromNote: 'Locked to first canonical Marina portrait (face & build preserved across all outfits/sceneries).',
    updatedAt: NOW,
  },
  {
    id: 'malakai',
    characterName: 'Malakai',
    canonicalImageUrl: '/api/book-series/art/anchor_malakai.jpg',
    faceAndBodyLock:
      'Young man (~5\'11"–6\'0"), wiry-taut athletic build, slightly sharper angular brow and guarded heavy-lidded eyes matching his boyhood face, dark hair, guarded intense expression with quiet weight.',
    defaultWardrobe: 'Dark layered street hoodie or fitted long dark coat with faint clockwork-shadow mist around shoulders.',
    preferredPose: 'combat',
    moodKeywords: ['defiant', 'chrono-rift', 'guarded'],
    paletteTheme: 'Crimson Fracture',
    paletteColors: ['#ef4444', '#7f1d1d', '#f43f5e'],
    lockedFromNote: 'Locked to first canonical Malakai portrait (face & build preserved across all outfits/sceneries).',
    updatedAt: NOW,
  },
  {
    id: 'ferrothyn',
    characterName: 'Ferrothyn',
    canonicalImageUrl: '/api/book-series/art/anchor_ferrothyn.jpg',
    faceAndBodyLock:
      'Ancient iron-scaled dragon with broad layered dark-gunmetal armor plates, sharp horn crest, intelligent glowing pale-white/amber eyes, powerful heavy chest and tail (able to scale from large hound size to massive winged war-dragon while keeping identical head/horns/scales).',
    defaultWardrobe: 'Natural forged dark-iron scales catching stormlight.',
    preferredPose: 'standing',
    moodKeywords: ['ancient', 'forged-iron', 'protective'],
    paletteTheme: 'Forged Gunmetal',
    paletteColors: ['#94a3b8', '#334155', '#fbbf24'],
    lockedFromNote: 'Locked to first canonical Ferrothyn creature design.',
    updatedAt: NOW,
  },
  {
    id: 'igniss',
    characterName: 'Igniss',
    canonicalImageUrl: '/api/book-series/art/anchor_igniss.jpg',
    faceAndBodyLock:
      'Broad-shouldered athletic man, square confident jaw, warm tanned complexion, tousled dark hair, charismatic half-grin, expressive intense eyes.',
    defaultWardrobe: 'Rolled-sleeve canvas work jacket over dark tee, faint heat shimmer around forearms.',
    preferredPose: 'combat',
    moodKeywords: ['fiery', 'relentless', 'kinetic'],
    paletteTheme: 'Solar Ember',
    paletteColors: ['#f97316', '#dc2626', '#fde047'],
    lockedFromNote: 'Locked to canonical Igniss portrait.',
    updatedAt: NOW,
  },
  {
    id: 'terran',
    characterName: 'Terran',
    canonicalImageUrl: '/api/book-series/art/anchor_terran.jpg',
    faceAndBodyLock:
      'Shorter, stocky densely built powerhouse man with thick shoulders, calloused wide farmer/mason hands, weathered steady face, close-cropped beard/hair.',
    defaultWardrobe: 'Heavy rugged canvas work shirt and worn boots.',
    preferredPose: 'standing',
    moodKeywords: ['steadfast', 'granite', 'protective'],
    paletteTheme: 'Ochre Bastion',
    paletteColors: ['#d97706', '#78350f', '#a8a29e'],
    lockedFromNote: 'Locked to canonical Terran portrait.',
    updatedAt: NOW,
  },
  {
    id: 'gale',
    characterName: 'Gale',
    canonicalImageUrl: '/api/book-series/art/anchor_gale.jpg',
    faceAndBodyLock:
      'Wiry, lithe agile young woman with wind-swept mid-length hair always slightly moving, sharp lively eyes, quick expressive grin.',
    defaultWardrobe: 'Lightweight cropped windbreaker and athletic cargo pants.',
    preferredPose: 'running',
    moodKeywords: ['agile', 'skybound', 'optimistic'],
    paletteTheme: 'Zephyr Horizon',
    paletteColors: ['#38bdf8', '#0284c7', '#e0f2fe'],
    lockedFromNote: 'Locked to canonical Gale portrait.',
    updatedAt: NOW,
  },
  {
    id: 'solene',
    characterName: 'Solene',
    canonicalImageUrl: '/api/book-series/art/anchor_solene.jpg',
    faceAndBodyLock:
      'Graceful young woman with luminous warm complexion, poised upright posture, sculpted features accustomed to cameras, tired earnest eyes behind golden aura.',
    defaultWardrobe: 'Tailored crisp white-and-gold heroic coat or formal public-hero mantle.',
    preferredPose: 'standing',
    moodKeywords: ['radiant', 'earnest', 'stately'],
    paletteTheme: 'Sunlit Ivory',
    paletteColors: ['#fde047', '#eab308', '#fef9c3'],
    lockedFromNote: 'Locked to canonical Solene portrait.',
    updatedAt: NOW,
  },
  {
    id: 'kael',
    characterName: 'Kael',
    canonicalImageUrl: '/api/book-series/art/anchor_kael.jpg',
    faceAndBodyLock:
      'Lean teenage/young-adult boy, slight frame, guarded wary eyes beneath heavy brows, pale/muted complexion, shadowed cheekbones.',
    defaultWardrobe: 'Oversized dark zip-hoodie worn with hood half-up; paired with shadow-panther Umbros at his leg.',
    preferredPose: 'standing',
    moodKeywords: ['conflicted', 'shadow-veiled', 'watchful'],
    paletteTheme: 'Umbral Indigo',
    paletteColors: ['#6366f1', '#312e81', '#1e1b4b'],
    lockedFromNote: 'Locked to canonical Kael portrait.',
    updatedAt: NOW,
  },
  {
    id: 'vexa',
    characterName: 'Vexa',
    canonicalImageUrl: '/api/book-series/art/anchor_vexa.jpg',
    faceAndBodyLock:
      'Sharp-eyed lithe woman, high cheekbones, faint iridescent emerald-green undertone catching light on her skin, nails filed to subtle points, composed sly expression.',
    defaultWardrobe: 'Sleek dark asymmetrical leather/utility jacket.',
    preferredPose: 'standing',
    moodKeywords: ['calculating', 'venomous', 'poised'],
    paletteTheme: 'Emerald Venom',
    paletteColors: ['#10b981', '#065f46', '#6ee7b7'],
    lockedFromNote: 'Locked to canonical Vexa portrait.',
    updatedAt: NOW,
  },
  {
    id: 'drayce',
    characterName: 'Drayce',
    canonicalImageUrl: '/api/book-series/art/anchor_drayce.jpg',
    faceAndBodyLock:
      'Tall lean cold-eyed man, severe angular jawline, gaunt sharp cheekbones, pale frosty demeanor, unblinking gaze.',
    defaultWardrobe: 'Long dark utility coat with frost-rimmed knife at hand.',
    preferredPose: 'combat',
    moodKeywords: ['glacial', 'exacting', 'imperial'],
    paletteTheme: 'Permafrost Blue',
    paletteColors: ['#60a5fa', '#1e3a8a', '#dbeafe'],
    lockedFromNote: 'Locked to canonical Drayce portrait.',
    updatedAt: NOW,
  },
  {
    id: 'morrik',
    characterName: 'Morrik',
    canonicalImageUrl: '/api/book-series/art/anchor_morrik.jpg',
    faceAndBodyLock:
      'Hulking overly broad giant build, thick heavy brow, slate-sheened skin that looks slightly semi-solid/dense, heavy jaw.',
    defaultWardrobe: 'Heavy dark industrial vest and reinforced boots.',
    preferredPose: 'combat',
    moodKeywords: ['imposing', 'corrosive', 'relentless'],
    paletteTheme: 'Acidic Mire',
    paletteColors: ['#84cc16', '#3f6212', '#d9f99d'],
    lockedFromNote: 'Locked to canonical Morrik portrait.',
    updatedAt: NOW,
  },
  {
    id: 'fennik',
    characterName: 'Fennik',
    canonicalImageUrl: '/api/book-series/art/anchor_fennik.jpg',
    faceAndBodyLock:
      'Wiry thin sharp-featured man, observant dark eyes, neat trim hair, calm calculating posture.',
    defaultWardrobe: 'Dark tailored vest/coat with ledger pocket.',
    preferredPose: 'standing',
    moodKeywords: ['mercenary', 'sharp', 'heavy-gravity'],
    paletteTheme: 'Gilded Iron',
    paletteColors: ['#f59e0b', '#78350f', '#fde68a'],
    lockedFromNote: 'Locked to canonical Fennik portrait.',
    updatedAt: NOW,
  },
  {
    id: 'corbin',
    characterName: 'Corbin',
    canonicalImageUrl: '/api/book-series/art/anchor_corbin.jpg',
    faceAndBodyLock:
      'Medium-lean eerily still man, unreadable calm eyes, hollow quiet facial expression, unnervingly steady stance.',
    defaultWardrobe: 'Muted dark button shirt and plain coat.',
    preferredPose: 'standing',
    moodKeywords: ['eclipsed', 'weary', 'still'],
    paletteTheme: 'Total Eclipse',
    paletteColors: ['#8b5cf6', '#2e1065', '#4c1d95'],
    lockedFromNote: 'Locked to canonical Corbin portrait.',
    updatedAt: NOW,
  },
  {
    id: 'nyx',
    characterName: 'Nyx',
    canonicalImageUrl: '/api/book-series/art/anchor_nyx.jpg',
    faceAndBodyLock:
      'Sleek otherworldly young demon-born figure, angular violet-magenta eyes with slit pupils, razor-sharp silhouette, faint void rift embers swirling around wrists.',
    defaultWardrobe: 'Torn-hem obsidian void mantle with rift-thread trim.',
    preferredPose: 'combat',
    moodKeywords: ['theatrical', 'void-born', 'chaotic'],
    paletteTheme: 'Abyssal Magenta',
    paletteColors: ['#ec4899', '#831843', '#f472b6'],
    lockedFromNote: 'Locked to canonical Nyx portrait.',
    updatedAt: NOW,
  },
  {
    id: 'malzareth',
    characterName: 'Malzareth',
    canonicalImageUrl: '/api/book-series/art/anchor_malzareth.jpg',
    faceAndBodyLock:
      'Tall commanding figure whose jaw and eyes unmistakably mirror Malakai—both ancient and ageless at once, edges of silhouette subtly bending ambient light.',
    defaultWardrobe: 'Long tailored coat the color of a closed door (obsidian-charcoal), untouched by rain.',
    preferredPose: 'standing',
    moodKeywords: ['ageless', 'sovereign', 'inevitable'],
    paletteTheme: 'Obsidian Rift',
    paletteColors: ['#be123c', '#4c0519', '#fda4af'],
    lockedFromNote: 'Locked to canonical Malzareth portrait.',
    updatedAt: NOW,
  },
  {
    id: 'odessa',
    characterName: 'Odessa',
    canonicalImageUrl: '/api/book-series/art/anchor_odessa.jpg',
    faceAndBodyLock:
      'Warm Black Southern mother in her late 40s, loving resolute eyes, expressive brows, full warm smile, sturdy welcoming build.',
    defaultWardrobe: 'House dress and worn cotton kitchen apron.',
    preferredPose: 'standing',
    moodKeywords: ['warm', 'matriarchal', 'resolute'],
    paletteTheme: 'Porchlight Amber',
    paletteColors: ['#f59e0b', '#92400e', '#fef3c7'],
    lockedFromNote: 'Locked to canonical Odessa portrait.',
    updatedAt: NOW,
  },
  {
    id: 'elias',
    characterName: 'Elias',
    canonicalImageUrl: '/api/book-series/art/anchor_elias.jpg',
    faceAndBodyLock:
      'Weathered Black Mississippi farmer in his early 50s, tall broad steady shoulders matching Zaric’s jaw, big calloused cracked working hands, calm deep eyes.',
    defaultWardrobe: 'Button-up flannel or Sunday shirt, worn work trousers.',
    preferredPose: 'standing',
    moodKeywords: ['steady', 'faithful', 'enduring'],
    paletteTheme: 'Red Clay Dawn',
    paletteColors: ['#d97706', '#451a03', '#fed7aa'],
    lockedFromNote: 'Locked to canonical Elias portrait.',
    updatedAt: NOW,
  },
  {
    id: 'denise',
    characterName: 'Denise',
    canonicalImageUrl: '/api/book-series/art/anchor_denise.jpg',
    faceAndBodyLock:
      'Tired, fiercely loving mother in her 40s, slight worn frame carrying years of double shifts, worried watchful eyes echoing Malakai’s.',
    defaultWardrobe: 'Plant shift cardigan/scrub top or modest coat clutching her handbag.',
    preferredPose: 'standing',
    moodKeywords: ['sacrificial', 'protective', 'weary'],
    paletteTheme: 'Dusk Indigo',
    paletteColors: ['#64748b', '#1e293b', '#cbd5e1'],
    lockedFromNote: 'Locked to canonical Denise portrait.',
    updatedAt: NOW,
  },
];

export const BOOK_ONE_SEED_CHAPTERS: SeedChapterInput[] = [
  {
    bookNumber: 1,
    chapterNumber: 1,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'Two Boys and a Storm Coming',
    povCharacter: 'Zaric',
    content: `Two boys and one bike with a busted chain, racing nowhere just to feel like they were going somewhere. One of them will end up king of nothing. One of them will end up king of everything. Neither of them knows it yet, they’re just hungry, and it’s almost supper time.

SCENE ONE — Mercy Row, Late Afternoon

The heat sat different in July, thick enough to chew, the kind that made the dogs lie flat in whatever shade they could steal and made grown men slow their talk down on the porch steps like even words cost too much energy to rush. Cicadas droned in the tall grass at the edge of the road, a sound so constant it had stopped being noise and started being silence.

Zaric didn’t feel the heat. Not really. Ten years old and already the kind of restless that made his mama call him “a whole storm in tennis shoes,” he was halfway down Mercy Row before Malakai even got his bike off the kickstand.

The bike itself was a hand-me-down, chain rusted, one pedal held on with electrical tape, but Zaric rode it like it was the fastest thing on Earth, standing up on the pedals, elbows out, dust rising gold behind him where the evening light cut low and long across the dirt road.

“You cheat every time!” Malakai hollered, finally pedaling hard to catch up, his own bike newer but heavier, harder to get moving.

“Can’t cheat if you slow,” Zaric shot back, laughing, not even looking behind him to check how far back his boy was.

That was the thing about the two of them, had been since they were six years old, when Malakai’s mama started dropping him off at Mother Ruth’s church on Sundays because it was easier than finding a sitter while she worked doubles at the plant. Zaric was faith and feet, always running toward something, sure of where he was headed even when he had no reason to be. Malakai was watching and waiting, always a half-step behind, learning the shape of the world by studying how Zaric moved through it first.

They didn’t have much. Neither of their families did. Malakai’s house was smaller, quieter in the wrong way, the kind of quiet that came from a mother stretched too thin and a father who wasn’t in the picture at all. Zaric’s house was loud, crowded, full of siblings and gospel music on Sunday mornings and a daddy who worked the fields from sunup and still had enough left in him most evenings to toss a football in the yard.

But on the road between their two houses, none of that mattered. They had each other, the block, and a kind of loyalty that didn’t need words, the kind you only get from growing up broke together, sharing the last piece of cornbread without either boy mentioning it was the last piece.

Zaric didn’t know, racing his best friend down a dirt road under a sky about to split open with a summer storm, that something in his blood had just started paying attention.

He felt it first as an itch behind his sternum, small, strange, gone as fast as it came. He didn’t think anything of it. Kids don’t. The sky cracked open above them, thunder rolling low across the fields, and Zaric let out a whoop like the storm itself was cheering him on.

Malakai caught up just as the first fat drops of rain started falling, cutting dark circles into the dust.

“You’re gonna get us both struck by lightning, racing in a storm like a fool,” Malakai said, breathless, grinning anyway, rain starting to plaster his hair to his forehead.

Zaric grinned back, rain running down his face, utterly unaware of how close to true that sentence actually was, and how far from a joke it would eventually become.

They rode the rest of the way home slow, soaked through, laughing about nothing in particular, the kind of laughter that only exists between two people who haven’t yet learned the world can take things from you.

SCENE TWO — Zaric’s House, That Evening

The porch light was already on by the time they got back, moths gathering in its yellow glow. Zaric’s mother, Odessa, stood in the doorway with her arms crossed, trying and failing to look stern at two soaking-wet boys grinning up at her from the yard.

“Look at you two. Caught in a storm like you don’t have sense God gave a goose.” She shook her head, but she was already reaching for towels.

Inside, the house smelled like fried okra and cornbread. Zaric’s younger sisters, Tanya and Reece, were sprawled on the living room floor doing homework in front of a small television with rabbit-ear antennas, the volume too low to actually hear over their bickering. Zaric’s father, Elias, sat at the kitchen table reading a worn Bible with a coffee mug going cold beside it, a nightly ritual as steady as the sunrise.

“Malakai, your mama know you’re staying for supper?” Odessa called out, already setting an extra plate without waiting for the answer.

“She’s working late, Miss Odessa,” Malakai said quietly, and something flickered behind his eyes when he said it, quick, gone, easy to miss if you weren’t looking.

Zaric was looking. He always was, when it came to Malakai. He didn’t say anything about it. Just bumped his shoulder against his friend’s on the way to the table, the kind of gesture that said I got you without needing a single word for it.

Supper was loud in the way Zaric’s house was always loud, his father asking about their day, his mother threatening to tan somebody’s hide if they didn’t stop kicking each other under the table, the girls giggling at something only they found funny. Malakai ate slow, quiet, soaking in the noise like it was something he could store up and take home with him.

After the plates were cleared, Elias called Zaric and Malakai over before evening prayers, the way he did most nights when Malakai stayed late enough.

“Bow your heads,” Elias said, and even the girls went still.

The prayer was simple, thanks for the food, thanks for the day, a request for safe travels through the coming storm season, a blessing over the whole house “and everyone in it,” which Elias always said with a look toward Malakai, making sure the boy knew he was included in that, every single time.

Malakai’s throat worked like he was swallowing something bigger than words. He never said much during prayers. He just closed his eyes tight and listened, like he was trying to memorize the sound of being wanted somewhere.

SCENE THREE — Walking Malakai Home

The rain had passed by the time Zaric walked Malakai the four blocks back to his house, lightning still flickering distant and silent on the horizon, the storm moving off toward the next county.

“Your pops always do that,” Malakai said eventually. “Say my name in the prayer like that.”

“That’s ‘cause you’re supposed to be there,” Zaric said, like it was the simplest fact in the world. “You’re basically my brother.”

Malakai didn’t answer right away. He kicked a rock down the road, watched it skitter into the ditch.

“Sometimes I wonder what it’s like,” he said finally, “having a house that feels like that. Loud. Full. Somebody always home.”

“You could come around more.”

“I do come around more.”

“More than more, then.”

That got a real laugh out of Malakai, quick, surprised, like Zaric had caught him off guard with something kind. They walked the rest of the way in comfortable silence, the kind two boys can share when neither one needs to fill it.

Malakai’s house sat dark except for the porch light, his mother’s car not yet back in the driveway. He paused at the gate, looking back at Zaric.

“Race you tomorrow. Same time.”

“You’re gonna lose again.”

“One day I won’t.”

Zaric grinned, already turning to head home. “One day, maybe.”

He didn’t look back to see Malakai still standing at the gate long after he’d gone, staring up at the sky where the lightning still flickered, something unreadable in his face, not quite jealousy yet, not quite anything with a name. Just a boy standing alone in the dark, watching a storm move away from him, wondering, for reasons he couldn’t explain, if it was ever going to notice him too.

Somewhere in a realm that doesn’t answer to clocks, something ancient turned its head toward Earth for the first time in three hundred years.

It had been listening for a heartbeat like that one. It just hadn’t expected to find it in a ten-year-old boy racing his best friend home in the rain,

or to find, standing so close beside him, a second heartbeat entirely, already learning to want what wasn’t his to have.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 2,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'The Night Malakai Went Quiet',
    povCharacter: 'Malakai',
    content: `There’s a kind of dark that doesn’t come from the sun going down. It comes from somewhere older, rising up through a body like floodwater through a floorboard, quiet, patient, certain it will find a way in whether the house is ready for it or not.

SCENE ONE — Malakai’s House, Past Midnight

The house was silent except for the hum of a window unit fighting a losing battle against the summer heat. Malakai’s mother, Denise, wasn’t home yet, a double shift bleeding into a triple, the way it did more nights than not lately. He was twelve now, old enough to be left alone, young enough that the silence still felt too big for the house to hold.

He couldn’t sleep. Hadn’t been able to for almost a week, not since the headaches started, small at first, a dull pressure behind his eyes that came and went, until tonight, when it didn’t go.

He sat up in bed in the dark, sweat cooling on his skin despite the box fan aimed straight at him, and pressed the heels of his hands against his eyes hard enough to see sparks.

Something’s wrong with me.

The thought arrived clean and certain, the way true things sometimes do in the middle of the night when there’s no one around to talk you out of them.

The room seemed to tilt, just slightly, like the walls had taken a breath they didn’t let back out. Malakai’s ears popped. For one impossible second, the glow-in-the-dark stars on his ceiling, stuck up there years ago by a mother who used to have more time for things like that, seemed to dim, like something had reached up and covered them with a hand.

Then it passed. The room was just a room again. The fan hummed. The stars glowed faint green like always.

Malakai sat there a long time, heart hammering, telling himself it was nothing. A bad dream he didn’t remember starting. The heat playing tricks. Anything but the truth his body already half-understood and his mind wasn’t ready to hold yet.

SCENE TWO — The Kitchen, Same Night

He got up eventually, thirsty, the kind of dry-mouthed that comes after fear even when you won’t admit you were afraid. The kitchen light flickered when he flipped the switch, once, twice, before catching.

He filled a glass at the sink, staring out the dark window at nothing, at his own tired reflection layered over the black yard outside.

For just a moment, so brief he’d spend years afterward wondering if he’d imagined it, his reflection didn’t match him. The eyes looking back were wrong. Not human wrong. Not sick wrong. Other wrong, in a way that made every hair on his arms rise at once.

The glass slipped from his hand and shattered against the linoleum.

“Malakai?”

His mother’s voice, sudden, from the front door. She was finally home, keys still in hand, dropping her bag the second she saw the look on her son’s face.

“Baby, what happened?” She was across the kitchen in three steps, careful of the glass, hands on his shoulders, searching his face.

“I’m fine,” Malakai said, too fast, voice not quite steady. “Just, dropped it. Wasn’t paying attention.”

Denise studied him a moment longer than the excuse deserved. Mothers usually do.

“You’ve been having those headaches again.”

“They’re gone now.”

“Malakai—”

“I said I’m fine, Mama.” Sharper than he meant it. He saw the hurt flicker across her face before she covered it, the way she covered most things.

“Okay,” she said softly, already reaching for the broom instead of pushing further, too tired from her shift to fight a battle she didn’t understand yet. “Okay, baby. Get some sleep.”

He lay awake long after her bedroom door clicked shut, replaying the reflection in the window over and over, trying to convince himself it hadn’t been real, half-succeeding, the way people do with things too frightening to fully believe.

SCENE THREE — The Next Morning, Mercy Row

By the time he met Zaric on the road the next day, the night before already felt like something from a fever dream, distant, unreal, easier to fold up small and put away than to look at directly.

“You good?” Zaric asked, studying him the way he always did, missing nothing. “You look like you didn’t sleep.”

“Didn’t,” Malakai admitted. “Heat’s wild in my room.”

Zaric accepted it easily, the way you accept things from someone you trust completely, and the two of them fell into their usual rhythm, walking, talking about nothing, planning who’d win the next race.

But something had shifted, small and silent, underneath the surface of the friendship neither of them could name yet. Zaric didn’t know his best friend had seen something in a dark window that didn’t belong to this world. Malakai didn’t know how to tell him, didn’t fully understand it himself, and some instinct, old, protective, already faintly ashamed, told him to bury it instead.

It was the first secret he’d ever kept from Zaric.

It would not be the last.

SCENE FOUR — The Space Between

Zaric was at home, tangled in his own sheets, dreaming about nothing in particular, when the dream turned wrong.

One second he was half-asleep. The next, there was no bed under him, no ground at all, just a pressure under his feet like standing on something that hadn’t decided yet whether to be solid. The dark here didn’t sit still. It moved, slow and deliberate, breathing along with him.

“Zaric?”

Malakai’s voice, close by, thin with a fear Zaric had never heard from him before. He turned, or did whatever passed for turning in a place with no clear up or down, and found his best friend a few feet away, looking as lost and disoriented as he felt.

“Kai, where—”

“I don’t know, man. I was asleep—”

There you both are.

The voice came from everywhere and nowhere, low and patient, old in a way that made “old” feel like the wrong word, old the way a wound is old right before it starts to matter.

Something shifted in the dark ahead of them, shapes peeling themselves free of it, three of them, maybe four, low and hunched and wrong, moving on too many joints, eyes like dying coals.

“Zaric.” Malakai’s voice had gone tight. “Those things are coming toward us.”

“I see them.”

Neither of them had a weapon. Neither had ever needed one. But the closest shape lunged, faster than anything that size should move, and Zaric’s body reacted before his mind caught up, a burst of speed tearing through him like his blood had turned electric, yanking him sideways out of the creature’s path so fast the world blurred at the edges.

“What, how did you—” Malakai didn’t get to finish. A second shape came at him low, and something in him answered too, the dark around his hands thickening, gathering, lashing out on instinct and knocking the creature backward like it had hit a wall that wasn’t there a second before.

Neither of them understood what was happening to their own bodies. They just fought, the way anything fights when cornered. Zaric a blur of motion, faster than fear, dragging creatures off Malakai before they could land a hit; Malakai’s shadow lashing out wherever his panic pointed it, again and again, some part of him horrified at how natural it felt.

Interesting, the voice said, almost amused, watching them tear through its creatures like it had expected nothing less. Not yet, then. But soon.

The last creature dissolved mid-lunge, like a hand had simply erased it. The pressure in the air lifted all at once, the way it does right before a storm breaks.

“Grow first,” the voice said, quieter now, almost, impossibly, fond, and Zaric couldn’t tell if it was speaking to him, to Malakai, or to both of them at once. “Grieve first. I can wait. I have all the time there is.”

SCENE FIVE — Two Bedrooms, Same Morning

Zaric woke tangled in his own sheets, sunlight cutting hard lines across his floor, heart still slamming like he’d been running. His hands were shaking. There was a faint, impossible smell in the room, ozone, like right after lightning strikes close.

He told himself it was a dream. A wild, vivid, impossible dream.

Across town, Malakai woke the same way, soaked in sweat, throat raw like he’d been shouting, his mother already gone to work and the house silent around him. He looked down at his own hands, half-expecting to see the dark still clinging to them.

Nothing there. Just hands. Just a boy who’d slept twelve hours and felt like he hadn’t slept at all.

Neither of them mentioned it to the other that day, or the day after, or for a long time after that, both of them quietly certain the other would think they’d lost their mind, both of them wrong about that in exactly the same way.

But it stayed with them, a low hum under everything, some nights louder than others, always patient, always waiting, exactly the way the voice had promised.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 3,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'Growing Up Fast on a Slow Road',
    povCharacter: 'Zaric',
    content: `Years don’t announce themselves when they change you. They just pile up quiet, one Sunday at a time, until you look up one day and the boy who used to race you home in the rain is standing somewhere you don’t recognize.

SCENE ONE — Church, Age Fourteen

Sunlight came through the stained glass at Mother Ruth’s in broken colors, laying red and gold across the pews. Zaric sat between his sisters, tie too tight, half-listening to the sermon and half-watching Malakai two rows back, arms crossed, eyes somewhere else entirely.

Pastor Whitfield’s voice rolled warm and steady through the sanctuary. “Faith isn’t the absence of struggle, church. Faith is what you hold onto in the struggle.”

Zaric had always taken to it easy, the words settling into him like something he already half-believed before he ever heard them said out loud. He didn’t know yet that he’d need every one of those words later, would need them the way a man needs air.

Malakai heard the same sermon and felt something different, a low, simmering resentment he couldn’t name yet, aimed at nothing in particular. Faith was fine for people whose struggles had an end in sight. His mother worked doubles that never seemed to add up to enough. The headaches still came sometimes, worse now, and no amount of prayer had made them stop.

After service, on the church steps, Zaric caught up to him. “You didn’t sing today.”

“Didn’t feel like it.”

“You never feel like it anymore.”

Malakai shrugged, watching a group of older boys from two streets over lean against a car in the church parking lot, the kind of boys their mothers warned them about, the kind with money that didn’t come from any job anyone could name. One of them, Reggie, caught Malakai’s eye and nodded, just slightly.

Zaric didn’t miss it. “You know Reggie now?”

“Just from around.”

It was the first lie of many, small enough to not really feel like one yet.

SCENE TWO — Sixteen, Two Different Kinds of Nights

By sixteen, the gap between them had widened into something with real shape.

Zaric spent his nights the way he always had, homework at the kitchen table under Elias’s watchful eye, church youth group on Wednesdays, an after-school job bagging groceries to help his mama with the bills, careful and steady in a way that made the older women at church call him “an old soul” like it was the highest compliment they had.

Malakai spent his nights on the corner with Reggie’s crew, learning a different kind of math, how much a package weighed, how much it was worth, how fast you could move if you needed to. He told himself it was temporary. Just until his mother caught a break. Just until things got easier. He believed it the way people believe things they need to be true.

The two of them still saw each other, old habits die slow, but the conversations got shorter, the silences between them heavier.

“You’re gonna get caught up in something you can’t get out of,” Zaric told him one night, the two of them sitting on the hood of Zaric’s daddy’s old truck, stars spread thick overhead.

“Easy for you to say. Your daddy’s home every night. Mine’s been gone since I was three.”

“That’s not—”

“I know it’s not your fault,” Malakai said, quieter now, some of the edge gone out of his voice. “I’m not mad at you, Z. I’m just tired of being the one thing in your life that don’t fit the picture.”

Zaric didn’t have an answer for that. He wasn’t sure there was one.

SCENE THREE — Eighteen, The Night of the Storm Job

The night everything nearly changed for good, Zaric was eighteen, and a storm was rolling in thick and black over the fields, the kind of storm that made even grown men go quiet and check their locks twice.

Malakai showed up at his window past eleven, breathing hard, a look on his face Zaric had never seen before.

“I need you to drive,” Malakai said. “Just drive. That’s it. I’ll owe you forever.”

“Drive where? Kai, it’s the middle of the night—”

“Please, man.” His voice cracked on the word, and that was what did it, not the request itself, but the sound underneath it, a boy asking for help the only way he still knew how.

Zaric drove. He didn’t ask questions he didn’t want the answers to. He sat in his daddy’s truck outside a house he didn’t recognize, engine running, hands sweating on the wheel, praying under his breath the whole time Malakai was inside.

When Malakai came back out, fast, too fast, a bag clutched to his chest, the sky finally broke open above them, thunder cracking close enough to rattle the truck’s windows.

Zaric felt it again, that itch behind his sternum, sharper this time, urgent, like his own blood was trying to warn him about something.

He didn’t understand it yet. He just drove, faster than he should have, getting Malakai home safe before either of them said a word about what had just happened, or what it meant, or how far apart they’d grown without either of them choosing it on purpose.

A storm doesn’t choose sides. It falls the same on every roof on the block, the house full of prayer, and the house that learned to go quiet instead. Two boys raised under the same sky, walking now toward two different kinds of power: one that kneels before it uses its hands, and one that’s starting to forget how to kneel at all.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 4,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'What We Buried Between Us',
    povCharacter: 'Zaric',
    content: `Some things you bury because they’re finished. Some things you bury because you can’t stand to look at them anymore. It takes years, sometimes, to learn the difference.

SCENE ONE — Zaric’s Truck, Just After

Neither of them spoke until they were three streets away from the house, rain hammering the windshield faster than the wipers could clear it.

“What was in the bag, Kai?”

Malakai stared straight ahead, jaw tight. “Don’t ask me that.”

“I just drove you. I got a right to ask.”

“You got a right to drop it,” Malakai snapped, harder than he meant to, and the second it left his mouth something dark flickered at the edges of his vision. There and gone, like static on an old TV. He pressed his palm hard against his own thigh, willing it back down, the way he’d been quietly learning to do for two years now without ever telling anyone why he needed to.

Zaric caught the flicker in his peripheral vision, a shadow that didn’t belong to anything in the truck, gone before he could really look at it. He’d been catching things like that more and more lately. A cold spot in a warm room. A silence that felt heavier than silence should. He’d told himself each time it was nothing. He was running out of times to tell himself that.

“You’re scaring me,” Zaric said quietly. Not an accusation. Just true.

“Then stop looking so hard.”

SCENE TWO — The Old Bury Spot, Two Days Later

There was a place out past the tree line behind Zaric’s house, a flat patch of dirt under a leaning oak where the two of them had buried things since they were seven years old. A cracked marble. A note swearing eternal loyalty written in crayon. A dead bird they’d given a full funeral to, complete with a sermon Zaric badly mimicked from Pastor Whitfield.

It was where they went when something needed to be more than talked about.

Malakai was already there when Zaric arrived, sitting against the oak, a small metal tin in his lap, the same tin they’d used since they were kids, dented now, rust creeping along one edge.

“You didn’t have to come,” Malakai said.

“Yeah, I did.”

Malakai turned the tin over in his hands. “I’m not gonna tell you what’s in the bag from the other night. Not ‘cause I don’t trust you. ‘Cause I don’t want you carrying it. Some things you carry so the people you love don’t have to.”

“That’s not your call to make for me.”

“It’s the only call I got left that means something,” Malakai said, and there was something raw in his voice now, something that had been building for two years and finally found a crack to come through. “You got a whole life waiting on you, Z. Church. Family that shows up. Whatever’s coming for you, and something’s coming, I know it is, I’ve seen it in you same as you probably seen something in me you don’t want to say out loud. You got room to become whatever that is. I don’t got room for anything except making sure my mama don’t have to work herself into the ground.”

“That’s not the only way to fix that.”

“It’s the only way I know.”

They sat with that a long moment, rain-soft ground cool beneath them, years of friendship stretched thin and taut between two very different kinds of desperate.

“I’m scared of what I saw in that truck,” Zaric admitted finally. “The shadow. That wasn’t normal, Kai.”

Malakai’s hands went still on the tin. For one long second, Zaric thought he might actually say it, might finally hand over the truth he’d been carrying alone since he was twelve years old.

Instead, Malakai opened the tin, took something small and folded from inside, a photograph of the two of them at ten years old, soaked to the bone after a bike race, grinning like nothing in the world could touch them, and pressed it into the dirt.

“We bury this one,” he said. “Not ‘cause it’s over between us. ‘Cause I need somewhere to put the version of us that still thinks everything’s simple. I can’t carry that version around anymore. It’s too heavy, watching it not match up to what’s actually happening.”

Zaric didn’t understand it fully, not then. But he helped him dig anyway, both of them quiet, rain starting up soft again overhead, and when the photograph was covered over, neither of them said the thing they both already knew:

Something between them had just been laid to rest, right alongside it.

SCENE THREE — Walking Back

“We’re still good,” Malakai said, as they walked back toward the house, testing the words like he needed to hear himself say them to believe them.

“We’re still good,” Zaric echoed.

Neither of them fully believed it. Both of them needed it to be true badly enough to say it anyway.

Two brothers-by-choice buried a photograph under an old oak tree, thinking they were burying a memory.

What they were actually burying was the last version of themselves, the version that hadn’t yet learned to keep secrets from family.

It would not stay buried forever. Nothing buried between brothers ever really does.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 5,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'Lightning Learns to Run',
    povCharacter: 'Zaric',
    content: `There’s a difference between a gift and a weapon. A gift, you’re given. A weapon, you become, usually in the one second you don’t have time to decide anything at all.

SCENE ONE — Route 9, Six Years Later

Zaric was twenty-four the night the world finally asked him to be more than careful.

He hadn’t seen Malakai in almost a year, not since the funeral, not since the handshake that lasted a beat too long, both of them saying we should catch up and both of them knowing they wouldn’t. Zaric had built a life since then: a steady job doing electrical work (his hands had always been good with wiring, though he never let himself examine too closely why that felt so natural), Sunday mornings still spent in the same pew, Pastor Whitfield’s sermons landing different now that Zaric was old enough to have real struggles to hold them against.

He was driving home from a late job on Route 9, radio low, when the first scream cut through the night.

He pulled over on instinct before his mind had even caught up to what he was doing, an old habit from a father who raised him to stop for anybody in trouble, no questions first.

The scene in his headlights didn’t make sense. A car, flipped on its side in the ditch, smoke curling from the hood. And standing over it, silhouetted against the moon, something that was not a person, tall, wrong-jointed, skin like wet slate, eyes like dying coals.

Zaric’s whole body went cold with recognition before his mind could explain why.

He’d seen this before. Years ago. In a place with no ground.

SCENE TWO — What His Body Already Knew

The creature turned toward the wrecked car, toward a woman crawling free of the wreckage, blood on her forehead, too dazed to run.

Zaric didn’t decide to move. His body simply went, faster than thought, faster than fear, the world blurring at the edges exactly the way it had in that dark place six years ago, except this time there was no waking up from it, no telling himself it had been a dream.

He hit the creature at a speed that shouldn’t have been possible for a human body, knocking it clear of the woman, both of them tumbling into the wet grass at the roadside. Sparks, actual sparks, a deep galaxy-purple, crackling like starlight compressed too tight, jumped off his skin where he’d made contact, like his whole body had turned into a live wire.

The creature shrieked, a sound like metal tearing, and came at him again.

Zaric ran.

Not away, around. A full circle, faster than the creature could track, until the world blurred into a ring of light and the creature stood confused at its center, snarling at nothing, unable to find him even though he was right there, moving too fast for its eyes to hold.

This is real, he thought, distantly, almost calm in the middle of the impossible. This has always been real.

He struck from behind, not fists, not anything he chose consciously, just raw current pouring out through his hands the way water pours downhill, because it has nowhere else to go. The creature convulsed, screeched once more, and came apart into ash and static, scattering into the night like a held breath finally released.

SCENE THREE — The Woman in the Ditch

Silence rushed back in all at once, crickets, the ticking of the flipped car’s engine cooling, his own ragged breathing. Zaric’s hands were still sparking faintly, and it took him a long moment to make them stop, the way you’d force your fists to unclench after a fight you didn’t remember agreeing to.

The woman was staring at him, still on the ground, blood on her forehead, eyes wide with a fear that had nothing to do with the wrecked car anymore.

“What—” Her voice shook. “What are you?”

Zaric didn’t have an answer. Not one he understood himself yet.

“I’m gonna call for help,” he said instead, voice steadier than he felt, already reaching for his phone with hands that hadn’t fully stopped trembling. “You’re gonna be okay.”

She flinched when his fingers brushed her arm, static still humming faintly under his skin, and Zaric felt something settle into him then, heavy, permanent, impossible to unfeel once it landed.

Whatever he was, the world had just found out about it. And there was no putting it back where it came from.

Somewhere far above the ditch, the fields, the flipped car, a sky that had been waiting twenty-four years finally exhaled,

not relief exactly, something closer to recognition, the way a father watches a son take his first real steps and knows, all at once, that walking was only ever practice for the running still to come.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 6,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'The Girl Who Wasn’t From Here',
    povCharacter: 'Zaric',
    content: `Water doesn’t announce itself when it enters a room. It just finds the lowest point and fills it, patient, certain, in no hurry at all, which is a strange way to describe a girl, until you meet one who moves exactly like that.

SCENE ONE — The Diner Off Route 9, Three Nights Later

Zaric hadn’t slept right since the ditch. He kept replaying it, the sparks off his own skin, the woman’s face when she asked what are you, the ash where a monster used to be. He didn’t have anyone to tell. Church didn’t have a category for this. His parents would worry themselves sick. And Malakai. Malakai was a name he still flinched from, a door he hadn’t worked up the nerve to knock on again.

So he sat alone at the counter of the all-night diner off Route 9, black coffee going cold in front of him, when the bell over the door chimed and a woman walked in soaked to the skin despite the fact that it hadn’t rained in four days.

She was striking in a way that took a second to place, skin a deep, cool undertone like river stone, dark hair damp and heavy down her back, eyes so dark they read almost violet under the diner’s fluorescent lights. She moved like she was used to being looked at and had long since stopped caring.

She sat two stools down from him, ordered water, just water, nothing else, and studied him with an openness that felt less like flirtation and more like assessment.

“You’re the one from the ditch on Route 9,” she said. Not a question.

Zaric went very still. “How do you know about that?”

“Because I felt it,” she said simply. “Three nights ago. Something tore through the barrier hard enough to ripple all the way to the coast. I’ve been tracing it since.” She tilted her head slightly, studying the faint galaxy-purple static still occasionally crackling faint under his skin when his emotions ran hot, something he hadn’t even fully noticed himself yet. “You’re not from the Realm. You’re something else. Something new.”

SCENE TWO — What She Told Him

Her name was Marina. She didn’t explain much more than that at first, not what she was, not where she was from, just that she’d grown up somewhere far from anything Zaric would recognize, raised by people who’d taught her early that her own kind didn’t always trust her either.

“Dark elf,” she said eventually, watching his face carefully for the flinch she’d clearly learned to expect. “Most surface folk hear that and think the worst before they even meet you.”

“I don’t know enough to think anything yet,” Zaric admitted. “Three nights ago I thought monsters were something my imagination made up when I couldn’t sleep.”

That got the ghost of a smile out of her, small, real, gone quickly. “Welcome to knowing better.”

She told him, carefully, in pieces, about the cracks between realms, the demon world bleeding through in places, lesser creatures slipping across when the barrier thinned, hunters like her who spent their lives tracking the tears before they widened into something worse. She didn’t tell him everything. He could feel the shape of what she was holding back, same as he could feel his own held-back truths sitting heavy in his chest.

“What are you, exactly?” she asked, finally, direct as still water suddenly running fast.

“I don’t know,” Zaric said, and for the first time in three days, saying it out loud didn’t feel like drowning. “But whatever it is, it’s real. And it’s not going away.”

“No,” Marina agreed, something almost gentle under the bluntness. “It never does, once it starts.”

SCENE THREE — Outside, After

They stood outside the diner a long while after, neither ready to end the conversation, the night quiet around them except for the hum of the diner’s sign and the distant sound of a freight train somewhere past the tree line.

“I’m going to need to know more about what happened to you,” Marina said. “Not tonight. But soon. Whatever you are, Zaric, it’s not an accident. Things like this don’t happen to just anybody.”

“How do you know my name? I never told you.”

“You didn’t have to.” A small, private smile. “I make it my business to know things before they’re offered. Occupational habit.”

She turned to go, and something in Zaric, the same instinct that had once made him stop the truck for a stranger in a ditch, made him call after her.

“Will I see you again?”

Marina glanced back over her shoulder, dark eyes catching the neon glow of the diner sign, unreadable and steady all at once.

“You will,” she said. “Sooner than you think.”

She was gone before he could ask how she knew that too, melted into the dark past the treeline like water finding its way downhill, leaving him standing alone in the parking lot with more questions than he’d walked in with, and, for the first time in days, something that felt almost like hope sitting alongside them.

Two currents don’t choose to meet. They’re pulled, by slope, by gravity, by the shape of the ground beneath them, until the point where they were always going to collide arrives exactly on time, disguised the whole way there as coincidence.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 7,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'What the Water Teaches',
    povCharacter: 'Zaric',
    content: `Some things can’t be taught by telling. They have to be shown, patiently, over and over, by someone willing to stand close enough to catch you when the lesson doesn’t land right the first ten times.

SCENE ONE — The Riverbank, One Week Later

Marina found him again exactly where she said she would, sooner than he expected, at a stretch of river past the tree line where the water ran slow and dark under overhanging branches.

“You’ve been careful,” she said, by way of greeting, watching him approach. “No more sparks in public. No more ditches.”

“Trying not to hurt anybody before I understand what I am.”

“Good instinct.” She gestured for him to sit on a flat rock near the water’s edge. “Bad long-term plan. Whatever tore through the barrier that night didn’t stop tearing. More will come. You can either learn to meet them ready, or keep getting lucky in ditches until luck runs out.”

“So teach me.”

Marina studied him a long moment, the same assessing look from the diner, except softer now, like she’d already decided something about him she hadn’t said out loud yet.

“That’s what I’m offering,” she said. “I’ve trained others before you. None of them demigods. None of them quite like you. But power is power, underneath. It listens to the same things: discipline, patience, and knowing exactly what you’re willing to protect.”

SCENE TWO — First Lesson

She started simple, grounding exercises, breath work, teaching him to feel the current of his own power the way she felt the pull of every body of water within miles. Zaric was a quick study in some ways and hopeless in others; his instinct was always to move, to solve everything with speed, and Marina spent the better part of an hour just getting him to sit still enough to feel what was happening underneath his own skin.

“Lightning doesn’t rush,” she told him, patient even as he fidgeted for the fifth time. “It arrives. There’s a difference. Rushing is fear moving your body. Arriving is choice.”

“Feels the same from in here.”

“It’s not. You’ll know the difference once you feel it.”

By the third session, something shifted. Zaric managed to hold a small, contained arc of static between his palms for almost a full minute without it escaping into wild sparks, his first real taste of control instead of pure reaction.

Marina’s smile, when it came, was rare enough that he found himself watching for it the way you watch for sun breaking through cloud cover.

“There,” she said. “That’s the beginning.”

SCENE THREE — The Summoning, Discovered by Accident

It happened three weeks in, not because Marina planned it, but because Zaric’s control slipped during a harder exercise and something in him reached for more than lightning to catch himself with.

He was mid-fall, having lost his footing on the riverbank, lightning crackling uselessly around him with nothing to strike, when instinct pulled from somewhere deeper, older, a thread he didn’t know he carried. The air split with a sound like tearing metal, and something enormous crashed down between him and the ground, catching his fall on a broad, iron-scaled back.

Zaric found himself sprawled across the shoulders of a dragon.

Marina was on her feet instantly, hand already glowing with water drawn tight and ready, and then she stopped, staring, something like wonder breaking through her usual composure.

“You’re a summoner,” she breathed. “I didn’t, that’s not supposed to be possible, layered on top of a demigod’s blood-mark. I’ve read about it. I’ve never seen it.”

The dragon beneath Zaric shifted, rumbling low in its chest, iron-plated scales catching the afternoon light. It turned its head toward him with an intelligence that made the hair on his arms rise, not threat, but recognition, like it had been waiting a long time for this exact moment.

“He’s beautiful,” Zaric managed, still catching his breath, one hand resting instinctively on the dragon’s neck like he’d done it a thousand times before.

“He’s bonded,” Marina corrected, voice still touched with awe. “To you. That doesn’t happen by chance.” She approached slowly, studying the dragon with open fascination. “Ferrothyn,” she said, testing the name like it had simply arrived to her the way names sometimes do around old magic. “That’s his name. I don’t know how I know that. I just do.”

Zaric looked at her, really looked, sunlight catching the dark of her hair, the wonder still open and unguarded on her face in a way he hadn’t seen from her yet, and felt something shift in his chest that had nothing to do with lightning at all.

SCENE FOUR — After

They sat by the river long after, Ferrothyn curled nearby like an enormous, watchful dog, occasionally huffing sparks of static from his nostrils that made Zaric laugh despite himself.

“How long have you been doing this?” he asked. “Training people. Whatever this is.”

“Longer than you’d believe,” Marina said, something careful entering her voice.

“Try me.”

She was quiet a moment, weighing something. “I’m not as young as I look, Zaric.”

“How not-young?”

“Elves measure time differently than humans do.” A pause. “I’ve seen roughly three centuries pass.”

Zaric blinked, genuinely thrown for the first time since they’d met. “Three—”

“Three hundred years, give or take.” She watched his face carefully, clearly braced for him to pull back, to look at her differently now. “I understand if that changes things.”

Zaric considered it, really considered it, the way he considered most things, slow and honest instead of reactive.

“Does it change who you are right now, sitting here?”

“No.”

“Then it doesn’t change anything for me either.” He looked over at her, something steady and sure in his voice despite how new all of this was. “I’m still figuring out what love even looks like, Marina. Never really had it modeled for me the way I wanted it. But whatever this is starting to feel like between us. I don’t think three hundred years is the part that scares me.”

Marina looked at him for a long moment, something unguarded and almost fragile crossing her face before she caught it and tucked it away again, the way water eventually settles no matter how hard the storm that stirred it.

“Careful,” she said softly. “I’m not used to people staying once they know the whole truth.”

“Then I’ll just have to be someone new to get used to.”

Ferrothyn rumbled low beside them, iron scales catching the last of the afternoon light, as if even the dragon understood something had just quietly, permanently changed.

Water doesn’t fall in love the way fire does, fast, bright, consuming everything close enough to touch. Water falls the way it does everything else: slowly, patiently, finding every low place in a person and settling there, until one day you look down and realize you are standing in something you didn’t notice filling up around you.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 8,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'He Watched From the Dark',
    povCharacter: 'Malakai',
    content: `Jealousy doesn’t arrive announcing itself. It arrives disguised as a question, why him, why not me, why does the world keep choosing without ever asking what it cost the one it passed over.

SCENE ONE — Reggie’s Corner, That Same Night

Malakai hadn’t meant to end up on that stretch of road. He’d been running a pickup for Reggie, nothing complicated, cash for a package, in and out, but the drop point sat just past the tree line near the river, and something in him, some old instinct he couldn’t name, pulled him off the path toward the water instead of straight back to the car.

He heard them before he saw them, low voices, a laugh he’d know anywhere even after a year of near-silence between them. Zaric’s laugh.

Malakai stopped in the dark at the edge of the clearing, and what he saw didn’t compute at first.

His best friend, sitting easy by the riverbank next to a woman Malakai had never seen before, dark hair, striking in a way that made the air feel different around her, with an actual, honest-to-God dragon curled beside them both like an oversized dog, iron scales catching the moonlight.

Malakai’s first thought wasn’t jealousy. It was pure disbelief.

His second thought, arriving right behind the first and much harder to shake, was: he’s been becoming something, and he didn’t tell me.

SCENE TWO — What He Heard

He should have left. Every instinct told him to leave, that this wasn’t his to witness, that eavesdropping on his ex-best-friend’s private life in the dark like some kind of stalker wasn’t who he wanted to be.

He stayed anyway.

He heard Marina’s voice explaining something about control, about arriving instead of rushing. He heard Zaric’s laugh, easier and lighter than Malakai had heard it in years, the sound of a man who’d found somewhere safe to land. He heard the word “bonded,” heard “three hundred years” and watched Zaric not even flinch, watched him say something Malakai couldn’t quite make out that made the woman go soft and quiet in a way that looked, even from a distance, like the beginning of something real.

Malakai’s chest ached in a way he didn’t have a name for, not quite anger yet, something closer to grief, watching a version of his own life he’d never been offered playing out twenty feet away in a life that used to be his to share.

He’s got a dragon, Malakai thought, half-hysterical with the absurdity of it. He’s got a woman who’s lived three hundred years and looks at him like that. He’s got magic. He’s got everything, and he didn’t say a single word to me about any of it.

He didn’t consider, standing there in the dark with old resentment curdling fresh, that Zaric hadn’t told him for the same reason Malakai hadn’t told Zaric about the void, about the voice, about the headaches that never fully went away. Two boys who’d learned, separately and identically, to bury the things that scared them.

He only felt the absence of being chosen. And absence, given enough time in the dark, has a way of turning into something sharper.

SCENE THREE — Walking Away

Malakai backed away from the clearing slow, careful not to make a sound, some old loyalty still strong enough to keep him from confronting them right there, from ruining whatever this was before he understood what it meant.

He made it back to Reggie’s corner numb, dropped off the package without really registering doing it, and sat alone afterward on the hood of his car under a sky with no storm in it at all, just flat, indifferent stars, offering him nothing the way they never had.

There you are, said a voice, low and familiar now after years of half-remembered visits, patient as ever, arriving exactly when Malakai’s guard was lowest. You look like a man who finally understands what’s been taken from him.

Malakai didn’t startle this time. Some part of him had been waiting for this voice to say something useful for years.

“What do you want from me,” he said quietly, not really a question anymore, closer to surrender.

Only what’s already yours, the voice said, almost gentle. Only what should have been yours from the beginning, if the world had been fair enough to give it to you honestly instead of making you watch someone else receive it by accident.

Malakai closed his eyes, jaw tight, the ache in his chest curdling slowly into something colder, something with edges.

“Tell me,” he said.

Soon, the voice promised, warmer now, closer than it had ever sounded. Grieve a little longer first. Grief makes the telling land so much better.

A door that’s been cracked for years doesn’t need force to finally open. It just needs the person standing in front of it to stop holding it shut themselves,

and grief, it turns out, is remarkably good at loosening a grip that faith alone was never quite strong enough to keep closed.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 9,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'Names for What We’re Becoming',
    povCharacter: 'Zaric',
    content: `A team doesn’t form all at once. It gathers the way weather gathers, one pressure system drifting toward another, until enough forces are in the same sky that something bigger becomes inevitable.

SCENE ONE — The Old Mill, Two Weeks Later

Marina led him to a half-collapsed grain mill a few miles past the river, its roof long caved in, wildflowers pushing up through cracks in the concrete floor. It didn’t look like much. Zaric said as much.

“It’s not supposed to look like much,” Marina said. “That’s rather the point of a place people gather in secret.”

Inside, three people were already waiting, and Zaric felt the air itself seem to shift with their presence, not threatening, just charged, like walking into a room where the weather had its own opinion.

“About time,” said the first, a broad-shouldered man leaning against a support beam, arms crossed, a faint heat shimmer visible around his forearms even at rest. “I was starting to think Marina made you up.”

“Igniss,” Marina said, by way of introduction. “Fire. Also the most impatient person you will ever train alongside.”

“I prefer ‘motivated,’” Igniss said, flashing a grin that had probably gotten him out of trouble more than once.

SCENE TWO — Terran and Gale

A second figure straightened from where he’d been crouched examining a crack in the concrete floor, shorter, densely built, hands calloused in a way that spoke of real labor.

“Terran,” he said simply, offering a handshake that felt like gripping a stone wall. “Earth. I keep this place standing, mostly. It’d have caved in years ago otherwise.”

The third barely seemed to be standing on the ground at all, a wiry, restless woman perched on a fallen beam like she might take off from it any second, hair whipping slightly in a breeze that didn’t exist anywhere else in the room.

“Gale,” she said, not bothering to get up. “Air. Fair warning, I don’t do stillness well. Ask Terran, he hates it.”

“She talks through every meditation exercise Marina makes us do,” Terran confirmed. “Every single time.”

“It’s called processing out loud. It’s a valid coping mechanism.”

Zaric found himself laughing despite the strangeness of the whole situation, real laughter, easy, the kind he hadn’t let himself have much of since the riverbank turned his whole life upside down.

“There’s a sixth,” Marina said, once the introductions settled. “Solene. She’s not here yet. She has… obligations elsewhere most days.”

Something in the way she said it made Zaric look up. “What kind of obligations?”

“The kind that come with being publicly prophesied to save the world,” Igniss said, not quite hiding the edge under the joke. “Statues get built for her. Cameras follow her sometimes. She’s got a whole team handling her image on top of her actual training. Must be nice.”

Marina’s expression didn’t change, but something in her eyes did, a held-back weight Zaric couldn’t read yet, though he’d learn later exactly what it meant.

SCENE THREE — What Marina Wasn’t Saying Yet

Later, after the others had gone, Zaric lingered by the mill’s broken window, watching evening settle gold and slow over the fields beyond.

“You went quiet back there,” he said. “When Igniss mentioned Solene.”

Marina considered her answer a long moment, the way she considered most things, unhurried, deliberate. “There’s more to the prophecy than most people know. Including her.”

“More how?”

“Soon,” Marina said, and something in the word made Zaric’s chest tighten, an echo he couldn’t place of a promise he’d never actually heard but somehow recognized the shape of. “Some truths need the right moment. This isn’t it yet.”

He didn’t push. He was learning, slowly, that some doors opened faster if you didn’t throw your whole weight against them.

Ferrothyn, curled at a comfortable distance outside the mill’s collapsed roof, lifted his head and rumbled low, not quite words yet, but something Zaric was beginning to understand anyway, a language built entirely out of presence and instinct.

Patience, the sound seemed to say. Some things arrive. Some things you have to let come to you.

Zaric looked out at the team scattering back toward their separate lives, Igniss’s easy swagger, Terran’s steady weight, Gale already halfway to the horizon on some current only she could feel, and felt, for the first time since the ditch on Route 9, like he was standing at the beginning of something bigger than himself.

He didn’t know yet how right that feeling was, or how much bigger it would eventually have to become.

Seven names for seven storms, gathering slowly, one pressure front at a time, none of them yet aware how much weather they’ll eventually have to hold together,

or how many names, on the other side of the coming war, will be gathering too, calling themselves something else entirely, preparing for the exact same storm.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 10,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'The Crew He Kept Instead',
    povCharacter: 'Malakai',
    content: `Some families are built on Sunday dinners and prayer. Some are built on the version of love that only shows up when it’s useful, and calls itself loyalty anyway, because loyalty is easier to trust than something with no name at all.

SCENE ONE — The Warehouse, Three Nights Later

The place Reggie’s old crew used for storage had changed hands twice since Malakai first started running for them, passed between hungrier and hungrier men until it landed, without much ceremony, in Malakai’s own. He hadn’t planned to end up in charge. It had simply happened the way water finds the lowest point, inevitable once the shape of things allowed for it.

Five people waited for him when he arrived that night, none of them there by accident.

“You said you had something for us,” said the first, a sharp-eyed woman leaning against a stack of crates, nails filed to points, a faint green shimmer visible under her skin when the light caught her wrong. “This better not be another one of Reggie’s leftover errands.”

“It’s not, Vexa.” Malakai’s voice had changed in the past weeks, steadier, colder at the edges, a confidence that hadn’t been there before the voice started speaking to him plainly instead of in riddles. “It’s bigger than anything Reggie ever ran.”

SCENE TWO — The Rest of Them

A tall man near the door didn’t bother looking up from the knife he was sharpening, slow, deliberate strokes, frost creeping faintly along the blade’s edge with each pass. “Bigger how,” he said. Not really a question. More a demand dressed as one.

“Drayce doesn’t do vague,” Vexa said, almost fond. “You’ll learn that.”

Near the back, a hulking shape shifted against the wall, a man built wrong somehow, too broad, skin with a faint sheen like something not fully solid. “Long as it pays,” he rumbled. “Everything with me’s the same question. Long as it pays, Morrik’s in.”

Beside him, a wiry man Malakai recognized from two towns over, Fennik, known for owning things nobody remembered selling him, for making enemies vanish from ledgers as easily as from streets, just nodded once, unbothered, waiting to hear the number before he committed to anything else.

The last of them sat apart from the others, near the warehouse’s only window, watching the dark outside more than the room. Corbin. Malakai had never once seen him excited about anything, not violence, not money, not even his own survival, a stillness that unsettled people far more than any of Morrik’s bulk.

“And the boy?” Corbin asked, without turning around. “The one who follows you around like he’s waiting for something.”

Malakai’s jaw tightened slightly. “Kael’s not here yet.”

“Kael’s never fully here,” Corbin said, something almost like pity in his flat voice. “Kid’s been looking for somewhere to belong since before he could walk. You’d know something about that, wouldn’t you.”

Malakai didn’t answer that. He didn’t need to.

SCENE THREE — What He Offered Them

“Here’s what I know,” Malakai said, once the room settled, once every eye in it had turned fully toward him in a way that felt, for the first time in his life, like real weight instead of borrowed space. “There’s a war coming. Bigger than any of us. Bigger than Reggie’s whole operation ever was. And there’s a place in it for every single person in this room, powers most of you have been hiding, punishing yourselves for, treating like curses instead of what they actually are.”

“And what’s that,” Drayce asked, still not looking up from his blade.

“Currency,” Malakai said. “The only kind that’s ever actually protected anybody.”

He felt the voice’s warmth curl faintly at the back of his mind as he said it, approval, patient and pleased, the way a father might feel watching a son finally start speaking in a language he recognized.

Good, Malzareth murmured, so quiet only Malakai could hear it. You’re learning to lead them the way I once led mine.

Vexa was the first to smile, slow, sharp, genuinely intrigued for the first time all night.

“Alright,” she said. “Tell us more.”

SCENE FOUR — Kael, Arriving Late

Kael slipped in near the end, quiet as always, hood up despite the warehouse’s stale warmth, dark tendrils of shadow curling faintly at his fingertips before he tucked his hands into his pockets and made them still.

“Sorry,” he muttered. “Lost track of time.”

Nobody in the room fully trusted him yet, not the way they’d eventually trust each other, forged through jobs and risk and shared secrets. But Malakai had seen something in Kael the very first time they crossed paths: a hunger to belong so raw it was almost painful to witness, the kind of hunger Malakai understood better than he’d admit to anyone, even himself.

“You’re not late,” Malakai said. “You’re exactly on time.”

Kael’s face did something complicated at that, gratitude, disbelief, a flicker of something warmer he clearly wasn’t used to feeling and didn’t quite know what to do with.

He took a seat near the group, still a little apart, still watching everyone else more than he let himself be watched. But he stayed.

That, for now, was enough.

Every family starts as strangers learning which hungers they share. Some hungers get fed with love. Some get fed with purpose, or fear, or the simple relief of finally being wanted by somebody, anybody, for something,

and from the outside, in the dark of a warehouse at midnight, it can look, for a while, almost exactly the same.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 11,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'Faith Is a Language I’m Still Learning',
    povCharacter: 'Zaric',
    content: `Loving someone well isn’t a language you’re born speaking. It’s one you learn late, clumsily, mispronouncing half the important words until someone patient enough stays close enough to teach you the accent of their own heart.

SCENE ONE — Sunday, After Church

Marina had never been to church before, not once in three hundred years, not really, not the way Zaric meant it. She came that Sunday because he asked, sitting stiff and unfamiliar in the pew beside him, watching the congregation rise and sing with an openness she clearly found both beautiful and slightly bewildering.

Afterward, walking back to his truck, she was quiet in a way that made him nervous.

“Too much?” he asked.

“No.” She considered her words carefully, the way she always did. “I’ve watched a lot of humans worship a lot of things over three centuries. Money. Power. Themselves, mostly, dressed up as something nobler. I’ve never watched a room full of people worship hope like that. Like it was still worth having, even for people who’ve clearly had reason to stop believing it.”

“That’s kind of the whole point of it,” Zaric said. “Believing anyway.”

“It’s foreign to me,” Marina admitted. “Where I come from, you learn early that hope gets people killed. Faith gets people killed. Better to trust what you can verify.”

“And what have you verified about me so far?”

She looked at him a long moment, something unguarded slipping through before she caught it. “That you’re patient with things you don’t understand instead of afraid of them. That’s rarer than you’d think, in three hundred years of watching people.”

SCENE TWO — The Porch, That Night

He walked her to the edge of his family’s property that evening, the same dirt road he used to race Malakai down as a boy, and they sat on the porch steps in comfortable quiet while cicadas droned in the dark.

“Can I ask you something,” Zaric said. “About the faith thing.”

“You already are.”

“You said hope gets people killed where you’re from. But you train people to fight anyway. You believe I’m worth training. That’s a kind of hope, isn’t it? Just one you won’t call by its name.”

Marina was quiet long enough that he thought he’d pushed too far.

“My mother believed in something once,” she said finally, voice careful, like she was handling something sharp. “A cause. A better future for our people. She died believing in it, and the future never came, not the way she hoped. I decided a long time ago that belief without results was just a slower way of losing.”

“And now?”

“Now I train a demigod who talks to his god sometimes, and I still don’t fully understand why I keep showing up for something I promised myself I’d stopped believing in.” A small, wry smile. “Maybe I’m not as immune to hope as I thought.”

Zaric reached over, carefully, and took her hand, the first time either of them had done something so simple and so enormous at once.

“I don’t know how to do this well,” he admitted. “Love, I mean. Not really. Nobody ever showed me what it looks like once the easy part’s over. I’m scared I’ll get it wrong.”

“You will,” Marina said, threading her fingers through his without hesitation. “Everyone does, at first. I’ve had three hundred years and I still don’t have it fully figured out.” She looked over at him, something soft and certain in her dark eyes. “The point was never getting it right immediately. The point is staying long enough to get better at it.”

SCENE THREE — What Faith Taught Him

Later, alone in his room, Zaric turned Marina’s words over the way he used to turn over Pastor Whitfield’s sermons, looking for the part that would matter most once the rest faded.

Faith, he thought. Love. Truth. Peace. Sacrifice.

Five points he’d carried since childhood, always aimed outward, toward God, toward his family, toward the mission he was only beginning to understand. He hadn’t thought, until now, about aiming any of them at himself, at what it might mean to be loved patiently by someone still learning the shape of her own heart too.

He didn’t have answers yet. But for the first time, the not-knowing didn’t feel like failure.

It felt like the beginning of something worth being patient for.

Faith was never meant to be fluent on the first try. It’s meant to be practiced, badly, honestly, over and over, by two people willing to keep showing up for a language neither of them was born speaking, until one day, without noticing exactly when it happened, they find they’ve become each other’s translators.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 12,
    partLabel: 'PART I — The Ones Who Have Never Been Chosen',
    title: 'The Break Isn’t Loud at First',
    povCharacter: 'Malakai',
    content: `The truth doesn’t always arrive like thunder. Sometimes it arrives quiet, almost kind, wearing the voice of someone who’s been patient for so long that patience starts to look like love, right up until you understand what it actually cost you.

SCENE ONE — The Space Between, Again

Malakai didn’t fight the pull this time when the dark opened up beneath him. He’d been half-expecting it for weeks, the voice’s promises finally coming due, the way debts always do eventually.

The void looked different now that he wasn’t a frightened boy inside it. He stood steady on ground that still refused to fully commit to being ground, watching the dark gather itself into something almost like a shape ahead of him, vast, patient, edges that seemed to bend light around themselves rather than simply block it.

You’re ready now, Malzareth said, and for the first time, the voice had a face to go with it, not quite human, not quite anything Malakai had a word for, but achingly, unmistakably familiar in the structure of the jaw, the set of the eyes. His own eyes, looking back at him from something ancient and vast.

“Who are you,” Malakai said, though some deep, old part of him already knew.

I am the answer to a question you’ve been too afraid to ask your whole life, Malzareth said. I am your father.

SCENE TWO — The Truth, Given Freely

The words landed and didn’t land at once, too large to fit anywhere in Malakai immediately, the way a wound sometimes takes a moment to actually hurt.

“That’s not possible. My father left before I was born. My mother never even—”

Your mother knew exactly what I was, Malzareth said, something almost gentle in the correction, which somehow made it worse. She knew the moment she carried you what you would become. A vessel for exactly the kind of power that could finally open the way between our realms properly, not the thin cracks lesser demons slip through, but a true door. She spent your entire life hiding you from that truth, moving you, praying over you, hoping faith and hardship would be enough to drown out blood.

“You’re lying.”

Ask her, Malzareth said, unbothered by the accusation. Ask her about the headaches. Ask her why she never let you meet anyone from my side of the family, why she flinched every time you mentioned bad dreams as a child. She has spent twenty-six years at war with me over your soul, and she never once told you the war existed.

Malakai’s chest was doing something he didn’t have a name for, not quite grief, not quite rage, some third thing built from the wreckage of both.

I don’t ask you to hate her, Malzareth continued, almost kind now. She did what she believed was love. But love without truth is just a very long, very well-intentioned lie. I offer you something she never could: honesty. And an inheritance that is rightfully yours, whether you claim it or not.

SCENE THREE — What He Asked

“What inheritance,” Malakai said, voice rougher than he meant it to be.

Earth was never meant to belong to the humans who claim it, Malzareth said. It was carved from the same fracture that made our realm and the Divine Realm both, a middle ground, a door left ajar since the first war. I have waited centuries for a vessel capable of holding enough power to finally close that door on my terms. You are that vessel. You have always been that vessel. The only question that remains is whether you claim what’s yours, or spend the rest of your life shrinking yourself to fit inside a world that was never built to hold you honestly.

Malakai thought of Zaric, dragon curled beside him, a woman three hundred years old looking at him like he was something worth staying for, a whole life opening up that Malakai had watched from the dark like a stranger pressing his face against a lit window.

He thought of his mother, exhausted, silent, carrying a war alone for twenty-six years because she loved him too much to burden him with the truth of what he was.

He thought of every night he’d folded himself smaller to survive a world that kept taking and taking and calling the taking fair.

“Show me,” Malakai said finally. “Show me what I actually am.”

Malzareth’s approval rolled through the void like distant thunder finally arriving after years of watching storm clouds gather.

At last, he said. Welcome home, my son.

SCENE FOUR — Waking, Changed

Malakai woke in his own bed, sunlight cutting familiar lines across his floor, exactly the way he had after every visit to the void since he was twelve years old.

Except this time, when he looked down at his own hands, the shadow answered him immediately, no fumbling, no uncertainty, just pure, fluid control, curling obediently around his fingers like it had simply been waiting all this time for permission.

He didn’t cry. He’d expected to, somewhere in the drive home from the void, and found instead a strange, terrible calm settling into him, the calm of a question finally answered, even if the answer was one he’d never wanted to ask.

Denise was in the kitchen when he came downstairs, humming quietly to herself over the stove, unaware yet that anything had changed.

“Morning, baby,” she said, not turning around. “You want eggs?”

Malakai looked at his mother’s back, small, tired, decades of secret war worn into the set of her shoulders, and felt something in his chest crack clean in half.

“Mama,” he said quietly. “Why didn’t you tell me?”

Denise went very still at the stove.

She didn’t need to ask what he meant. Some part of her, Malakai realized, had been waiting for this exact morning since the day he was born.

A door that’s been cracked for years doesn’t need force to finally open. It just needs the person standing in front of it to stop holding it shut themselves.

Somewhere, at the same hour, under a different sky, a boy who’d never met his own divine father felt something shift too, not an answer yet, just a question finally asked out loud, two sons of two different worlds both beginning, on the very same morning, to learn exactly what they’d inherited.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 13,
    partLabel: 'PART II — Lightning Learns to Land',
    title: 'The Weight of an Answer',
    povCharacter: 'Malakai',
    content: `Some truths, once spoken, can’t be folded back into silence. They just sit in the room from then on, rearranging the furniture of every conversation after, whether anyone acknowledges them out loud or not.

SCENE ONE — The Kitchen, Same Morning

Denise turned from the stove slowly, spatula still in hand, and Malakai watched twenty-six years of careful denial drain out of her face all at once.

“Baby,” she started.

“Don’t,” Malakai said, voice rougher than he meant. “Don’t call me that right now. Not until you tell me the truth.”

She set the spatula down with hands that weren’t quite steady. “How much do you know?”

“I know his name is Malzareth. I know he’s my father. I know he’s been talking to me since I was twelve years old, and you knew, and you never said a single word.”

Denise’s composure cracked then, not loudly, not with tears exactly, just a kind of collapse in her shoulders that made her look, for the first time Malakai could remember, genuinely old.

“I was trying to save you,” she said. “Every single day since you were born, I was trying to save you from exactly this conversation.”

“By lying to me?”

“By loving you enough to carry it myself instead of putting it on a child who never asked to be born into a war.” Her voice cracked on the last word. “You think I wanted to raise you alone, work myself half to death, watch you slip further into those streets, and never once tell you why any of it felt so hard? I did it because the alternative was watching him get his hands on you the second you were old enough to reach for that kind of power on purpose.”

SCENE TWO — What Couldn’t Be Unsaid

“He showed me things, Mama.” Malakai’s voice had gone quiet now, dangerous in a way Denise had never heard from her son before. “Real things. Things that make sense of every headache, every blackout, every time I felt like something in me didn’t belong on this Earth. You had the truth this whole time and let me think I was just broken.”

“You’re not broken.” Denise crossed the kitchen fast, gripping his arms like she could physically hold him in place, keep him from wherever this conversation was heading. “You are my son. Whatever’s in your blood, that part is true too. You get to choose what you do with it.”

“Choose.” Malakai’s laugh had no humor in it at all. “Funny word, coming from somebody who never gave me the chance to.”

Shadow curled unconsciously around his fingers as he said it, controlled now, fluid, nothing like the frightened flickers of his childhood. Denise’s eyes went to it, and something in her face broke further, seeing confirmation of exactly what she’d spent a lifetime trying to prevent.

“Please,” she said, voice small now. “Please don’t let him be right about you.”

Malakai looked at his mother, really looked, seeing for the first time all the years of exhaustion that had never fully made sense until this morning, all the sacrifice she’d never once let him see the shape of.

Some part of him wanted, desperately, to promise her he wouldn’t. The words wouldn’t come.

“I need time,” he said instead, and walked out before she could see whatever was happening on his own face.

SCENE THREE — The Warehouse, That Night

His crew noticed the difference the second he walked in, a stillness to him that hadn’t been there before, a control radiating off him that made even Corbin sit up and pay real attention.

“You look different,” Vexa said, studying him with open curiosity.

“I found out some things,” Malakai said simply.

Without further explanation, he raised one hand, and shadow poured from his fingers in a controlled, deliberate wave, not the desperate lashing of instinct anymore, but something shaped, purposeful, extinguishing every light in the warehouse at once before pulling back just as precisely, leaving the room in stunned silence.

“Damn,” Fennik said, finally, into the dark. “Okay. Damn.”

Kael was watching from the back of the room, something unreadable on his face, awe, mixed with a thread of unease he couldn’t fully name yet, the first quiet flicker of the doubt that would eventually grow into something much bigger.

“What are we now,” Drayce asked, blade forgotten in his hand.

Malakai let the last of the shadow curl back into himself, calm, certain, a coldness settling into his voice that hadn’t been there this morning.

“We’re not waiting around for scraps anymore,” he said. “We’re going to take what’s actually owed to us. All of it.”

The room’s silence this time wasn’t uncertainty. It was something closer to reverence.

A boy raised on love learns to give it away freely. A boy raised on a lie learns something else entirely, that truth, once it finally arrives, doesn’t heal the wound it was hidden behind. It just gives the wound a name, and something to do with all that old, unspent rage.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 14,
    partLabel: 'PART II — Lightning Learns to Land',
    title: 'Hands Like Weather',
    povCharacter: 'Zaric',
    content: `Some people fall in love quiet, careful, testing each step. Others fall in love the way a storm arrives, sudden, loud, impossible to prepare for properly, leaving you soaked and a little stunned and secretly grateful for the mess of it anyway.

SCENE ONE — The Mill, Training

“You’re doing it wrong again.”

Marina’s voice cracked across the mill floor like a whip, and Zaric lowered his hands, static fizzling out mid-arc, feeling more like a scolded child than a grown man who could bench press a truck bumper if he had to.

“I hit the target.”

“You hit near the target, and you nearly took Terran’s ear off doing it.” Marina stalked over, dark eyes flashing, arms crossed tight. “This isn’t a game, Zaric. You want to run into a real fight throwing wild lightning like you’re swatting flies, be my guest, just don’t expect me to be the one who stitches you back together after you miss.”

“Feisty today,” Igniss muttered from across the room, immediately regretting it when Marina’s glare cut toward him instead.

“Watch it,” she snapped, though the faintest twitch at the corner of her mouth gave away that she wasn’t nearly as annoyed as she sounded.

Zaric had learned, over the weeks, that Marina’s temper ran less like a slow-building tide and more like actual weather, fast-moving, sudden, gone again almost as quickly as it came. It should have unsettled him. Instead, infuriatingly, he found himself charmed by it, by the way she never once softened herself to make a room more comfortable.

SCENE TWO — After Training

“You didn’t have to embarrass me in front of everybody,” Zaric said later, nursing a small burn on his palm while Marina wrapped it with more gentleness than her earlier tone had suggested she had in her.

“I wasn’t trying to embarrass you. I was trying to keep you from losing a hand.” She tied off the wrap, sharper than necessary, then immediately smoothed her thumb over it like an apology she wouldn’t say out loud. “You scare me sometimes. You throw yourself at things without thinking about what it costs.”

“That an insult or a confession?”

“Can’t it be both?” A ghost of a smile, gone as quick as it came. “I’ve buried people I loved less than three centuries, Zaric. I’m not eager to add you to that list because you got reckless trying to impress me.”

“Is that what I’m doing? Trying to impress you?”

“Aren’t you?”

He considered lying, decided against it. “Little bit, yeah.”

That earned a real laugh out of her, surprised, warm, gone as fast as it arrived, same as everything else about her. “Idiot,” she said, no heat behind it now at all. “You don’t have to impress me. You already have my attention. Try not to lose a limb keeping it.”

SCENE THREE — The Breakthrough

The next session, something shifted. Marina stood close behind him, adjusting his stance with sharp, efficient hands, voice low and steady in his ear despite the impatience still simmering under it.

“Stop throwing it like a punch. Lightning doesn’t need your muscle behind it. It needs your intention. Aim with your mind, not your shoulder.”

Zaric exhaled, let his shoulders drop, and released the current without the tension he usually carried into it.

The bolt that left his palm this time was clean, precise, striking the target dead center with a crack that echoed through the mill.

Silence, for a beat. Then Igniss whooped from the sidelines, and Terran actually smiled, and Gale did a little spin in the air out of pure delight.

Marina’s face, when Zaric turned to her, had gone soft in a way he hadn’t seen yet, pride, unguarded and real, before she caught herself and covered it with a smirk.

“See,” she said. “Told you. Intention, not muscle.”

“You could just say I did good.”

“You did good,” she said, and then, quieter, almost too quiet to catch: “You do good, actually. More than you give yourself credit for.”

She turned away before he could respond, already barking a correction at Gale across the room, but Zaric stood there a moment longer, palm still warm, chest warmer, thinking that maybe falling for someone like a storm wasn’t such a bad way to fall after all.

Fire burns fast and announces itself. Water is patient, but don’t mistake patient for gentle, a river carved a canyon once, not because it was calm the whole way through, but because even its rage, over enough time, became a kind of devotion.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 15,
    partLabel: 'PART II — Lightning Learns to Land',
    title: 'The Quiet Kind of Doubt',
    povCharacter: 'Kael',
    content: `Belonging can feel like the safest thing in the world right up until the moment it asks you to become someone you don’t recognize in order to keep it.

SCENE ONE — The Job

The warehouse crew moved different now, sharper, more organized, Malakai’s new control radiating out into everyone around him like weather systems influence smaller storms. Kael had told himself the change was good. More structure. More purpose. Less of the aimless drifting that used to eat up his nights before Malakai gave him somewhere to point himself.

Tonight’s job was simple on paper: lean on a shop owner three blocks over who’d stopped paying what Malakai’s crew now considered owed to them, ever since the “we’re taking what’s ours” speech had turned into an actual operation.

Kael stood near the door, Umbros a low shadow pressed against his leg, while Morrik loomed over the terrified shop owner, an older man, hands shaking, a photo of grandchildren taped to the register behind him.

“Please,” the man said. “I don’t have it this week. I swear, next week—”

“Funny how it’s always next week,” Drayce said, frost creeping faint along his knuckles, almost lazy about the threat.

Kael felt something twist in his stomach, sharp and unfamiliar. This wasn’t the kind of job he’d signed up for, not really. He’d wanted somewhere to belong, not this.

SCENE TWO — What Malakai Didn’t See

Malakai arrived partway through, shadow curling faint and idle around his shoulders like it had simply become part of his silhouette now. He looked at the shop owner with something Kael had never seen from him before, not cruelty exactly, just a total absence of the warmth that used to be there even in hard moments.

“Give him one more week,” Malakai said, and for a second Kael’s chest loosened with relief.

“Last one,” Malakai added. “Next time, it’s not a conversation.”

The shop owner nodded frantically, and the crew filed back out into the night, Malakai walking a step ahead of everyone else now, the way a leader walks when he’s stopped needing to check if people are following.

Kael lingered a moment, glancing back at the shop owner still shaking behind his counter, that photo of grandchildren catching the streetlight.

Umbros pressed harder against his leg, a low, almost mournful sound rumbling from the panther’s chest, the same sound she made whenever Kael’s own feelings ran somewhere he wasn’t ready to name out loud yet.

“I know,” Kael murmured to her, quiet enough no one else caught it. “I know.”

SCENE THREE — Later, Alone

Kael didn’t sleep well that night, replaying the shop owner’s shaking hands, the photo, the absence in Malakai’s eyes that used to be full of something warmer.

He thought about the first night he’d met Malakai’s crew, starving for belonging, willing to overlook almost anything for the simple, radical relief of somewhere to be wanted. He still felt that hunger. It hadn’t gone anywhere.

But something else had started growing alongside it, quiet and unwelcome, a small voice asking questions he didn’t have good answers for.

Is this actually family, the voice asked, or is it just the closest thing you’ve found to it, and you’ve decided not to look too closely at the difference?

Umbros curled up beside him on the bed, shadow-dark and warm despite her name, and Kael buried his hand in her fur, grateful for a presence that asked nothing of him he couldn’t give.

“I don’t know what else there is for me,” he told her quietly. “This is the only place that’s ever wanted me around.”

Umbros didn’t answer, couldn’t, not in words. But she pressed closer anyway, the way she always did when the doubt got loud enough that Kael needed something solid to hold onto.

He didn’t leave that night. He didn’t even seriously consider it, not yet.

But the doubt stayed too, small and persistent, taking up a little more room in him with every job that felt less like family and more like fear wearing family’s clothes.

A seed doesn’t announce itself the moment it’s planted. It just sits quiet in the dark, doing nothing anyone can see, until one day, without warning, something finally has to break through the surface, and by then, it’s already too late to decide whether you wanted it growing there at all.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 16,
    partLabel: 'PART II — Lightning Learns to Land',
    title: 'What the Storm Couldn’t Finish',
    povCharacter: 'Zaric',
    content: `The first time two brothers finally fight for real, it’s rarely about who’s stronger. It’s about who still remembers the exact shape of the wound only they know how to reach.

SCENE ONE — Mercy Row, Years Later

Zaric felt it before he saw it, that old itch behind his sternum, sharper now than it had ever been, pulling him off his porch and down the same dirt road he used to race down as a boy.

Malakai was waiting at the end of it, exactly where the road bent toward the old mill, shadow curling slow and deliberate around his shoulders, lit faintly purple by the last of the evening lightning gathering overhead.

“Been a while,” Malakai said. His voice had changed, steadier, colder, the warmth Zaric used to know buried somewhere underneath layers Zaric didn’t recognize anymore.

“You’ve been busy,” Zaric said. “Heard about the shop owners. The warehouse district. That’s not you, Kai.”

“It’s exactly me.” Something flickered behind Malakai’s eyes, grief wearing anger’s clothes, the way it so often does. “You just never had to watch me be it before, because you had a whole house full of people telling you who you were. I had to build mine from nothing.”

“That’s not an excuse for what you’re doing.”

“Wasn’t offering one.”

SCENE TWO — The Fight Begins

Shadow lashed out first, fast and sharp, and Zaric barely cleared it, the air where he’d been standing a half-second before rippling strange, time itself bending faintly at the edges of Malakai’s reach.

“New trick,” Zaric said, circling.

“Found out who I really am,” Malakai said. “Turns out I had more to inherit than either of us knew.”

Zaric struck back, lightning arcing from his palm in a controlled, purple-white burst, months of Marina’s training behind every motion now, nothing wild about it. Malakai twisted time around himself in response, the world slowing, thickening like wading through honey.

Except Zaric didn’t slow. Not the way Malakai expected.

His own speed had grown too fast, too far, for even controlled time manipulation to fully catch. He blurred through the thickened air like it barely existed, closing the distance before Malakai could reset his stance.

“That’s not supposed to—” Malakai barely got the words out before Zaric’s fist connected, sending him skidding back across the dirt road, lightning scorch marks smoking faint at the point of impact.

Malakai came up fast, fury replacing the shock, shadow pouring off him in a wave Zaric hadn’t seen before, bigger, angrier, out of anything resembling the control from a moment ago.

“You don’t get to be better than me,” Malakai snarled. “Not at this. Not after everything.”

SCENE THREE — The Demons Arrive

The air split before either of them could land another hit, a tear opening in the space beside Malakai, hissing wide, and lesser demons poured through in a wave, snarling, eyes like dying coals, summoned by something neither of them controlled directly.

Nyx’s doing, Zaric would learn later. Insurance, in case Malakai’s temper outran his judgment.

“Kai—” Zaric started, some old instinct still reaching for the boy who used to be his brother even now.

“Go ahead,” Malakai said, already stepping back, shadow swallowing him at the edges. “Handle them. That’s what you’re good at, right? Fixing things. Saving people.”

Zaric turned, forced to choose, and the demons gave him no room to choose wrong, three of them already closing in, claws extended, moving too fast to ignore.

He fought. Lightning tore through the first creature before it could land a hit, Ferrothyn’s name already forming on his lips as a call he didn’t get the chance to finish before the second demon forced him to pivot, purple current crackling down his arm and into the creature’s chest, dropping it mid-lunge.

By the time the last one dissolved into ash and static, the road ahead of him was empty.

Malakai was gone.

SCENE FOUR — What Was Left Standing

Zaric stood alone on the same dirt road he used to race bikes down as a kid, chest heaving, lightning still crackling faint and purple along his knuckles, staring at the empty space where his oldest friend had been standing moments before.

He hadn’t lost the fight. Not really. His power had grown further than even he realized, fast enough to slip past time itself.

But he hadn’t won anything either. No answers. No closure. No version of Malakai left standing still enough to actually reach.

Just an empty road, and the particular, hollow ache of watching someone you love choose, again, to disappear rather than stay and be seen.

He called Ferrothyn then, not for a fight, just for the company, and sat down hard in the dirt while the dragon curled protectively around him, iron scales still warm from the fight, waiting with him in the dark for a victory that didn’t feel like one at all.

You can win every exchange and still lose the thing that mattered. Speed doesn’t catch someone who’s already decided to run. Strength doesn’t hold someone who’s already chosen to disappear. Some battles were never about who walks away standing, they’re about who’s left, after, still reaching for a hand that chose, one more time, not to be held.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 17,
    partLabel: 'PART II — Lightning Learns to Land',
    title: 'The Hero Nobody Wrote Songs About',
    povCharacter: 'Zaric',
    content: `The world loves a hero it can photograph. It’s far less interested in the ones who do the actual bleeding somewhere nobody thought to point a camera.

SCENE ONE — The Mill, That Night

Marina was on her feet the second Zaric walked in, Ferrothyn shrinking down to squeeze through the doorway behind him, scorch marks still smoking faint along his jacket.

“You’re hurt.” It wasn’t a question. She crossed the room fast, hands already glowing faint blue as she reached for a gash along his forearm he hadn’t even fully registered yet.

“I’m fine.”

“You’re bleeding, which is not the same thing as fine, and if you tell me you’re fine one more time I will let this wound get infected out of spite.” But her hands were gentle even as her words weren’t, water knitting the skin back together with practiced, careful precision.

Igniss and Terran had gone quiet, watching from across the room. Gale, for once, wasn’t fidgeting.

“What happened,” Terran asked, finally.

Zaric told them, the confrontation, the demons, Malakai disappearing into the chaos before anything could be resolved. He left out the ache in his chest when he said Malakai’s name, though Marina’s eyes on him said she’d heard it anyway, underneath the facts.

“You beat him,” Igniss said. “That’s a win.”

“Didn’t feel like one.”

Marina’s hands stilled on his arm. “It wasn’t supposed to,” she said quietly. “Winning a fight against someone you love was never going to feel like winning anything.”

SCENE TWO — Solene, Finally

The mill’s door opened again before anyone could respond, and a woman walked in Zaric had only ever seen from a distance before, radiant in a way that seemed almost staged, even now, even exhausted, like the world had trained her to be photographed at every angle.

“I came as fast as I could,” Solene said, light flickering faint and anxious at her fingertips. “I heard there was an attack.”

“Handled,” Marina said, something cool entering her voice that hadn’t been there a moment before.

Solene’s eyes found Zaric, taking in the scorch marks, the dragon curled protectively behind him. “You’re the one from the ditch. Route 9.”

“That’s me.”

“They don’t tell me much about you,” Solene admitted, something almost apologetic in it. “My handlers keep the narrative tight. Prophesied hero, singular focus, that sort of thing.” A humorless smile. “It’s lonelier than it looks from the outside.”

Zaric felt something shift in his chest, not jealousy, not quite, but a strange kinship with a woman carrying a different kind of weight than his own. The world watched her and missed the real fight happening in the dark around her entirely.

“You didn’t have to come,” Marina said, still cool.

“I did, actually.” Solene’s voice had an edge Zaric hadn’t expected from someone the world called destined for peace. “Pretending I don’t know things are shifting doesn’t make them stop shifting, Marina. I may be the one everyone’s watching, but I’m not blind.”

SCENE THREE — What Solene Saw

Later, while Marina finished tending the last of his wounds and the others drifted into quiet side conversations, Solene lingered near Zaric, voice pitched low enough not to carry.

“Can I tell you something,” she said. “Nobody else here believes me when I say it.”

“Try me.”

“I don’t think the prophecy is about me.” She said it fast, like ripping off something that had been stuck too long. “I’ve felt it for months. Something’s wrong with the shape of it, like I’m reading lines written for somebody else’s mouth.” She studied him carefully. “Then you showed up. Fighting things nobody sanctioned you to fight. Training with Marina in secret. And I started wondering if the world just handed the story to the person who looked right for it, instead of the person it was actually written for.”

Zaric didn’t know what to say to that, didn’t fully want to examine the quiet, nervous hope that flared up in his own chest at her words, unearned and dangerous.

“I don’t want your destiny,” he said finally, carefully. “I’ve got enough of my own to carry.”

“Maybe,” Solene said, something sad and knowing in her smile. “But destiny’s rarely interested in what either of us wants.”

She left not long after, light trailing faint behind her like a held breath, and Zaric sat with her words long after the mill had gone quiet around him, Marina’s hand finding his in the dark without either of them needing to say why it mattered right then.

Some stories get written long before the people living them are born. Most of the time, nobody bothers checking if the name on the cover actually belongs to the person doing the living,

until somebody finally does, and the whole shape of the story has to quietly, carefully, begin rewriting itself around the truth.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 18,
    partLabel: 'PART II — Lightning Learns to Land',
    title: 'Where the Rage Finally Points',
    povCharacter: 'Malakai',
    content: `Humiliation doesn’t fade quietly. It looks for somewhere to land, and it rarely lands on the thing that actually caused it, it lands on whatever’s closest, whatever’s easiest to blame for a wound that was never really about them at all.

SCENE ONE — The Warehouse, After

Malakai hadn’t said a word since he’d pulled himself back through the shadow-torn air into the warehouse, and the crew had learned, over the past weeks, exactly when silence from him meant something dangerous was coming.

“He beat you,” Corbin said eventually, flat as ever, no cruelty in it, just fact.

“He got lucky.”

“Didn’t look like luck from where Nyx was watching,” Vexa said carefully. “Sounds like his speed’s outgrowing your time-slow. That’s not luck, Malakai. That’s a problem.”

Malakai’s hand clenched at his side, shadow flickering sharp and unstable around his knuckles. “I don’t need you telling me what it is.”

You need someone telling you where it came from, Malzareth’s voice uncoiled soft in the back of his mind, patient as always, patient in the particular way of someone who had been waiting for exactly this moment of weakness to speak.

Her, the voice continued. The water-born girl. She’s the one training him, shaping him, giving him the control that’s letting him outpace you. Before her, he was no different than you, raw, unrefined, no threat at all. She is the reason this gap exists.

Malakai went very still.

“She’s the problem,” he said aloud, almost to himself.

SCENE TWO — What the Voice Offered

Remove her, Malzareth said, simple as breathing, and he loses his edge. His control. His reason to keep growing stronger instead of mourning. You saw it yourself, all those years ago, love makes people reckless. Grief makes them weak. Take away what he’s protecting, and the boy who nearly beat you tonight becomes, once again, simply a boy.

“That’s not—” Malakai started, some last thread of the person he used to be flinching hard against the suggestion. “That’s not what this is supposed to be about.”

What is it about, then? Tell me honestly. Is it still about faith, and love, and peace, his five little points, held up like a shield against a world that never once protected you the way it protected him? Or is it, finally, simply about winning?

Malakai didn’t answer. Couldn’t, not without admitting something about himself he wasn’t ready to say out loud.

You don’t have to kill her, Malzareth offered, almost gentle now, almost, impossibly, kind. Simply make him choose. Between the mission the world needs him for, and the girl keeping him soft enough to still believe he has a choice at all. Watch what he picks. I suspect you already know.

SCENE THREE — The Decision

Malakai stood alone on the warehouse roof long after the others had gone quiet below, shadow curling restless around him, city lights spread distant and small beneath a sky still faintly scarred with the storm from earlier that night.

He thought about Zaric’s face in the moment of impact, not triumph, just a kind of sad, resigned focus, like fighting Malakai had become one more duty instead of the devastating thing it should have been between two people who used to share everything.

He thought about his mother’s face the morning the truth finally broke her silence, the particular grief of watching someone you love choose a path you spent your whole life trying to block.

He thought about Marina, a stranger, really, someone he’d only ever seen from a distance, radiant and sure of herself in a way that made Zaric’s whole posture soften whenever she was near.

She’s not the enemy, some last, small, honest part of him insisted. This isn’t her fault.

Nothing worth having was ever about fault, Malzareth said, soft and certain. It was only ever about what you’re willing to take.

Malakai closed his eyes, and when he opened them again, something in his face had gone fully, permanently still, the last flicker of the boy who used to race bikes down Mercy Row finally, quietly, extinguished.

“Tell me where to find her,” he said.

Far below him, in the warehouse, Kael looked up suddenly from where he sat with Umbros, a cold, wordless dread settling into his chest for reasons he couldn’t yet explain, the first undeniable proof that whatever family he’d found here had just crossed a line there would be no walking back from.

Every ending starts as a decision nobody else is in the room for. A rooftop. A voice patient enough to wait years for exactly this moment. A boy who used to believe in faith, in love, in peace, choosing, finally, fully, consciously, to become something his own mother spent a lifetime praying he never would.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 19,
    partLabel: 'PART III — What the Storm Leaves Standing',
    title: 'The Night the Water Fought Back',
    povCharacter: 'Marina',
    content: `Water doesn’t attack first. It waits, patient, low, easy to underestimate, right up until the moment something threatens what it’s finally let itself love, and then it remembers it was always capable of drowning things too.

SCENE ONE — The Riverbank, Alone

Marina had come to the river the way she often did on nights she needed to think, the water her oldest, most honest conversation partner, long before Zaric, long before any of this life she’d slowly, carefully let herself want.

She felt the shadow before she saw it. A wrongness in the air, thick and deliberate, nothing like the usual tears lesser demons slipped through.

“I know you’re there,” she said, not turning around, voice steady despite the sudden hammer of her own pulse. “Show yourself, or don’t. Either way, I’m not afraid of you.”

Malakai stepped from the dark at the treeline, shadow curling controlled and cold around his shoulders, eyes flat in a way that made even the river seem to still itself in response.

“You should be,” he said.

SCENE TWO — The Fight

She didn’t wait for him to strike first. Water tore up from the river in a wall, fast and furious, crashing toward him with a force that made the trees nearby bend sideways from the displaced air.

Malakai twisted time around the strike, slowing it just enough to sidestep, shadow lashing out in response, sharp, precise, aimed to wound rather than kill, at first.

“This isn’t about me,” Marina said, circling him now, water coiling tight and ready around both hands. “Whatever this is, whatever he did to you. I’m not the reason for it.”

“You’re the reason he’s strong enough to beat me.” Malakai’s voice had no heat in it at all, which was somehow worse than rage would have been. “Simple math, after that.”

He struck again, faster this time, and Marina met it head-on, a column of water hardening to something nearly solid, deflecting the shadow-strike with a crack that echoed off the riverbank. Marina had been fighting for three hundred years, and it showed. She didn’t waste a single move. Nothing about her was wild or desperate the way Zaric’s fighting used to be.

But Malakai had learned too. Time bent around her next strike, slowing the water just enough that his counter-strike landed solid, shadow wrapping tight and sudden around her torso, squeezing the air from her lungs, lifting her clean off the ground.

“I don’t even hate you,” Malakai said, almost gentle, which made it worse. “I just need you gone.”

SCENE THREE — What Saved Her

Marina’s vision was starting to blur at the edges when instinct, old, elemental, three hundred years deep, finally broke through the panic. She stopped fighting the shadow directly and reached instead for the river itself, pulling every drop of water within reach toward her at once.

The riverbank answered. A wave crashed up and over both of them, violent and total, water finding every gap in the shadow’s grip and forcing it apart by sheer overwhelming volume.

Malakai’s hold broke. Marina hit the ground hard, gasping, already rolling to her feet with water still swirling protective and furious around her.

“You’re stronger than I accounted for,” Malakai admitted, something almost like respect flickering through the coldness.

“You’re about to find out exactly how much,” Marina said, and the river itself seemed to rise behind her in answer, dark water catching what little moonlight made it through the storm clouds overhead.

SCENE FOUR — The Interruption

Before either of them could close the distance again, a crack of purple lightning split the sky directly between them, striking the ground hard enough to throw up a spray of scorched earth and river mud.

Zaric landed in the gap, Ferrothyn’s roar echoing overhead as the dragon dove down behind him, iron scales catching the lightning’s afterglow.

“Get away from her,” Zaric said, voice low and dangerous in a way Marina had never once heard from him.

Malakai looked between them, Zaric’s fury, Marina’s water still coiled and ready, the dragon’s shadow falling huge and protective over both of them, and something in his face flickered, just for a moment, with the ghost of the boy who used to call Zaric his brother.

“Next time,” Malakai said quietly, “I won’t hold back.”

He was gone before either of them could respond, shadow swallowing him whole, leaving only the smell of ozone and churned river mud behind.

SCENE FIVE — After

Zaric was at Marina’s side instantly, hands running over her for injuries despite her already-healing bruises, water still instinctively coiling protective around her even now that the danger had passed.

“I’m fine,” she said, and for once, it wasn’t a deflection, just true, water having already closed most of what damage there was.

“He could have killed you.”

“He didn’t.” Marina caught his face in both hands, forcing him to look at her instead of the space where Malakai had vanished. “I’m here. I’m not going anywhere.”

Zaric pulled her into him then, fierce and desperate, Ferrothyn curling protective around them both, and for a long moment neither of them said anything at all, just held on, chests heaving, the river still churning restless behind them like it hadn’t yet decided the fight was over.

“This is it,” Zaric said finally, voice rough. “Whatever we were holding onto, hoping he’d come back from, this is it. There’s no more Kai left in there to save.”

Marina didn’t correct him. Some part of her, old, patient, three centuries of watching good people lose the people they loved to darker and darker choices, suspected he might be wrong.

But she held him anyway, and let him believe it, because some nights, a person needs the comfort of an ending more than they need the truth of how rarely endings are ever truly final.

The break isn’t the first blow. It’s the moment after, when the person who loves you finally understands there’s no version of asking nicely that brings the other one home again,

and decides, for the first time, to stop hoping and start preparing for war instead.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 20,
    partLabel: 'PART III — What the Storm Leaves Standing',
    title: 'The Voice in the Thunder',
    povCharacter: 'Zaric',
    content: `Two boys heard a voice in the dark when they were twelve. One of them kept listening. The other one didn’t know yet that his had been calling too, just from a much bigger sky.

SCENE ONE — The Roof, Past Midnight

Kael found Malakai on the warehouse roof, same as always when something was eating at him. Umbros stayed close behind, her steps silent on the tar paper.

“You went after the elf,” Kael said.

Malakai didn’t turn around. “Who told you that?”

“Nobody had to. Vexa heard Nyx talking. You came back with river mud on your boots and a split lip, and you’ve been standing up here for two hours.” Kael stepped closer. “She’s got nothing to do with us, Kai.”

“She’s got everything to do with us. She’s why he’s strong enough to beat me.”

“Zaric beat you because he’s faster than you. That’s all it is.” Kael’s voice shook a little, but he kept going. “I’ve been with you since before the crew. I’m not saying this to start something. I’m saying it because somebody should.”

Malakai turned around then, and the look on his face made Kael take a step back before he even realized he’d done it. It wasn’t anger. It was worse than anger. It was nothing at all.

“You’re free to leave,” Malakai said quietly. “Any time. Nobody’s holding you here.”

Kael waited for the rest of it. A threat, a warning, anything. It never came, and somehow that scared him more than if it had.

He didn’t leave. He told himself it was because he wasn’t ready. Umbros pressed against his leg, low and unhappy, and they both knew the real reason was that he still had nowhere else to go.

SCENE TWO — The Field, Three Nights Later

Zaric couldn’t sleep. Since the river, every time he closed his eyes he saw Marina hanging in the air with shadow wrapped around her ribs, and every time he opened them he felt too restless to lie still.

He walked out to the back field behind his parents’ house, the same one he’d run laps in as a kid, and sat in the dirt with Ferrothyn curled up beside him, small enough now that he could rest his head on Zaric’s knee.

“I should have been faster,” Zaric said out loud. The dragon only huffed, warm air that smelled like hot metal.

The wind picked up. Clouds were rolling in from the west, low and heavy, and the first rumble of thunder came through the ground before it reached his ears.

You were fast enough.

Zaric went completely still. The voice hadn’t come from outside him, and it hadn’t come from inside either. It sounded like thunder rolling a long way off, broken into words.

You were fast enough, it said again. What you were not was ready. That is a different thing, and it can be fixed.

Ferrothyn’s head had come up. His eyes were glowing white, and he wasn’t afraid. He was listening.

“Who is this?” Zaric asked. His voice came out smaller than he wanted.

I have been called many things, the voice said. In the old tongues, Sekhem. The one who holds the storm. You will not understand all of that yet. You do not need to.

Overhead, a single bolt of purple lightning forked across the clouds without a sound. The same color as his own.

SCENE THREE — What the Storm Said

“I’ve been hearing you my whole life,” Zaric said slowly. “Haven’t I. The itch in my chest. The way the sky always went quiet around me.”

Not words, until now. You were not strong enough to hold words. You are closer now.

“Why me?”

Because of the creek.

“What creek?”

You were seven. You have told yourself it was a dream, and so has he. The thunder dropped low and almost gentle. Look.

Back Creek, the summer he was seven.

It had rained for three days straight, and the creek behind Mother Ruth’s church had swollen up brown and fast, way past its banks. They weren’t supposed to be down there. They were seven and bored, and nobody was watching.

“Bet I can jump it,” Malakai said, already backing up for a running start.

“Kai, no. It’s too wide.”

He jumped anyway. The clay on the far bank was slick as soap, and his foot went out from under him the second he landed. One second he was there, grinning. The next, the water had him.

Zaric ran along the bank screaming his name. The creek swept Malakai down toward the culvert under the road, a boy-sized shape going under and coming up and going under again. Nobody was close enough to hear. Zaric knew it. He was seven, and he couldn’t swim worth anything, and he jumped in anyway.

The cold hit him like a wall. He got a fist full of Malakai’s shirt and held on, and the current slammed them both against the iron grate of the culvert and pinned them there, water piling up over their heads. Zaric’s lungs were burning. He couldn’t pull them out. He couldn’t let go.

Please, he thought, not even sure who he was asking. Please. Not him.

Lightning struck the water.

Everything went white and silent. Then something warm and enormous closed around his hand, and for the length of one heartbeat Zaric wasn’t a scared, drowning kid anymore. He was fast. Impossibly fast. He tore Malakai free of the grate, hauled him up the bank, and ran, a limp, coughing boy over his shoulder, faster than any seven-year-old had ever run, all the way to the church steps.

Then he collapsed, and when he woke up, a grown man was bending over them, saying something about a miracle.

Malakai remembered none of it. He’d been out cold the whole time. Zaric told everyone the creek had pushed them out on its own, and after a while he started to believe it was a dream.

You pulled him out of the water once. You ran with him on your back. He doesn’t even know. Years later he’d stand in front of you with shadow in his hands, and try to put you in the ground.

The field came back slowly. The wind, the crickets, Ferrothyn’s warm weight against his knee.

“He doesn’t remember,” Zaric said. His voice cracked on it.

No. The thunder was quiet for a moment. That part I am sorry for. I did not choose you for the lightning. I chose you because you jumped in before you knew if you could swim. Power is easy to give. That is not.

Zaric wiped his face with the back of his hand and didn’t say anything for a while.

“There’s something else,” he said finally. “He was hearing a voice too. When we were kids.”

The wind went very still.

Yes, Ra-Sekhem said. And that voice will tell him it is a gift. It is not. A gift lets you leave.

The clouds started to break apart, slowly, moonlight cutting through in long silver lines.

Marina will teach you to control what you carry. Learn from her. And when it comes to the fight, do not wait for me to speak. The storm is already yours. You only have to stop asking permission to use it.

Then the thunder was gone, and the field was just a field again, crickets starting back up one at a time like nothing had happened.

Zaric sat there until the sun came up, one hand on Ferrothyn’s neck, trying to decide whether he’d been given a blessing or a warning.

Probably both, he decided.

SCENE FOUR — Telling Her

Marina listened to all of it without interrupting, which for her was its own kind of miracle. When he finished, she was quiet for a long moment.

“He talked to you,” she said finally. “Directly. In words.”

“Is that bad?”

“It’s very, very rare.” She rubbed her forehead, then dropped her hand and glared at him. “And you sat in a field for six hours before telling me?”

“I was processing.”

“You were being an idiot.” But her mouth was fighting a smile, and she lost. “Come here.”

She pulled him in by the front of his jacket and kissed him, quick and hard and not at all gentle, the way she did most things. When she let go, her eyes were bright.

“Next time something tells you the storm is yours,” she said, “you wake me up. I don’t care what time it is.”

“Yes, ma’am.”

“Don’t ‘ma’am’ me. I’m three hundred, not dead.”

Zaric laughed for what felt like the first time since the river. Whatever was coming, they were going to meet it together, and he was starting to believe that might be enough.

Two sons, two voices, two skies. One of them was told to take. One of them was told to carry. From far enough away, you couldn’t tell them apart.

From close up, it was the whole difference.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 21,
    partLabel: 'PART III — What the Storm Leaves Standing',
    title: 'A Plate for Him',
    povCharacter: 'Zaric',
    content: `Some absences don’t leave a hole. They leave a shape, and the people who loved what used to fill it keep setting the table around it anyway, as though hope were just another kind of silverware.

SCENE ONE — Sunday Dinner

Marina had changed clothes three times that morning, which she would have denied under oath. In three hundred years she had stood before elder councils and warlords and one deeply unpleasant river god, and none of them had ever made her palms sweat the way a pound cake from the Piggly Wiggly did, held in both hands on Odessa’s front porch.

“They’re going to hate me,” she said.

“My mama’s going to feed you until you can’t stand up,” Zaric said. “That’s how you’ll know it’s going well.”

“I have dined with kings, Zaric.”

“Did any of them say grace for twenty minutes?”

She had no answer for that, which annoyed her more than she let show.

Odessa met them at the door, wiped her hands on her apron, looked Marina up and down exactly once, and said, “You’re thinner than he told me. Sit.” It took Marina a full minute to understand that this was approval, and that in this house, approval came on a plate.

The table had been set the way a table gets set when a family wants to say something it has no words for: the good dish for the macaroni and cheese, collards cooked down with smoked turkey, fried chicken stacked high enough to feed a congregation, and sweet tea so sweet it made her teeth ache in a way she found, to her surprise, that she didn’t mind. Elias sat at the head, his big cracked farmer’s hands folded around a fork he wasn’t allowed to lift yet. Zaric’s sisters were grown now, Tanya with a baby on her hip and Reece pretending very hard not to stare at Marina’s ears.

Elias said grace, and it did run long. Marina kept her eyes open and watched the evening light slide across the tablecloth, and that was when she noticed one more place, set at the far end of the table: a clean plate, a fork, a glass of tea going warm. Nobody sat there. Nobody looked at it either, with the elaborate carelessness of people looking very carefully at something.

Reece caught her watching. “Mama does that,” she murmured. “She doesn’t know she does it.”

“I know I do it,” Odessa said from the stove, not turning around. “Eat your food.”

SCENE TWO — The Porch

After supper Elias carried his coffee out to the porch and Zaric followed, because that was how the evening had always gone in that house, with the women’s voices in the kitchen behind them like a river heard through a wall. The light was going orange over the soybeans, and somewhere down the road a dog was complaining to nobody about something.

“That’s a good woman,” Elias said.

“She’s a handful.”

“I said good. I didn’t say easy.” He drank. “Your mama’s a handful. Thirty-one years and I’m still finding out how much.”

They sat a while. A truck went by on the county road with its windows down and the bass shaking its doors, and they both watched it all the way to the bend, the way men do when a thing is too big to say and a truck is a convenient place to look.

“Daddy,” Zaric said finally. “Say somebody’s gone bad, and you’re the one who pulled him out of the water one time. Does that mean you owe him something? Or does it mean you don’t?”

Elias took a long while with that. He didn’t ask who they were talking about. He’d known since the day Malakai stopped coming around, the way a farmer knows a field has gone wrong before the first leaf shows it.

“When I was coming up,” he said, “I knew a man who got carried out of a house fire. Neighbor went in and got him. That man spent the rest of his life telling everybody what a hero that neighbor was, and he never once asked himself what he was supposed to do with the extra years.” He turned the cup slowly in his hands. “Being pulled out ain’t a debt, son. It’s just a thing that happened to you. What he does after belongs to him, same as what you do after belongs to you. The Lord don’t keep ledgers like that.”

“That’s not an answer.”

“No, it ain’t.” Elias almost smiled. “I’m a farmer. I can tell you when to plant. I can’t tell you what’s in somebody else’s ground.”

It wasn’t an answer, and they both knew it. But Zaric had the feeling, sitting there in the last of the light, that he’d been handed something anyway, the way you are handed a seed: no promise attached, only the plain fact that it was yours to put in the earth or not.

SCENE THREE — Denise

The car came up the drive just after dark, an old Buick with a dented fender that Zaric would have known anywhere. For ten years it had been the car that came to collect Malakai when church ran late. Denise stepped out slowly, holding her purse in both hands the way people do when they’ve come to ask for something they don’t think they deserve.

Odessa was out the door before the engine stopped ticking. The two women stood there a long moment, and then Odessa opened her arms, and Denise walked into them like she had been walking that way for months.

Later, at the kitchen table, over coffee neither of them touched, Denise talked. She didn’t cry. She told it flat, which was somehow worse. The headaches. The father who wasn’t a man. Twenty-six years of moving apartments every time the dreams got bad, of keeping a Bible under his mattress, of lying awake in the next room just to listen to him breathe.

“I thought if I loved him hard enough, there wouldn’t be room for it,” she said. “That was all I had. That was my whole plan.”

Zaric stood in the kitchen doorway. She looked up and he understood that she had come to see him as much as Odessa.

“I’m not going to ask you to forgive him,” she said. “And I’m not going to ask you not to stop him. I know what he’s done. I know what he tried to do to that girl.” She glanced toward the living room, where Marina had gone very still on the couch. “I’m sorry. For all of it.”

Marina opened her mouth, and Zaric watched the temper rise in her, and then watched her set it down on purpose, carefully, like a hot dish on a counter. “He’s your son,” she said. “I’d be more worried if you weren’t here.”

Denise nodded once. Then she turned back to Zaric.

“Just don’t let him die thinking nobody wanted him back,” she said. “That’s all. If it comes to that. Can you do that for me?”

Zaric thought about the creek. About a wet shirt held in his fist until his lungs gave out, and how nobody had ever stopped to ask him whether it was worth it.

“I’ll try,” he said, because it was the only true thing he had.

He would remember that promise later, at the exact moment he least wanted to.

Hope is a small, stubborn animal. It washes the extra plate with all the others, dries it, and puts it back in the cabinet, not because it thinks anyone is coming, but because it never learned how to stop expecting them.`,
  },
  {
    bookNumber: 1,
    chapterNumber: 22,
    partLabel: 'PART III — What the Storm Leaves Standing',
    title: 'The Country Where Clocks Go to Die',
    povCharacter: 'Zaric',
    content: `There is a place where the rain has been falling for nine thousand years and not one drop has reached the ground. The birds there are stuck mid-wingbeat, the prayers stuck mid-word, and nobody ever came to tell them it was over.

SCENE ONE — The Clay Pit

Nyx’s trail ended at the old clay pit off County Road 14, the one everybody in the county called the Red Hole and nobody ever swam in. Marina had followed the wrongness for three nights, reading it the way a farmer reads a sky, and on the fourth night she brought the rest of them down the cut road with their lights off.

Zaric had never been afraid of the dark. He’d been raised on a farm, where the dark was only the other half of the day. But this dark felt like it was listening.

Six of them went down together. Igniss walked with fire curled loose in his fists, like a man warming his hands at a stove that wasn’t there. Terran kept one palm trailing along the clay wall, listening to it. Gale had gone quiet an hour ago, which worried everyone more than any monster could have. Solene came last with her light turned down to a candle’s worth, and even that was enough to make the red walls glow like the inside of a mouth.

“There,” Marina said.

At first Zaric saw nothing. Then he noticed that the far wall didn’t line up with itself. A seam ran down the clay, thin as a hair, and along it the night was half a second behind the night beside it, so that the whole slash of dark seemed to stutter, like a record skipping on a single word. When he looked straight at it, his eyes ached. When he looked away, he could hear it: a faint ticking that ran forward and backward at the same time.

“Somebody cut the night open with a bread knife,” Igniss said, “and forgot to close it.”

“That’s a tear.” Marina’s voice had gone flat and sharp. “Old and hungry, and Nyx has been feeding it. If we go through, none of the rules we know come with us.”

“Which rules?” Terran asked.

“All of them.”

SCENE TWO — Falling Up

They crossed holding hands, because Marina said that was the only way nobody got left behind in a different minute than everyone else.

It felt like falling up a staircase. Zaric’s teeth hummed in his jaw. His heartbeat came twice, once in his chest and once a little later from somewhere behind his ear. Beside him Gale breathed in, and her breath came out before she’d finished inhaling, a pale puff drifting back toward her mouth as though it had changed its mind.

Then the pressure let go, and they were standing in the Time Realm.

There was no sun. A band of brass-colored light wheeled slowly around the edge of the sky like a hand sweeping a dial, and wherever it passed, the land changed its age. Grass burst green at their feet and withered to straw in three breaths, then burst green again. The ground was black glass sand that drifted upward in thin slow threads toward a sky the color of an old bruise. Far off, a river ran in a perfect circle, chasing its own tail. Farther still stood a tower that looked built from dropped glasses, hundreds of them, each one caught in the instant before it hit the floor.

And all around them hung the rain. Every drop had stopped on its way down and shone in the air like a bead of lit glass. Zaric reached out, and one drop turned in the light, cold against his fingertip, holding the whole gray sky inside it.

His other hand had already come up on instinct, a spark gathering. The lightning came out of the sky before he had finished the thought, cracked into the glass twenty yards away, and then, a full second later, his own palm fired the bolt he had only just decided on.

Marina caught his wrist. “Don’t call it twice,” she said. “Time will answer both.”

SCENE THREE — Raymond

They moved through the hanging rain in a tight knot, turning drops aside with their hands and leaving cold wet lines up their sleeves. A little brown bird hung at head height, one wing up and one wing down, a single black eye rolled toward them as if it had been trying for centuries to finish a thought.

“The ground remembers,” Terran muttered. He had stopped walking. “Every step I take, it’s already showing me where I’m about to put my foot. It’s like walking behind myself.”

Up ahead, on what had once been a road, something was stacking boxes.

It stood about seven feet tall, with gray skin gone slack as old canvas and a crown of bent bone growing off its skull. But it wore a faded green work vest with a name stitched over the pocket, RAYMOND, and its long hands were lifting boxes that weren’t there onto a shelf that wasn’t there, squaring each corner with great care. Then it turned and lifted another one.

Igniss’s fire flared. Marina put a hand flat on his chest without looking at him. “Don’t. It isn’t hunting.”

Zaric walked forward before he had decided to. The thing turned its head slowly, and its long face was a human face that had been left out in the weather for a thousand years.

“Is it Thursday?” it said. The voice was dry as paper. “Truck’s late. Truck’s always late on Thursday.”

“How long have you been waiting?” Zaric asked.

“Since before the truck.” The head tilted. And for one moment the dull eyes cleared, and something looked out of them that was frightened and entirely a man. “I had a girl,” he said. “Seven years old. She wanted a pony.”

Solene’s light brushed him, and he flinched, and for a second the bone crown seemed to shrink. Then the glaze came back over his eyes like a lid, and he turned to the shelf that wasn’t there and lifted another box.

Nobody spoke for a while. There are fates worse than dying, and Zaric understood for the first time that one of them is being forgotten while you are still standing up.

“That’s what this place does,” Marina said at last, very quietly. “It doesn’t take everything. It burns off the rest and leaves the habits, and then it sends what’s left to hurt people.”

“Can he come back?”

“I don’t know.” Her jaw was tight. “In three hundred years, I’ve never been sure anyone ever tried.”

SCENE FOUR — Half a Second Ahead

The patrol found them on the way back. Four demons came down the glass road in no hurry at all, and that was the worst part, because they’d had a very long time to learn what hurry was for. One had been an elf, once, and wore the rusted ruin of a knight’s armor with moss still growing in the joints. One had been a dwarf, with furnace-red eyes and a hammer big enough to flatten a car. Two had been men, and the way they walked still looked like men on their way home from work.

“Fight half a second ahead of yourselves,” Marina said. “Don’t aim where they are. Aim where they’re about to have been.”

It sounded like nonsense, and it worked anyway. Igniss threw fire at an empty patch of air and the elf knight walked straight into it. Gale loosed a gust that arrived late, exactly as the dwarf swung, and knocked the hammer wide. Ferrothyn swelled from the size of a big dog to a roaring wall of iron, and his breath of light tore a hole through the second demon before it had finished falling.

Zaric stood in the middle of it, with the rain hanging in glittering rows around him, and did the strangest thing of his life. He let go. He stopped steering the lightning and let it run out ahead of him, trusting the Realm’s stutter to carry it where it needed to be. The bolt left his hand and vanished. Then, a heartbeat later, it struck the elf captain exactly where his hand had been going to reach.

The demons didn’t die so much as unwind, flying apart into threads of brass light that drifted up toward the sky with the glass sand. When it was over, the road stood empty, and Igniss was laughing in short helpless bursts, and nobody told him to stop.

SCENE FIVE — Hello, Zaric

They were almost back to the seam when Zaric stepped on a patch of wet glass and the ground woke up under his boot.

The hanging rain shifted. The light turned warmer and browner, and the air smelled suddenly of red clay and creek water. A swollen brown stream tore past his feet, and a seven-year-old boy was running along its bank, screaming a name.

He knew it. He had lived it. He had never once seen it from the outside.

The boy was so small. That was what struck him. He had never remembered himself being that small, with shoulders like a bird’s and a wet shirt stuck to his ribs. He watched his younger self hesitate for exactly one second at the edge of the bank, and then jump, and he felt the old cold close over his own head as if it were happening again.

“Zaric.” Marina’s hand was on his arm. “Zaric, don’t. That’s not a memory. The Realm is showing it to you.”

“Why?” he whispered.

Then he saw the man on the far bank.

He stood in the downpour without a single drop touching him. He was tall, in a long coat the color of a closed door, with one hand lifted from his side as if he were conducting something. Under the lightning the face looked young and old at once, and the jaw was very, very familiar. Zaric had spent his whole childhood looking at that jaw across a supper table.

The man watched the small boy haul a limp one up the bank. He watched the white flash take the world. When the light cleared, he lowered his hand slowly, like a man who has just seen the thing he’d been waiting centuries to be sure of.

Then he raised his eyes, across seventeen years, and looked straight at the grown man watching him.

“Hello, Zaric,” said Malzareth, and smiled with perfect courtesy.

The glass went dark. Marina hauled him backward by the jacket, and the seam closed behind them with a long slow sound, like a held breath finally let go.

They stepped out into the clay pit at gray dawn. Gale’s phone said they’d been gone eleven minutes. Igniss’s watch said four days. Zaric’s phone showed nineteen missed calls from his mother, and he stood there with it glowing in his hand and could not make himself dial.

“He was there,” he said. “The whole time. He saw it. He saw me get it.”

Marina didn’t answer. She was staring at the place where the seam had been, and for the first time since he’d known her, she looked afraid.

Zaric didn’t know yet how many sleepless nights that smile would cost him.

Somewhere a man still stacks boxes for a truck that stopped coming before his daughter was grown. He thinks it’s Thursday. The cruelest thing about that country is how patient it is.

It never has to break you. It only waits until you forget what the waiting was for.`,
  },
];
