// A finished scene: what it holds, the layers lenses make of it (words, marks, a film, a table,
// gists, each citing the record by the numbers of its lines and checked against it), and the
// `.jacky` file with the check of one read from outside.

export { ID, MAKER, asId, nameOf, slug } from './ids.ts';
export { count, cut, plain, words } from './text.ts';
export { aloud, jacklingOf, readIn, spoken, type Spoken } from './spoken.ts';
export { beforeLoops, loops, type Loop, type Mark } from './marks.ts';
export { CAMERA_MOVES, MOST_PARTS, MOST_SPLIT, MOST_WORDS, WORD_EFFECTS, WORD_ROLES, readingSeconds, wordsShown, wordsTimed, MOST_CREDITED, MOST_SOLO, LAPSE, MOST_IN_FILM, MOST_SECONDS, MOST_SHOTS, MOST_TITLE, READS, STAYS, VIEWS, filmChapters, filmed, fromItself, introductions, posterTake, reel, voiced,
         type Camera, type Framing, type OnScreen, type WordEffect, type WordRole, type CameraMove, type CameraView, type Card, type Credit, type Crew, type Film, type LeftOut, type Shot, type Take, type Timed, type Voice } from './film.ts';
export { CREDITED, GISTS, SHOTS, clockSaid, directed, filmSaid, gistable, gisted, objections, type FilmChange, type Footage } from './directing.ts';
export { MOST_FOCUS, MOST_GIST, MOST_TEASER, REVIEW, REVIEWS, SHOWN, byMade, chaptersOf, lensRunOf, filmLayers, filmOf, gistsOf, isShown, layered, marksOf, named, layerChecked, modelsOf, ofRecord, onReview, reviewed, sceneTitle, teaser, ownWords, wordsOf,
         type Behaviour, type Chapter, type Edited, type Layer, type LensRun, type Made, type Shown, type Shows, type Table, type Words } from './layer.ts';
export { COMPACTED, NO_USAGE, added, compactionsOf, mindUsageOf, usageOf, type MindUsage, type Usage } from './usage.ts';
export { CREDITS, crewOf, filmSeconds, rollSeconds, type Credited } from './credits.ts';
export { EMPTY_STAGE, FORMAT, NO_SCENE, TEASER, WATCH, STATES, isLive, isState, memberOf,
         type About, type Bundle, type Edition, type Ended, type Member, type SceneState, type StageShown } from './bundle.ts';
export { LOOK_PARTS, UNNAMED, apart, drawn, jacklingLook, isLook, type JacklingLook } from './look.ts';
export { recordHash, sha256 } from './hash.ts';
export { COVER, COVER_BYTES, coverBytes, coverOf, isCover } from './cover.ts';
export { checkedBundle } from './checked.ts';
export { OLDEST, STEPS, upgraded } from './upgrade.ts';
export { EXTENSION, gunzipped, gunzippedBytes, gzipped, pack, recordIn, unpack } from './file.ts';
