# Developing Jacklings

What you need to know before you change the packages in this repository. How the parts fit
together from the outside: [OVERVIEW.md](OVERVIEW.md). Writing a stage, a trait or a lens:
the docs, [docs/README.md](docs/README.md).

## The packages

Each folder is an npm package. Each one builds only on those above it in this table (tests aside):

| Package | What it is |
|---|---|
| [`record`](record/) | The record of a scene: its nine line types, and pure functions that read it (a jackling's chat, the lines a line caused, the phases, the things at a moment). |
| [`looks`](looks/) | How a stage looks, as data: the shape language (boxes with rounded edges), the looks of things, acts and effects, and their checks. |
| [`scene`](scene/) | A finished scene: what it holds, the layers lenses make of it, and the `.jacky` file. |
| [`host`](host/) | The host interface: what a built stage or lens and whoever runs it ask of each other, through the sandbox. Params, settings, roles; the `.jackstage` and `.jacklens` files, and a `.jackpack`'s list of traits. |
| [`stage`](stage/) | The stage SDK: `defineStage`, `trait` (the makers of verbs, things, shapes, effects and sights, and what each brings), the phase makers, and the block world behind them. |
| [`lens`](lens/) | The lens SDK: `lens()`, and readings of a record that lenses share. |
| [`engine`](engine/) | Runs a scene: its phases, the minds, the doors (MCP), the record. Runs built stages and lenses in the sandbox. Runs lenses. |
| [`player`](player/) | Plays a scene in 3D, in a web page. |
| [`create`](create/) | `@jacklings/create`: makes a project to write stages in from its template, with no stage yet, and `npm run studio` to see them in the app's Studio; the recorder makes one with it. |
| [`pack`](pack/) | The packer: what is one's own in a folder, a stage or a lens built into its file, a JackPack described and packed, and publishing on the platform. Packing lives here, and only here: the recorder builds what is lent with it, and its `jacklings pack`, `describe` and `publish` are the packer's. |
| [`recorder`](recorder/) | The home folder, the library of stages and lenses of this computer, the CLI and the local API. |
| [`docs`](docs/) | How to build stages, lenses and JackPacks, as Markdown: the one source, shipped as `@jacklings/docs` into every project, for its version. Everything else points there. |
| [`create-jacklings`](create-jacklings/) | The front of `npm create jacklings <name>`: it runs `@jacklings/create`'s command, and holds nothing else. |

Which licence each has is in [LICENSE.md](LICENSE.md). Nothing under MIT depends on or imports a package that is
not, tests aside, so a stage or a lens never holds source-available code: `packages.ts` refuses to pack one that
does, and `test/licences.test.ts` checks it.

What a stage or a lens may import is in [docs/rules.md](docs/rules.md#imports); everything else is the host's business.

## The scene is the contract

The recorder and the player never talk to each other. All they share is a scene, as `scene`
defines it (`Bundle` in [`scene/src/bundle.ts`](scene/src/bundle.ts)): its record, its jacklings, its
looks, its stage's words and its layers. The recorder writes it, the player reads it, and the
platform stores it.

Stages are code, and that code runs only in the recorder, in the sandbox. The player never gets it
and never runs it. It does not know that `dig`, `ring` or `vote` exist. It knows these, and they
are all it needs:

| What | What it says | Who writes it |
|---|---|---|
| **The record** | What happened: who was told, thought, wrote or did what; what entered, changed and left; which effects viewers were shown. ([`record/src/record.ts`](record/src/record.ts)) | The engine writes the chats and the phases; the stage writes what happens to its things. |
| **The jacklings** | Who each jackling is: its number, name, actor, role, AI and look. | The engine, when a jackling first enters. |
| **The looks** | How each thing is drawn (a colour, a shape, states, bars), how each act is shown (an icon, spoken words, a move, a tool in hand), what each effect shows, and the acts and effects the stage highlights. ([`looks/src/looks.ts`](looks/src/looks.ts)) | Cut out of the stage and its traits by `defineStage`, with the shapes they wear. |
| **The layers** | What lenses made: words, behaviours, a film, marks, a table, short versions of lines. Each is checked against the record it is of. ([`scene/src/layer.ts`](scene/src/layer.ts)) | The lenses. |

So a stage can have any verbs and things it likes, and the player shows them all.

```mermaid
flowchart LR
  subgraph recorder["Recorder: runs the code"]
    stage["Stage + traits<br/>things, verbs, rules"]
    engine["Engine<br/>chats, phases"]
    lenses["Lenses"]
  end
  subgraph scene["The scene (.jacky)"]
    record["Record"]
    looks["Looks<br/>shapes, acts, effects"]
    layers["Layers"]
  end
  subgraph player["Player: never runs stage code"]
    draw["Draws the stage,<br/>the chats, the timeline"]
  end
  stage --> record & looks
  engine --> record
  record --> lenses --> layers
  record & looks & layers --> draw
```

## What the player draws

What a stage writes into the record and its looks is in the docs
([docs/stages.md](docs/stages.md#lines-say-what-happened-not-how-to-show-it)). The player has no
shapes of its own: it draws from the shapes the scene brings ([`looks/src/shape.ts`](looks/src/shape.ts)).
So a new shape or a new verb with its look is a stage's or a trait's business, with no change
here. **A new way to draw** (a new kind of effect show, a new part of a look) is a change to `looks`
and to the player together, and every scene that uses it, old ones too, is then drawn with it.

## Formats and versions

| What | Where | What it guards |
|---|---|---|
| `FORMAT` | [`scene/src/bundle.ts`](scene/src/bundle.ts) | What a scene means. An older scene is upgraded as it is read; one of a format to come is refused. |
| `FILE` | [`scene/src/file.ts`](scene/src/file.ts) | How a `.jacky` file is laid out. |
| `API` | [`host/src/stage.ts`](host/src/stage.ts) | The host interface a built stage or lens keeps to. A host refuses one of another. |
| `FILE` | [`host/src/built.ts`](host/src/built.ts) | How a `.jackstage` or `.jacklens` file is laid out. |

Any change to what a file or a stored scene holds (a field added, changed, renamed or removed) is a
new format: raise its number. A reader refuses a number to come, with a sentence that says so. Old
scenes keep working: a bump of `FORMAT` comes with its upgrade step
([scenes.md](docs/scenes.md#older-scenes)); the other numbers have none, and a reader refuses every
other one.

## Testing

Everything here is tested without any AI: `npm test`. Stages and lenses are tested as their
authors test theirs: [docs/checking.md](docs/checking.md).

- **The recorder** is tested against a home of its own in a temporary folder, with AIs that answer
  from a script, and a release of its own: the stage and lenses in `recorder/test/release`, built as
  `jacklings/<folder>` and installed into the home. `JACKLINGS_PLATFORM` names a platform that is not
  there; `recorder/test/from-platform.test.ts` and `registry.test.ts` serve a small one of their own.
  Nothing of the computer they run on is needed: `npm test -w recorder`.

## Working on it

With Node.js 26 (`.node-version`), in this folder:

```
npm ci               # links the packages, and builds the player
npm test             # every package
npm run check        # types, every package
npm run packages -- <folder>   # the npm package of each, as a tarball in <folder>: JavaScript with its types
```

Here every package runs as TypeScript. A published one is JavaScript with its types, since Node
runs no TypeScript inside `node_modules`: `packages.ts` builds each into a copy of its own, its
`package.json` pointing at the JavaScript.

### A scene from a checkout alone

With this repository and [jacklings/library](https://github.com/jacklings/library) side by side, and an AI you are logged in to:

```
git clone https://github.com/jacklings/jacklings
git clone https://github.com/jacklings/library
cd jacklings && npm ci
cd ../library
node ../jacklings/recorder/src/cli.ts ais                                  # which AIs are there, and how to connect one
node ../jacklings/recorder/src/cli.ts record local/orchard --minutes 3     # a scene on Orchard, built from the library's source
node ../jacklings/recorder/src/cli.ts export <id>                          # its `.jacky` file
```

`cd ../jacklings/player && npm run example` plays it: open the page it names and drop the file on it. Without the platform the
recorder says at the start that it could not fetch its starter set; what is lent from the library works all the same.

### In a project of your own

No stages, JackPacks or lenses are here. Run the recorder of this checkout in a project of your own to
have what it writes lent to the app, or recorded:

```
cd ../my-project
node ../jacklings/recorder/src/cli.ts studio                             # its stages and lenses in the Studio of the app that runs
node ../jacklings/recorder/src/cli.ts record local/meadow --minutes 3    # a scene, with its stages and lenses lent while it runs
```

Lent, they are `local/…` (`local/meadow`), beside those installed from the platform, which stay as
they are. A recorder installs the starter set from its platform (`JACKLINGS_PLATFORM`) at its first
start, once, and updates what is installed from there.

What is kept goes by the platform (`engine/src/places.ts`): with jacklings.ai the home is `~/.jacklings` and the app's folder for
projects `~/Jacklings`; with any other they are `~/.jacklings-dev` and `~/Jacklings-dev`, so what you try stays apart
from what you made. `JACKLINGS_HOME`, when set, is the home with either. A command finds only the recorder of its own
platform: beside an app on another one, set `JACKLINGS_PLATFORM` for `jacklings` too.

A project installs the SDK from npm and its JackPacks, of any scope, from the platform, each version there
as `<n>.0.0`. A plain `npm install` in a project does not find its JackPacks: `jacklings install`, `add` and `remove` and the
app's Install and Remove do, serving them to npm as the registry of their scopes for that install alone
(`recorder/src/registry.ts`). What is a JackPack, the project's `package.json` names
(`"jacklings": { "jackpacks" }`), and a JackPack's those it needs: only these come from the platform, every other from npm. Such an install neither reads nor writes the project's `package-lock.json`, and resolves every dependency again.

To try changes of the SDK in a project, name this checkout in `JACKLINGS_SDK`, with a platform that is not
the live one in `JACKLINGS_PLATFORM`: every install of a project then brings the SDK's packages as they are here now
(`recorder/src/checkout.ts`), and every other from npm. The desktop app run from its source does so by itself, for the projects in its Studio and
for the terminal it opens. All have one version, `<line>.<when the source was saved last, in seconds>`, as `0.2.1798590166`: in the line the project's
`package.json` asks for, whatever line the checkout is at, so it stays as it is, and newer than npm's, so the project is behind after each save here, and installing it
brings the change. They are packed as they are published, once for each save, in a second or two. What is built with
them is not published live (`pack/src/publish.ts`): install the project from npm first.

The recorder runs on Node 24 or newer: the desktop app runs it on the Node its Electron brings. What
it starts runs as it is, found on the PATH it was started with: an AI's npm program with the
computer's own `node`, npm the computer's own (`engine/src/node.ts`). Building needs Node.js on the
computer; the app offers its official installer (`/api/node`): its integrity checked by the release's
checksums, its authenticity by the computer's own signature check (Gatekeeper, SmartScreen).
After changing the player, `npm run build -w player` builds it again for the recorder.

## Pipelines

GitHub Actions runs `.github/workflows/ci.yml` on every push to `main` and every pull request: on
Linux, with the Node that `engines` in `package.json` names, `npm ci --ignore-scripts`, the player built, `npm run check` and
`npm test`; and the recorder's tests again on the oldest Node its
`engines` allows, the one the desktop app runs it on. A newer push to the same branch cancels the run before it.

A failed run, from this folder:

```
gh run list --limit 5          # the last runs and how they ended
gh run view <id> --log-failed  # the steps that failed, with their output
gh run watch <id>              # follow one that runs
```

### Releasing

Raise the versions, push to `main`, then have `.github/workflows/release.yml` stage every package on npm
([staged publishing](https://docs.npmjs.com/staged-publishing)), and let them out yourself once it is through:

```
gh workflow run release.yml --ref main
npm ci && npm run packages:approve     # on the same commit, after `npm login`
```

The workflow runs the CI on that commit, waits for approval in the GitHub environment `release`, and runs `npm run packages:stage`.
npm trusts it in that environment to stage and no more ([trusted publishing](https://docs.npmjs.com/trusted-publishers)), so there
is no token, and nothing is public yet. Approving builds the packages again, stops unless npm holds the very same files, and then
publishes each after those it needs. npm wants your second factor for each; where its page offers to skip that for five minutes,
take it. Should npm still ask each time, its website approves what the command found the same as one batch, though in no order. If
either step stops partway, run it again: it goes on from there (`publish.ts`).

A new package is staged the first time by hand, with `npm login` and `npm run packages:stage`, since npm can only trust a workflow for
a package it has. Node 26.3 is the first whose npm can stage, so the root `package.json` asks for it.
