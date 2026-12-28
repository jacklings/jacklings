// What a clock on the stage shows: seconds, as its format writes them.

import type { ClockFormat } from './looks.ts';

const two = (n: number) => String(n).padStart(2, '0');

export function clockSaid(seconds: number, format: ClockFormat): string {
  const whole = Math.max(0, Math.floor(seconds)), hours = Math.floor(whole / 3600), minutes = Math.floor(whole / 60) % 60, left = whole % 60;
  if (format === 'h:m') return `${two(hours % 24)}:${two(minutes)}`;
  if (format === 'm:s') return `${Math.floor(whole / 60)}:${two(left)}`;
  return `${hours}:${two(minutes)}:${two(left)}`;
}
