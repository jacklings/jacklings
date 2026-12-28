// How a span of time is said to a jackling.

export const timeSaid = (seconds: number): string =>
  [Math.floor(seconds / 60) && `${Math.floor(seconds / 60)} min`, (seconds % 60 || seconds < 60) && `${seconds % 60} s`].filter(Boolean).join(' ');
