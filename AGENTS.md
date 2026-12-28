# For AI agents

You are helping someone with Jacklings. Find out what they are doing:

- **Building a stage, a lens or a trait**: everything is in the docs, [docs/README.md](docs/README.md),
  and their rules in [docs/rules.md](docs/rules.md). In a project made by `npm create jacklings`, the
  same docs are in `node_modules/@jacklings/docs/`, for its version.
- **Changing this repository**: read [OVERVIEW.md](OVERVIEW.md) (the parts: recorder, player,
  platform) and [DEVELOPING.md](DEVELOPING.md) (the packages, and what the recorder and the player
  share).

Where things are:

| What | Where |
|---|---|
| The stage SDK, all of it | `stage/src/index.ts`, and what each part is in `stage/src/sdk.ts` and `stage/src/define.ts` |
| The lens SDK | `lens/src/index.ts`; examples in `lens/examples/` |
| The record's line types | `record/src/record.ts` |
| What a scene holds | `scene/src/bundle.ts`; layers in `scene/src/layer.ts` |
| How things look (shapes, acts, effects) | `looks/src/looks.ts`, `looks/src/shape.ts` |
| Settings, roles, params | `host/src/stage.ts` |
| Playing a stage in a test, without any AI | `engine/src/test.ts` (`played`) |
| The docs for building | `docs/`, shipped as `@jacklings/docs` |
| A stage and a lens to learn from | the whole stage `docs/stages.md` begins with; `lens/examples/` |

## Rules

- **No special cases.** A special case is always a sign of a bad design: when you meet one, simplify
  the design until it is gone, instead of handling it. One part never asks what another part means.
- **Know the concept before you change code.** Read what the part is for (the README, the comments at
  the top of the files you touch). Which concept does this belong to, who else uses it, what would the
  person who designed it expect?
- **One source of truth.** Before you add a list, a type, a constant or a rule, look whether one
  exists, and derive from it. Two places kept in sync by hand are a design problem: solve it, or name it.
- **Fix the cause, not the symptom.** If the right fix is bigger than the task, say so before you patch
  around it.
- **Strict concepts, clear names and types.** One concept for a thing. Short names that say what things
  are. Think it through with real examples.
- **Old scene files keep working.** Every bump of the scene FORMAT comes with its upgrade step in @jacklings/scene, which brings an older file up to date wherever it is read.
- **Review your own work before you commit**, against these rules: special cases, duplication, names.
- **When in doubt about the concept, ask. Don't guess.** The person decides the design.
- How to build a stage, a lens or a trait is written once, in `docs/`. When the SDK changes what
  an author does, change the docs with it; elsewhere, link to them.
- What a stage, a lens and their tests keep to: [docs/rules.md](docs/rules.md).
