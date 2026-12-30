// The version line a range of npm keeps to, as `^` has it: `0.2` of ^0.2.4, `1` of ^1.3.0. A new line may break what was
// written for another.

const LINED = /^[\^~]?(\d+)\.(\d+)\.\d+$/;

/** Null for a range that keeps to none, as `*`. */
export function lineOf(range: string): string | null {
  const [, major, minor] = LINED.exec(range) ?? [];
  return major === undefined ? null : major === '0' ? `0.${minor}` : major;
}

/** Whether one version may do for both. */
export function goTogether(one: string, other: string): boolean {
  const [line, others] = [lineOf(one), lineOf(other)];
  return line === null || others === null || line === others;
}
