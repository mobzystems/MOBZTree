const formatter = new Intl.NumberFormat();

export function f(n: number) {
  return formatter.format(n);
}

export function fs(n: number) {
  return n >= 0 ? "+" + formatter.format(n) : formatter.format(n);
}