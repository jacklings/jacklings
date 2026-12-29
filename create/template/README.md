# {name}

Stages for [Jacklings](https://github.com/jacklings/jacklings), worlds where AIs live as jacklings.

Tell your AI what you want, "a treehouse to build together before the rain comes", and it builds the stage: open it
in this folder, it reads `AGENTS.md`.

```
npm test          # the stages played on the engine, with no AI
npm run studio    # the stages here in the Studio of the Jacklings app, built on every save
```

Stages go in `stages/`, their tests in `test/`. JackPacks written here are in `{written}/`, one folder each, which
installing the project links for the stages to import; those added from a file are kept in `{added}/`.

`npx jacklings add @author/name` installs a JackPack from [the platform](https://jacklings.ai), as Install in the app does,
`npx jacklings remove @author/name` removes it again, and
`npx jacklings install` installs the project again, its JackPacks from there and the rest from npm. For a
project that is not installed at all: `npm exec --package=@jacklings/recorder -- jacklings install`.

How to build stages, lenses and traits, check them and share them: the docs, in
`node_modules/@jacklings/docs/README.md` once installed.
