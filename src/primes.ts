/** flags[n] is 1 when n is prime, for 0 <= n < limit. */
export function sieve(limit: number): Uint8Array {
  const flags = new Uint8Array(limit);
  if (limit > 2) flags.fill(1, 2);
  for (let i = 2; i * i < limit; i++) {
    if (flags[i]) for (let j = i * i; j < limit; j += i) flags[j] = 0;
  }
  return flags;
}

/** The primes themselves, in order. */
export function listPrimes(flags: Uint8Array): Uint32Array {
  let total = 0;
  for (let n = 0; n < flags.length; n++) total += flags[n];
  const primes = new Uint32Array(total);
  for (let n = 0, k = 0; n < flags.length; n++) if (flags[n]) primes[k++] = n;
  return primes;
}

/** Position of p among the primes, counting from 1. Returns 0 when p is not in the list. */
export function primeRank(primes: Uint32Array, p: number): number {
  let lo = 0;
  let hi = primes.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (primes[mid] === p) return mid + 1;
    if (primes[mid] < p) lo = mid + 1;
    else hi = mid - 1;
  }
  return 0;
}

/** Prime factors of n with their powers, smallest first. Empty for n < 2. */
export function factorize(n: number): Array<[prime: number, power: number]> {
  const out: Array<[number, number]> = [];
  if (n < 2) return out;
  let rest = n;
  for (let p = 2; p * p <= rest; p += p === 2 ? 1 : 2) {
    if (rest % p !== 0) continue;
    let power = 0;
    while (rest % p === 0) {
      rest /= p;
      power++;
    }
    out.push([p, power]);
  }
  if (rest > 1) out.push([rest, 1]);
  return out;
}
