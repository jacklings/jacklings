# The rules

What everything built for Jacklings keeps to. Most of them the recorder enforces; the others keep
scenes honest and people safe.

## Rules run in a sandbox

A stage's or a lens's rules run in a sandbox (QuickJS, with limits on memory and time): no files,
no network, no `require`, nothing of Node, no timers of their own, no `Date.now()` and no
`Math.random()`; `console` writes nowhere. Ask the stage for the time (`stage.time`, timers with `every` and `after`) and for
chance (`stage.random()`): they come from the scene, so that a scene can be played again the same way. Today that is exact for a
scene recorded on a clock of its own, as tests do, and not yet for one recorded on real time, where a
moment passes while the stage answers.
What breaks the sandbox fails with what it broke and where ([checking.md](checking.md)).

## Imports

A stage or a lens imports of Jacklings only `@jacklings/stage`, `@jacklings/lens` and
`@jacklings/looks`, and from JackPacks (`@jacklings/nature`, `@mia/fences`) their traits and their
helper functions: every package it imports besides the SDK is one of the JackPacks it is built with.
Everything else is the host's business.

## Lines say what happened; looks are data

The record says what happened in the world, never how to show it. How things look is data, in the
looks: colours, shapes, icons, effects by name. The player never runs your code: what it cannot
read from the scene, it cannot show. [stages.md](stages.md#lines-say-what-happened-not-how-to-show-it)

## Nothing of the computer

Never put paths, user names, keys, tokens or other details of a computer or a person into a
stage, a lens, a trait, a setup, a record or a test. A scene travels as a `.jacky` file and
holds nothing of the computer it was made on: keep it so.

## No models in code

A stage or a lens never names an AI model: the recorder asks each AI which models it has, today.
Who thinks with which model is the scene's: an actor of a setup may name one (`cast[].model`), and
`--model` puts every actor on one for a run. A lens runs on the AI its run names (`lenses[].model`).

## The jacklings only know what the stage tells them

A jackling's AI is started with its own tools (shell, files, web) switched off, and with those of the stage
([how, for each AI](https://github.com/jacklings/jacklings/blob/main/recorder/README.md#what-each-ai-is-started-with)). Beside what it learned before, everything it
knows comes from its role's `knows` and `brief`, its prompt, and what the stage tells it. Write
those for a reader with nothing else.

## Leave the packages alone

Don't change what is in `node_modules`: the SDK, the engine and our JackPacks come as they are, and
the recorder builds your stage with its own SDK. What you need that they do not give, write in your
stage or a trait of your own.

## Publishing is the person's decision

`jacklings publish` and `jacklings login` act on the platform in the person's name. Run them only
when the person asks. [sharing.md](sharing.md)
