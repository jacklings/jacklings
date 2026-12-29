// Sound for watching a scene without reading all of it: each jackling babbles in a voice of its own
// (or the browser speaks its words), over quiet music, made with Web Audio and the browser's speech; and the
// player's own sounds (sounds.ts), in the same audio.

import type { Loudness } from '@jacklings/looks';
import { Cues, type Cue } from './sounds.ts';

export const VOICES = ['babble', 'speech', 'mute'] as const;
export type Voice = typeof VOICES[number];

const VOLUME = 0.5;
/** Milliseconds the browser gets to start the audio, before it counts as held back. */
const STARTS = 300;
const MUSIC = 0.12;
const SYLLABLE = 0.085;
const BABBLE_MOST = 3;
const SPEECH_MOST = 220;
const PITCHES = [210, 150, 290, 180, 250, 130, 330, 195];
const VOWELS = [[730, 1090], [270, 2290], [530, 1840], [300, 870], [640, 1190], [490, 1350]];
const ROOT = 196;
const CHORDS = [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7]];
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const BAR = 6;

const ODD = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Pipe Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Princess|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;
const FEMALE = /\b(female|woman|Samantha|Karen|Moira|Tessa|Fiona|Victoria|Allison|Ava|Susan|Serena|Kate|Veena|Nicky|Zoe|Joelle|Siri Female|Zira|Aria|Jenny|Hazel|Libby|Sonia|Natasha|Clara|Emma|Michelle|Anna|Petra|Helena|Marlene|Vicki|Katja|Amélie|Audrey|Marie|Monica|Paulina|Alice|Luciana|Kyoko|Ting-Ting|Yuna|Sara|Nora|Ellen|Tara|Google US English)\b/i;
const MALE = /\b(male|man|Alex|Daniel|Tom|Aaron|Arthur|Oliver|Rishi|Evan|Nathan|Gordon|Lee|Siri Male|David|Mark|Guy|George|Ryan|Christopher|Eric|Roger|Steffan|Thomas|Yannick|Markus|Conrad|Killian|Jorge|Diego|Juan|Luca|Xander|Otoya|Aman)\b/i;

const tone = (semitones: number) => ROOT * 2 ** (semitones / 12);

export class Sound {
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private musicOut: GainNode | null = null;
  private voice: Voice;
  private playing = false;
  private next = 0;
  private bar = 0;
  private heard: AudioScheduledSourceNode[] = [];
  private readonly cues = new Cues();
  private asked = 0;
  private voices = new Map<number, { voice: SpeechSynthesisVoice | null; pitch: number }>();

  constructor(voice: Voice = 'babble') { this.voice = voice; }

  get mode(): Voice { return this.voice; }
  set mode(voice: Voice) {
    this.voice = voice;
    this.hush();
    if (this.playing && voice !== 'mute') this.start();
    this.music();
  }

  play(playing: boolean): void {
    if (playing !== this.playing) {
      this.playing = playing;
      if (!playing) this.hush();
      else if (this.voice !== 'mute') this.start();
      this.music();
    }
    if (playing && this.voice !== 'mute') this.compose();
  }

  /** The browser holds the sound back until the page is clicked or a key is pressed: it plays silent. */
  get heldBack(): boolean {
    return this.playing && this.voice !== 'mute' && this.context !== null && this.context.state !== 'running' && performance.now() - this.asked > STARTS;
  }

  /** Asks the browser again, now that something was pressed. */
  release(): void { this.wake(); }

  /** Sounds on a clock that is at `time`, while it plays. */
  follow(cues: readonly Cue[], time: number): void {
    if (this.playing && this.voice !== 'mute' && this.context) this.cues.follow(cues, time, this.out!);
  }

  say(place: number, text: string, loudness?: Loudness, fast = 1): void {
    if (this.voice === 'speech') return this.speak(place, text, loudness, fast);
    if (this.voice !== 'babble' || !this.wake()) return;
    const context = this.context!, start = context.currentTime + 0.02, pitch = PITCHES[(place - 1) % PITCHES.length]!;
    const syllables = Math.max(2, Math.min(Math.round(BABBLE_MOST / Math.sqrt(fast) / SYLLABLE), Math.round(text.length / 4 / Math.sqrt(fast))));
    const loud = loudness === 'shout' ? 1.6 : loudness === 'whisper' ? 0.35 : 1;
    let at = start;
    for (let i = 0; i < syllables; i++) {
      const length = SYLLABLE * (0.7 + Math.random() * 0.7), vowel = VOWELS[Math.floor(Math.random() * VOWELS.length)]!;
      const f = pitch * (1 + (Math.random() - 0.5) * 0.3) * (1 - 0.15 * (i / syllables));
      this.syllable(at, length, f, vowel, loud, loudness === 'whisper');
      at += length + (Math.random() < 0.15 ? SYLLABLE * 1.2 : SYLLABLE * 0.15);
    }
  }

  close(): void {
    this.hush();
    void this.context?.close();
    this.context = this.out = this.musicOut = null;
  }

  hush(): void {
    for (const node of this.heard) try { node.stop(); } catch { /* it had stopped */ }
    this.heard = [];
    this.cues.stop();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }

  private start(): void {
    this.asked = performance.now();
    this.wake();
  }

  private wake(): boolean {
    if (typeof AudioContext === 'undefined') return false;
    if (!this.context) {
      this.context = new AudioContext();
      this.out = this.context.createGain();
      this.out.gain.value = VOLUME;
      this.out.connect(this.context.destination);
      this.musicOut = this.context.createGain();
      this.musicOut.gain.value = 0;
      this.musicOut.connect(this.out);
    }
    if (this.context.state !== 'running') void this.context.resume();
    return true;
  }

  private syllable(at: number, length: number, pitch: number, [one, two]: number[], loud: number, whisper: boolean): void {
    const context = this.context!;
    const source: AudioScheduledSourceNode = whisper ? this.noise(length) : Object.assign(context.createOscillator(), { type: 'sawtooth' });
    if (source instanceof OscillatorNode) {
      source.frequency.setValueAtTime(pitch * 1.06, at);
      source.frequency.exponentialRampToValueAtTime(pitch, at + length);
    }
    const level = context.createGain();
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(0.22 * loud, at + 0.012);
    level.gain.exponentialRampToValueAtTime(0.001, at + length);
    for (const formant of [one!, two!]) {
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = formant;
      band.Q.value = whisper ? 4 : 7;
      source.connect(band).connect(level);
    }
    level.connect(this.out!);
    source.start(at);
    source.stop(at + length + 0.02);
    this.heard.push(source);
    source.onended = () => { this.heard = this.heard.filter(one => one !== source); };
  }

  private noise(length: number): AudioBufferSourceNode {
    const context = this.context!, buffer = context.createBuffer(1, Math.ceil(context.sampleRate * (length + 0.05)), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return Object.assign(context.createBufferSource(), { buffer });
  }

  private speak(place: number, text: string, loudness: Loudness | undefined, fast: number): void {
    if (typeof speechSynthesis === 'undefined') return;
    if (speechSynthesis.pending) speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(text.length > SPEECH_MOST ? `${text.slice(0, SPEECH_MOST).replace(/\s+\S*$/, '')} …` : text);
    const { voice, pitch } = this.voiceOf(place);
    if (voice) line.voice = voice;
    line.pitch = pitch;
    line.rate = Math.min(2, 1.05 * Math.sqrt(fast));
    line.volume = loudness === 'whisper' ? 0.4 : loudness === 'shout' ? 1 : 0.8;
    speechSynthesis.speak(line);
  }

  private voiceOf(place: number): { voice: SpeechSynthesisVoice | null; pitch: number } {
    const kept = this.voices.get(place);
    if (kept) return kept;
    const language = (navigator.language || 'en').slice(0, 2);
    const all = speechSynthesis.getVoices().filter(voice => voice.lang.startsWith(language) && !ODD.test(voice.name));
    if (!all.length) return { voice: null, pitch: 1 };
    const female = all.filter(voice => FEMALE.test(voice.name) && !MALE.test(voice.name.replace(/female/i, '')));
    const male = all.filter(voice => MALE.test(voice.name) && !female.includes(voice));
    const pool = (place % 2 === 1 ? female : male).length ? (place % 2 === 1 ? female : male) : female.length + male.length ? [...female, ...male] : all;
    const turn = Math.floor((place - 1) / 2), voice = pool[turn % pool.length]!, again = Math.floor(turn / pool.length);
    const given = { voice, pitch: Math.max(0.8, 1 - again * 0.08) };
    this.voices.set(place, given);
    return given;
  }

  private music(): void {
    if (!this.context || !this.musicOut) return;
    const now = this.context.currentTime, gain = this.musicOut.gain, on = this.playing && this.voice !== 'mute';
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(on ? MUSIC : 0, now + (on ? 2 : 0.8));
    if (on && this.next < now) this.next = now + 0.1;
  }

  private compose(): void {
    const context = this.context;
    if (!context || this.next > context.currentTime + 1) return;
    const at = this.next, chord = CHORDS[this.bar++ % CHORDS.length]!;
    for (const step of chord) this.note(at, BAR + 1.5, tone(step - 12), 0.05, 'triangle', 1.8);
    for (let i = 0; i < 4; i++) {
      if (Math.random() < 0.45) continue;
      const when = at + i * (BAR / 4) + (Math.random() < 0.5 ? BAR / 8 : 0);
      this.note(when, 1.4, tone(SCALE[Math.floor(Math.random() * SCALE.length)]!), 0.05, 'sine', 0.01);
    }
    this.next = at + BAR;
  }

  private note(at: number, length: number, frequency: number, level: number, type: OscillatorType, rise: number): void {
    const context = this.context!, oscillator = context.createOscillator(), gain = context.createGain(), soft = context.createBiquadFilter();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    soft.type = 'lowpass';
    soft.frequency.value = 1400;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + rise);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + length);
    oscillator.connect(soft).connect(gain).connect(this.musicOut!);
    oscillator.start(at);
    oscillator.stop(at + length + 0.1);
  }
}
