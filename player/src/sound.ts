// The player's sound: its cues (sounds.ts) in the page's audio, on or off. The audio is started when there is first something to hear.

import { Cues, type Cue } from './sounds.ts';

/** Milliseconds the browser gets to start the audio, before it counts as held back. */
const STARTS = 300;

export class Sound {
  private context: AudioContext | null = null;
  private readonly cues = new Cues();
  private playing = false;
  /** When the browser was asked to start the audio, since it plays; null until there is something to hear. */
  private asked: number | null = null;
  private heard: boolean;

  constructor(on: boolean) { this.heard = on; }

  get on(): boolean { return this.heard; }
  set on(on: boolean) {
    this.heard = on;
    this.asked = null;
    if (!on) this.hush();
  }

  /** The browser holds the sound back until the page is clicked or a key is pressed: it plays silent. */
  get heldBack(): boolean {
    return this.playing && this.asked !== null && this.context?.state !== 'running' && performance.now() - this.asked > STARTS;
  }

  /** Asks the browser again, now that something was pressed. */
  release(): void { this.asked = null; }

  play(playing: boolean): void {
    if (playing === this.playing) return;
    this.playing = playing;
    this.asked = null;
    if (!playing) this.hush();
  }

  /** Cues on a clock that is at `time`, while it plays. */
  follow(cues: readonly Cue[], time: number): void {
    if (!this.playing || !this.heard || typeof AudioContext === 'undefined') return;
    if (cues.length && this.asked === null) {
      this.asked = performance.now();
      this.context ??= new AudioContext();
      if (this.context.state !== 'running') void this.context.resume();
    }
    if (this.context) this.cues.follow(cues, time, this.context.destination);
  }

  hush(): void { this.cues.stop(); }

  close(): void {
    this.hush();
    void this.context?.close();
    this.context = null;
  }
}
