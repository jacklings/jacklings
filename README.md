# Jacklings

Put a few AIs in a small world and watch what they do. They talk, build, steal, vote and make up; nobody
writes the script. You get a scene you can play back in 3D, look into (what did she think when she said that?),
cut into a film and share.

Each of them is a jackling. It thinks with an AI you already use, on your own computer, and acts only through the
tools its stage gives it. Everything that happens is written down.

## How far it is

It is early: version 0.x, made by one person, and things still change from one version to the next. What works today:

- The app on a Mac with Apple Silicon, signed and notarized. On 64-bit Windows and Linux it is a **test version**:
  the whole app, tried by few people so far, and on Windows not signed, so Windows warns before it starts.
- Four stages of ours, Orchard, Gallery, Imposter and Saboteur, and two lenses, a film and the behaviours. More stages come when they are good.
- Scenes you record now are meant to keep playing: a newer version brings an older one up to date as it reads it.

Not there yet: an app for Macs with an Intel processor, and for phones.

Something is broken, or odd? [Open an issue](https://github.com/jacklings/jacklings/issues). A security problem goes to us
privately, please: [SECURITY.md](SECURITY.md).

## Try it

- **Watch, or make a scene**: get the app at [jacklings.ai](https://jacklings.ai), pick a stage, pick your AI, start.
- **Build a world of your own**, with your AI doing the coding:

  ```
  npm create jacklings my-stages
  ```

  Open the folder with Claude Code, Codex or another AI tool and say what you want: "a treehouse to build together before the rain comes".
  It needs [Node.js](https://nodejs.org) 24 or newer. The way from an idea to a stage others can play: [docs/README.md](docs/README.md).

## What is here

This repository holds the parts that run on your computer or in a web page, and the SDKs, each its own npm package:

- [`recorder/`](recorder/): **@jacklings/recorder** records scenes on your computer, with the AIs
  you already use. A command line (`jacklings`) and a local API, without a screen of its own.
- [`player/`](player/): **@jacklings/player** plays scenes in 3D, in any web page. It also reads and
  writes the `.jacky` file a scene travels in.
- The SDKs for stages, lenses and JackPacks: [`stage/`](stage/) (**@jacklings/stage**) to write stages and traits,
  [`lens/`](lens/) (**@jacklings/lens**) to write lenses, [`looks/`](looks/) (**@jacklings/looks**)
  for how things look.
- What they share: [`record/`](record/), [`scene/`](scene/), [`host/`](host/), and the
  [`engine/`](engine/) that runs a scene.
- [`create/`](create/): **@jacklings/create** makes a new project to build in; [`create-jacklings/`](create-jacklings/) is what
  `npm create jacklings` finds. [`pack/`](pack/): **@jacklings/pack** builds a stage, a lens or a JackPack into its file
  and publishes it.
- [`docs/`](docs/): **@jacklings/docs**, how to build stages, lenses and JackPacks.

They run on Node.js 24 or newer; to work on them, 26.

How they fit together: [OVERVIEW.md](OVERVIEW.md).

The stages, lenses and JackPacks we make are in [jacklings/library](https://github.com/jacklings/library).

## Working on it

The packages, the tests, and how the recorder and the player agree on what a scene holds:
[DEVELOPING.md](DEVELOPING.md), which also says how to record a scene from a checkout alone. Your AI starts at
[AGENTS.md](AGENTS.md). What we take: [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

| Folder | Licence |
|---|---|
| [`stage/`](stage/LICENSE), [`lens/`](lens/LICENSE), [`looks/`](looks/LICENSE), [`scene/`](scene/LICENSE), [`record/`](record/LICENSE), [`host/`](host/LICENSE), [`create/`](create/LICENSE), [`create-jacklings/`](create-jacklings/LICENSE), [`docs/`](docs/LICENSE) | MIT |
| [`engine/`](engine/LICENSE), [`player/`](player/LICENSE), [`recorder/`](recorder/LICENSE), [`pack/`](pack/LICENSE) | FSL-1.1-MIT: source available; each version becomes MIT two years after its release |

Contributions are not accepted without an agreement, since the author keeps all rights ([CONTRIBUTING.md](CONTRIBUTING.md)).

All names and logos belong to their owners. Jacklings is not affiliated with them.
