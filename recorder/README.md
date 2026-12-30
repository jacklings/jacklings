# Jacklings recorder

Jacklings are AIs on a stage. The recorder records scenes on your own computer. It builds the
stage, starts each jackling with an AI you already use, lets the jacklings act through the
stage's tools, and writes down everything that happens. After a scene, what was asked for runs: the
review, where the usual AI names it and sums it up, and lenses such as the film, which cuts a short film of
it. Nothing runs unless asked: `--after review,jacklings/film`.

Each jackling starts empty: no task, no memory of earlier scenes, and the tools of the AI it thinks
with (shell, files, web) switched off ([how, for each AI](#what-each-ai-is-started-with)). It acts through what its stage
gives it, and nobody talks to it while it lives. To a jackling, its stage is the world.

The recorder does not show scenes: the [player](https://github.com/jacklings/jacklings/tree/main/player)
does. Whatever shows the recorder (the Jacklings desktop app) talks to it through its local API.
Without the app, the command line records a scene and gives its `.jacky` file. The words (stage, trait, JackPack, lens, scene):
[words.md](https://github.com/jacklings/jacklings/blob/main/docs/words.md); how the parts fit together:
[OVERVIEW.md](https://github.com/jacklings/jacklings/blob/main/OVERVIEW.md).

## The AIs it thinks with

- [Claude Code](https://claude.com/claude-code), with a Claude subscription or an Anthropic account.
- [Codex](https://developers.openai.com/codex), with a ChatGPT account.
- [Gemini](https://antigravity.google/docs/cli/reference), through Antigravity, with a Google account.
- [pi](https://pi.dev), with API keys for many providers.
- Models on this computer: [Ollama](https://ollama.com), [LM Studio](https://lmstudio.ai) or
  llama.cpp's server.

The recorder installs them for itself (into `~/.jacklings/ais`, apart from any you have) and asks
each which models it offers today. A scene uses your usage of the AI you chose, and so do the
lenses.

### What each AI is started with

What a stage says to a jackling may be written by a stranger, so its AI must not have a shell or your files at hand. The recorder
starts each with its own tools switched off:

| AI | How | What shows it |
|---|---|---|
| Claude Code | Started with an empty list of tools (`--tools ""`), with the stage's server alone, and all else refused unasked (`dontAsk`). | A test runs the program itself and looks at the tools it offers its model. |
| Codex | Shell, images, web and agents are switched off by its settings; what it asks is refused, and its sandbox can read files but not write them. | Nothing yet but its settings: we have not looked at the program as it runs. |
| Gemini | Plays as an agent with an empty list of tools; every other tool is refused by its hook and its settings too, and it is stopped where it runs one all the same. | A test runs the program itself, with a model that calls its tools. |
| pi | Started with a list of tools that holds the stage's only (`--tools`), or with none (`--no-tools`). | Nothing yet but its flags: we have not looked at the program as it runs. |
| Ollama, LM Studio, llama.cpp | We ask the model ourselves, and tell it of the stage's tools only. | There is no program of its own that could have tools. |

These are switches of programs others make, and they change with their versions. A test runs where the program is installed.

## Stages and lenses

The recorder's library holds stages and lenses. Each is a folder with one entry (`stage.ts` or
`lens.ts`), or that folder built into one file: a `.jackstage` or a `.jacklens`. Its id is
`author/name`: one of your own folders is `local/<folder name>`, until it is published under your author. A stage is built with the traits it has from JackPacks, npm packages, like
`@jacklings/nature`: the built file names the JackPacks it is built with and each trait with its package, for the app to show.
The library knows two kinds:

- **Installed**: from the platform or from a file (`jacklings install`), for example one downloaded
  from the platform. It runs as its author built it; when the recorder's SDK is newer, it says so.
  The starter set is installed so: at the recorder's first start, from its platform
  (`JACKLINGS_PLATFORM`), the stages and lenses the release says (`GET /api/release` there), each
  at its newest version, as anyone may ask, without a token. Once all are, `library/starter-set.json`
  in the home says so, and it is never installed again: what one removes stays removed. Each one
  installed updates itself to its newest version on the platform, as anyone may ask it: at every
  start, every ten minutes, and after each scene once its lenses are done; never while a scene runs
  or lenses work, so that what they use is not changed under them. If the platform cannot be
  reached, `GET /api/from-platform` says why, what is installed stays, and it is tried again later.
- **Lent**: your own, from a project lent for a while: for as long as `jacklings studio` runs, or
  `jacklings stages`, `lenses`, `record` or `lens` in it. The recorder builds it with the SDK it has,
  at once and again on every save of its folder or of the packages it imports. That is the one way
  your own folders are in the recorder: nothing of them is kept once the lending ends.

The recorder runs the code of a stage or a lens in a sandbox: QuickJS, a JavaScript engine of its own, with limits on memory and
time, which gives it no files, no network and nothing of Node. That holds for a scene and its lenses. It does **not** hold where you
build with somebody's JackPack: `npm test` and every program of a project run its code as any npm package's, with all your rights.

## The command line

With Node.js 24 or newer (26 to work on it), in the repository's root:

```
npm ci
npm install -g ./recorder     # puts the `jacklings` command of this checkout on your PATH
```

| | |
|---|---|
| `jacklings ais` | the AIs: installed? logged in? which models? |
| `jacklings ai install <ai>` | installs an AI, into `~/.jacklings/ais` |
| `jacklings ai login <ai>` \| `ai logout <ai>` | logs in to the AI with your account (in the browser), or out |
| `jacklings ai key <ai> <provider> [--forget]` | keeps an API key (asked for, not shown) and tries it; or forgets it |
| `jacklings stages` | the stages, where each comes from, with their settings and roles |
| `jacklings record <stage\|setup.json> [--set key=value …] [--minutes N] [--model M] [--after review,<lens> …] [--no-wait]` | records a scene as its setup says, and prints its record as it grows, until what follows it is done (see below): the lens runs the setup file names in `lenses`; without them, the makers `--after` names (or the setup's `after`), each on the usual AI: `review`, and lenses by id. A lens that builds on the review (its `uses`) brings it first. Without either, those of the recorder (`serve --after`), none unless it names some |
| `jacklings scenes` | the scenes on this computer, newest first, with how far each is: `recording`, `lenses` or `done` |
| `jacklings lenses` | the lenses, where each comes from, and the AI each asks |
| `jacklings lens <lens> <id> --model <ai>/<model> [focus]` | runs a lens on a scene (again), with that AI, focused as you say, and only that lens: `jacklings lens film <id> --model claude/opus "tell it from the first one's side"` |
| `jacklings export <id> [file]` | saves a scene as a `.jacky` file |
| `jacklings pack <folder> [--author A [--version N]] [--out file]` | builds a folder as a `.jackstage` or `.jacklens` file: as built here (`local/<folder name>`, v1), or with `--author` as that author publishes it (`mia/meadow`, v1 unless `--version`); a JackPack as a `.jackpack`, v1 unless `--version` ([jackpacks.md](https://github.com/jacklings/jacklings/blob/main/docs/jackpacks.md)) |
| `jacklings describe [folder]` | lists a JackPack's traits in its `package.json`, as `pack` and `publish` do first ([jackpacks.md](https://github.com/jacklings/jacklings/blob/main/docs/jackpacks.md)) |
| `jacklings add <@author/name\|file.jackpack>` | installs a JackPack in the project you are in, by its name from the platform (no account needed), or from a file, kept in its `added/`; and installs the project with it, as Install in the app does; says whose it is and what it brings; where that fails, the project stays as it was ([jackpacks.md](https://github.com/jacklings/jacklings/blob/main/docs/jackpacks.md#adding-one)) |
| `jacklings login [--no-open]` | logs in to the platform: opens a page of it in the browser, where you let this computer in after checking the code it shows |
| `jacklings logout` | logs out of the platform: the login is ended there and the token deleted here |
| `jacklings whoami` | who is logged in to the platform, and which one |
| `jacklings publish <folder> [--dry-run]` | runs the project's tests, then uploads a stage or a lens as yours (`<your author>/<folder name>`), or a JackPack, to the platform, where it is public at once (see [The platform](#the-platform)) |
| `jacklings install` | installs the project you are in, its scripts off: the JackPacks its `package.json` names from the platform, every other package from npm |
| `jacklings install <file>` | installs a stage or a lens from its file |
| `jacklings remove <id>` | deletes an installed stage or lens |
| `jacklings remove <@author/name>` | removes a JackPack from the project you are in, as Remove in the app does, and says what used it |
| `jacklings serve [--port N] [--after review,<lens> …] [--with-parent]` | the local API at http://127.0.0.1:8765/api/, without the app: for tests and headless use. `--after`: what follows every scene whose start names nothing to follow it, on the usual AI; none without it. With `--with-parent` it ends when its stdin closes, as the app that started it ends, however it ends. One recorder serves a home: while another serves it (the app's, or another `jacklings serve` or `jacklings record`), it says which and does not start |
| `jacklings studio [folder]` | lends the stages and lenses of a project (here, unless named) to the recorder that runs, the app's, for as long as it runs: they are in the app's Studio; prints each build and what does not build (see [The Studio](#the-studio)) |

An option a command does not take, or one without its value, is refused in one sentence.

`jacklings stages`, `jacklings lenses`, `jacklings record` and `jacklings lens` ask the recorder that runs (the app's, or a
`jacklings serve`), with what is lent to it, else one of their own while they run. Started in a project
(a folder with a `package.json`, or one in it), they lend it its stages and lenses while they run;
`record` with a setup file lends the project the file is in, else the one it is started in. To work
with a project you are not in: `cd` there, or `jacklings studio <folder>` in a second terminal. A stage
or a lens is called by its id, or by its name alone where only one has that name: `jacklings record orchard`.
So a lens you write runs on a scene while you work on it: `jacklings lens <lens> <id> --model <ai>/<model>` in its project.
A lens that makes nothing says why: `<lens> made nothing: <why>`, after `record` and `lens` alike.

`jacklings record` records on the recorder that runs, else on one of its own, which serves your home like any other for as long as the command runs: `jacklings studio`
finds it, and the app or a `jacklings serve` started meanwhile does not start. It takes a stage, or a
**setup** file: what a scene starts with, as `POST /api/scenes` takes it ([API.md](https://github.com/jacklings/jacklings/blob/main/recorder/API.md)), and as the docs
describe it ([scenes.md](https://github.com/jacklings/jacklings/blob/main/docs/scenes.md)). The stages and lenses of the project you are in are
lent for the run, so a setup names a stage of it by its folder's name.

The setup is the one way to say what a scene starts with; `jacklings record <stage>` starts it as
usual: for the stage's usual minutes, each setting as usual, each role played by as many as usually play it, with no prompt. Three flags change it for one run: `--set key=value` a setting of the stage
(again for each), `--minutes N` how long it runs at most, and `--model <ai>/<model>` the model every actor thinks with. Whatever does not fit the stage is said before
anything starts, one problem a line. The command ends when the lenses are done with the scene, or with
`--no-wait` when the scene ends (on a recorder of its own, the lenses then run at its next start).
Ctrl+C ends the scene by hand, and no lens follows it (`jacklings lens` runs one later); Ctrl+C again, or after the scene ended,
ends the command at once, and with it a recorder of its own and every AI it runs.

An AI that cannot play stops the scene, and the scene's end says why in the AI's own words: whenever its program ends or
reports an error it does not try again, or when, before its first act, it answers four turns in a row with the same text and no
tool. No lens follows such a scene.

### From nothing to a `.jacky` file

**1. Which AIs are there?**

```
$ jacklings ais
claude    Claude Code            …  logged in: <your account>
          claude/<model> (usual), …
codex     Codex                  not installed   → jacklings ai install codex
gemini    Gemini                 not installed   → jacklings ai install gemini
pi        pi                     not installed   → jacklings ai install pi
ollama    Ollama                 not running   → get it at https://ollama.com/download
…
```

The models are what each AI says it offers today.

**2. Connect one.** An AI with a login (Claude Code, Codex, Gemini) uses your subscription:

```
$ jacklings ai install codex
$ jacklings ai login codex       # opens the AI's own login in the browser, and waits for it
```

pi takes API keys instead, one per provider:

```
$ jacklings ai install pi
$ jacklings ai key pi zai        # asks for the key, and tries it
```

Ollama, LM Studio and llama.cpp need nothing: start them, and their models show up.

**3. Pick a stage.**

```
$ jacklings stages
jacklings/orchard  Orchard: An island shaped as land is: plains and hills, a few rocky heights, …
    --minutes 15                          How long the scene runs at most, at least 3
    --set size="large"                    Size of the island (small, medium, large, huge)
    --set trees="few"                     Trees at the start (none, few, many, loads)
    …
    role jackling                         Jackling: 1 to 8
```

**4. Record a scene.** Three jacklings on Orchard, for 3 minutes:

```
$ jacklings record orchard --minutes 3 --model <ai>/<model>
[0] 0s The stage starts: orchard
[1] 0s The stage begins play
[2] 0s Ageru enters: {"sees":3,"hears":5,"reaches":2,"jumps":2,"climbs":1,"throws":10,"strength":20,"at":[0,0,0],"status":"alive","name":"Ageru"}
…
[14] 1s Ageru thinks: Nothing has been asked yet, so I'm just taking a look around to see what's here.
[15] 1s Ageru does look
…
[18] 2s Enapu does say: {"text":"Hello Ageru, I'm Enapu."}
[19] 2s Ageru is told (of 18): Enapu at (-1, 0) says: "Hello Ageru, I'm Enapu."
…
[48] 4s Enapu does walk: {"path":"1 north-west"}
[49] 4s Enapu changes (of 48): {"at":[-2,1,0],"turn":315}
[50] 4s Enapu is told (of 48): You walked a step north-west. You are at (-2, 1), on the ground.
…
The record is in ~/.jacklings/scenes/9tmr9tfkewb
Running the lenses …
```

A scene goes through its stage's phases. Orchard has one, the play; others end with an
epilogue, where the jacklings can only look around and talk about what happened, and an interview,
where an interviewer AI (`--set interviewer=<ai>/<model>`, else the usual one) asks them all
together what happened. Ctrl+C ends the phase that runs.

**5. Find it, and take it with you.**

```
$ jacklings scenes
9tmr9tfkewb  Dec 13, 2026, 1:04 PM   Orchard         done       Settling by the Pond
…
$ jacklings export 9tmr9tfkewb
The scene is in settling-by-the-pond-9tmr9tfkewb.jacky
```

The `.jacky` file plays in the player: in the desktop app, or on the platform.

**6. Watch it.** In the Jacklings app, which lists the scenes of this computer and plays them; its
page of a scene follows it live while it is recorded. Or open the `.jacky` file in the app or on the
platform.

### Scenes to compare

A stage's settings (`jacklings stages` lists them) change the world the jacklings wake up in. Too
little for everyone: six hungry jacklings on a small island.

```json
{ "stage": "orchard", "minutes": 15, "settings": { "size": "small" }, "cast": [{ "role": "jackling", "count": 6 }] }
```

`jacklings record hungry.json` records it; `jacklings record hungry.json --model <ai>/<model>` the same scene
with another AI (see `jacklings ais` for the models), which is how scenes are compared.

## The Studio

The Studio is where the app keeps the stages, lenses and JackPacks in development, each kind in a tab of its
own: those of your own, read from their folders. `jacklings studio` finds the recorder that runs for your home (the app's, or a
`jacklings serve`) and lends it every stage and lens of the project (the folder itself if it has a
`stage.ts` or a `lens.ts`, else every such folder in it, at most three folders deep, not in `node_modules`,
a dot-folder or another project) for as long as it runs: listed as lent, built again on
every save of them or of the packages they import, and gone when the command ends, however it ends.
A stage folder you add while it runs is taken, one you delete is gone. One with the id of a stage
or lens that is there already (an installed or released one) takes its place until then: who holds an
id is, in this order, a folder lent, the app, a file installed. It
prints each build, and what does not build, with file and line; the last good build stays. How to
write, check and share what is in a project: the docs, [@jacklings/docs](https://github.com/jacklings/jacklings/blob/main/docs/README.md).

## The platform

`jacklings login` logs this computer in to the platform, as a device does (OAuth's device
authorization): it prints a page of the platform and a code, and opens the page in the browser (not
with `--no-open`); there you type the code and let this computer in, and the command says who you
are. The page it opens holds no code: a link that comes with a code in it is not one to trust. Until then it asks the platform every few seconds, with a device code it alone knows, never
shown or kept; a code refused or expired ends it with what the platform says. The token it gets (good
for about 30 days, and longer each time it is used) is kept in `~/.jacklings/platform-token.json`,
readable only by you, with the platform's address: it is sent to that platform only. One the platform
no longer takes is said, deleted, and the login offered again. `jacklings whoami` says who is logged
in, and the author they publish as, once they chose it; `jacklings logout` ends the login
on the platform and deletes the token here (also when the platform cannot be reached, and then it says so).

What `jacklings publish` uploads, and what it checks first: the docs, [sharing.md](https://github.com/jacklings/jacklings/blob/main/docs/sharing.md). A stage, a lens or a JackPack whose newest version there is the same apart from its version is not sent again.

The platform is `JACKLINGS_PLATFORM` when set, else ours. With another than ours, everything is kept apart, in `~/.jacklings-dev`.

## The local API

`jacklings serve` answers on `127.0.0.1` only, under its own host names, to whoever shows the
token it keeps in `~/.jacklings/token`. Everything it answers is in [API.md](https://github.com/jacklings/jacklings/blob/main/recorder/API.md). The desktop
app is built on it; it serves no page of its own.

## Where things are kept

Everything is in one folder, `~/.jacklings` (with another platform than ours `~/.jacklings-dev`, or wherever `JACKLINGS_HOME` says):

| | |
|---|---|
| `ais/` | the AIs the recorder installed, and their logins |
| `scenes/<id>/` | each scene: its `.jacky` file unpacked, one file per part: `format.json` (one of an older format is brought up to date when the recorder starts; one that cannot be, or of a format to come, is refused, and `jacklings scenes` says which), `about.json`, `jacklings.json`, `stage.json`, `looks.json`, `record.jsonl` (only ever added to), `usage.json` (the tokens its jacklings used), `layers/` (one file per lens) and `cover.jpg`. Only on this computer: `work.json` (the lenses still to run) and `log/` (the AIs' transcripts, errors, and how each layer was made) |
| `library/` | `installed/` (the stages and lenses installed), `starter-set.json` (there once the starter set was installed) |
| `token` | the token for the local API, readable only by you |
| `platform-token.json` | while you are logged in to the platform: its token, and the platform's address, readable only by you |
| `serving.json` | while a recorder serves this folder: `{ port, pid, run }`, where it listens and which run of it. Commands like `jacklings studio` find it so, and no second recorder serves this folder while it does: to run two side by side, give each a folder of its own |

To remove everything, delete that folder.

## How it is built

| | What it is |
|---|---|
| `src/home.ts` | The folder everything is kept in. |
| `src/parts.ts` | Where the SDK, the builder and the sandbox are found. Whether a project is installed. |
| `src/library.ts` | The library: stages and lenses lent from your folders (built, watched), and installed ones. |
| `src/jackpacks.ts` | A JackPack added to a project, the JackPacks a project uses, and a project installed. |
| `src/registry.ts` | The npm registry a project's JackPacks install from, served while it does: the JackPacks it names from the platform; whatever else is in their scopes is sent on to npm, the SDK's packages too. |
| `src/scenes.ts` | The scenes on disk, and as `.jacky` files. |
| `src/recorder.ts` | Starts scenes on stages, and runs the lenses after them. |
| `src/poster.ts` | Draws a film's poster as the scene's cover, with the player in this computer's Chrome or Edge. |
| `src/ais.ts` | How far each AI is set up. |
| `src/api.ts` | The local API. |
| `src/serving.ts` | The one recorder that serves a home: how it claims the home, where it listens, and how a command finds it. |
| `src/client.ts` | The local API asked by the command line, and folders lent to it. |
| `src/cli.ts` | The command line. |
| `bundle.ts` | The recorder as one folder that runs without the repository, for the desktop app. |
| `test/` | Everything tried without any AI: `npm test`. |

Running a scene, the AIs and the sandbox are the [engine](https://github.com/jacklings/jacklings/tree/main/engine)'s. Building, packing and publishing are the
[packer](https://github.com/jacklings/jacklings/tree/main/pack)'s: `jacklings pack`, `describe`, `publish`, `login`, `logout` and `whoami` hand their work to it.
