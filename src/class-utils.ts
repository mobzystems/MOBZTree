export function appendClass(className: string, append?: string) {
  const appendTrimmed = (append ?? '').trim();

  if (appendTrimmed === '')
    return className;
  else
    return className + ' ' + appendTrimmed;
}