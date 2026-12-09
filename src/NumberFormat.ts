const formatter = new Intl.NumberFormat();

export function f(n: number) {
  return formatter.format(n);
}

export function fs(n: number) {
  return n >= 0 ? '+' + formatter.format(n) : formatter.format(n);
}

export function fsize(size: number) {
  function fmt(n: number) {
    // "SI" constants
    const K = 1024;
    const M = K * K;
    const G = M * K;

    // Number of digits before the decimal separator
    // const F = 100; // 99.000 = 5 digit
    // const F = 10; // 9.000 = 4 digits
    const F = 1; // 999 = 3 digits

    // Number of digits after the decimal separator
    const D = 10; // 1 fractional digit
    // const D = 1;  // No fractional digits
    
    if (n < F * K) // < 100 kB
      return [f(n), 'b'];
    else if (n < F * M) // < 100 MB
      return [f(Math.round(D * n / K) / D), 'kB'];
    else if (n < F * G) // < 100 GB
      return [f(Math.round(D * n / M) / D), 'MB'];
    else // >= 100 GB
      return [f(Math.round(D * n / G) / D), 'GB'];
  }

  const [fn, unit] = fmt(size);
  return fn + ' ' + unit;
}

export function fsizediff(size1: number, size2: number) {
  if (size2 < size1)
    return '+' + fsize(size1 - size2);
  else
    return '-' + fsize(size2 - size1);
}