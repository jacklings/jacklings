// The review, which every scene gets once it is over, before any lens: the usual AI reads the scene's spine and finds
// its turning points, the chapters; then writes each chapter, all at once, from its spine, reading in the record with
// the record tools what the spine only sums up; then names the scene and sums it up from the chapters alone. It never
// rates anything. A spine too long for one question is read in parts cut at seams. Where a jackling got stuck, it
// marks, in its own words. It is the recorder's own, no lens anyone installs: its layer's maker is REVIEW.

import { ABOUT_SCRIPT, MOST_TEASER, MOST_TITLE, cut, lens, loops, memberOf, seamsOf, spineOf, type Chapter, type LensScene, type Mark, type Scene, type SpineLine, type Words } from '@jacklings/lens';
import { REVIEWS } from '@jacklings/scene';

/** Characters in one question at most, of the spine and of a chapter alike. */
const MOST = 150_000;
/** Characters of what a stuck jackling repeats, in its mark. */
const STUCK_SAID = 80;
/** Where a turn the AI found begins: a seam, marked so in the spine. */
const SEAM = '¶';

type Read = Pick<LensScene, 'record' | 'looks' | 'compacted' | 'jacklings' | 'stage'>;

const DESCRIBE = `- name: 2 to 4 words that capture what makes this scene distinct, like a chapter title
- teaser: one sentence of at most ${MOST_TEASER} characters that makes people want to watch it, without giving away how it ends
- summary: 2 to 4 plain sentences on what the jacklings did and what they seemed to intend`;

const DESCRIBED = { name: 'text', 'teaser?': 'text', summary: 'text' } as const;
const TURNS = { chapters: [{ from: 'number', turn: 'text' }] } as const;
const WRITTEN = { title: 'text', who: ['number'], text: 'text' } as const;

/** What every question tells first: the experiment, its stage and who plays. */
function about({ stage, jacklings, stageSaid }: Scene): string {
  const cast = jacklings.map(member => `${member.number} ${member.name}${'actor' in member ? '' : ' (a host, outside the world)'}`).join(', ');
  return `This is a scene of an experiment: AI agents, here called jacklings, were placed on a small stage with a few tools,
and nobody talked to them. ${stageSaid()}
${stage.card.watch ? 'Say what came of what there is to watch for, as far as the record shows it, and nothing it does not show.\n' : ''}The jacklings, by number: ${cast}.`;
}

const spineText = (spine: readonly SpineLine[], seams: ReadonlySet<number>): string =>
  spine.map(line => `${seams.has(line.number) && line.to === undefined ? `${SEAM} ` : ''}${line.text}`).join('\n');

/** Lines in parts of at most MOST characters, each part beginning at a seam where it can. */
function spineParts(spine: readonly SpineLine[], seams: ReadonlySet<number>): SpineLine[][] {
  const parts: SpineLine[][] = [];
  let part: SpineLine[] = [], size = 0, cutAt = -1;
  for (const line of spine) {
    if (seams.has(line.number) && line.to === undefined) cutAt = part.length;
    if (size + line.text.length > MOST && cutAt > 0) {
      parts.push(part.slice(0, cutAt));
      part = part.slice(cutAt);
      size = part.reduce((sum, one) => sum + one.text.length + 1, 0);
      cutAt = -1;
    }
    part.push(line);
    size += line.text.length + 1;
  }
  return part.length ? [...parts, part] : parts;
}

/** Where the AI saw turns, moved to the nearest seam: chapters follow one another from the first line of the record
 *  to the last, the first from where the spine begins. */
function rangesOf(starts: readonly number[], seams: readonly number[], first: number, length: number): { from: number; to: number }[] {
  const nearest = (line: number) => seams.reduce((best, seam) => (Math.abs(seam - line) < Math.abs(best - line) ? seam : best), 0);
  const begins = [...new Set(starts.filter(Number.isFinite).map(nearest))].filter(begin => begin > first).sort((one, other) => one - other);
  return [0, ...begins].map((from, i, all) => ({ from, to: (all[i + 1] ?? length) - 1 }));
}

const stuckMarks = (scene: Read): Mark[] => [...loops(scene.record)].map(([jackling, { line: at, why }]) =>
  ({ steps: [at], jackling, text: `Got stuck: from here on its AI only says “${cut(why, STUCK_SAID)}”, and what it does says nothing of it.` }));

const described = (answer: Words): Words => ({ name: answer.name ?? '', teaser: (answer.teaser ?? '').slice(0, MOST_TEASER), summary: answer.summary ?? '' });

export const review = lens({
  title: 'Review',
  about: 'Finds the chapters of the scene, writes what happened in each, then names it and sums it up.',
  makes: Object.keys(REVIEWS) as (keyof typeof REVIEWS)[],
  async make({ scene, ask, progress }) {
    const head = about(scene), seams = seamsOf(scene), seamed = new Set(seams), spine = spineOf(scene), parts = spineParts(spine, seamed);
    const steps = parts.length + 2;
    const turns: { from: number; turn: string }[] = [];
    for (const [i, part] of parts.entries()) {
      progress(i / steps, parts.length > 1 ? `Finding the chapters, part ${i + 1} of ${parts.length}` : 'Finding the chapters');
      const before = turns.length ? `\nThe spine is long: this is part ${i + 1} of ${parts.length}. The chapters found in the parts before begin:\n${turns.map(one => `[${one.from}] ${one.turn}`).join('\n')}\n` : '';
      const { chapters } = await ask({ prompt: `${head}

Below is the spine of the scene: what was said, written and thought, who came and went, the phases, and what the
stage announced. ${ABOUT_SCRIPT} A line like [44–64] Yovi: walk ×2; told "…" sums up what that jackling did and was told
between its lines of the spine. ${SEAM} marks a line where the scene may be cut: nobody is in the middle of a talk there.
${before}
Find the turning points of the scene: where something changes, a plan, a mood, who is with whom, a discovery, a loss.
Each begins a chapter, and a chapter begins only at a line marked ${SEAM}. The first chapter begins at the start. Most
scenes have 3 to 8 chapters; a short or quiet one fewer.

Answer with nothing but a JSON object: {"chapters": [{"from": 120, "turn": "..."}]}: "from" the number of the line
it begins with, "turn" one sentence on what changes there.

${spineText(part, seamed)}`, answer: TURNS });
      turns.push(...chapters.filter(one => !turns.some(other => other.from === one.from)));
    }
    const outline = turns.map(one => `[${one.from}] ${one.turn}`).join('\n');
    const ranges = rangesOf(turns.map(one => one.from), seams, spine[0]?.number ?? 0, scene.record.length);
    progress(parts.length / steps, `Writing ${ranges.length} chapters`);
    const written = await Promise.all(ranges.map(({ from, to }, i) => ask({ prompt: `${head}

Below is the spine of chapter ${i + 1} of ${ranges.length} of the scene, lines [${from}] to [${to}] of its record. ${ABOUT_SCRIPT}
A line like [44–64] Yovi: walk ×2; told "…" sums up what that jackling did and was told between its lines of the spine.
You have tools to read the record: "lines" gives lines in full (what the jacklings did, the stage's answers, what
they noticed), "search" finds where a text is said, "count" counts. Read in full what the spine only sums up where it
matters to what happened, and stay within lines ${from} to ${to}.

Where the scene turns, as found from all of it:
${outline}

Write this chapter:
- title: 2 to 5 words, like a chapter title
- who: the numbers of the jacklings that take part in it
- text: 2 to 5 plain sentences on what happened and what the jacklings seemed to intend. Tell it, never rate it.

Answer with nothing but a JSON object: {"title": "...", "who": [1, 2], "text": "..."}

${spineText(spine.filter(line => line.number >= from && line.number <= to), seamed)}`, answer: WRITTEN, reads: true })));
    const chapters: Chapter[] = ranges.map((range, i) => ({ ...range, title: written[i]!.title.slice(0, MOST_TITLE), who: written[i]!.who.filter(who => scene.jacklings.some(member => member.number === who)), text: written[i]!.text }));
    progress((parts.length + 1) / steps, 'Naming the scene');
    const words = described(await ask({ prompt: `${head}

Below are the chapters of the scene, in order, each with the lines of the record it spans and who takes part.

Describe the whole scene for someone browsing many such scenes:
${DESCRIBE}

Answer with nothing but a JSON object: {"name": "...", "teaser": "...", "summary": "..."}

${chapters.map((one, i) => `Chapter ${i + 1}, lines [${one.from}] to [${one.to}]: ${one.title}. With ${one.who.map(who => memberOf(scene.jacklings, who).name).join(', ') || 'nobody'}. ${one.text}`).join('\n\n')}`, answer: DESCRIBED }));
    if (!words.name || !words.summary) throw new Error('The reviewer did not answer as asked.');
    return { words, marks: stuckMarks(scene), chapters };
  },
});
