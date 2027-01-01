# Traits and JackPacks

A trait is one piece of a stage that other stages can have too. It is of one of six kinds:

| Kind | Examples | Where a stage puts it |
|---|---|---|
| verb | `walk`, `say`, `ring`, `chop` | a phase's `verbs` |
| thing | `grass`, `tree`, `rabbit` | the stage's `things` |
| shape | `bell`, `button`, `axe` | a thing's look, or what a verb's jackling holds |
| effect | `announcement`, `ballot` | the stage's `effects` |
| sight | `sight`, `map` | the stage's `sight` |
| phase | `epilogue`, `interview` | the stage's `phases`, where it runs |

A trait is code, made with the maker of its kind of `@jacklings/stage`: `trait.verb()`,
`trait.thing()`, `trait.shape()`, `trait.effect()`, `trait.sight()`, `trait.phase()`. Each gets its name, what it is for
(`about`, the same whatever its options), and a function of its options that says the rest: its parts,
and what it brings.

```ts
export const tree = trait.thing('tree', 'A tree: its green crown on a trunk. It drops apples now and then …',
  ({ thirst = false }: { thirst?: boolean } = {}) => ({
    what: BLOCK, look: { shape: treetop(), colour: '#2f7d32' },
    needs: [{ is: 'fertile', at: BELOW }, ...thirst ? [{ is: 'liquid', within: 5, without: { every: 100, worse: drier, better: greener } }] : []],
    on: { chop: chopped, fire: setOnFire, appears: … },
    brings: [drying, withered, trunk, wood, flames, apple],
  }));
```

**Options.** A trait takes no options (`walk()`), options it may leave out (`tree()` or
`tree({ thirst: true })`), or options it needs (`vote(rules)`): its maker takes
the options its definition takes, and its type says which. One maker makes one trait of the same options,
each the same value: `map({ located: true })` twice is one sight, and `tree()` is `tree({})`.

**A trait brings what it needs, and what its own definition wears or holds.** Its `brings` lists the
traits it needs, made with the options it gives them (`vote(rules)`) or by their makers, as they
usually are (`wood`; only a maker whose options may be left out, else TypeScript says so): a tree brings what it turns into, wood, apples, flames. A thing with
`look: { shape: bell() }` brings the bell one rings, and the verb `chop` with `look: { holds: axe() }` brings
the axe. A trait may also add to every jackling (`jackling`: a look, events): the sights give each
jackling its ring of sight. And it may add to the stage itself (`stage`: a look, events): an effect
`rain` could name the fact its drops and the light are drawn from.

**A stage has one trait of a kind and a name**: the one it picks (in a phase's `verbs`, its `things`,
`effects`, `shapes` or `sight`), else the one its traits bring. Two traits that bring different ones
of a name are refused, naming both; the stage then picks the one it has. What wears a shape of a name wears the
one the stage has.

A thing says what a verb does to it by the verb's name, `on: { chop: …, fire: … }`, without
importing the verb: a stage may have trees nobody can chop.

A JackPack is traits that serve a purpose together, as one npm package, and the helper functions that
go with them. A stage imports a trait from it and calls it, or a helper and uses it:

```ts
import { bell, ring } from '@jacklings/jacktions';
…
verbs: [ring(), wait()],
```

When a stage is built, the traits it has are built into it, so people who play the stage never need
the JackPacks. Its file names the JackPacks it is built with (`packs`: the packages it imports besides
the SDK, each by its npm name and the version it was built with: 1, 2, 3 …), and each trait it has as a JackPack
lists it, with its package (`pack`): one of its JackPacks, `@jacklings/stage` for the SDK's own
(`wait`, `answer`, `leave`), none for the stage's own. The recorder finds a JackPack as TypeScript does: in the project's `node_modules`,
or where its `tsconfig.json`'s `paths` point.

## Ours

Ours are these JackPacks, released together:

| JackPack | Traits |
|---|---|
| `@jacklings/body` | `walk`, `jump`, `sit`; `say`, `whisper`, `shout`; `eat`. One sits on a thing that is a seat ([stages.md](stages.md#things-and-events)), or on the ground, until it is somewhere else; `seat` lets a stage seat one, from the start too. Others hear the steps and the words, and, on a stage with `walk`, where a block falls; `heard` makes a stage's own sounds heard. The thing `corpse`: where a jackling dies, its body lies, drawn as that jackling, for `corpse({ lies: 180 })` seconds; who sees it sees who it is and how they died. |
| `@jacklings/orientation` | `look`, `clock`; the sights `sight` (in words) and `map` (drawn), which may be `located`; the thing `standingClock`, which shows the time left of a `phase` in a `format` and tells who looks closely what it `reads`, with its shape `clockFace`; `hourglass`, of the same options, whose sand runs out with that time, with its shape `hourglassShape`; the shape `signPost`. A map explains how to read it and what each sign means once to each jackling (`stage.once`), and again after its AI summarised its conversation. |
| `@jacklings/jacktions` | `take`, `put`, `give`, `throwIt` and the shape `ball`, `push`; `ring` and the shape `bell`; `press` and `button`; `chop` and `axe`, `dig` and `shovel`, `fire`; the shape `sheet`. |
| `@jacklings/social` | `name`, to name things, places, others or oneself; `vote`, which needs the rules a stage gives, with the effects `announcement` and `ballot`; the phases `epilogue`, where the jacklings talk it over, and `groupInterview`, whose host, an AI of an `ai` setting, arrives afterwards knowing only who is there, the stage's `about` and how it ended, and asks the jacklings together until it understands what happened. |
| `@jacklings/sins` | `steal`. |
| `@jacklings/home` | The shapes of what a jackling has around a house: `hammer`, `key`, `bucket`; `door`, `window`, `stoneWall`, and `fence`, whose rails join a fence beside it; `chair`, `stool`, `bench`, `sofa`, `armchair`, `bed`; `table`, `shelf`, `wardrobe`, `chest`; `stove`, `fireplace`, `sink`, `bathtub`, `toilet`; `lamp`, `rug`, `mirror`, `clock`, `pottedPlant`. |
| `@jacklings/camping` | The things `log` and `hammock`, to sit on, and their shapes `lyingTrunk` and `hungCloth`; the shapes `campfire`, `tent` and `lantern`. |
| `@jacklings/nature` | The things `water`, `stone`, `soil`, `grass`, `sand`, `wood`, `tree` (with `thirst`) and its states, `bush`, `berry` (it makes who eats it `sick`, a fact an apple takes away), `apple`; `leafTree` and `sheaf`, a tree and a sheaf of wheat that only stand there; `wheat` and `reeds` (with `thirst`), high growth that one walks through and that covers what lies in it ([stages.md](stages.md#things-and-events)); all of these plants stand on fertile ground, as `soil` and `grass` are and `stone` and `sand` are not; the animals `chicken`, `cow`, `deer`, `fox`, `goat`, `horse`, `pig`, `sheep` and `rabbit`, which wander about, `within` the cells the stage gives and `quiet` or not, and `wandering` for an animal of a stage's own; the shapes they wear (`appleShape`, `treetopShape` …), and the shapes of what else grows and lives: `birdShape`, `chickenShape`, `fishShape`, `foxShape`, `wolfShape`, `bearShape`, `deerShape`, `horseShape`, `cowShape`, `pigShape`, `goatShape`, `sheepShape`, `firShape`, `leafTreeShape`, `palmShape`, `stumpShape`, `cactusShape`, `fernShape`, `wheatShape`, `sheafShape`, `reedBedShape`, `reedsShape`, `waterLilyShape`, `sunflowerShape`, `pumpkinShape`, `flowersShape`, `mushroomsShape`, `tallGrassShape`, `cropShape`, `ripeCropShape`, `sownShape`, `rockShape`, `stoneShape`, `logShape`; and makers of an island's land. |

What each trait is for is listed in its JackPack's own
`node_modules/@jacklings/<name>/package.json`, under `"jacklings": { "traits" }`; their types are in
`node_modules/@jacklings/<name>/dist/index.d.ts`. `npx jacklings stages` lists the JackPacks each
stage is built with.

## Adding one

```
npx jacklings add @mia/fences
```

in your project installs a JackPack from the platform, https://jacklings.ai, ours or anyone's: no account is
needed. The project then depends on it (`"@mia/fences": "*"`, its newest version; `"^2.0.0"` keeps it at v2) and
names it as a JackPack, is installed, and the command prints what the JackPack brings. Nobody checks what people
publish: of one by someone else, the command says whose it is and what taking it means, and goes on. **A JackPack is code like any package of npm**: a scene keeps it in
the sandbox, but where you test or build with it, it runs with all your rights. Then a stage imports its traits:
`import { fence } from '@mia/fences'`. What there is: the JackPacks page of the platform, or as JSON
`https://jacklings.ai/api/jackpacks`, with `?q=<words>` to search.

**Install** on a JackPack's page in the app does the same in the project that is open there. Where the project cannot be
installed with it, its `package.json` stays as it was. A stage that imports a JackPack its project does not have does not build,
and says which it is.

```
npx jacklings remove @mia/fences
```

removes it again, as **Remove** in the app does: from `package.json` and `node_modules`. It says which stages, lenses and
JackPacks of the project use it: they do not build without it.

A `.jackpack` file somebody gave you is installed the same way: `npx jacklings add mia-fences-v1.jackpack`. It is
kept in the project's `added/`, by its name and version, as `added/@mia/fences/1.tgz` (npm takes a file only as a
tarball), and depended on there (`"@mia/fences": "file:added/@mia/fences/1.tgz"`). Adding another version of it
replaces the one before, whose file in `added/` goes; nothing else there is touched. Only a file as
`jacklings pack` makes it is taken, here and by the platform: its built code, types, `package.json`, cover and
licence, each a plain file. One made otherwise, by `npm pack` or by an older version of ours, is refused: its author packs it again.

What is a JackPack, the project says itself, in its `package.json`:

```
"jacklings": { "jackpacks": ["@jacklings/body", "@mia/fences"] }
```

These come from the platform, each version there as `<n>.0.0`, and nothing else does: every other package comes from npm,
the SDK's too, though they share the scope `@jacklings`. So nothing published on the platform can take the place of a
package of npm, nor the other way round. `add` writes the list, with the JackPacks the one added needs. Where a newer version of
one needs another JackPack, installing stops and says which to add.

`npx jacklings install` installs the project again, as `add` and the app do, with every install script off.
`npm install` alone does not find a JackPack. The project's `package-lock.json` is neither read nor written: every package comes in the
newest version its `package.json` asks for.

## Your own

A JackPack of your own is a package too, written in your project: a folder in its `jackpacks/`, with
a `package.json` and the traits it exports, each made with `trait.verb()` and the like:

```
jackpacks/fences/package.json   { "name": "@mia/fences", "description": "Fences and gates.", "type": "module",
                                  "exports": "./index.ts", "jacklings": { "title": "Fences", "traits": [] } }
jackpacks/fences/cover.jpg      its picture
jackpacks/fences/index.ts       export const fence = trait.thing('fence', 'A fence.', () => ({ … }));
```

Its card is what people see of it, as a stage's ([stages.md](stages.md#what-a-stage-is-made-of)):
its `"title"` under `"jacklings"` (its name, if it has none), its `description` (what it is for, one
paragraph), its `"points"` under `"jacklings"` if it has any (3 or 4 lines of at most 120 characters,
for people only), its `"alpha": true` under `"jacklings"` while it is not finished, its `license` if it has one ([sharing.md](sharing.md#its-licence)),
and its `cover.jpg`, a JPEG of at most 2 MB, which goes into its package when it is packed. It writes no `version`: it has one number, 1, 2, 3 …, which the platform gives it when it
is published, as a stage's; npm sees it as `2.0.0` inside the package. Its name is code: your stages import it by it, and it keeps
it when it is published. So name it from the start with your author's scope, the name you chose once
on the platform, `@mia/fences`: it builds under any scope, but you publish only one of yours
([sharing.md](sharing.md)).

A stage of the project imports it by its name, `import { fence } from '@mia/fences'`, as it imports
ours. The project's `package.json` makes each folder of `jackpacks/` a workspace of npm
(`"workspaces": ["jackpacks/*"]`, in every new project), so once `npx jacklings install` has run (with
its scripts off, as the app runs it), npm links it into `node_modules`, where the recorder's build
and TypeScript find it, its own TypeScript as it is (`"exports": "./index.ts"`). A JackPack you
make or rename later is found once the project is installed again: until then the project is not
installed. While the project is lent to the app, each
JackPack written in it is listed like a stage, and built again on every save, as are the stages that
import it.

Its `package.json` lists its traits under `"jacklings": { "traits": [...] }`: each it exports of its
own, `{ kind, name, about }`, as its maker says it, so none is made for the list, and options are not
needed. What a trait brings is not listed: it depends on the options. A trait a stage may pick is
exported. It is generated, never written by hand: `jacklings describe` asks the built traits and
writes it, whether it was there or not, changing nothing else in the file. Every JackPack has the
list: `jacklings pack` and `publish` know a JackPack by it, and a folder of `jackpacks/` without it
does not build and says to run `jacklings describe`. A new one may start it empty, `"traits": []`.
`jacklings pack` and `publish` (and the app's Publish) run describe first, so every `.jackpack` carries it; a
plain `npm pack` or `npm publish` of your own does not. It is committed with the package, like a lockfile. A JackPack brings no
command (no `bin`): a `.jackpack` with one is refused.

`npx jacklings pack <folder>` on the JackPack's folder makes its `.jackpack`, version 1
(`--version N` another): its list written, then an npm package of what others need to use it, and nothing else of its
folder: your source stays with you. The packer builds it, so you set up no build: from the files its `"exports"` name (`"./index.ts"`, or one
for each path a stage imports, `{ ".": "./index.ts", "./shapes": "./shapes.ts" }`) and those they import, which are all in its folder,
into JavaScript without comments and types with them, in the package's `dist/`. It writes the package's
`package.json` itself: your name, `description`, `license`, card, traits, `sideEffects`, `dependencies` and `peerDependencies`,
nothing more. The cover goes with it, and the licence's text, as `LICENSE`. A type error stops it, and says where. None of its scripts run, and no program of your
project does: the same bytes for the same folder. What it depends on is on npm or on the platform.
To build one on another's, add that to your project, and depend on it in your JackPack's `package.json`
(`"dependencies": { "@tom/wood": "*" }`): describe names it there too, under `"jacklings": { "jackpacks": [...] }`, so whoever
adds yours gets it with it.
A JackPack depends on JackPacks and on packages of npm only by their version: one that wants
another by a URL, a path, git or a workspace is refused.
Publishing one: [sharing.md](sharing.md).
