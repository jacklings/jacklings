# What a scene holds

A scene is one time jacklings play on a stage. The recorder writes it, the player reads it, the
platform stores it, and lenses make layers of it. The types are in
`node_modules/@jacklings/scene/dist/bundle.d.ts` (`Bundle`) and
`node_modules/@jacklings/record/dist/record.d.ts` (the lines).

## How a scene starts: its params

Every scene starts from the same four things, its **params**:

```json
{ "settings": { "size": "small" }, "cast": [{ "role": "jackling", "model": "<ai>/<model>", "prompt": "…", "count": 3 }], "saving": "medium", "minutes": 2 }
```

- `settings`: the stage's own settings, by name. A stage declares all its settings itself; the
  recorder adds none.
- `cast`: who plays, as actors. Each actor has a role, the AI it thinks with (`<ai>/<model>`, as
  `npx jacklings ais` lists them), a prompt (what it knows of itself) and a count. It may give
  `names` to its first jacklings; each other one gets a name drawn for it as the scene begins. Each role says how many may play it,
  at least and at most.
- `saving`: how early the AI sums up a jackling's conversation to save tokens: `none` (left to the
  AI), `low`, `medium` (the usual) or `high`. The jackling stays the same one but remembers less.
- `minutes`: the most the whole scene runs, closing phases too: when they are up, it ends. A whole
  number, at least the stage's `least`.

When nothing is given, a scene starts as usual: for the stage's usual minutes, each setting as usual, each role played by as many
jacklings as usually play it (its `usual`, else its `least`), with no prompt.
A **setup** is params in a file, with the stage:

```json
{ "stage": "meadow", "minutes": 2, "cast": [{ "role": "jackling", "count": 3, "model": "<ai>/<model>", "prompt": "…", "names": ["Mia"] }], "saving": "low" }
```

A setup may also name the lens runs that follow the scene, `"lenses": [{ "lens": "<id>", "model": "<ai>/<model>", "focus": "…" }]` (`focus` optional); without them no lens runs.
All but `stage` are optional. `stage` is an id, or a name alone where only one stage has it; a
stage of your project is named by its folder. What is missing is as usual; an
actor without a model thinks with the usual model of the first AI that answers. How to record one:
[checking.md](checking.md).

## What it holds

| Part | What it is |
|---|---|
| **record** | One line for everything that happened, in the order of time. |
| **about** | Its id, the id, version and build of its stage file, its state, how it ended, and a title or teaser its owner set. |
| **jacklings** | Who each mind is: its number, name, AI and look; a jackling with its actor and role, a host with the `ai` setting it thinks with. |
| **stage** | What the stage is: of its card its title, what it is about, its teaser and what to watch for (never its points, which are for people only), its rules, when it ends, who wins, its settings and roles. |
| **looks** | How the stage's things, acts and effects are drawn, and which of them move the story: all data, with the shapes they wear. |
| **layers** | What was made of it: words, behaviours, a film, marks on the record, chapters, a table, short versions of long lines. Each names its maker by its id, its title and its build, as a scene names its stage: a lens, or `review`, the review every scene gets, with the recorder's version as its build. |
| **usage** | The tokens each jackling's AI used, and where it summed up its conversation. |
| **cover** | One picture, chosen by its owner, or the film's poster. |

## The record

The record is a list of lines. Each line has `t`, the seconds since the scene began, and most have
`of`, the number of the line that caused it. There are nine types:

| Type | What happened |
|---|---|
| `start` | The first line: the stage, the params, the phases, the seed, the time it began, and everything there before anything happens. |
| `told` | A mind's AI was told something, word for word: a jackling's, or a host's, which enters as a thing `host`, with a place only if it is seen on the stage. `refused`: the act it answers did nothing. |
| `think` | A jackling thought (a summary of its reasoning, as its AI gives it). |
| `write` | A jackling wrote text. Nobody on the stage reads it. |
| `act` | A jackling used a tool, with its arguments. Its answer is a `told` line of it. |
| `enter` | A thing came onto the stage: a jackling, an item, a creature. |
| `change` | One thing is different: only what changed. The stage itself is a thing too: a new phase, the end of the scene. |
| `exit` | A thing left the stage. |
| `effect` | Nothing changed, but viewers are shown something: an announcement, a burst, a ballot. |

So a jackling is a chat: it is told things, and it thinks, writes and acts. Things enter, change and
exit. From a scene on Orchard, shortened:

```jsonl
{"type":"start","t":0,"stage":"orchard","settings":{"size":"large",…},"cast":[{"role":"jackling","model":"…","prompt":"You are in a world. …","count":1},…],"saving":"medium","minutes":2,"phases":[{"kind":"play"},…],"seed":1801881810,"began":1797167067724,"blocks":[…],"things":[…]}
{"t":0,"type":"change","thing":{"what":"stage","id":"stage"},"now":{"phase":"play"}}
{"t":0,"type":"enter","thing":{"what":"jackling","id":2,"sees":3,"hears":5,"reaches":2,"jumps":2,"climbs":1,"throws":10,"strength":20,"at":[-1,0,0],"status":"alive","name":"Enapu"}}
{"t":1.57,"type":"act","who":2,"tool":"say","args":{"text":"Hello Ageru, I'm Enapu."}}
{"t":1.57,"type":"told","who":1,"text":"Enapu at (-1, 0) says: \"Hello Ageru, I'm Enapu.\"","of":18}
{"t":4.27,"type":"change","thing":{"what":"jackling","id":2},"now":{"at":[-2,1,0],"turn":315},"path":[[-1,0,0],[-2,1,0]],"of":48}
{"t":8.58,"type":"write","who":3,"text":"I'm saying hello to Ageru and Enapu, and now I'm heading south with Ageru to explore."}
{"t":121.53,"type":"change","thing":{"what":"stage","id":"stage"},"now":{"ended":"The time was up after 2 min."}}
```

A line or act may be `secret`: viewers see it only from a phase that `reveals` on.

Who the jacklings are is not in the record but a part of its own, one member per jackling, written
when it first enters: `{"number":2,"name":"Enapu","role":"jackling","model":"…","look":{…}}`.
`number` is the jackling's id in the record; how it was set up is its actor in the `cast` of the
start line.

## The `.jacky` file

A `.jacky` file is a whole scene as gzipped JSON lines: the first line is everything but the
record, each line after it one line of the record. It holds nothing of the computer it was made on:
no paths, no user names, no AI transcripts. A `.jacky` of your stage plays in any player, so you
can share scenes before anyone else has your stage.

## Older scenes

A scene keeps the format it was recorded in, and plays wherever it goes: whatever reads it (the
player, the recorder's folders, an import, the platform) reads it through `checkedBundle` of
`@jacklings/scene`, which first brings it up to date, one format at a time, with the steps in
`scene/src/upgrade.ts`. The recorder writes a folder it brought up to date back in the format of
now; the platform keeps a file as it was published. A scene older than `OLDEST` or of a format to
come is refused, with a sentence that says which formats are known.

A change to what a scene means raises `FORMAT` in `scene/src/bundle.ts` and adds its step at the end
of `STEPS`: a pure function from a scene of the format before to one of the new format, which also
sets its `format`. It takes the scene as raw JSON, so it never depends on today's types; it changes
only what that bump changed, and a layer made of the record it changes gets the record's new hash.
No step skips a format. A real scene of the older format goes into `scene/test/fixtures` with a test
that it is read, checks and keeps its layers.

