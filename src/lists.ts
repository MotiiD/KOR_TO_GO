export function move<T>(list: T[], index: number, offset: -1 | 1): T[] {
  const target = index + offset;
  const item = list[index];
  const other = list[target];
  if (item === undefined || other === undefined) return list;
  const copy = [...list];
  copy[index] = other;
  copy[target] = item;
  return copy;
}

export function replaceAt<T>(list: T[], index: number, item: T): T[] {
  return list.map((existing, i) => (i === index ? item : existing));
}

export function removeAt<T>(list: T[], index: number): T[] {
  return list.filter((_, i) => i !== index);
}
