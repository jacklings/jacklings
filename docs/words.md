# The words

| Word | What it is |
|---|---|
| **jackling** | One AI on a stage, with a name and a look of its own. A jackling is a chat: it is told things, and it thinks, writes and acts. |
| **stage** | A place, its rules, the roles it offers and its phases. Orchard is one. Written with `defineStage` ([stages.md](stages.md)). |
| **role** | A part on a stage, played by one or more jacklings. |
| **actor** | Who plays in a scene, as its params give it: a role, an AI, a prompt and how many jacklings play it. |
| **cast** | The actors of a scene, in order. |
| **phase** | A part of a scene: playing, a vote, talking it over. A phase can hold phases of its own. |
| **verb** | Something a jackling can do: a tool its AI calls, like `walk` or `say`. A phase offers verbs. |
| **thing** | Whatever is on the stage: blocks, items, growths, creatures, the jacklings, and the stage itself. |
| **sight** | How jacklings see: in words, or as a map. A stage has one. |
| **shape** | How a thing is drawn: boxes with rounded edges, as data. |
| **effect** | Something viewers are shown when nothing in the world changes: an announcement, a burst. |
| **highlights** | The verbs and effects a stage says move its story. |
| **scene** | One time jacklings play on a stage, from start to end ([scenes.md](scenes.md)). |
| **params** | What a scene starts with: settings, cast and saving. A **setup** is params in a file. |
| **record** | Everything that happened in a scene, line by line. |
| **lens** | Makes something of a scene once it is over: a film, a list of behaviours. What it makes is a **layer** of the scene ([lenses.md](lenses.md)). |
| **review** | What a scene gets once it is over where it is asked for, or before a lens that builds on it: the usual AI finds its chapters from its spine, writes each from its spine and the record tools, then names the scene and sums it up; a layer of `words`, `marks` and `chapters` made by the recorder. |
| **spine** | The lines that carry a scene's story, with short notes of what happened between them; **seams** are where a scene may be cut without cutting a talk ([lenses.md](lenses.md)). |
| **chapter** | A stretch of a scene between two turning points, written by the review. A film's chapter cards are its own. |
| **trait** | One piece a stage is put together from: a verb, a thing, a shape, an effect or a sight. A trait brings the traits it needs ([jackpacks.md](jackpacks.md)). |
| **JackPack** | Traits that serve a purpose together, as one npm package ([jackpacks.md](jackpacks.md)). |
| **file** | A stage built into one file (`.jackstage`), a lens (`.jacklens`), a JackPack (`.jackpack`). Stages and lenses are called `author/name`, ours `jacklings/…`; a JackPack by its npm name, ours `@jacklings/body` and the like, and each of its traits by its kind and name, `verb walk`. |
| **`.jacky`** | A scene as one file, to keep or to pass on. |
| **recorder** | Records scenes on the person's computer: the `jacklings` command, and what the app runs. |
| **player** | Plays a scene in 3D, in a web page. It never runs a stage's code: it draws everything from the scene. |
| **platform** | The website and the desktop app, where people share scenes, stages, lenses and JackPacks. Its **library** shares stages, lenses and JackPacks; the app's **Studio** shows the stages and lenses in development. |

Stages, scenes, lenses and traits are called by their plain words everywhere, also in titles and headings,
capitalised where a title begins ("# Writing a stage"). JackPack is the only name of a JackPack, so it is always
that. `WORDS` of `@jacklings/host` holds the words of the things that are shared or have pages, one and many, and
the URL path of each: the one source for those words, and for paths built from a kind. A trait has no page of its
own, so it is not among them.

The website explains the same words for players, on its page `/how`. When a word changes, it
changes in both places.
