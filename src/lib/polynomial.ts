/** Solves polynomial equations in one variable, such as "x^2 - 5x + 6 = 0". */

/** Coefficients, lowest power first. */
type Poly = readonly number[];

export interface Solution {
  /** "value" is a plain sum; "all" means every number works; "none" means no number does. */
  kind: 'roots' | 'value' | 'all' | 'none';
  roots: string[];
}

const MAX_DEGREE = 12;
const EPSILON = 1e-10;

const add = (a: Poly, b: Poly, sign = 1): Poly =>
  Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0) + sign * (b[i] ?? 0));

function multiply(a: Poly, b: Poly): Poly {
  if (a.length + b.length - 2 > MAX_DEGREE) throw new SyntaxError(`The highest power this can solve is ${MAX_DEGREE}.`);
  return Array.from({ length: a.length + b.length - 1 }, (_, i) =>
    a.reduce((sum, value, j) => sum + value * (b[i - j] ?? 0), 0));
}

function simplify(poly: Poly): Poly {
  const largest = Math.max(...poly.map(Math.abs));
  const last = poly.findLastIndex((value) => Math.abs(value) > largest * 1e-14);
  return last < 0 ? [0] : poly.slice(0, last + 1);
}

class Parser {
  private position = 0;
  private variable: string | null = null;
  private readonly tokens: readonly string[];

  constructor(input: string) {
    const text = input.replace(/²/g, '^2').replace(/³/g, '^3').replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/\*\*/g, '^');
    this.tokens = text.match(/\d+\.?\d*|\.\d+|\S/g) ?? [];
  }

  parse(): { sides: Poly[]; variable: string | null } {
    const sides = [this.sum()];
    if (this.take('=')) sides.push(this.sum());
    const extra = this.tokens[this.position];
    if (extra) throw new SyntaxError(`"${extra}" was not expected there.`);
    return { sides, variable: this.variable };
  }

  private peek = (): string => this.tokens[this.position] ?? '';

  private take(token: string): boolean {
    if (this.peek() !== token) return false;
    this.position += 1;
    return true;
  }

  private sum(): Poly {
    let total = this.product();
    for (;;) {
      if (this.take('+')) total = add(total, this.product());
      else if (this.take('-')) total = add(total, this.product(), -1);
      else return total;
    }
  }

  private product(): Poly {
    let total = this.signed();
    for (;;) {
      if (this.take('*')) total = multiply(total, this.signed());
      else if (this.take('/')) total = this.divide(total, this.signed());
      else if (/^[\d.a-z(]/i.test(this.peek())) total = multiply(total, this.power()); // 2x, 3(x+1)
      else return total;
    }
  }

  private divide(top: Poly, bottom: Poly): Poly {
    const divisor = simplify(bottom);
    if (divisor.length > 1) throw new SyntaxError('Dividing by the unknown is not supported yet.');
    if (divisor[0] === 0) throw new SyntaxError('This divides by zero.');
    return top.map((value) => value / divisor[0]!);
  }

  private signed(): Poly {
    if (this.take('-')) return this.signed().map((value) => -value);
    if (this.take('+')) return this.signed();
    return this.power();
  }

  private power(): Poly {
    const base = this.atom();
    if (!this.take('^')) return base;
    const exponent = simplify(this.signed());
    const power = exponent[0]!;
    if (exponent.length > 1) throw new SyntaxError('The unknown cannot be in a power.');
    if (base.length === 1) return [this.finite(base[0]! ** power)];
    if (!Number.isInteger(power) || power < 0) throw new SyntaxError('Powers of the unknown must be whole numbers.');
    if (power > MAX_DEGREE) throw new SyntaxError(`The highest power this can solve is ${MAX_DEGREE}.`);
    return Array.from({ length: power }, () => base).reduce<Poly>(multiply, [1]);
  }

  private finite(value: number): number {
    if (!Number.isFinite(value)) throw new SyntaxError('That number is too large, or not a real number.');
    return value;
  }

  private atom(): Poly {
    const token = this.peek();
    if (this.take('(')) {
      const inner = this.sum();
      if (!this.take(')')) throw new SyntaxError('A closing bracket is missing.');
      return inner;
    }
    if (/^[\d.]+$/.test(token) && Number.isFinite(Number(token))) {
      this.position += 1;
      return [Number(token)];
    }
    if (/^[a-z]$/i.test(token)) {
      if (this.variable && this.variable !== token) throw new SyntaxError('Use only one unknown letter.');
      this.variable = token;
      this.position += 1;
      return [0, 1];
    }
    throw new SyntaxError(token ? `"${token}" was not expected there.` : 'The equation is not finished.');
  }
}

interface Complex {
  re: number;
  im: number;
}

const times = (a: Complex, b: Complex): Complex => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const minus = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
function over(a: Complex, b: Complex): Complex {
  const size = b.re ** 2 + b.im ** 2 || Number.MIN_VALUE;
  return { re: (a.re * b.re + a.im * b.im) / size, im: (a.im * b.re - a.re * b.im) / size };
}

function evaluate(poly: Poly, x: Complex): Complex {
  return poly.reduceRight<Complex>((sum, value) => {
    const next = times(sum, x);
    return { re: next.re + value, im: next.im };
  }, { re: 0, im: 0 });
}

function quadraticRoots([c = 0, b = 0, a = 1]: Poly): Complex[] {
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) {
    const im = Math.abs(Math.sqrt(-discriminant) / (2 * a));
    return [{ re: -b / (2 * a), im: -im }, { re: -b / (2 * a), im }];
  }
  // This form avoids subtracting two nearly equal numbers.
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(discriminant)) / 2;
  return [{ re: q / a, im: 0 }, { re: q === 0 ? 0 : c / q, im: 0 }];
}

/** Durand-Kerner: improves guesses for all the roots together. */
function numericRoots(poly: Poly): Complex[] {
  const monic = poly.map((value) => value / poly.at(-1)!);
  const radius = 1 + Math.max(...monic.slice(0, -1).map(Math.abs));
  let guesses = Array.from({ length: poly.length - 1 }, (_, i): Complex => {
    const angle = (2 * Math.PI * i) / (poly.length - 1) + 0.4;
    return { re: radius * Math.cos(angle), im: radius * Math.sin(angle) };
  });
  for (let round = 0; round < 1000; round += 1) {
    const steps = guesses.map((guess, i) =>
      over(evaluate(monic, guess), guesses.reduce((product, other, j) => (i === j ? product : times(product, minus(guess, other))), { re: 1, im: 0 })));
    guesses = guesses.map((guess, i) => minus(guess, steps[i]!));
    if (steps.every(({ re, im }) => Math.hypot(re, im) < 1e-15 * radius)) break;
  }
  return guesses.map((root) => tidy(monic, root));
}

/** Repeated roots converge only roughly, so prefer a nearby round value when it fits the equation better. */
function tidy(poly: Poly, root: Complex): Complex {
  const round = (value: number): number => Math.round(value * 1000) / 1000;
  const error = ({ re, im }: Complex): number => {
    const value = evaluate(poly, { re, im });
    return Math.hypot(value.re, value.im);
  };
  const near = { re: round(root.re), im: round(root.im) };
  const isClose = Math.hypot(near.re - root.re, near.im - root.im) < 1e-3;
  if (isClose && error(near) <= Math.max(error(root), EPSILON)) return near;
  return Math.abs(root.im) < 1e-7 * (1 + Math.abs(root.re)) ? { re: root.re, im: 0 } : root;
}

const formatNumber = (value: number): string => String(Number(value.toPrecision(10)) + 0);

function formatRoot({ re, im }: Complex): string {
  if (Math.abs(im) < EPSILON) return formatNumber(Math.abs(re) < EPSILON * EPSILON ? 0 : re);
  const size = formatNumber(Math.abs(im));
  const imaginary = size === '1' ? 'i' : `${size}i`;
  if (Math.abs(re) < EPSILON) return `${im < 0 ? '-' : ''}${imaginary}`;
  return `${formatNumber(re)} ${im < 0 ? '-' : '+'} ${imaginary}`;
}

function findRoots(poly: Poly): string[] {
  const zeros = poly.findIndex((value) => value !== 0);
  const rest = poly.slice(zeros);
  const nonZero = rest.length === 1 ? []
    : rest.length === 2 ? [{ re: -rest[0]! / rest[1]!, im: 0 }]
      : rest.length === 3 ? quadraticRoots(rest) : numericRoots(rest);
  const all = [...(zeros > 0 ? [{ re: 0, im: 0 }] : []), ...nonZero];
  const isReal = ({ im }: Complex): boolean => Math.abs(im) < EPSILON;
  const ordered = all.toSorted((a, b) =>
    Number(isReal(b)) - Number(isReal(a)) || (Math.abs(a.re - b.re) > 1e-9 ? a.re - b.re : a.im - b.im));
  return [...new Set(ordered.map(formatRoot))];
}

export function solve(input: string): Solution {
  const { sides, variable } = new Parser(input).parse();
  const [left = [0], right] = sides;
  const poly = simplify(add(left, right ?? [0], -1));
  if (!right && !variable) return { kind: 'value', roots: [formatNumber(left[0]!)] };
  if (poly.length > 1) return { kind: 'roots', roots: findRoots(poly) };
  return { kind: Math.abs(poly[0]!) < EPSILON ? 'all' : 'none', roots: [] };
}
