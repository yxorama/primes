import { sieve } from '../primes';
import type { Dim, Layout, ParamDef, Params } from './types';

const DEGREE = Math.PI / 180;

/**
 * Degrees the fine-tuning slider adds to a turn. Its steps are smallest round
 * the middle, a ten-thousandth of a degree, and grow to a whole degree at
 * either end: a road bends at the slightest touch, and a tight curl takes a lot.
 */
export function fineDegrees(position: number): number {
  return (Math.sign(position) * position * position) / 10_000;
}

/** The whole turn for a gap of 2, in degrees: the coarse slider plus the fine one. */
export function turnOf(p: Params, second = false): number {
  return second ? p.turn2 + fineDegrees(p.fine2) : p.turn + fineDegrees(p.fine);
}

export type WalkKind = 'road' | 'ring' | 'tangle';

/**
 * What a turn makes of the walk.
 *
 * The step that ends on prime q heads turn × q / 2, so at a whole number of
 * degrees the heading depends only on q's remainder after dividing by
 * m = 720 / gcd(turn, 720). Add up the headings of every remainder a prime can
 * have and they cancel exactly, unless m has no repeated prime factor. Among
 * whole degrees that means the multiples of 24. There the walk makes steady
 * way, a road; a touch off, the road bends round on itself into a ring.
 */
export function kindOf(turn: number, fine: number): WalkKind {
  if (turn % 24 !== 0) return 'tangle';
  return fine === 0 ? 'road' : 'ring';
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** How many of the remainders after dividing by m a prime can have: those sharing no factor with m. */
function headings(m: number): number {
  let total = 0;
  for (let r = 1; r <= m; r++) if (gcd(r, m) === 1) total++;
  return total;
}

function firstPrimeFrom(n: number): number {
  for (let q = Math.max(2, n); ; q++) {
    let prime = true;
    for (let d = 2; d * d <= q && prime; d++) prime = q % d !== 0;
    if (prime) return q;
  }
}

let known: { count: number; primes: Uint32Array } | null = null;

/** The primes below `count`, then the first one past them, which the last numbers are on their way to. */
function primesFor(count: number): Uint32Array {
  if (known?.count !== count) {
    const flags = sieve(count);
    const list: number[] = [];
    for (let n = 2; n < count; n++) if (flags[n]) list.push(n);
    list.push(firstPrimeFrom(count));
    known = { count, primes: Uint32Array.from(list) };
  }
  return known.primes;
}

const shown = (degrees: number) => String(Number(degrees.toFixed(4)));

/** A turn's two sliders: whole degrees, and beneath it the fine tuning. The readout is their sum. */
function turnSliders(turn: number, fine: number, second: boolean): ParamDef[] {
  return [
    {
      key: second ? 'turn2' : 'turn',
      label: second ? 'Second turn' : 'Turn for a gap of 2',
      min: 0,
      max: 180,
      step: 1,
      value: turn,
      sticky: true,
      show: (_, p) => `${shown(turnOf(p, second))}°`,
    },
    {
      key: second ? 'fine2' : 'fine',
      label: 'fine',
      min: -100,
      max: 100,
      step: 1,
      value: fine,
      sticky: true,
      under: true,
    },
  ];
}

/** What the flat walk does at this turn, in a sentence or two. */
function verdict(turn: number, fine: number): string {
  const kind = kindOf(turn, fine);
  if (kind === 'ring') {
    return `A touch off ${turn}° the road curls into a ring, tighter as the primes thin out. Slide “fine” back to the middle and it runs straight.`;
  }
  if (turn === 0) return 'With no turn at all, every step heads the same way.';
  if (turn === 120) {
    return 'Past 3 every prime is one above or one below a multiple of 6, so only two headings are left: a zigzag road. It leans toward the primes one below, which keep a small lead. Stretch it sideways to see.';
  }
  if (turn === 180) {
    return 'Primes one above a multiple of 4 step right, those one below step left: a tug of war along one line. The left is nearly always ahead.';
  }
  if (turn === 90) {
    return 'A prime’s remainder after dividing by 8 picks one of four headings, in two opposite pairs: a tangle on a square grid.';
  }
  if (kind === 'road') {
    const m = 720 / gcd(turn, 720);
    return `Here the heading depends only on the prime’s remainder after dividing by ${m}. The ${headings(m)} headings left do not cancel out, so the walk makes steady way: a road.`;
  }
  return 'At this angle the headings cancel one another out, so the walk gets nowhere: a tangle. Roads open at every multiple of 24°, the straightest at 120°.';
}

/**
 * Roads run straight up the picture, and what they show of the primes is how
 * they lean. The lean is slight, so this pulls the picture wider to show it.
 */
const STRETCH: ParamDef = {
  key: 'stretch',
  label: 'Stretch sideways',
  min: 1,
  max: 100,
  step: 1,
  value: 1,
  sticky: true,
  show: (v) => `×${v}`,
};

/** How tall the walk stands, in tenths of its width on the ground. */
const CLIMB: ParamDef = {
  key: 'climb',
  label: 'Climb',
  min: 0,
  max: 50,
  step: 1,
  value: 15,
  sticky: true,
  show: (v) => `×${v / 10}`,
};

const PAIRS: Record<string, string> = {
  'road road': 'Both turns make roads, so the walk is one straight line through four dimensions.',
  'road ring': 'One turn makes a road and the other a ring: the walk is a coil, drawn out along the road.',
  'road tangle': 'One turn makes a road, and a road outruns a tangle: the walk is a nearly straight line with a rough edge.',
  'ring ring': 'Each turn is a touch off a road, so each bends into a ring, and two rings at once wind round a doughnut.',
  'ring tangle': 'One turn bends into a ring and the other tangles: a wreath.',
  'tangle tangle': 'Both turns tangle.',
};

function captionFor(dim: Dim, p: Params): string {
  const angle = shown(turnOf(p));
  if (dim === 2) {
    return `Step from each prime to the next, turning ${angle}° for every gap of 2. ${verdict(p.turn, p.fine)}`;
  }
  if (dim === 3) {
    const kind = kindOf(p.turn, p.fine);
    const shape =
      kind === 'road'
        ? `At ${angle}° it is a straight road.`
        : kind === 'ring'
          ? `A touch off ${p.turn}° the road winds into a spring.`
          : p.turn === 180
            ? 'At 180° it is a tug of war between the primes one above and one below a multiple of 4, drawn out as a record of who leads.'
            : `At ${angle}° it tangles, and the climb draws the tangle out into a thread.`;
    return `The walk from prime to prime, climbing with every step so that its past lies below it. From above it is the flat walk. ${shape}`;
  }
  const kinds = [kindOf(p.turn, p.fine), kindOf(p.turn2, p.fine2)].sort((a, b) =>
    a === b ? 0 : a === 'road' || (a === 'ring' && b === 'tangle') ? -1 : 1,
  );
  let pair = PAIRS[kinds.join(' ')];
  if (turnOf(p) === turnOf(p, true)) {
    pair = 'With both turns the same the two planes move in step, and the walk is the flat one, tilted.';
  }
  const turns = [p.turn, p.turn2].sort((a, b) => a - b).join();
  if (turns === '45,135' && p.fine === 0 && p.fine2 === 0) {
    pair =
      'At 45° and 135° a prime’s remainder after dividing by 16 picks one of eight headings, two along each of the four directions of a hypercube’s grid.';
  }
  return `The walk with two turns at once, ${angle}° and ${shown(turnOf(p, true))}°, each swinging the heading in a flat plane of its own. ${pair}`;
}

/**
 * The prime walk: stand where 0 and 1 are, and for each prime in turn take one
 * step that ends on it. The step ending on prime q heads `turn` × q / 2 degrees
 * clockwise from straight up, which is the same as turning by `turn` for every
 * gap of 2 since the last prime. The numbers between two primes are spread
 * along the step that joins them.
 *
 * In three dimensions every step also climbs by the same amount. In four, the
 * heading swings in two planes at once, x–y and z–w, each with its own turn,
 * and a step is shared evenly between them.
 */
function walk(id: string, dim: 2 | 3 | 4): Layout {
  const share = dim === 4 ? Math.SQRT1_2 : 1;
  return {
    id,
    name: 'Prime walk',
    dim,
    family: 'walk',
    frame: false,
    reach: null,
    path: true,
    // Small beside the step of 1 between primes: the path is the picture, the dots only mark it.
    dot: () => 0.3,
    caption: (p) => captionFor(dim, p),
    params: () => [
      // The film's ring, a touch off the road at 120°.
      ...turnSliders(120, -20, false),
      ...(dim === 2 ? [STRETCH] : []),
      ...(dim === 3 ? [CLIMB] : []),
      ...(dim === 4 ? turnSliders(120, -45, true) : []),
    ],
    fill(out, count, p) {
      const primes = primesFor(count);
      const half = turnOf(p) / 2;
      const half2 = dim === 4 ? turnOf(p, true) / 2 : 0;
      const wide = dim === 2 ? p.stretch : 1;
      // Where the walker stands, and the number it stands on. 0 and 1 share the start.
      let x = 0;
      let y = 0;
      let z = 0;
      let w = 0;
      let from = 1;
      for (let k = 0; k < primes.length && from < count - 1; k++) {
        const q = primes[k];
        const a = ((half * q) % 360) * DEGREE;
        const dx = Math.sin(a) * share * wide;
        const dy = Math.cos(a) * share;
        const b = ((half2 * q) % 360) * DEGREE;
        const dz = dim === 4 ? Math.sin(b) * share : 0;
        const dw = dim === 4 ? Math.cos(b) * share : 0;
        const last = Math.min(q, count - 1);
        for (let n = from + 1; n <= last; n++) {
          const t = (n - from) / (q - from);
          const o = n * 5;
          out[o] = x + dx * t;
          if (dim === 3) {
            // The ground is x and z; for now the height is the number of steps taken.
            out[o + 1] = k + t;
            out[o + 2] = -(y + dy * t);
          } else {
            out[o + 1] = y + dy * t;
            out[o + 2] = z + dz * t;
            out[o + 3] = w + dw * t;
          }
        }
        x += dx;
        y += dy;
        z += dz;
        w += dw;
        from = q;
      }
      if (dim === 3) climb(out, count, p.climb);
    },
  };
}

/**
 * Turn the steps taken into a height. The whole climb is `amount` tenths of
 * the walk's width on the ground, so the same setting looks the same whether
 * the walk is a tangle a hundred steps across or a road of thousands.
 */
function climb(out: Float32Array, count: number, amount: number): void {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let steps = 0;
  for (let n = 0, o = 0; n < count; n++, o += 5) {
    minX = Math.min(minX, out[o]);
    maxX = Math.max(maxX, out[o]);
    minZ = Math.min(minZ, out[o + 2]);
    maxZ = Math.max(maxZ, out[o + 2]);
    steps = Math.max(steps, out[o + 1]);
  }
  const width = Math.max(maxX - minX, maxZ - minZ);
  const rise = steps > 0 ? ((amount / 10) * width) / steps : 0;
  for (let n = 0, o = 1; n < count; n++, o += 5) out[o] *= rise;
}

export const walk2 = walk('walk', 2);
export const walk3 = walk('walk-3', 3);
export const walk4 = walk('walk-4', 4);
