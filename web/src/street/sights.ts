/**
 * Where no tree may grow: between somebody who looks at a landmark and the landmark. The map knows few
 * trees by name, most of them are ours, so nobody in Astana misses the ones that are not planted here.
 */
export interface Sight {
  x: number;
  y: number;
  /** direction, unit vector */
  dx: number;
  dy: number;
  long: number;
  /** half widths at both ends */
  near: number;
  far: number;
}

interface Mark {
  id?: string;
  x: number;
  y: number;
  heading: number;
  radius: number;
  height: number;
}
export interface Stop {
  x: number;
  y: number;
  heading: number;
  /** free sight, when it is not a landmark that somebody looks at: metres ahead and to each side at the end of it */
  clear?: [long: number, wide: number];
}

const RAD = Math.PI / 180;
/** metres from the eye to the top of a tree of the street */
const TREE = 8.5;

function towards(x: number, y: number, m: Mark): Sight {
  const far = Math.hypot(m.x - x, m.y - y);
  // a tree near the building hides its foot only, one near the eye hides all of it
  const long = Math.min(Math.max((TREE * far) / (0.3 * m.height), 14), far);
  const near = 4;
  return { x, y, dx: (m.x - x) / far, dy: (m.y - y) / far, long, near, far: near + ((m.radius * 0.85 - near) * long) / far };
}

/** The place from which a landmark is seen best: in front of it, as far as it is big. */
export function standOf(m: Mark): { x: number; y: number; heading: number; pitch: number } {
  const far = m.radius * 1.2 + 24;
  return { x: m.x - Math.sin(m.heading * RAD) * far, y: m.y - Math.cos(m.heading * RAD) * far, heading: m.heading, pitch: Math.min(Math.atan2(m.height * 0.42, far) / RAD, 28) };
}

/** Landmarks that stand on a mound of their own: the grass there is a part of the model, half the side of the square in metres. Trees of the map would grow through it. */
const MOUNDS: Record<string, number> = { peace_palace: 100, khan_shatyr: 105 };

export function sightsOf(marks: Mark[], stops: Stop[]): Sight[] {
  const all = marks.map((m) => {
    const { x, y } = standOf(m);
    return towards(x, y, m);
  });
  for (const { id = '', x, y } of marks) {
    const half = MOUNDS[id];
    if (half) all.push({ x, y: y - half, dx: 0, dy: 1, long: 2 * half, near: half, far: half });
  }
  for (const { x, y, heading, clear } of stops) {
    const [dx, dy] = [Math.sin(heading * RAD), Math.cos(heading * RAD)];
    if (clear) all.push({ x, y, dx, dy, long: clear[0], near: 6, far: clear[1] });
    else {
      const seen = marks.filter((m) => {
        const [mx, my] = [m.x - x, m.y - y];
        const along = mx * dx + my * dy;
        return along > 0 && along < 500 && Math.abs(mx * dy - my * dx) < along * 0.45;
      });
      for (const m of seen) all.push(towards(x, y, m));
    }
  }
  return all;
}

/** Half of the strip that is cut through the woods for a rope, metres: the cabins, the crowns at its edges, some wind. */
export const SWATH = 8;
/** What is cut for a rope: where no tree grows, though the ground stays as it is. */
export function swathsOf(points: number[]): Sight[] {
  const out: Sight[] = [];
  for (let i = 2; i < points.length; i += 2) {
    const [x, y, ex, ey] = points.slice(i - 2, i + 2);
    const long = Math.hypot(ex - x, ey - y);
    if (long > 0.1) out.push({ x, y, dx: (ex - x) / long, dy: (ey - y) / long, long: long + 4, near: SWATH, far: SWATH });
  }
  return out;
}

export function inSight(sights: Sight[], x: number, y: number): boolean {
  return sights.some((s) => {
    const [px, py] = [x - s.x, y - s.y];
    const along = px * s.dx + py * s.dy;
    return along > -4 && along < s.long && Math.abs(px * s.dy - py * s.dx) < s.near + ((s.far - s.near) * Math.max(along, 0)) / s.long;
  });
}

/** Right before the eyes of whoever stands there: nobody parks a car in that place. */
export function inFace(sights: Sight[], x: number, y: number): boolean {
  return sights.some((s) => {
    const ahead = (x - s.x) * s.dx + (y - s.y) * s.dy;
    return ahead > -3 && ahead < Math.min(s.long, 20) && Math.abs((x - s.x) * s.dy - (y - s.y) * s.dx) < 4.5;
  });
}

/** The ones that touch a square. */
export const sightsNear = (sights: Sight[], x0: number, y0: number, size: number): Sight[] =>
  sights.filter((s) => {
    const wide = Math.max(s.near, s.far) + 4;
    const [x1, y1] = [s.x + s.dx * s.long, s.y + s.dy * s.long];
    return Math.min(s.x, x1) - wide < x0 + size && Math.max(s.x, x1) + wide > x0 && Math.min(s.y, y1) - wide < y0 + size && Math.max(s.y, y1) + wide > y0;
  });
