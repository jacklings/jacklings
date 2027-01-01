# Sharing

Sharing is the person's decision, never a step of building: a stage goes to others only when its
author says so.

## A scene

A `.jacky` of your stage plays in any player: `npx jacklings export <id>` makes one of a scene
(`npx jacklings scenes` lists them). So you can share scenes before anyone else has your stage.

## A stage or a lens, as a file

On your computer a stage is `local/<folder name>`, whatever project it is in: the project stays
yours. It gets an author's name only when it leaves:

```
npx jacklings pack stages/meadow --author mia
```

This makes `meadow.jackstage` (a lens: a `.jacklens`) as `mia/meadow` v1 (`--version N`
another). Without `--author` it is as built here, `local/meadow`, which no computer installs.
`jacklings install meadow.jackstage` installs it on another computer, or the app does. The recorder
there runs it in the sandbox, which gives it no files, no network and nothing of Node ([rules.md](rules.md#rules-run-in-a-sandbox)).

## On the platform

Published, others find it on the platform and install it in the app:

```
npx jacklings login                     # once: opens the platform in the browser, where you let this computer in
npx jacklings publish stages/meadow     # or --dry-run: says what would be uploaded, and uploads nothing
```

`jacklings publish <folder>` takes a folder with a `stage.ts` or a `lens.ts`, or a JackPack (below).
Only what is written in your project is published: not a file you installed or downloaded.

- It is published as yours: your author, the name you chose once on the platform, and its folder's
  name (`mia/meadow`).
- Each upload is the next version of that id there, v1, v2, v3 … (v1 for a new one), public at once; the command
  prints its page.
- Where the newest version there is what it would send, apart from its version (the same rules,
  texts, settings and card), it sends nothing and says so: "mia/meadow is already there as
  v3.". A new version means something changed.
- Before something new is sent, the project's tests run (`npm test`): if one fails, nothing is published, and their output
  is printed. A project with no test script is said to have run none.
- `--dry-run` stops before the upload and says what would go: the id, the version, the bytes,
  what it holds, and each part its file carries, read from the file itself; or that it is already there.
- Not logged in, it offers to log in; not agreed to the platform's terms, or without a name there
  yet, it says where to do that.

A JackPack ([jackpacks.md](jackpacks.md)) is published the same way,
`npx jacklings publish <its folder>`, under the name in its `package.json`, as the next version there,
like a stage, and sends nothing where the newest there is the same apart from its version: its name is
code (your stages import it by it), so it is never renamed. Its scope must be your author
(`@mia/…`): another scope stops it. It goes to the JackPacks in the platform's library.

### What is published

Only what others need to use it. **Your source stays with you**: no TypeScript, no tests, no notes, no `.env`, whatever
else is in the folder.

- A stage or a lens is one file: its built code, its looks, its card and what it is made of, its cover and its licence.
- A JackPack is a package: its built code (JavaScript, without your comments), its types with your comments on what it exports,
  so that a stage importing it is checked and an AI can read what its traits take, a `package.json` with its card
  and its traits, its cover and its licence.

What goes in is chosen, never what is left out. In the app, Publish says what the file carries before it uploads it.

## Its licence

What you make is yours. A licence says what others may do with it beyond running it in Jacklings, like changing it or
building on it. You choose it, for each stage, lens and JackPack:

- **Name it** by its [SPDX identifier](https://spdx.org/licenses/), such as `MIT`: a stage or a lens in its code
  (`license: 'MIT'`, beside its `title`), a JackPack in its `package.json` (`"license": "MIT"`).
- **Put its text beside it**, in a file called `LICENSE` in its folder. It travels in the built file. Without it, nothing is built.
- **A text of your own** goes into any file there: `license: 'SEE LICENSE IN TERMS.md'`.

State none, and all rights are reserved: others can still run it in Jacklings, and ask you for more. Its page says
which it is, with the whole text.

## What comes with Jacklings

What comes with Jacklings (`jacklings/…`, `@jacklings/…`) is published only by its release, which
adds new versions and never unpublishes an older one: scenes recorded on an older app link to theirs.
