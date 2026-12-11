import { describe, expect, it } from 'vitest';
import { fit, layoutById, layouts, relativeIn, type Layout, type Params } from '../src/layouts';
import { boxCells } from '../src/layouts/box';
import { tidySide } from '../src/layouts/grid';
import { fineDegrees, kindOf } from '../src/layouts/walk';
import { listPrimes, sieve } from '../src/primes';

function place(layout: Layout, count: number, overrides: Params = {}): Float32Array {
  const params: Params = {};
  for (const def of layout.params(count)) params[def.key] = def.value;
  const out = new Float32Array(count * 5);
  layout.fill(out, count, { ...params, ...overrides });
  return out;
}

const at = (out: Float32Array, n: number) => Array.from(out.slice(n * 5, n * 5 + 5));

describe('every arrangement', () => {
  for (const layout of layouts) {
    it(`${layout.id}: finite, stays in its own dimensions, fits a ball of radius 1`, () => {
      const count = 5000;
      const out = place(layout, count);
      for (let n = 0; n < count; n++) {
        for (let k = 0; k < 5; k++) {
          const c = out[n * 5 + k];
          expect(Number.isFinite(c)).toBe(true);
          if (k >= layout.dim) expect(c).toBe(0);
        }
      }
      const { half, scale } = fit(out, count);
      expect(scale).toBeGreaterThan(0);
      let far = 0;
      for (let n = 0; n < count; n++) {
        far = Math.max(far, Math.hypot(...at(out, n)));
      }
      expect(far).toBeLessThanOrEqual(1 + 1e-5);
      expect(far).toBeGreaterThan(0.99);
      for (let k = layout.dim; k < 5; k++) expect(half[k]).toBe(0);
    });

    // A walk may cross its own path, and where it does, two numbers share a place.
    it.skipIf(layout.path)(`${layout.id}: gives every number its own place`, () => {
      const count = 3000;
      const out = place(layout, count);
      const seen = new Set<string>();
      // 0 is allowed to share a spot with 1 where the classic drawing starts at 1.
      for (let n = 1; n < count; n++) {
        seen.add(
          at(out, n)
            .map((c) => c.toFixed(4))
            .join(),
        );
      }
      expect(seen.size).toBe(count - 1);
    });

    it(`${layout.id}: has a caption, a dot size and sane sliders`, () => {
      const count = 100_000;
      const params: Params = {};
      for (const def of layout.params(count)) {
        expect(def.value).toBeGreaterThanOrEqual(def.min);
        expect(def.value).toBeLessThanOrEqual(def.max);
        params[def.key] = def.value;
      }
      expect(layout.caption(params).length).toBeGreaterThan(20);
      expect(layout.dot(count, params)).toBeGreaterThan(0);
    });
  }
});

describe('rows', () => {
  it('starts a new row every `width` numbers', () => {
    const out = place(layoutById('rows')!, 1000, { width: 330 });
    expect(at(out, 331).slice(0, 2)).toEqual([1, -1]);
    expect(at(out, 329).slice(0, 2)).toEqual([329, -0]);
  });

  it('picks a tidy default row length', () => {
    const width = (count: number) => layoutById('rows')!.params(count)[0].value;
    expect(width(100_000)).toBe(330);
    expect(width(1_000)).toBe(30);
    expect(width(1_000_000)).toBe(990);
  });
});

describe('square spiral', () => {
  const out = place(layoutById('square-spiral')!, 200);
  const xy = (n: number) => at(out, n).slice(0, 2);

  it('winds anticlockwise from 1 in the middle', () => {
    expect(xy(1)).toEqual([0, 0]);
    expect(xy(2)).toEqual([1, 0]);
    expect(xy(3)).toEqual([1, 1]);
    expect(xy(5)).toEqual([-1, 1]);
    expect(xy(7)).toEqual([-1, -1]);
    expect(xy(10)).toEqual([2, -1]);
  });

  it('puts the odd squares on one diagonal', () => {
    expect(xy(9)).toEqual([1, -1]);
    expect(xy(25)).toEqual([2, -2]);
    expect(xy(49)).toEqual([3, -3]);
  });
});

describe('triangle', () => {
  const out = place(layoutById('triangle')!, 200);
  const row = (n: number) => Math.round(-at(out, n)[1] / Math.sqrt(3));

  it('ends every row on a square number', () => {
    for (const k of [2, 3, 4, 5, 10]) {
      expect(row(k * k)).toBe(k - 1);
      expect(row(k * k + 1)).toBe(k);
      expect(at(out, k * k)[0]).toBe(k - 1);
      expect(at(out, (k - 1) * (k - 1) + 1)[0]).toBe(-(k - 1));
    }
  });
});

describe('hexagon spiral', () => {
  it('puts ring k, with its 6k numbers, k cells from the middle', () => {
    const out = place(layoutById('hex-spiral')!, 400);
    let n = 2;
    for (let ring = 1; ring <= 8; ring++) {
      for (let i = 0; i < 6 * ring; i++, n++) {
        const r = Math.hypot(...at(out, n));
        expect(r).toBeLessThanOrEqual(ring + 1e-6);
        expect(r).toBeGreaterThanOrEqual((ring * Math.sqrt(3)) / 2 - 1e-6);
      }
    }
  });
});

describe('round spiral', () => {
  it('lines the square numbers up on one ray', () => {
    const out = place(layoutById('round-spiral')!, 200);
    for (const k of [1, 2, 5, 12]) {
      const [x, y] = at(out, k * k);
      expect(x).toBeCloseTo(k, 4);
      expect(y).toBeCloseTo(0, 4);
    }
  });
});

describe('blocks', () => {
  it('chooses a side that holds the numbers and lines the primes up', () => {
    expect(tidySide(100_000, 3)).toBe(48);
    expect(tidySide(100_000, 4)).toBe(18);
    expect(tidySide(100_000, 5)).toBe(10);
    expect(tidySide(1_000_000, 3)).toBe(100);
  });

  it('reads a number below 100,000 as five digits in the five-cube', () => {
    const out = place(layoutById('five-cube')!, 100_000);
    expect(at(out, 12_345)).toEqual([5, 4, 3, 2, 1]);
    expect(at(out, 99_999)).toEqual([9, 9, 9, 9, 9]);
  });
});

describe('cube spiral', () => {
  const cell = (out: Float32Array, n: number) => at(out, n).slice(0, 3).map(Math.round);

  it('fills each layer of the cube exactly, with 1 in the middle', () => {
    for (const layers of [1, 2, 3, 6]) {
      const count = (2 * layers + 1) ** 3 + 1; // one more, because 0 shares 1's place
      const out = place(layoutById('cube-spiral')!, count);
      expect(cell(out, 1)).toEqual([0, 0, 0]);
      const seen = new Set<string>();
      for (let n = 1; n < count; n++) {
        const c = cell(out, n);
        expect(Math.max(...c.map(Math.abs))).toBeLessThanOrEqual(layers);
        seen.add(c.join());
      }
      expect(seen.size).toBe((2 * layers + 1) ** 3);
    }
  });

  it('puts layer k, with its 24k² + 2 numbers, k cells from the middle', () => {
    const out = place(layoutById('cube-spiral')!, 5000);
    let n = 2;
    for (let k = 1; n + 24 * k * k + 2 <= 5000; k++) {
      for (let i = 0; i < 24 * k * k + 2; i++, n++) {
        expect(Math.max(...cell(out, n).map(Math.abs))).toBe(k);
      }
    }
    expect(n).toBeGreaterThan(4000);
  });

  it('winds as one thread: each number touches the one before, except where a new layer begins', () => {
    const count = 5000;
    const out = place(layoutById('cube-spiral')!, count);
    const starts = new Set<number>();
    for (let k = 1, n = 2; n < count; n += 24 * k * k + 2, k++) starts.add(n);
    for (let n = 3; n < count; n++) {
      if (starts.has(n)) continue;
      const a = cell(out, n - 1);
      const b = cell(out, n);
      // Straight on, or one step sideways and up where a ring round the sides closes.
      expect(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]))).toBe(1);
    }
  });

  it('shows the square spiral on the bottom of every layer', () => {
    const flat = place(layoutById('square-spiral')!, 60);
    const out = place(layoutById('cube-spiral')!, 400);
    // Layer 2 starts after 1 and the 26 numbers of layer 1; its bottom is the spiral's first 25 cells.
    for (let i = 0; i < 25; i++) {
      const [x, height, z] = cell(out, 28 + i);
      expect(height).toBe(-2);
      expect([x, 0 - z]).toEqual(at(flat, i + 1).slice(0, 2).map(Math.round));
    }
  });
});

describe('hypercube spiral', () => {
  const cell = (out: Float32Array, n: number) => at(out, n).slice(0, 4).map(Math.round);

  it('fills each layer of the hypercube exactly, with 1 in the middle', () => {
    for (const layers of [1, 2, 3]) {
      const count = (2 * layers + 1) ** 4 + 1; // one more, because 0 shares 1's place
      const out = place(layoutById('hypercube-spiral')!, count);
      expect(cell(out, 1)).toEqual([0, 0, 0, 0]);
      const seen = new Set<string>();
      for (let n = 1; n < count; n++) {
        const c = cell(out, n);
        expect(Math.max(...c.map(Math.abs))).toBeLessThanOrEqual(layers);
        seen.add(c.join());
      }
      expect(seen.size).toBe((2 * layers + 1) ** 4);
    }
  });

  it('puts layer k, with its 64k³ + 16k numbers, k cells from the middle', () => {
    const out = place(layoutById('hypercube-spiral')!, 30_000);
    let n = 2;
    for (let k = 1; n + 64 * k ** 3 + 16 * k <= 30_000; k++) {
      for (let i = 0; i < 64 * k ** 3 + 16 * k; i++, n++) {
        expect(Math.max(...cell(out, n).map(Math.abs))).toBe(k);
      }
    }
    expect(n).toBeGreaterThan(25_000);
  });

  it('starts every layer with a whole cube spiral, at the far end of the fourth direction', () => {
    const cube = place(layoutById('cube-spiral')!, 200);
    const out = place(layoutById('hypercube-spiral')!, 1000);
    // Layer 2 starts after 1 and the 80 numbers of layer 1; its far end is the cube spiral's first 125 cells.
    for (let i = 0; i < 125; i++) {
      const c = cell(out, 82 + i);
      expect(c[3]).toBe(-2);
      expect(c.slice(0, 3)).toEqual(at(cube, i + 1).slice(0, 3).map(Math.round));
    }
  });
});

describe('ring', () => {
  it('keeps every number the same distance from the middle', () => {
    const out = place(layoutById('torus')!, 5000);
    const first = Math.hypot(...at(out, 0));
    for (let n = 0; n < 5000; n += 37) expect(Math.hypot(...at(out, n))).toBeCloseTo(first, 3);
  });
});

describe('sieve box', () => {
  it('has 105, 210 and 2,310 cells', () => {
    expect([boxCells(3), boxCells(4), boxCells(5)]).toEqual([105, 210, 2310]);
  });

  it('holds every prime above 7 in the 48 cells that touch no zero wall', () => {
    const count = 100_000;
    const flags = sieve(count);
    const out = place(layoutById('box-4')!, count);
    const lit = new Set<string>();
    for (let n = 8; n < count; n++) {
      if (!flags[n]) continue;
      const [x, y, z, w] = at(out, n);
      const cell = [Math.round(x), Math.round(y), Math.round(z), Math.round(w / 3)];
      expect(cell).toEqual([n % 7, n % 5, n % 3, n % 2]);
      expect(cell.every((c) => c !== 0)).toBe(true);
      lit.add(cell.join());
    }
    expect(lit.size).toBe(48);
  });
});

describe('prime walk', () => {
  const flat = layoutById('walk')!;
  const plain = { fine: 0, stretch: 1 };
  const step = (out: Float32Array, from: number, to: number) =>
    at(out, to).map((c, k) => c - at(out, from)[k]);
  const bearing = (degrees: number) => [
    Math.sin((degrees * Math.PI) / 180),
    Math.cos((degrees * Math.PI) / 180),
  ];
  const near = (got: number[], want: number[], digits = 4) =>
    want.forEach((w, k) => expect(got[k]).toBeCloseTo(w, digits));

  it('steps from prime to prime, turning by the angle for every gap of 2', () => {
    const out = place(flat, 100, { ...plain, turn: 30 });
    expect(at(out, 0)).toEqual(at(out, 1));
    // The film's walk: 2 to 3 is a gap of 1, a turn of 15°; 3 to 5 a gap of 2, a turn of 30°.
    near(step(out, 1, 2), bearing(30));
    near(step(out, 2, 3), bearing(45));
    near(step(out, 3, 5), bearing(75));
    near(step(out, 5, 7), bearing(105));
    near(step(out, 7, 11), bearing(165));
  });

  it('spreads the numbers between two primes along the step that joins them', () => {
    const out = place(flat, 100, { ...plain, turn: 30 });
    near(step(out, 3, 4), step(out, 4, 5));
    for (let n = 24; n < 29; n++) near(step(out, n, n + 1), step(out, 23, 29).map((c) => c / 6));
    // The last numbers are on their way to the first prime past them: 101.
    near(step(out, 97, 99), bearing(30 * 50.5).map((c) => c / 2));
  });

  it('takes steps of length 1 in every dimension', () => {
    const primes = listPrimes(sieve(3000));
    for (const id of ['walk', 'walk-4']) {
      const out = place(layoutById(id)!, 3000);
      for (let k = 1; k < primes.length; k++) {
        expect(Math.hypot(...step(out, primes[k - 1], primes[k]))).toBeCloseTo(1, 3);
      }
    }
  });

  it('opens a road at every multiple of 24° and nowhere else among whole degrees', () => {
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    for (let turn = 0; turn <= 180; turn++) {
      // Add up the headings of every remainder a prime can have. What is left is the way made per step.
      const m = 720 / gcd(turn, 720);
      let east = 0;
      let north = 0;
      for (let r = 1; r <= m; r++) {
        if (gcd(r, m) !== 1) continue;
        east += Math.sin((turn * r * Math.PI) / 360);
        north += Math.cos((turn * r * Math.PI) / 360);
      }
      const way = Math.hypot(east, north);
      expect(kindOf(turn, 0)).toBe(way > 1e-6 ? 'road' : 'tangle');
      expect(way > 1e-6).toBe(turn % 24 === 0);
      // A road runs straight up or down the picture, never across it.
      expect(Math.abs(east)).toBeLessThan(1e-6);
    }
    expect(kindOf(120, -20)).toBe('ring');
    expect(kindOf(90, -20)).toBe('tangle');
  });

  it('runs straight at 120° and never comes back across the line it set out on', () => {
    const count = 100_000;
    const out = place(flat, count, { ...plain, turn: 120 });
    const primes = listPrimes(sieve(count));
    const start = at(out, 3);
    let leads = 0;
    for (let k = 2; k < primes.length; k++) {
      const [east, north] = step(out, primes[k - 1], primes[k]);
      // Two headings only: up and to the right for 6k + 1, up and to the left for 6k − 1.
      expect(north).toBeCloseTo(0.5, 2);
      expect(Math.sign(east)).toBe(primes[k] % 6 === 1 ? 1 : -1);
      leads += primes[k] % 6 === 1 ? -1 : 1;
      expect(leads).toBeGreaterThanOrEqual(0);
      expect(at(out, primes[k])[0]).toBeLessThanOrEqual(start[0] + 0.01);
    }
    expect(at(out, primes[primes.length - 1])[1] - start[1]).toBeCloseTo((primes.length - 2) / 2, 0);
  });

  it('curls into a ring a touch off 120°', () => {
    const count = 100_000;
    const road = place(flat, count, { ...plain, turn: 120 });
    const ring = place(flat, count, { ...plain, turn: 120, fine: -20 });
    expect(fit(ring, count).scale).toBeGreaterThan(5 * fit(road, count).scale);
    expect(fineDegrees(-20)).toBeCloseTo(-0.04, 10);
    expect(fineDegrees(3)).toBeCloseTo(0.0009, 10);
    expect(fineDegrees(100)).toBe(1);
    expect(fineDegrees(0)).toBe(0);
  });

  it('keeps to a square grid at 90°', () => {
    const out = place(flat, 5000, { ...plain, turn: 90 });
    for (const p of listPrimes(sieve(5000))) {
      for (const c of step(out, 2, p).slice(0, 2)) {
        expect(c / Math.SQRT1_2).toBeCloseTo(Math.round(c / Math.SQRT1_2), 3);
      }
    }
  });

  it('stretches sideways only', () => {
    const out = place(flat, 2000, { ...plain, turn: 120 });
    const wide = place(flat, 2000, { ...plain, turn: 120, stretch: 50 });
    for (let n = 0; n < 2000; n += 37) {
      expect(at(wide, n)[0]).toBeCloseTo(at(out, n)[0] * 50, 2);
      expect(at(wide, n)[1]).toBeCloseTo(at(out, n)[1], 3);
    }
  });

  it('in 3D is the flat walk seen from above, climbing evenly', () => {
    const count = 5000;
    const out = place(flat, count, { ...plain, turn: 90 });
    const tall = place(layoutById('walk-3')!, count, { turn: 90, fine: 0, climb: 20 });
    const primes = listPrimes(sieve(count));
    for (const p of primes) {
      expect(at(tall, p)[0]).toBeCloseTo(at(out, p)[0], 3);
      expect(at(tall, p)[2]).toBeCloseTo(0 - at(out, p)[1], 3);
    }
    const rise = at(tall, 3)[1] - at(tall, 2)[1];
    expect(rise).toBeGreaterThan(0);
    for (let k = 1; k < primes.length; k++) {
      expect(at(tall, primes[k])[1] - at(tall, primes[k - 1])[1]).toBeCloseTo(rise, 3);
    }
    // Twice as tall as it is wide on the ground, whatever the size of the walk.
    let width = 0;
    for (const axis of [0, 2]) {
      const along = Array.from({ length: count }, (_, n) => at(tall, n)[axis]);
      width = Math.max(width, Math.max(...along) - Math.min(...along));
    }
    expect(at(tall, count - 1)[1] / width).toBeCloseTo(2, 2);
  });

  it('in 4D is two flat walks at once, one in each plane', () => {
    const count = 3000;
    const first = place(flat, count, { ...plain, turn: 120, fine: -20 });
    const second = place(flat, count, { ...plain, turn: 90 });
    const both = place(layoutById('walk-4')!, count, { turn: 120, fine: -20, turn2: 90, fine2: 0 });
    for (let n = 0; n < count; n += 7) {
      const [x, y, z, w] = at(both, n).map((c) => c * Math.SQRT2);
      near([x, y], at(first, n).slice(0, 2), 3);
      near([z, w], at(second, n).slice(0, 2), 3);
    }
  });

  it('says what each turn makes of it', () => {
    const says = (id: string, p: Params) => layoutById(id)!.caption(p);
    expect(says('walk', { turn: 120, fine: 0, stretch: 1 })).toContain('zigzag road');
    expect(says('walk', { turn: 120, fine: -20, stretch: 1 })).toContain('119.96°');
    expect(says('walk', { turn: 120, fine: -3, stretch: 1 })).toContain('119.9991°');
    expect(says('walk', { turn: 72, fine: 0, stretch: 1 })).toContain('dividing by 10. The 4 headings');
    expect(says('walk', { turn: 30, fine: 0, stretch: 1 })).toContain('tangle');
    expect(says('walk-3', { turn: 120, fine: -20, climb: 15 })).toContain('spring');
    expect(says('walk-4', { turn: 120, fine: -20, turn2: 120, fine2: -45 })).toContain('doughnut');
    expect(says('walk-4', { turn: 45, fine: 0, turn2: 135, fine2: 0 })).toContain('hypercube');
    expect(says('walk-4', { turn: 90, fine: 0, turn2: 90, fine2: 0 })).toContain('tilted');
  });
});

describe('changing dimension', () => {
  const go = (id: string, dim: 2 | 3 | 4 | 5) => relativeIn(layoutById(id)!, dim).id;

  it('follows each arrangement to its closest relative', () => {
    expect(go('rows', 3)).toBe('cube');
    expect(go('rows', 4)).toBe('hypercube');
    expect(go('round-spiral', 3)).toBe('cone');
    expect(go('cone', 4)).toBe('torus');
    expect(go('torus', 3)).toBe('tube');
    expect(go('tube', 2)).toBe('rows');
    expect(go('box-3', 4)).toBe('box-4');
    expect(go('box-4', 5)).toBe('box-5');
    expect(go('cone', 2)).toBe('round-spiral');
    expect(go('square-spiral', 3)).toBe('cube-spiral');
    expect(go('cube-spiral', 2)).toBe('square-spiral');
    expect(go('cube-spiral', 4)).toBe('hypercube-spiral');
    expect(go('square-spiral', 4)).toBe('hypercube-spiral');
    expect(go('hypercube-spiral', 3)).toBe('cube-spiral');
    expect(go('hypercube-spiral', 2)).toBe('square-spiral');
    expect(go('hypercube-spiral', 5)).toBe('five-cube');
    expect(go('walk', 3)).toBe('walk-3');
    expect(go('walk', 4)).toBe('walk-4');
    expect(go('walk-4', 2)).toBe('walk');
    expect(go('walk-3', 5)).toBe('five-cube');
  });

  it('always lands somewhere', () => {
    for (const layout of layouts) {
      for (const dim of [2, 3, 4, 5] as const) expect(relativeIn(layout, dim).dim).toBe(dim);
    }
  });
});
