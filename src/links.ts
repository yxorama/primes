/**
 * Which numbers to join with a line. Every function returns pairs of numbers,
 * flattened: [a0, b0, a1, b1, …]. At most `limit` pairs.
 */

/** Every number joined to the one after it: the number line, wound the way the arrangement winds it. */
export function sequence(count: number, limit: number): Uint32Array {
  const segments = Math.max(0, Math.min(count - 1, limit));
  const pairs = new Uint32Array(segments * 2);
  for (let n = 0; n < segments; n++) {
    pairs[n * 2] = n;
    pairs[n * 2 + 1] = n + 1;
  }
  return pairs;
}

/**
 * The length of all the lines laid end to end. `positions` holds five
 * coordinates per number. Used to dim the lines when there is a lot of line
 * to draw, so a tangle shows as a haze instead of a solid white patch.
 */
export function ink(positions: Float32Array, pairs: Uint32Array): number {
  let total = 0;
  for (let k = 0; k < pairs.length; k += 2) {
    const a = pairs[k] * 5;
    const b = pairs[k + 1] * 5;
    let d2 = 0;
    for (let c = 0; c < 5; c++) {
      const d = positions[a + c] - positions[b + c];
      d2 += d * d;
    }
    total += Math.sqrt(d2);
  }
  return total;
}

/** Each prime joined to the next one: one unbroken thread through all of them. */
export function chain(primes: Uint32Array, limit: number): Uint32Array {
  const segments = Math.max(0, Math.min(primes.length - 1, limit));
  const pairs = new Uint32Array(segments * 2);
  for (let k = 0; k < segments; k++) {
    pairs[k * 2] = primes[k];
    pairs[k * 2 + 1] = primes[k + 1];
  }
  return pairs;
}

/**
 * Primes that sit side by side: every two closer than `reach` in the arrangement.
 *
 * `positions` holds five coordinates per number; only the first `dim` are
 * compared. The primes are sorted into a grid of cells `reach` wide, so each
 * one is only measured against the few in its own and the adjoining cells.
 */
export function neighbours(
  positions: Float32Array,
  primes: Uint32Array,
  dim: number,
  reach: number,
  limit: number,
): Uint32Array {
  const total = primes.length;
  if (total < 2 || reach <= 0 || limit <= 0) return new Uint32Array(0);

  const min = new Float64Array(dim).fill(Infinity);
  const max = new Float64Array(dim).fill(-Infinity);
  for (let a = 0; a < total; a++) {
    const o = primes[a] * 5;
    for (let k = 0; k < dim; k++) {
      const c = positions[o + k];
      if (c < min[k]) min[k] = c;
      if (c > max[k]) max[k] = c;
    }
  }

  // One number names each cell. A ring of empty cells round the outside means
  // a step to an adjoining cell can never wrap round to the far side.
  // Wider cells are still correct, only slower, so widen until the names fit.
  let cell = reach;
  const stride = new Float64Array(dim);
  for (;;) {
    let span = 1;
    for (let k = 0; k < dim; k++) {
      stride[k] = span;
      span *= Math.floor((max[k] - min[k]) / cell) + 3;
    }
    if (span < Number.MAX_SAFE_INTEGER) break;
    cell *= 2;
  }

  const first = new Map<number, number>();
  const next = new Int32Array(total);
  const names = new Float64Array(total);
  for (let a = 0; a < total; a++) {
    const o = primes[a] * 5;
    let name = 0;
    for (let k = 0; k < dim; k++) {
      name += (Math.floor((positions[o + k] - min[k]) / cell) + 1) * stride[k];
    }
    names[a] = name;
    next[a] = first.get(name) ?? -1;
    first.set(name, a);
  }

  // The 3^dim steps from a cell to itself and every cell touching it.
  let steps: number[] = [0];
  for (let k = 0; k < dim; k++) {
    steps = steps.flatMap((s) => [s - stride[k], s, s + stride[k]]);
  }

  const reach2 = reach * reach;
  const cap = limit * 2;
  let pairs = new Uint32Array(Math.min(cap, Math.max(64, total * 4)));
  let used = 0;
  for (let a = 0; a < total; a++) {
    const oa = primes[a] * 5;
    for (const step of steps) {
      for (let b = first.get(names[a] + step) ?? -1; b >= 0; b = next[b]) {
        if (b <= a) continue;
        const ob = primes[b] * 5;
        let d2 = 0;
        for (let k = 0; k < dim; k++) {
          const d = positions[oa + k] - positions[ob + k];
          d2 += d * d;
        }
        if (d2 > reach2) continue;
        if (used === pairs.length) {
          if (used >= cap) return pairs;
          const grown = new Uint32Array(Math.min(cap, pairs.length * 2));
          grown.set(pairs);
          pairs = grown;
        }
        pairs[used++] = primes[a];
        pairs[used++] = primes[b];
      }
    }
  }
  return pairs.subarray(0, used);
}
