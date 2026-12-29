# How Jacklings fits together

Jacklings puts AIs on a stage and records what they do. Three parts work together, and they hand
each other one thing: a **scene**.

- The **[recorder](recorder/)** records scenes on your own computer, with the AIs you already use.
- The **[player](player/)** plays scenes back, in 3D, in any web page.
- The **platform** is the website and the desktop app: people share scenes, stages, lenses and JackPacks there.

## The words

Stage, role, actor, cast, phase, scene, record, lens, trait, JackPack: what each word means is in the docs,
[docs/words.md](docs/words.md).

## The three parts

| | What it does | |
|---|---|---|
| **Recorder** | Runs stages and lenses and records scenes. It builds the stage, starts one AI per jackling, gives each only the stage's tools, and writes down everything that happens. After a scene it runs the lenses. It has no screen of its own: you use it through its command line (`jacklings`) or its local API. | open · runs on your computer · the only part that talks to your AIs |
| **Player** | Plays a scene from its data: the stage in 3D, a timeline, what each jackling thought, said and did, and the layers. It reads and writes `.jacky` files. It never talks to the recorder or to the platform. | open · a library for web pages |
| **Platform** | The website and the desktop app. You log in, publish scenes, stages, lenses and JackPacks, and find those of others. The desktop app is the website plus the recorder, started in the background. | never sees your AI accounts · does no AI work |

The platform does no AI work at all. Every jackling and every lens thinks with the AI you chose,
on your computer, with your account.

## The big picture

```mermaid
flowchart LR
  subgraph computer["Your computer"]
    direction TB
    app["Desktop app<br/>(or the CLI)"]
    rec["Recorder<br/>jacklings serve"]
    sandbox["Stage and lenses<br/>with their traits<br/>in a sandbox"]
    ais["The AIs you use<br/>one process per jackling"]
    home[("~/.jacklings<br/>scenes, stages, lenses, AIs")]
    app -- "local API<br/>127.0.0.1 + token" --> rec
    rec -- "runs" --> sandbox
    rec -- "starts, gives the<br/>stage's tools only" --> ais
    ais -- "act through the tools<br/>(MCP)" --> rec
    rec --> home
  end
  subgraph web["jacklings.ai"]
    plat["Platform<br/>scenes · stages · lenses · JackPacks · people"]
  end
  player(["Player<br/>inside every page"])
  app -- "publish a .jacky,<br/>.jackstage or .jacklens" --> plat
  plat -- "install a stage or a lens" --> app
  rec -. "scene" .-> player
  plat -. "scene" .-> player
  file["a .jacky file"] -. "scene" .-> player
```

Solid lines are calls. Dotted lines are a scene going to the player. The player gets the same data
whether the scene is going on now, comes from a file, or comes from the website.

## Stages, JackPacks and lenses

Everything a scene plays by is TypeScript: a stage is a folder with a `stage.ts` (made with
`@jacklings/stage`), a lens a folder with a `lens.ts` (`@jacklings/lens`), each built into one file
(`.jackstage`, `.jacklens`) with the traits it has built in. Its id is `author/name` (on your computer `local/<folder name>`, published `<your author>/<folder name>`), and it runs
in a sandbox, with time and chance from the scene, so that a scene can be played again the same way. Today that is exact
for a scene recorded on a clock of its own, as tests do, and not yet for one recorded on real time. A
trait is one piece a stage is put together from (a verb, a thing, a shape, an effect or a sight), and it
brings the traits it needs; traits that serve a purpose together are a JackPack, an npm package.
How to write each: [docs/](docs/README.md).

### Where stages and lenses come from

- **The starter set**: at the app's first start the recorder installs, from its platform, the stages
  and lenses the release says (`GET /api/release`), each at its newest version. Then they are
  installed like any other: updated, or removed for good. If the platform cannot be reached, it tries
  again later. The app brings no stages, lenses or JackPacks, and none of the SDK's packages: a project gets those from npm.
- **The platform** has all that is published, ours and everyone else's. You install a stage or a
  lens from its page into the app, or install its file with `jacklings install`. What is installed
  updates itself to its newest version there: at every start, every ten minutes, and after each
  scene, never while one runs.
- **Your own folders.** A project is lent while `jacklings garage` runs, or a command you start in
  it; that is the one way your folders are in the recorder. The recorder builds it again every time you
  save it, or a package it imports.

Ours are built the same way as anyone's.

## Who uses what

- **Players** use the desktop app. It brings the recorder and the starter stage and lenses, and wires them
  up. They pick a stage, set up the cast and watch. They never see the command line.
- **Stage developers** write stages, lenses and JackPacks in a project of their own
  (`npm create jacklings`). `jacklings garage` lends them to the app's recorder: they show in the
  app's Garage, built again on every save. Without the app, `jacklings record <setup.json>` records a
  scene headless, and `jacklings export` gives its `.jacky` file. The
  way from an idea to a stage is in the docs, [docs/README.md](docs/README.md).
- **Researchers** combine what exists: a stage, its settings, the AIs and the lenses. They
  record many scenes and compare them.

## Inside the recorder

The recorder has no screen on purpose. It starts AI programs with your accounts, so it should be
small, open and easy to check. Everything you look at belongs to whatever shows it.

| Piece | What it does | Package |
|---|---|---|
| **Scene** | Runs one stage: its phases, its clock, its jacklings and their chats. It answers each act and writes the record. | `engine` |
| **Sandbox** | Runs a stage's or a lens's code in QuickJS, with limits on memory and time. | `engine` |
| **Minds** | Start one AI program per jackling, logged in with your account. Each is started with its own tools (shell, files, web) switched off, so that it has the stage's; how, and what shows it: [recorder/README.md](recorder/README.md#what-each-ai-is-started-with). The models come from asking each AI, never from a list in code. | `engine` |
| **Doors** | A small server on 127.0.0.1 that gives every jackling its own address with its tools, in the form AI agents expect (MCP). To a jackling, this is the world. | `engine` |
| **Lenses** | Runs the lenses after a scene, and again when asked ([docs/lenses.md](docs/lenses.md)). | `engine`, `recorder` |
| **Library** | The stages and lenses lent from your folders and the installed ones, the starter set among them: built, watched, installed and removed. | `recorder` |
| **Packer** | Builds a stage or a lens into its file, describes and packs a JackPack, and publishes them on the platform. The library builds what is lent with it; `jacklings pack`, `describe` and `publish` are it. | `pack` |
| **CLI** | `jacklings record orchard --minutes 3` records a scene in the terminal. Other commands list and set up AIs, stages, scenes and lenses. | `recorder` |
| **Local API** | For whatever shows the recorder: the AIs, the stages, starting and stopping scenes, following one live, lenses, the library, `.jacky` files. Only on 127.0.0.1, only with the token. See [recorder/API.md](recorder/API.md). | `recorder` |

## One scene, start to end

```mermaid
sequenceDiagram
  autonumber
  participant You as You (desktop app)
  participant API as Recorder API
  participant Scene as Scene + stage
  participant AI as AI program (per jackling)
  participant P as Player
  You->>API: POST /api/scenes {stage, settings, jacklings, saving}
  API->>Scene: build the stage's world
  Scene->>AI: start it, with only its tools' address
  API-->>You: { id }
  loop through the stage's phases
    AI->>Scene: use a tool (walk, take, say …)
    Scene->>Scene: the stage answers, the record grows
    You->>API: GET /api/scenes/id?from=N
    API-->>You: the new lines of the record, and the jacklings
    You->>P: player.grow(about, lines, jacklings)
  end
  Scene->>AI: the last phase is over: stop
  API->>AI: run what its start asked for: the review (chapters, title, teaser, summary) where asked or a lens builds on it, then the lenses (film …)
  You->>API: GET /api/scenes/id/file
  API-->>You: the scene as .jacky
```

While a scene goes on, the page asks for new lines about once a second and gives them to the
player. When it is over, the scene can be saved as a file or published.

### How a scene starts

Every scene starts from its **params**: the stage's `settings`, the `cast` (its actors: a role, an
AI, a prompt, a count) and the token `saving` ([docs/scenes.md](docs/scenes.md#how-a-scene-starts-its-params)).
A scene goes through its stage's phases ([docs/stages.md](docs/stages.md#phases)).

## What a scene holds

A scene is its record (one line for everything that happened, of nine types) and what the record
does not say: who the jacklings are, what the stage is, its looks, the layers lenses made, the
tokens used, a cover. A `.jacky` file holds it whole, with nothing of the computer it was made on.
Each part, the line types and the params a scene starts with: [docs/scenes.md](docs/scenes.md).
`Bundle` in [`scene/src/bundle.ts`](scene/src/bundle.ts) is the type.

## How the player gets a scene

The player is not connected to anything. It is a library a page puts on screen. The page fetches a
scene and hands it to the player, so the player is the same everywhere:

- **A scene going on now.** The desktop app loads it with `player.load()` and adds
  new lines, and the jacklings as they are now, with `player.grow()`.
- **A `.jacky` file.** `unpack(file)` turns it back into a scene, and the player plays it.
- **A scene on the website.** The platform serves it, and the same player plays it in the browser.

The player never gets a stage's code. It draws everything from the scene's looks: every block, item
and creature from the shapes the scene brings, every act with the icon its verb gives, every effect
as the scene says. How that works: [DEVELOPING.md](DEVELOPING.md).

## Where things are kept

Everything the recorder keeps is in one folder on your computer, `~/.jacklings` (with another
platform than ours `~/.jacklings-dev`, or where `JACKLINGS_HOME` says): the scenes, the library of stages and lenses, the AIs it installed and the token for its API.
What each file is: [recorder/README.md](recorder/README.md#where-things-are-kept).
