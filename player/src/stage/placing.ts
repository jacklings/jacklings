// Where the bubbles of a picture go: each near the face of whoever says it, inside the picture, off the faces and off
// each other. All in pixels of the picture, from its upper left corner.

export interface Box { left: number; top: number; right: number; bottom: number }
/** A face as a circle in the picture. */
export interface Face { x: number; y: number; r: number }

const NEAR = 60;
const COSTS = { overBubble: 4000, overWords: 1200, overFace: 900, across: 400, acrossFace: 150, beside: 25, below: 70, anywhere: 60 };

const within = (value: number, least: number, most: number) => Math.min(Math.max(least, most), Math.max(least, value));
const boxAt = (left: number, top: number, wide: number, high: number): Box => ({ left, top, right: left + wide, bottom: top + high });
const common = (one: Box, other: Box) => Math.max(0, Math.min(one.right, other.right) - Math.max(one.left, other.left)) * Math.max(0, Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top));
const around = ({ x, y, r }: Face): Box => boxAt(x - r, y - r, 2 * r, 2 * r);

export const isIn = (picture: Box, { x, y }: { x: number; y: number }): boolean => x >= picture.left && x <= picture.right && y >= picture.top && y <= picture.bottom;

/** The point of the picture's edge towards one outside it. */
export function edgeTowards(picture: Box, { x, y }: { x: number; y: number }): { x: number; y: number } {
  const midX = (picture.left + picture.right) / 2, midY = (picture.top + picture.bottom) / 2, dx = x - midX, dy = y - midY;
  const far = Math.max(Math.abs(dx) / Math.max(picture.right - midX, 1), Math.abs(dy) / Math.max(picture.bottom - midY, 1), 1);
  return { x: midX + dx / far, y: midY + dy / far };
}

/** Whether the way from a box to a point goes over another box. */
const crosses = (box: Box, { x, y }: Face, other: Box): boolean => Array.from({ length: 9 }, (_, i) => (i + 1) / 10).some(part =>
  isIn(other, { x: x + ((box.left + box.right) / 2 - x) * part, y: y + ((box.top + box.bottom) / 2 - y) * part }));

/** The places tried for a bubble, always as many and in the same order. */
function places(wide: number, high: number, { x, y, r }: Face, gap: number, picture: Box): { box: Box; costs: number }[] {
  const tried: { left: number; top: number; costs: number }[] = [], middle = x - wide / 2;
  for (const lift of [0, 0.6, 1.2, 2]) for (const aside of [0, -0.4, 0.4, -0.8, 0.8]) tried.push({ left: middle + aside * wide, top: y - r - gap - high * (1 + lift), costs: 0 });
  for (const down of [0, -0.5, 0.5]) for (const left of [x + r + gap, x - r - gap - wide]) tried.push({ left, top: y - high / 2 + down * high, costs: COSTS.beside });
  for (const aside of [0, -0.6, 0.6]) tried.push({ left: middle + aside * wide, top: y + r + gap, costs: COSTS.below });
  const free = { x: picture.right - picture.left - wide, y: picture.bottom - picture.top - high };
  for (const across of [0, 0.25, 0.5, 0.75, 1]) for (const down of [0, 0.2, 0.4, 0.6, 0.8, 1]) tried.push({ left: picture.left + across * free.x, top: picture.top + down * free.y, costs: COSTS.anywhere });
  return tried.map(({ left, top, costs }) => ({ costs, box: boxAt(within(left, picture.left, picture.right - wide), within(top, picture.top, picture.bottom - high), wide, high) }));
}

/** The best place for a bubble, `gap` off its face. `others`: the bubbles there already. `over`: what else is over the picture. `kept`: the number of the place it had, which it leaves only for a clearly better one. */
export function placed(wide: number, high: number, face: Face, gap: number, picture: Box, faces: readonly Face[], others: readonly Box[], over: readonly Box[], kept?: number): { box: Box; number: number } {
  const all = places(wide, high, face, gap, picture), costs = all.map(({ box, costs }) => {
    const dx = Math.max(box.left - face.x, 0, face.x - box.right), dy = Math.max(box.top - face.y, 0, face.y - box.bottom), aside = Math.abs((box.left + box.right) / 2 - face.x) / 4;
    return costs + Math.max(0, Math.hypot(dx, dy) - face.r) + aside
      + others.reduce((sum, other) => sum + (common(box, other) ? 100 + COSTS.overBubble * common(box, other) / (wide * high) : crosses(box, face, other) ? COSTS.across : 0), 0)
      + over.reduce((sum, other) => sum + (common(box, other) ? 50 + COSTS.overWords * common(box, other) / (wide * high) : 0), 0)
      + faces.reduce((sum, other) => sum + COSTS.overFace * common(box, around(other)) / Math.max((2 * other.r) ** 2, 1) + (other !== face && crosses(box, face, around(other)) ? COSTS.acrossFace : 0), 0);
  });
  const best = costs.indexOf(Math.min(...costs)), number = kept !== undefined && costs[kept]! <= costs[best]! + NEAR ? kept : best;
  return { box: all[number]!.box, number };
}

const round = (value: number) => Math.round(value * 10) / 10;
const CORNER = 12, TAIL = { half: 8, long: 90 }, PUFF = 24;

/** Where a bubble's edge is nearest to a point outside it, which side that is, and how far off the point is. */
function nearest(wide: number, high: number, tip: { x: number; y: number }): { side: 0 | 1 | 2 | 3; along: number; far: number } | null {
  const off = [-tip.y, tip.x - wide, tip.y - high, -tip.x], far = Math.max(...off), side = off.indexOf(far) as 0 | 1 | 2 | 3;
  if (far <= 4) return null;
  const across = side % 2 === 0, room = across ? wide : high, inset = Math.min(CORNER + TAIL.half, room / 2);
  return { side, along: within(across ? tip.x : tip.y, inset, room - inset), far };
}

/** A bubble's outline from its upper left corner, a tail with it that points to `tip`. */
export function outline(wide: number, high: number, tip?: { x: number; y: number }): string {
  const r = Math.min(CORNER, high / 2, wide / 2), found = tip && nearest(wide, high, tip);
  const tail = (side: number): string => {
    if (!found || found.side !== side) return '';
    const across = side % 2 === 0, from: [number, number] = across ? [found.along, side ? high : 0] : [side === 1 ? wide : 0, found.along];
    const dx = tip!.x - from[0], dy = tip!.y - from[1], far = Math.hypot(dx, dy), part = Math.min(1, TAIL.long / far), way = side < 2 ? 1 : -1;
    const foot = (off: number) => (across ? [from[0] + off, from[1]] : [from[0], from[1] + off]).map(round).join(' ');
    return `L${foot(-TAIL.half * way)}L${round(from[0] + dx * part)} ${round(from[1] + dy * part)}L${foot(TAIL.half * way)}`;
  };
  const [w, h, c] = [round(wide), round(high), round(r)];
  return `M${c} 0${tail(0)}L${w - c} 0Q${w} 0 ${w} ${c}${tail(1)}L${w} ${h - c}Q${w} ${h} ${w - c} ${h}${tail(2)}L${c} ${h}Q0 ${h} 0 ${h - c}${tail(3)}L0 ${c}Q0 0 ${c} 0Z`;
}

/** A cloud's outline, and the small ones that lead from it to `tip`. */
export function cloud(wide: number, high: number, tip?: { x: number; y: number }): { path: string; puffs: { x: number; y: number; r: number }[] } {
  const across = Math.max(2, Math.round(wide / PUFF)), down = Math.max(1, Math.round(high / PUFF)), points: [number, number][] = [];
  for (let i = 0; i < across; i++) points.push([wide * i / across, 0]);
  for (let i = 0; i < down; i++) points.push([wide, high * i / down]);
  for (let i = across; i > 0; i--) points.push([wide * i / across, high]);
  for (let i = down; i > 0; i--) points.push([0, high * i / down]);
  const path = `M0 0${points.map((from, i) => {
    const to = points[(i + 1) % points.length]!, r = Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.56;
    return `A${round(r)} ${round(r)} 0 0 1 ${round(to[0])} ${round(to[1])}`;
  }).join('')}Z`;
  const found = tip && nearest(wide, high, tip);
  if (!found) return { path, puffs: [] };
  const [x, y] = [[found.along, 0], [wide, found.along], [found.along, high], [0, found.along]][found.side] as [number, number], far = Math.hypot(tip.x - x, tip.y - y), long = Math.min(TAIL.long + 14, far);
  return { path, puffs: [[0.3, 6.5], [0.62, 4.5], [0.9, 3]].map(([part, r]) => ({ x: round(x + (tip.x - x) * part! * long / far), y: round(y + (tip.y - y) * part! * long / far), r: r! })) };
}
