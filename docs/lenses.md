# Writing a lens

A lens is a folder with a `lens.ts`, made with `lens()` of `@jacklings/lens`. It reads a finished
scene and makes a **layer** of it, of the kinds it says in `makes`: `words` (name, teaser, summary),
`behaviours` (what a jackling did, in a few words, and the lines that show it), `film`, `marks` (lines
of the record, in its own words, maybe of one jackling), `chapters` (stretches of the scene between its
turning points, `{ from, to, title, who, text }`, in order, never overlapping), a `table` with its title, `gists` (short
versions of long lines). What it makes of another kind is dropped. Each layer is checked against the
record it is of. This one needs no AI:

```ts
import { lens, spoken } from '@jacklings/lens';

/** Counts who said how much. Needs no AI. */
export default lens({
  title: 'Who talked',
  about: 'How often each jackling spoke.',
  points: ['Counts how often each jackling spoke.', 'Shows it as a table, a row for each jackling.', 'Needs no AI.'],
  makes: ['table'],
  make({ scene }) {
    const times = new Map<number, number>();
    for (const line of scene.record)
      if (line.type === 'act' && spoken(line, scene.looks)) times.set(line.who, (times.get(line.who) ?? 0) + 1);
    return { table: { title: 'Who talked', columns: ['Jackling', 'Times'], rows: [...times].map(([jackling, n]) => [scene.called(jackling), n]) } };
  },
});
```

Its `title`, `about` and `points`, `alpha` while it is not finished, and its `license` if it has one ([sharing.md](sharing.md#its-licence)), are its card, with the `cover.jpg` beside `lens.ts`, as a stage's ([stages.md](stages.md#what-a-stage-is-made-of)): its `points` tell people what they get from it, in a few short lines told to entertain, and are never told to an AI.

`scene.stageSaid()` gives what the stage says of itself, as text for a prompt: what it is, how its world works, how a scene ends there, and
`What to watch for there`, if the stage says it. Give it to your AI: it is what your layer should make clear.

To read a long scene, `spineOf(scene)` gives its spine: the lines that carry its story (what is said,
written and thought, who comes and goes, the phases, what the stage announces and keeps), each with the
number of its line in the record, and between them, for each jackling, one short note of what it did and
was told; a jackling that got stuck is one note. `seamsOf(scene)` gives where a scene may be cut without
cutting a talk: where a phase begins, and after something said aloud, at the next line of the spine once
every jackling there has had a turn without a word. Both follow from the record alone, the same for every
lens.

What a scene holds, and so what a lens reads: [scenes.md](scenes.md). The types are in
`node_modules/@jacklings/lens/dist/index.d.ts`.

A lens that wants an AI asks it, one question at a time, with the shape of the answer it wants:
`await ask({ prompt, answer: { name: 'text', summary: 'text' } })`. It asks the AI the person chose
for this run of the lens. A question it gets no answer to is refused with
one of the words of `REFUSED` (`The AI did not answer in time.` and the like), never with what the
AI's program said on the computer it runs on.

A question too big to hand the AI the whole scene can let it read for itself: with `reads: true`,
`await ask({ prompt, answer, reads: true })` is an AI run with the **record tools** (`RECORD_TOOLS`),
read-only, over the scene being made and nothing else. The lens's own code still reaches nothing;
the recorder serves the tools to the AI, as MCP, the way a scene serves a jackling's. Every AI the
recorder runs takes them; where none are served, the question is refused with `REFUSED.unread`. The
tools answer in the words of `readThrough`, each line by its number in the record, so the AI can
zoom in:

- `spine {from?, to?}`: the spine of a stretch, ¶ marking its seams.
- `lines {filter}`: the lines that pass the filter, in full.
- `search {text, filter}`: each line that says a text, by its number, with the words around it.
- `count {filter}`: how many lines pass, in all and by jackling; with a `thing`, how many of that
  kind were on the stage at the start, entered and left, the most at once and where first, and how
  many at the end.

One filter for all of them: `from` and `to` (line numbers), `who` (jacklings by name or number),
`kinds` (`said`, `acts`, `answers`, `notices`, `writes`, `thinks`, `enters`, `kept`, `phases`) and
`thing`, a kind of thing (what a thing is, as `item` or `jackling`, or its kind, as `apple` or
`rabbit`): lines whose words name it, or where one comes, goes or changes. `filtered(scene, filter)`
and `thingCount(record, thing)` give a lens the same, for its own code. A long answer stops at about
20,000 characters and says where to ask again from.

A run of a lens is the lens, the AI that runs it and, if the person gives one, a **focus**: a short
text of what it should focus on ("who betrayed whom"). The lens gets it as `focus` beside `scene`
and `ask`, a text, or `undefined` when none was given; a lens that asks an AI puts it in its prompt:

```ts
async make({ scene, ask, focus }) {
  return { words: await ask({ prompt: `Sum up this scene.${focus ? ` Focus on: ${focus}` : ''}\n\n${scene.script()}`, answer: { summary: 'text' } }) };
},
```

The layer it makes keeps its run: its `lens`, and in `made` the `model` and the `focus`.

A lens may also use what other lenses made of the scene: the kinds it says in `uses` come to it in
`scene.uses`, each kind a list of `{ lens, title, model, made }`, the first made first. A lens never
uses what it makes itself. After a scene, the lenses chosen when it started run makers first: every lens that
makes a kind before every lens that uses it. A lens that would close a circle of uses is refused when
it is installed or built. A lens gets whatever is there: a maker not chosen, or failed, never stops
it, and one that fails stops no other. Where two lenses make the same kind, both are kept and a lens
that uses it gets both; where only one can count, as for a scene's name, the last made wins. Which lenses
run, with which AI and focus, the person chooses when the scene starts. `npx jacklings lens <lens> <scene id> --model <ai>/<model> [focus]` runs one on a scene again,
so a lens runs on real scenes while you write it ([checking.md](checking.md)). A lens that makes
nothing says why: `<lens> made nothing: <why>`.

A lens that directs a film writes only its prompts and its own flow: the film language is the SDK's.
`SHOTS` tells an AI what a film is made of (takes, cards, quotes, words on screen in their roles and effects, and the camera:
`on`, `with`, `at`, the `VIEWS` and `CAMERA_MOVES`, `whip`), `CREDITED` its credits, `GISTS` the gists, and
`ABOUT_FOOTAGE` how the script reads. `director(ask)` asks the AI as the film's director; `refined(by, step,
prompt, FILM_ANSWER or SHOTS_ANSWER, scene)` gives a cut back to it with what the check against the record would
change in it (`objections`), until it holds; `directed(answer, scene)` makes an answer a film that plays, its
takes as long as their words take to read; `filmSaid(film, scene, script)` says a film shot by shot as it plays,
for a screening; `reel(film, record)` times it; `gistable` and `gisted` keep the gists of long lines.

The review is the recorder's own maker: its layer (maker `review`) shows `words`, `marks` and `chapters`. A
lens that `uses` any of those builds on it (`onReview`): where the scene is not `reviewed` (its review holds
what the review makes today, `REVIEWS`), the review runs first, after the scene or run by hand, and the app
lets that lens wait while the review is coming. A lens that uses none of them runs without it. What runs after
a scene is the scene's own: the lens runs its start names (`lenses`; `review` among them asks for the review
alone), else the makers it names in `after`, else those `jacklings serve --after` names. Used directly,
nothing follows a scene unless asked: `jacklings record orchard --after review,jacklings/film`. The app's
start form names the lenses of this computer, each pressed unless you chose otherwise for that stage.
