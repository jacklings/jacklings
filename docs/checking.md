# Checking your work

From the cheapest check to the dearest. Run them in your project's folder.

## 1. Types: `npm run check`

The project has the SDK and our JackPacks as npm packages with their types: `npm run check` checks
your stages as your editor does, with TypeScript. The recorder builds a stage without checking its
types, so a wrong name or argument is found here first, with file, line and column. In a new project it
fails until the first file is there: nothing is written yet to check.

## 2. Play it with no AI: `npm test`

A test plays your stage on the engine directly. It acts for the jacklings, with no AI and no
waiting. This one plays the stage [stages.md](stages.md) begins with: it builds it with `built()`,
loads it with `loaded()`, plays it with `played()`, and walks a jackling.

Save it as `test/meadow.test.ts`:

```ts
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { loaded, sandboxReady } from '@jacklings/engine';
import { built } from '@jacklings/pack';
import { played } from '@jacklings/engine/test';

before(sandboxReady);

const stage = async () => loaded(await built({ folder: join(import.meta.dirname, '..', 'stages', 'meadow'), id: 'local/meadow' })).stage!;

test('a jackling walks in the meadow, and sees a tree', async () => {
  const { act } = played(await stage(), { seed: 1 });
  assert.match(await act(1, 'walk', { path: '1 north' }), /^You walked a step north\./);
  assert.match(await act(1, 'look', {}), /a tree/);
});
```

`act(who, verb, args)` gives what the jackling's AI would read back. `played()` also gives the
record so far (`lines`), the things as they are now (`things()`), `pass(seconds)` to let time go
by, the phase it is in (`phase()`), and how it ended (`ended()`): all in
`node_modules/@jacklings/engine/dist/test.d.ts`. Check what each verb answers and how it changes the
world, and add a test for each rule of your world.

A lens is tested the same way, with `run()` of `@jacklings/lens/test`: the answers to its questions
are scripted, and what it made is checked against the record, as for real.

A stage that breaks a rule of the sandbox ([rules.md](rules.md)) fails here with what it broke and
where:

```
Error: Rules have no chance of their own: draw from the stage, so that a scene can be played again.
    at <anonymous> (before.js:2:47)
    at appears (stage.ts:19:76)
```

## 3. Builds: `npm run studio`

`npm run studio` (`jacklings studio`) hands the project's stages and lenses to the recorder that
runs, the Jacklings app's: they are in the app's Studio for as long as the command runs. It builds
them again every time you save one, or a trait it has, and prints each build, and what does not
build, with file and line; the last good build stays:

```
12:04:31  local/meadow built
12:05:02  local/meadow does not build: stage.ts:12:5: Expected "}" but found ")"
```

`npx jacklings stages` builds them once and lists them, with their settings and roles
and the traits each is built with.

## 4. A scene with a real AI: `npx jacklings record`

A setup says what a scene starts with ([scenes.md](scenes.md#how-a-scene-starts-its-params)). This one is two minutes on
the meadow.

Save it as `setups/quick.json`:

```json
{ "stage": "meadow", "minutes": 2 }
```

```
npx jacklings record setups/quick.json                   # the setup in the file
npx jacklings record meadow --minutes 1                  # the stage as usual, for one minute
npx jacklings record meadow --model <ai>/<model>         # every actor on this model
```

It records on the app's recorder if it runs, else on one of its own, lending it the project while
it runs. It takes a setup file ([scenes.md](scenes.md)) or a stage by its name, and records the
scene to its end, lenses included, so keep test scenes short (`--minutes 1`). It uses the
person's AI account: each jackling is a real AI and costs real tokens, so an AI tool asks the person
before it records one. `npx jacklings ais` lists the
AIs and models there are; what does not fit the stage is said before anything starts, a problem a
line. Ctrl+C ends the scene.

It prints the record as it grows, a line each: its number, its time, who, and what. `(of N)`: the
line it follows from.

```
[0] 0s The stage starts: meadow
[1] 0s The stage begins play
[2] 0s Abri enters (of 1): {"sees":3,"hears":5,"reaches":2,"jumps":2,"climbs":0,"throws":10,"at":[0,0,0],"status":"alive","name":"Abri"}
[3] 0s Abri is told (of 2): You are on a block of grass. …
[4] 2s Abri thinks: …
[8] 10s Abri does look
[9] 10s Abri is told (of 8): You are on a block of grass. …
[16] 28s Abri does wait
[17] 60s The stage ends: The time was up after 1 min.
The record is in <home>/scenes/xvccqrgdmde
```

Read it as a jackling would: is what it is told clear, does every verb answer what happened, and
does the world do what the stage's `about` says? When something goes wrong:

- `<stage> does not build: stage.ts:15: …`: the stage did not build; the file and line say where.
- `The stage ends: The stage broke: …`: its rules broke where nothing could answer, and the scene
  ended.
- An act whose answer is `That did not work.`: your rules broke on it, and the scene went on. Do the
  same act in a test, and hear why from the scene `played()` gives:

  ```ts
  const { act, scene } = played(stage, { seed: 1 });
  scene.listeners.push({ broke: error => console.log(error) });
  await act(1, 'dice', {});   // logs: Rules have no chance of their own: … at does (stage.ts:2:102)
  ```
- An AI that does not answer, or is not logged in: `npx jacklings ais` says which are ready. What the
  AI's program said is in the scene's folder, in `log/errors.txt`.

The scene's folder holds `record.jsonl` (the record, a line each, [scenes.md](scenes.md)) and its
other parts. `npx jacklings scenes` lists the scenes with their ids; `npx jacklings export <id>`
makes a `.jacky` file of one, to watch in the app; `npx jacklings lens <lens> <id> --model <ai>/<model>` runs a lens on
one again.
