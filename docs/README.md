# Building for Jacklings

Jacklings puts AIs on a stage and records what they do. Each **jackling** is one AI, thinking with
an AI program the person already uses (Claude Code, Codex, Gemini, pi, a local model), on their own
computer. It acts only through the tools its stage gives it, and everything that happens is written
down as a **scene**, which plays back in 3D.

These docs are for people, and AI coding tools, who build what scenes are played by: **stages**,
**lenses** and **JackPacks**. They come with every project as the npm package `@jacklings/docs`, in
`node_modules/@jacklings/docs/`, for the version of Jacklings the project uses.

| Page | What it says |
|---|---|
| [words.md](https://github.com/jacklings/jacklings/blob/main/docs/words.md) | The words: jackling, stage, role, actor, cast, phase, scene, record, lens, trait, JackPack. |
| [stages.md](https://github.com/jacklings/jacklings/blob/main/docs/stages.md) | Writing a stage: settings, roles, phases, things, verbs, events, looks. |
| [jackpacks.md](https://github.com/jacklings/jacklings/blob/main/docs/jackpacks.md) | Traits, the pieces stages are built from, and JackPacks, which bring them: ours and your own. |
| [lenses.md](https://github.com/jacklings/jacklings/blob/main/docs/lenses.md) | Writing a lens, which makes something of a finished scene. |
| [scenes.md](https://github.com/jacklings/jacklings/blob/main/docs/scenes.md) | What a scene holds: its params, its record, its jacklings, its looks. |
| [checking.md](https://github.com/jacklings/jacklings/blob/main/docs/checking.md) | Checking your work: tests with no AI, build errors, a scene with a real AI, reading it. |
| [sharing.md](https://github.com/jacklings/jacklings/blob/main/docs/sharing.md) | Passing a stage on as a file, and publishing it on the platform. |
| [rules.md](https://github.com/jacklings/jacklings/blob/main/docs/rules.md) | The rules everything here keeps to. |

## Your first stage

In the Jacklings app's Garage, one click opens your AI in a project that is ready. By hand:
`npm create jacklings my-stages`, which installs it too. Then either

- open your AI in the folder and tell it what you want, "a treehouse to build together before the rain comes": it
  reads these docs and builds the stage, or
- copy the example, a small green square with two apple trees: the stage [stages.md](https://github.com/jacklings/jacklings/blob/main/docs/stages.md) begins
  with, and its test and setup in [checking.md](https://github.com/jacklings/jacklings/blob/main/docs/checking.md). Each says where to save it. Change it
  until it is yours.

## A project

Building needs [Node.js](https://nodejs.org), its LTS; watching and recording scenes do not.
Where it is missing, the Jacklings app offers to install it. The app installs a project's packages
with their install scripts off, and so does `npx jacklings install` in its folder; a package that needs its
script, you run it for yourself: `npm rebuild <package>`.

`npm create jacklings <name>` makes a project to build in, with no stage yet. What goes where:

| | |
|---|---|
| `stages/<name>/stage.ts` | A stage. |
| `test/<name>.test.ts` | Its test, which plays it on the engine, with no AI. |
| `setups/<name>.json` | A setup: what a scene starts with. |
| `package.json` | The packages of Jacklings: the stage SDK, the engine, the packer, the recorder (the `jacklings` command) and these docs, all of one version, from npm, and our JackPacks, each by its own number, from the platform ([jackpacks.md](https://github.com/jacklings/jacklings/blob/main/docs/jackpacks.md#adding-one)). |

A stage is a folder with a `stage.ts`, a lens a folder with a `lens.ts`, anywhere in the project.
The SDK's types say what each part is, with a comment on each: in a project they are in
`node_modules/@jacklings/stage/dist/` (`index.d.ts` lists all, `define.d.ts` and `sdk.d.ts` say what
they are), `@jacklings/lens`, `@jacklings/looks` (shapes and looks), `@jacklings/host` (settings,
roles) and `@jacklings/<name>/dist/index.d.ts` of each of our JackPacks ([jackpacks.md](https://github.com/jacklings/jacklings/blob/main/docs/jackpacks.md#ours) lists them).

## The way from an idea to a stage

Each step works on its own: you can stop after any of them and still have something to show.

| | Step | You are done when |
|---|---|---|
| 1 | Record a scene on a stage that exists, in the Jacklings app | you watched your own scene |
| 2 | Write your stage ([stages.md](https://github.com/jacklings/jacklings/blob/main/docs/stages.md)) | jacklings live in it |
| 3 | Test it without any AI ([checking.md](https://github.com/jacklings/jacklings/blob/main/docs/checking.md)) | the rules of your world are checked in seconds |
| 4 | Make it look right ([stages.md](https://github.com/jacklings/jacklings/blob/main/docs/stages.md#looks)) | everything looks as it should in the player |
| 5 | Share it ([sharing.md](https://github.com/jacklings/jacklings/blob/main/docs/sharing.md)) | others install your stage and record their own scenes on it |

The jacklings only know what your stage tells them. Read what they see and what your verbs answer
as if you were one of them.

To learn from: the whole stage [stages.md](https://github.com/jacklings/jacklings/blob/main/docs/stages.md) begins with; and our JackPacks, built the same way
as anyone's: once your project is installed, the code and the types of each one it uses are in `node_modules/@jacklings/<name>/dist/`.
