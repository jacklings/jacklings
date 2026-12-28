# @jacklings/create

Makes a project to write [Jacklings](https://github.com/jacklings/jacklings) stages in:

```
npm create jacklings meadows
```

It is installed as well, with no install script run: the packages of Jacklings from npm, the JackPacks from
[the platform](https://jacklings.ai) (`--no-install` leaves that out). Then open your AI in the folder and tell it what you want: "a treehouse to build together before the rain comes".
It builds the stage. By hand, start from the whole stage the docs begin with.

The project starts empty: it holds a briefing for AI coding tools (`AGENTS.md`) and the packages of
Jacklings of this version: the stage SDK, our JackPacks, the engine, the packer, the recorder and the
docs. How to build in it: `node_modules/@jacklings/docs/README.md`, or
[on GitHub](https://github.com/jacklings/jacklings/blob/main/docs/README.md).

`npm create jacklings` runs it through `create-jacklings`, a front that holds nothing else. The
recorder makes a project with it too, and installs it: `npm create jacklings` runs its `jacklings install`.
