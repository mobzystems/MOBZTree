import { sep as pathSep } from '@tauri-apps/api/path';
// Export sep as a const, not a function
export { sep };

const sep = pathSep();

export function join(...parts: string[])
{
  // Join two paths, making sure exactly one separator appears between them
  // One or more parts may be empty
  function join2(p1: string, p2: string) {
    // First, strip separator(s) off the start of p2
    let n2 = 0;
    const l2 = p2.length;
    while (p2[n2] === sep)
      n2++;
    if (n2 > 0)
      p2 = p2.substring(0, l2 - n2);

    // If there's nothing left to add, return p1 (which may be '')
    if (p2.length === 0)
      return p1;

    // If we're appending to an empty part, don't add a separator
    if (p1.length === 0)
      return p2;

    // Strip separator(s) off the end of p1
    let n1 = 0;
    const l1 = p1.length;
    while (n1 < l1 && p1[l1 - n1 - 1] === sep)
      n1++;
    if (n1 > 0)
      p1 = p1.substring(0, l1 - n1);

    // Join p1 and p2
    return p1 + sep + p2;
  }

  if (parts.length === 0)
    return '';

  // Join all parts together
  let path = parts[0];
  for (let i = 1; i < parts.length; i++) {
    path = join2(path, parts[i]);
  }

  return path;
}
/*
  Split a path on the separator
*/
export function splitPath(p1: string) {
  return p1.split(sep);
}

/*
  Take enough path parts from the end of two parts until they are different
  E.g. /test1/aaa/test and /test999/bbb/test will yield 'aaa/test' and 'bbb/test'
*/
export function diffPath(path1: string, path2: string) {
  const p1 = splitPath(path1).reverse();
  const p2 = splitPath(path2).reverse();

  // Count the number of common parts at the end
  let n;

  for (n = 0; n < Math.min(p1.length, p2.length); n++) {
    if (p1[n].localeCompare(p2[n]) !== 0)
      break;
  }

  // Return the first different part onwards
  return [p1.slice(0, n + 1).reverse().join(sep), p2.slice(0, n + 1).reverse().join(sep)];
}