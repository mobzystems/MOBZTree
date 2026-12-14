export function assertNever(x: never) {
  throw new Error('Value is not never: ' + x);
}