// How words that stand alone on the screen move, one after another: each is there at once, grows slowly while it is
// read, and leaves fast, blurred out over the screen. All of it follows from the seconds it has shown.

/** Seconds it takes to come, and to leave. */
export const COMES = 0.12;
export const LEAVES = 0.25;
const GROWN = 1.06, OUT = 1.9;
/** How far it is blurred as it is gone, in hundredths of the picture's width. */
const BLURRED = 2.5;

export interface Motion { opacity: number; scale: number; blur: number }

const portion = (is: number, of: number): number => Math.min(1, Math.max(0, is / of));

/** `since` it came, of the `seconds` it shows. `stays`: nothing comes after it, so it does not leave. `still`: it only comes and goes. */
export function motion(since: number, seconds: number, { stays = false, still = false }: { stays?: boolean; still?: boolean } = {}): Motion {
  const reads = stays ? seconds : seconds - LEAVES, leaves = stays ? 0 : portion(since - reads, LEAVES);
  const opacity = portion(since, COMES) * (1 - leaves);
  if (still) return { opacity, scale: 1, blur: 0 };
  // Slow at first, while the eye finds the words, and slow at the end.
  const grown = 1 + (GROWN - 1) * (1 - Math.cos(Math.PI * portion(since, reads))) / 2;
  return { opacity, scale: grown + (OUT - GROWN) * leaves ** 2, blur: BLURRED * leaves };
}

/** Moves them to where they are by now; for who asked their system for less motion, still. */
export function moved(node: HTMLElement, since: number, seconds: number, stays = false): void {
  const { opacity, scale, blur } = motion(since, seconds, { stays, still: matchMedia('(prefers-reduced-motion: reduce)').matches });
  node.style.opacity = opacity.toFixed(3);
  node.style.transform = scale === 1 ? '' : `scale(${scale.toFixed(4)})`;
  node.style.filter = blur ? `blur(${blur.toFixed(3)}cqw)` : '';
}
