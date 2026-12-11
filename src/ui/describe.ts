import { factorize, primeRank } from '../primes';
import { formulaOf, type Row } from '../rows';

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const NUMBER = new Intl.NumberFormat('en-US');

export function formatNumber(n: number): string {
  return NUMBER.format(n);
}

function power(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUPERSCRIPT[Number(d)])
    .join('');
}

function ordinal(n: number): string {
  const tail = n % 100;
  const suffix =
    tail >= 11 && tail <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return formatNumber(n) + suffix;
}

/** What the hover readout says about a number. */
export function describeNumber(n: number, primes: Uint32Array): { head: string; body: string } {
  const head = formatNumber(n);
  if (n === 0) return { head, body: 'Not a prime.' };
  if (n === 1) return { head, body: 'Not a prime: it has no prime factors.' };
  const rank = primeRank(primes, n);
  if (rank > 0) return { head, body: `The ${ordinal(rank)} prime.` };
  const factors = factorize(n)
    .map(([p, k]) => formatNumber(p) + (k > 1 ? power(k) : ''))
    .join(' × ');
  return { head, body: `= ${factors}` };
}

/** A formula in n, written the way it would be on paper: n² + n + 41. */
export function formatFormula(coefficients: number[], over: number): string {
  let text = '';
  for (let p = coefficients.length - 1; p >= 0; p--) {
    const c = coefficients[p];
    if (c === 0) continue;
    const size = Math.abs(c);
    const letter = p === 0 ? '' : p === 1 ? 'n' : `n${power(p)}`;
    const term = (size === 1 && p > 0 ? '' : formatNumber(size)) + letter;
    text += text === '' ? (c < 0 ? '−' : '') + term : (c < 0 ? ' − ' : ' + ') + term;
  }
  if (text === '') text = '0';
  return over === 1 ? text : `(${text}) / ${over}`;
}

/** n² + n + 41, which Euler found gives a prime for every n from 0 to 39. */
function isEulers(c: number[], over: number): boolean {
  if (over !== 1 || c.length !== 3) return false;
  const a = Math.sqrt(c[2]);
  if (!Number.isInteger(a)) return false;
  const b = (c[1] - a) / (2 * a);
  return Number.isInteger(b) && b * b + b + 41 === c[0];
}

/** What the hover readout says about a row of dots. `degree` is the highest power its formula can have. */
export function describeRow(row: Row, degree: number): { head: string; body: string } {
  const formula = formulaOf(row.numbers, degree);
  let head = `${formatNumber(row.numbers[0])} to ${formatNumber(row.numbers[row.numbers.length - 1])}`;
  if (formula) {
    head = formatFormula(formula.coefficients, formula.over);
    // A row that takes every other n says which ones.
    if (Math.abs(formula.step) === 2) head += Math.abs(formula.first) % 2 === 1 ? ', n odd' : ', n even';
  }
  const times = row.primes / row.chance;
  let body = `${formatNumber(row.primes)} primes in ${formatNumber(row.numbers.length)} numbers, ${times < 10 ? times.toFixed(1) : Math.round(times)} times what chance gives.`;
  if (formula && isEulers(formula.coefficients, formula.over)) {
    body += head.startsWith('n² + n + 41') ? ' This is Euler’s formula.' : ' Euler’s n² + n + 41.';
  }
  return { head, body };
}
