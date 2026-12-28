# @jacklings/player

Plays [Jacklings](https://github.com/jacklings/jacklings) scenes: the stage in 3D, a timeline with the
moments that stand out, what the jacklings thought, said and did, and a panel about the scene. It
plays a scene bundle or a `.jacky` file and needs nothing else: no server of its own. What a scene
is made of is in `@jacklings/scene`; what things on a stage look like, in `@jacklings/looks`.

```js
import { Player, unpack } from '@jacklings/player';
import '@jacklings/player/player.css';

const player = new Player(document.getElementById('scene'));
player.load(await unpack(await (await fetch('/scenes/a-scene.jacky')).blob()));
```

`three` is a peer dependency, with its addons under `three/addons/`.

The player knows no shapes: every block, item and creature is drawn from the shapes the scene
brings (`looks.shapes`), and a fact is shown by the effect the scene names for it
(`looks.effects`). What lenses made of a scene, its layers, it shows where each belongs: words as
the scene's name and summary, marks on the timeline and by jackling, a film to play instead of the
whole record (one of several, where there are several), tables in the panel, and long lines in a
few words.

Before a scene plays from its beginning, also when one goes back there, the player shows its opener: Jacklings
presents the scene, then what this is, then its stage's teaser, one at a time, some 6 seconds in all. "Skip", any
key or a click passes it. It is the viewer's alone: nothing of it is in the scene, and it never shows where playback
starts elsewhere or follows a scene live. A small "Made with Jacklings" stands over every scene, and a film ends
with it, after its credits.

To show a scene as a picture on a page about something else, give the player `picture: true`:

```js
const player = new Player(document.getElementById('scene'), { picture: true, onPlay: () => {}, onStop: () => {} });
player.load(scene, { play: true });
```

It is 16:9 and as wide as its place, silent, and shows neither its controls nor its opener. It takes no key and no pointer:
a click goes to what lies under it, and a screen reader passes it by, so the page says what it shows. The page plays and
pauses it with `play()` and `pause()`, which every player has; `onPlay` and `onStop` say when it starts and stops, also
at its end, from where `play()` starts over. Give people a way to pause it.

Full screen is the system's where it offers that for an element. Where it does not, as on an iPhone, the player fills the
window, above the page, whose scrolling rests meanwhile. The same button leaves it, and so do Escape and the way back: for
that the player adds a step to the page's history, at the same address. Where neither is possible there is no button.

A page adds its own buttons to the bar (`buttons`), something under the player (`below`), and to
the panel about the scene (`more`). A scene that is going grows with `grow(about, events, jacklings)`;
new layers come with `update({ layers })`.

A server that takes scene files needs no player: `@jacklings/player/file` is the format alone,
with `unpack` (which checks a file, and stops at a size), `pack` and `checkedBundle`.
A page that shows a jackling where no stage is takes `@jacklings/player/portrait`: `portrait(look)` gives its
picture as a data URL (three.js comes from the page), `jacklingLook(name, taken)` the look a name gives, its colour apart
from the colours `taken` by the others before it, and `UNNAMED` is the look of one that has no name yet.
A page that says which AI played, and shows no scene, takes `@jacklings/player/brands`: `makerOf(model)` names the maker,
`brand(maker, title)` gives its title, and `logo(maker, title, size)` its logo as an element; it brings no three.js. Where a page
names the licences of what it holds, `MARKS_NOTICE` belongs there too.

The licences of what is built into the player are in `dist/player.js.LEGAL.txt`. A build that bundles the player adds them to
its own with `@jacklings/player/notices`, which runs in Node.js: `noticesOf(files)` gives the licences of the packages
the files it bundled are of, and refuses one that is not permissive; `asText` makes one text of them.

## Try it

In [the repository](https://github.com/jacklings/jacklings), `npm ci` in its root, then in `player/`:

```
npm run example
```

Then open http://127.0.0.1:8770/. It plays the scene that comes with it, and any `.jacky` opened
or dropped on it.

## Licence

[FSL-1.1-MIT](https://github.com/jacklings/jacklings/blob/main/player/LICENSE): source available; each version becomes MIT two years after its release.

## Credits

The AI brand marks come from [Lobe Icons](https://github.com/lobehub/lobe-icons) by LobeHub, under the
MIT License, Copyright (c) 2023 LobeHub; the text is in `dist/player.js.LEGAL.txt`.
The names and logos of the AIs belong to their owners. Jacklings is not affiliated with them or endorsed by them: they are shown only to say which AI played.
