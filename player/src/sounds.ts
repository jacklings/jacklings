// The sounds that come with the player, and when each is heard: cues on a clock, now the opener's. What is heard follows from
// that clock, as the pictures do. The files stand beside the module, and a bundler takes them along.

export const SOUNDS = {
  /** `lands`: the second of the file at which what it is for is there: its peak. */
  whoosh: { file: new URL('./sounds/whoosh.mp3', import.meta.url).href, lands: 0.61, seconds: 3 },
} as const;
export type SoundName = keyof typeof SOUNDS;

/** A part of a sound. `at`: the second of the clock it begins at; `from`: that of its file. In its last `fades` seconds it dies away. */
export interface Cue { sound: SoundName; at: number; from: number; seconds: number; fades: number; level: number }

/** Seconds a sound takes to be there, so that it does not click where it begins in its middle. */
const COMES = 0.02;
/** Seconds: how early a cue is given to the audio; how far the clock is off when it was put elsewhere; and what is stopped takes to be gone. */
const AHEAD = 0.1, APART = 0.15, GOES = 0.05;

/** The cues heard at a second of the clock, or at most `ahead` later: in how many seconds, and how far into each. One that is over is not heard. */
export const heardAt = (cues: readonly Cue[], time: number, ahead = 0): { cue: Cue; wait: number; into: number }[] =>
  cues.filter(({ at, seconds }) => at <= time + ahead && time < at + seconds)
    .map(cue => ({ cue, wait: Math.max(0, cue.at - time), into: Math.max(0, time - cue.at) }));

/** Plays cues in the page's audio. A file is fetched once there are cues that need it; until then, and where it cannot be had, they are silent. */
export class Cues {
  private readonly files = new Map<SoundName, AudioBuffer | null>();
  private readonly playing = new Map<Cue, { source: AudioBufferSourceNode; gain: GainNode }>();
  /** The audio's second at the clock's 0. */
  private began = 0;
  /** The audio's second when it was last looked at. */
  private seen = 0;

  /** The clock runs and is at `time`. What plays and is not of these cues, or not of this time, stops. */
  follow(cues: readonly Cue[], time: number, out: AudioNode): void {
    const { context } = out, now = context.currentTime;
    for (const { sound } of cues) this.load(sound, context);
    // The audio takes a moment to run after it was asked to, or is held back.
    if (now === this.seen) return;
    this.seen = now;
    if (Math.abs(now - time - this.began) > APART) this.stop();
    for (const cue of this.playing.keys()) if (!cues.includes(cue)) this.end(cue);
    if (!this.playing.size) this.began = now - time;
    for (const { cue, wait, into } of heardAt(cues, time, AHEAD)) {
      const buffer = this.files.get(cue.sound);
      if (!buffer || this.playing.has(cue)) continue;
      const source = Object.assign(context.createBufferSource(), { buffer }), gain = context.createGain();
      const starts = now + wait, ends = starts + cue.seconds - into, fades = Math.max(starts + COMES, ends - cue.fades);
      const level = cue.level * Math.min(1, (ends - starts) / cue.fades);
      gain.gain.setValueAtTime(0, starts);
      gain.gain.linearRampToValueAtTime(level, starts + COMES);
      gain.gain.setValueAtTime(level, fades);
      gain.gain.linearRampToValueAtTime(0, ends);
      source.connect(gain).connect(out);
      source.start(starts, cue.from + into, cue.seconds - into);
      this.playing.set(cue, { source, gain });
    }
  }

  stop(): void {
    for (const cue of this.playing.keys()) this.end(cue);
  }

  private end(cue: Cue): void {
    const { source, gain } = this.playing.get(cue)!, now = source.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, GOES / 4);
    source.stop(now + GOES);
    this.playing.delete(cue);
  }

  private load(sound: SoundName, context: BaseAudioContext): void {
    if (this.files.has(sound)) return;
    this.files.set(sound, null);
    void fetch(SOUNDS[sound].file).then(async answer => this.files.set(sound, await context.decodeAudioData(await answer.arrayBuffer()))).catch(() => { /* silent */ });
  }
}
