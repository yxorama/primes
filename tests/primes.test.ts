import { describe, expect, it } from 'vitest';
import { factorize, listPrimes, primeRank, sieve } from '../src/primes';
import { describeNumber } from '../src/ui/describe';

describe('primes', () => {
  const flags = sieve(1_000_000);
  const primes = listPrimes(flags);

  it('finds the 78,498 primes below a million', () => {
    expect(primes.length).toBe(78_498);
    expect(Array.from(primes.slice(0, 10))).toEqual([2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
    expect(primes[primes.length - 1]).toBe(999_983);
  });

  it('marks 0 and 1 as not prime', () => {
    expect(flags[0]).toBe(0);
    expect(flags[1]).toBe(0);
    expect(sieve(0).length).toBe(0);
    expect(Array.from(sieve(3))).toEqual([0, 0, 1]);
  });

  it('knows where a prime stands in the list', () => {
    expect(primeRank(primes, 2)).toBe(1);
    expect(primeRank(primes, 7919)).toBe(1000);
    expect(primeRank(primes, 7920)).toBe(0);
  });

  it('splits a number into prime factors', () => {
    expect(factorize(7920)).toEqual([
      [2, 4],
      [3, 2],
      [5, 1],
      [11, 1],
    ]);
    expect(factorize(527)).toEqual([
      [17, 1],
      [31, 1],
    ]);
    expect(factorize(999_983)).toEqual([[999_983, 1]]);
    expect(factorize(1)).toEqual([]);
  });

  it('words the hover readout', () => {
    expect(describeNumber(7, primes)).toEqual({ head: '7', body: 'The 4th prime.' });
    expect(describeNumber(7919, primes).body).toBe('The 1,000th prime.');
    expect(describeNumber(31, primes).body).toBe('The 11th prime.');
    expect(describeNumber(7920, primes).body).toBe('= 2⁴ × 3² × 5 × 11');
    expect(describeNumber(1, primes).body).toMatch(/Not a prime/);
  });
});
