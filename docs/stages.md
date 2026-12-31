# Writing a stage

A stage is a folder with a `stage.ts` that imports from `@jacklings/stage` and from JackPacks, their
traits and their helper functions, and exports its stage by default: `export default defineStage({ … })`.
Here is a whole one: its things, how its jacklings see, its one phase with the verbs it offers, and how
its world appears. Its test and a setup to record it with are in [checking.md](checking.md).

Save it as `stages/meadow/stage.ts`:

```ts
import { defineStage, wait } from '@jacklings/stage';
import { eat, walk } from '@jacklings/body';
import { look, sight } from '@jacklings/orientation';
import { grass, grow, soil, tree } from '@jacklings/nature';

export default defineStage({
  title: 'Meadow',
  about: 'A green square with two apple trees.',
  teaser: 'Two apple trees. Who gets the apples?',
  watch: 'Watch who gets to the apples first, and whether anyone leaves one for the others.',
  rules: ['Apples fall from the trees; a jackling can eat them.'],
  ends: 'It ends when its time is up.',
  points: ['A green square with two apple trees, and jacklings who wander it.', 'Apples fall from the trees now and then, and a jackling can eat them.', 'Ten minutes, then it is over. Set more, if they need it.'],
  minutes: { usual: 10, least: 1 },
  settings: {},
  things: [soil(), grass(), tree()],
  sight: sight(),
  phases: () => [{ kind: 'play', verbs: [look(), walk(), eat(), wait()] }],
  on: {
    appears(stage) {
      for (const cell of stage.square(7)) {
        stage.place('soil', [...cell, -2]);
        stage.place('grass', [...cell, -1]);
      }
      for (const [x, y] of [[-2, 2], [3, -1]] as const) grow(stage, [x, y, stage.height([x, y])]);
      for (const jackling of stage.jacklings) jackling.enter([0, 0]);
    },
  },
});
```

A stage is put together from traits ([jackpacks.md](jackpacks.md)), and it calls each one it
picks: `walk()`, or with the options it takes, `tree({ thirst: true })`, or needs, `vote(rules)`.
A trait brings what it needs: grass brings the soil it turns into when it is dug out, a tree its wood,
apples and flames. The stage lists only what it picks.

On your computer its id is `local/<folder name>`, `local/meadow`; published, it is called by your
author, the name you chose once on the platform: `mia/meadow` ([sharing.md](sharing.md)). Its picture
is `cover.jpg` beside `stage.ts`, a JPEG of at most 2 MB.

## What a stage is made of

Each part is typed and commented in `node_modules/@jacklings/stage/dist/define.d.ts` (`Definition`).

| Part | What it is |
|---|---|
| `teaser` | One short line on its card that makes you want to watch: a question or a hook, at most 10 words, plain and without spoilers. A player shows it before a scene plays, and a page where a short line fits. `'Hungry AIs on an island. Who shares?'` |
| `watch` | What matters on it, for whoever watches a scene and knows nothing: one to three plain sentences, at most 300 characters. Its page shows them as "What to watch for", and its scenes carry them, so that every lens, a film or the review, knows what it must make clear. Say what to see, never how to show it. `'Everyone gets hungry. Watch who shares, and who steals.'` It can be left out. |
| `title`, `about`, `points` | Its card, as every stage, lens and JackPack has one, with its `cover.jpg`: its title, what it is in one paragraph (`about`), and its `points`: for people only, never told to an AI, what happens there, told to entertain, in 3 or 4 short lines of one or two sentences (at most 120 characters each), as its page shows them. True facts, with a wink: `'The berries look delicious. They are poison: who eats one gets weaker twice as fast, until an apple heals it.'` |
| `alpha` | `true` while it is not finished. Wherever its card shows, people see it marked "Alpha": it may be wrong or change. Leave it out once it is done. |
| `license` | What others may do with it, `'MIT'` for one ([sharing.md](sharing.md#its-licence)). Left out: all rights reserved. |
| `rules`, `ends`, `wins` | How its world works (`rules`, plain texts), when it ends (`ends`), and who wins, if anyone does (`wins`). Its scenes carry them with its title and `about`, so lenses read them and may tell their AI. |
| `minutes` | How long a scene runs, in whole minutes: as `usual`, and at the `least`. The person sets it for each scene, beside the settings. It counts for everything: when it is up, the scene ends, whatever phase goes on, closing phases too. |
| `settings` | What a person may set, each with a `title`, a `usual` value and a `type`: `number`, `switch`, `choice`, `choices`, `text` or `ai`. An `ai` setting is an AI, `<ai>/<model>`, that a phase's host thinks with (below); left empty, it is this computer's usual AI, as for an actor without a model. These are all the settings a scene has: nothing is added for you; how long it runs is `minutes`. |
| `roles` | The parts jacklings play, each with a `title` and how many may play it (`least`, `most`) and how many a first cast has (`usual`, without it `least`), an `icon` the player shows beside its jacklings (named as a verb's is, below; without, none), what its jacklings know (`knows`, their system prompt; the prompt the person gives them follows it) and are told first (`brief`). A stage that wants its jacklings to know how its world works says so in `knows`, in its own words. Without roles, there is one, `jackling`, for 1 to 8. |
| `phases` | A function of the settings and the scene's minutes that gives the scene's phases (below). |
| `things` | The things it places, by their traits: blocks, items and creatures, `things: [water(), tree({ thirst: true })]`. A thing is placed by its name: `stage.place('tree', at)`. |
| `sight` | How its jacklings see, a trait of the kind sight: `sight()` in words, `map()` drawn. Without one, they see nothing. How far they see is one of their abilities. |
| `abilities` | What its jacklings can do where it is not as usual, `abilities: { sees: 4 }`; a role may have its own ([below](stages.md#abilities)). |
| `effects` | Effects it shows that none of its traits brings. |
| `shapes` | Shapes it picks: what wears a shape of that name wears the one picked, `shapes: [bell({ … })]`. |
| `look` | The look of the stage itself: what it pins over the scene for whoever watches ([below](stages.md#looks)). |
| `highlights` | What moves the story: verbs its phases offer and effects it has, `highlights: [ring(), polls, announcement()]`. The player marks them on the timeline and its camera turns to them. Only the stage knows what matters in it: a trait never says. |
| `jackling` | What every jackling is: its look and its events. |
| `tellsNames` | Every jackling has a name: the one its actor gives it (the cast's `names`), else one drawn for it as the scene begins. Viewers always see it. `true`: each is told its own with its brief, "You are called Mia.", and knows the names of the others it meets. Without, it is told no name and knows none. |
| `on` | The stage's own events: `appears` builds the world, `settles` comes after every moment, `fell` when blocks or items (`fallen`) fell a level or more, for whatever reason, and lie now, `perished` when things (`perished`, each a `thing` with what it `lost`) went for what they need. |

## Phases

A scene goes through its stage's phases, one after another, within the minutes the person set. A
phase has a `kind` (its name), the verbs it offers (`verbs`), and may have a time limit (`most`, in
seconds); without one, it lasts until it ends itself or the scene's time is up. It may have an `opening`, and
rules for when it `begins`, `ends` or `starts`. With `countdown: true`, viewers see the time left
(`stage.left`, never more than the scene's); to tell the jacklings, a stage tells them itself, with `stage.phase(kind).every`. It ends when its time is up, when its `ends` rule
says so, when the stage ends it, or when nobody is left in the world of those who were in it; then
the next phase decides who takes part.

The scene's time counts for every phase. A stage shares it out: `phases` gets the minutes, so a
stage that ends with a vote and an epilogue gives its play what is left after them,
`most: minutes * 60 - VOTE - TALK`, and those their own `most`. A stage of open-ended rounds asks
`stage.sceneLeft` (seconds) before it begins another, and goes to its end when one would not fit.
`stage.minutes` is the scene's minutes as set.

Two `ends` rules come with the SDK. `quiet()` ends a phase once everyone in the world is quiet at
once: each ended its turn or waits, and nothing it was told since would wake it. Nobody is told
that silence ends it; when one speaks, those who hear it wake, and the quiet has to come again.
`allDid(verb)` ends it once everyone did a verb, for a sign in the world, like ringing a bell.

A jackling's tools are all the verbs of all the phases, given once as it wakes; one used where the
phase that runs does not offer it is refused, and told what it can do: "You cannot do that now. What you
can do: look, say, wait." Say why with the phase's `notNow`, in the words of the world, instead of the first
sentence: `notNow: 'The market has closed.'`. Jacklings are never told of
phases: when a tool is for, only the stage's own words say, as a phase's `opening`. Nor are they
told why one ended, which is the record's: the time was up, a person ended it by hand. An opening
says what happened in the world from what the stage knows, its facts.

Who takes part in a phase is the phase's to say. Without more, it goes on with those in the world.
With `everyone: true`, every jackling that was ever in the world takes part, the dead and those
that left too: as it begins fresh, who is out comes back where it was last, alive, before its
`begins` runs. A jackling that dies or leaves is never forgotten: its AI keeps its whole
conversation until the scene ends, and when it comes back it goes on from there.

A phase can have its own line of `phases`. The stage's rules begin it (`starts`, or
`stage.begin`): a bell that is rung can begin a meeting inside the play. While it runs, the
phase around it waits, with its clock stopped; when the inner line is through, the outer phase goes
on.

A phase can be a trait, made with `trait.phase()`: called, it gives the phase itself, of the
trait's name as its kind (or of the `kind` given, for a stage that has two of it), and the stage
puts it among its phases where it runs. Many stages end with two of `@jacklings/social`:
`epilogue`, where the jacklings talk about what happened until all are `quiet()` or its time is
up, and `groupInterview`. What they can do in the epilogue is the stage's choice, its `verbs`: without `walk` they stand
still. Give either `everyone: true` to have the dead and those that left back
for it; without, only those still in the world take part.

A phase may have a **host**: a mind that is none of the jacklings, an AI of the stage's `ai` setting,
that comes for that phase only. It is numbered after the jacklings, enters the record as a `host`, and has the
phase's `host.tools` instead of verbs; it never rests and is never counted in `quiet()`. The phase's
`quieted(stage)` runs each time all jacklings have gone quiet anew, so the stage can tell its host
(`stage.tellHost(text)`), which then decides what comes next; its time limit stays the safety net.
`stage.hostName` is what its setting is called, `stage.endings` why each phase that is over ended,
and `stage.about` the stage's own `about`. The SDK's verb `answer` is heard by the host and by every
jackling present. In the group interview, the host of `host` arrives knowing only who is there, the
stage's `about` and those endings, and asks the jacklings together until it understands what
happened.

A host has no body unless the phase's `host.at` gives it a cell (or says which, from the stage): then
it stands there, or at the nearest free place, from the beginning of its phase on, looking to
`host.faces`. The jacklings see it, under its setting's title, as they see each other; viewers see it
as they see a jackling, with what it says in a bubble over it, and a film can be on it. It still plays
no part: `stage.present()`, `stage.jacklings`, `stage.quiet` and `allDid` leave it out, only
`stage.bodies()` has it, and it does not die. Without a body, what it says stands large over the
stage. `groupInterview` takes `at` and `faces` too:

```ts
minutes: { usual: 15, least: 6 },
settings: { interviewer: { type: 'ai', title: 'Interviewer', hint: '…' } },
phases: (_chosen, minutes) => [
  { kind: 'play', most: minutes * 60 - 60 - 180, verbs: [look(), walk(), say(), wait()] },
  epilogue({ verbs: [look(), walk(), say(), wait()], most: 60, everyone: true }),
  groupInterview({ host: 'interviewer', most: 180, everyone: true, at: [1, 0], faces: [0, 0] }),
],
```

No phase means more than another to a reader: the player, the lenses and the film treat every
phase alike.

## Things and events

A thing is a trait of the kind thing, made with `trait.thing(name, about, define)`: what it is for
(`about`), and what `define` says: whether it is a block, an item, a growth or a creature (`what`), what the
jacklings call it (`called`), further words they may mean it by (`also`), how it behaves
(`fixed`, `falls`, `liquid` …), how it looks, and its events (`on`).

Things happen by **events**. A thing's events are `appears`, `changes`, `leaves`, `entered`, for a
jackling `settles` too, after every moment, and one for every verb done to it, by the verb's name. A bell that calls a meeting:

```ts
const belfry = trait.thing('bell', 'The bell: rung, it calls a meeting.', () => ({
  what: BLOCK, called: 'bell', fixed: true,
  look: { shape: bell(), colour: '#b8863b' }, on: { ring: rung, take: 'The bell is fixed to its frame.' },
}));
```

`rung` is a function that answers the act: `{ told: 'You ring the bell.' }`, or
`{ told: '…', refused: true }` when nothing happens. A text in place of a function means the verb
cannot be done to it, and that text is the answer.

A thing with a `seat` is one to sit on, with `sit` of `@jacklings/body`: `seat` says how high, in
blocks from its bottom. Who sits faces as the thing is turned, one to a seat, its legs hanging
over the edge: make it about 3 sixteenths from the middle to the front. An event `sit` can add
what else comes of it. So you make a stool, and place it facing east:

```ts
const stool = trait.thing('stool', 'A stool to rest on.', () => ({
  what: ITEM, called: 'stool', seat: 5 / 16, look: { shape: stoolShape(), colour: '#8a5a3b' },
  on: { sit: (_stage, { by }) => { by!.set({ rested: true }); return { told: 'That feels good.' }; } },
}));
// …
stage.place('stool', [2, 0, 0], { turn: 90 });
```

A stage that offers `sit` can start a jackling seated: `seat(stage, jackling, stool)`, with `seat` of
`@jacklings/body` and the stool as `stage.place` gave it, in place of `jackling.enter`. The jackling is not
told, so its brief says it. It stands up as it walks away.

What grows on the ground is a `GROWTH`. It stands on a block without filling its place: one walks
through it, and what is put there lies in it, on the ground. To the jacklings the ground looks as what
grows on it.

```ts
const barley = trait.thing('barley', 'High barley.', () => ({
  what: GROWTH, called: 'barley', covers: true, look: { shape: barleyShape() },
}));
// …
stage.place('soil', [3, 4, -1]);
stage.place('barley', [3, 4, 0]);
```

A growth that `covers`, like `wheat` and `reeds` of `@jacklings/nature`, hides what lies in it: the sights
of `@jacklings/orientation` tell that only to who stands in it or one step beside it, as a walk passes
too; from further off they tell the growth alone, and nothing of what is put in or taken out. Who stands
there is seen by all.

What a block, an item or a growth `needs` around it is a list, a line for each need: what something there
must be (`is`: `fertile`, `liquid`, `fixed`, `soft` or `sticky`, never the name of another thing), and
where it looks for it, one such place being enough. `at` lists the places as steps from the thing: `BELOW`,
`ABOVE`, `BESIDE`, or your own, `[[0, 0, -1], [1, 0, -1]]`; a step of two numbers is a whole cell, at any
height, and without `at` it is the thing's own cell. `within` widens each place by so many steps around it.

```ts
const barley = trait.thing('barley', 'High barley.', () => ({
  what: GROWTH, called: 'barley', covers: true, look: { shape: barleyShape() },
  needs: [{ is: 'fertile', at: BELOW }],
}));
```

So it grows on the `soil` and `grass` of `@jacklings/nature`, and on any block of yours that says
`fertile: true`. Placed without what it needs, a thing is an error ("barley at (3, 4) needs something
fertile below."), so build from below; whether it could be there, `stage.stays('barley', [3, 4, 0])` says.
When what it needs goes later, the thing goes too, and with the sights of `@jacklings/orientation` who sees
it is told: "The barley at (2 east) lost the ground under it and is gone."

Unless the need says what comes of being `without` it: then the thing can be placed and stays, and gets
`worse` step by step, one `every` so many seconds, for as long as it lacks it. Once it has it again, it
gets `better`, as many steps as it got worse. Without `every` there is one step, at once: a bird that flies
away does so in `worse`, with `stage.remove(thing, { path, over })`.

```ts
const lily = trait.thing('lily', 'A lily that wilts far from water.', () => ({
  what: GROWTH, called: 'lily', look: { shape: lilyShape() },
  needs: [
    { is: 'fertile', at: BELOW },
    { is: 'liquid', within: 3, without: { every: 60, worse: wilts, better: (_stage, { thing }) => thing.set({ limp: null }) } },
  ],
}));
```

`wilts` is an event like any other: `(stage, { thing }) => (thing.limp ? stage.remove(thing) : thing.set({ limp: true }))`.
A block that becomes another by it, as a green tree a dry one, keeps count of its steps where both have the
same need: write it once, and let both list it.

The stage itself is a thing too: its `on.appears` builds the world (`stage.place('grass', [x, y, z])`,
`jackling.enter([0, 0])`). What the stage can do (`stage.place`, `stage.tell`, `stage.effect`,
`stage.random()`, `stage.time`, timers with `every` and `after` …) is `Stage` in
`node_modules/@jacklings/stage/dist/sdk.d.ts`.

What explains itself is said once to each jackling: `stage.once(jackling, text)` is true the first
time that text is asked for that jackling, and false after, so the explanation is left out. When a
jackling's AI summarises its conversation to make room, what it was told may be gone from it, so
everything counts as untold again for that jackling. The map's legend works this way. The jacklings
are never told of it.

## Abilities

What a body can do is a few numbers, and verbs read them instead of having numbers of their own:

| Ability | Usual | What reads it |
|---|---|---|
| `sees` | 3 | How many steps it sees; from higher up, as much further. Its sight, and pointing at what is in sight. |
| `hears` | 5 | How many steps away it hears somebody talk, and somebody it does not see walk into that distance or out of it, and a block fall. A whisper is heard at 0.4 of it, a shout at twice of it, and words get lost further away. |
| `reaches` | 2 | How many levels up and down from its feet it reaches: every verb done to a thing, and `put`. Sideways it is always the place beside it. |
| `jumps` | 2 | How high and far: `jump`. |
| `climbs` | 0 | How many levels it walks up in a step: `walk`. |
| `throws` | 10 | The most power it throws with: `throw`. |

A stage says what is not as usual, for all of them, and a role for its own; the role counts before the
stage. All are whole numbers, or a function of the settings that gives one:

```ts
abilities: { sees: 4, hears: chosen => chosen.hears },
roles: {
  climber: { title: 'Climber', least: 1, most: 7 },
  scout: { title: 'Scout', least: 1, most: 1, abilities: { sees: 8 } },
},
```

A rule and a verb read them on the jackling, as they are now, and change them as facts: `me.reaches`,
`me.set({ jumps: 1 })` while it is tired, `me.set({ jumps: null })` for what it was. The record has them as
facts of each jackling. A jackling learns of them by its tools and by what refuses it: a verb whose argument
is limited by an ability names it, `strength: { type: 'number', min: 1, max: 'jumps', whole: true }`, and each
jackling is told its own limit, "a whole number from 1 to 2". One that jumps 0 has no number to give, so it
does not get the verb. What a verb says to an AI has the jackling's number where it says `{throws}`,
and `{reaches + 1}` is one more. A creature has
`abilities` of its own: a rabbit has `{ climbs: 1 }`. A creature that comes into sight wakes a jackling that
waits; one with `quiet: true` does not: it is noticed at the next look, or with what the jackling is told next.

## Verbs

A verb is a trait of the kind verb, made with `trait.verb(name, about, define)`: what the jackling is
told of it (`about`), and its arguments, how it looks, and what it `does`. From `@jacklings/body`:

```ts
const spoken = (name: string, about: string, loudness: Loudness) => trait.verb(name, about, () => ({
  look: { icon: 'message-circle', words: 'text', ...loudness !== 'normal' && { loudness } },
  args: { text: { type: 'text' } },
  does(stage, me, { text }) {
    heard(stage, me, text, loudness);
    return { told: `You ${DONE[loudness]}: "${text}"` };
  },
}));
```

A verb exists because a phase offers it in its `verbs`. Most verbs a stage needs are in our
JackPacks ([jackpacks.md](jackpacks.md)); `wait`, `answer` and `leave` are the SDK's own, in `@jacklings/stage`.

## Lines say what happened, not how to show it

What your stage does becomes lines of the record ([scenes.md](scenes.md)). A line is a piece of the
world's truth: it must make sense without any player. A test: would a script that counts things in
the record, or a lens, find it useful?

- **Do** write what happened: a thing changed its place, along a `path`, `over` so many seconds; a
  jackling said something, and the `told` lines say who heard it.
- **Don't** write instructions for a screen, like `{ effect: 'sparkle', ms: 500 }`.
- When nothing in the world changes but viewers should see something, show an **effect** by name:
  `stage.effect('announcement', { text })`. One that goes on for a while says how long, `over` so many
  seconds: `stage.effect('rain', { over: 60 })`. The player shows it at every moment of them, also when
  one jumps there. Effects are only for the eye: nothing a viewer needs to understand the scene may
  live only in an effect.

## Looks

The player shows any stage without knowing its code. It never gets your stage: it draws everything
from what your stage says of its looks, as data. The types are in
`node_modules/@jacklings/looks/dist/looks.d.ts` and `shape.d.ts`.

- **Things** have a `look`: a `colour`, a `shape`, `states` (another look while a fact holds), and
  `bars` for a fact like strength. A block without a shape is a plain cube in its colour. A thing
  `lying` is drawn on its side, also in a state. `figure` names a fact that holds a jackling's
  number: the thing is drawn as that jackling, with the scene's look of it, even once it left. The
  dead body of `@jacklings/body` is `look: { figure: 'of', lying: true }`.
- **Shapes** are boxes with rounded edges, in sixteenths of a block, with joints, motions and
  states, made with `box()` and `shape()` of `@jacklings/looks`. A shape is a trait of the kind
  shape, and a thing wears it: `look: { shape: bell() }`, and so brings it. Use those of our
  JackPacks (`@jacklings/jacktions` has a bell, a button, a sheet and a ball; `@jacklings/nature`
  creatures, plants, fields and stones; `@jacklings/home` what is around a house; `@jacklings/camping` what stands at a camp), or make your own:

  ```ts
  import { box, shape } from '@jacklings/looks';
  import { trait } from '@jacklings/stage';

  const WOOD = '#6b4a2e';
  export const bell = trait.shape('bell', 'A bell in a wooden frame.', () => ({
    shape: shape([
      ...[-6, 6].map(x => box([2, 20, 2], [x, 2, 0], { colour: WOOD })),
      box([15, 2, 2.4], [0, 12.5, 0], { colour: WOOD }),
      box([5, 3, 5], [0, 7, 0]),
    ]),
  }));
  ```

- **The stage** has a `look` too. What whoever watches should have in sight all along, a score, the
  day, a goal, it pins over the scene: facts of its own, up to 3, each under a short label. The
  player shows each at the top as it is at the moment watched, whatever the camera looks at, and
  shows nothing while the fact is empty or neither a text nor a number. Your jacklings do not see it:
  what they should know, tell them.

  ```ts
  look: { pinned: [{ fact: 'day', label: 'Day' }, { fact: 'fed', label: 'Sheep fed' }] },
  // … and in a rule:
  stage.set({ day: 3, fed: 12 });
  ```

  Its look also names the facts that the light, the sky, the sea and the weather are drawn from:
  `light`, 0 (night) to 1 (full day); `sky`, a colour; `sea`, how many levels it rose; and `weather`,
  the name of an effect that `falls`, for as long as the fact says so. `look: { light: 'light' }` with
  `stage.set({ light: 0.3 })` makes it dusk.

- **Verbs** have a `look`: an `icon` from [lucide.dev](https://lucide.dev) or one of Jacklings' own (`stage`,
  `scene`, `lens`, `jackpack`, `jackling`, `project`), which argument holds
  spoken `words`, how it `moves` (`jump`, `push`, `throw`, `eat`), and a shape the jackling `holds` while it
  acts, a shape trait: `holds: axe()`.
- **Effects** are traits of the kind effect, with a look: what they show, `bursts`, `links`, `rises`,
  `announces`, `shakes` or `falls`. The verb vote of `@jacklings/social` brings these two:

  ```ts
  export const announcement = trait.effect('announcement', 'What the whole stage is told, shown to viewers.', () => ({ look: { shows: [{ shows: 'announces' }] } }));
  export const ballot = trait.effect('ballot', 'Who voted for whom, shown to viewers as the votes are counted.', () => ({ look: { shows: [{ shows: 'links', colour: '#e0b84a' }] } }));
  ```

A new shape, a new verb with its look, a new effect made of these shows: all of it is yours to
write, with no change to the player.
