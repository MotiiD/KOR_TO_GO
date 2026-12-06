// Numbers like 40, 2.5 and 1,000 (read as 1000). Words such as "five" are not caught.
export function numbersIn(text: string): Set<string> {
  const found = text.match(/\d+(?:[.,]\d+)*/g) ?? [];
  return new Set(found.map((n) => n.replace(/,(?=\d{3}(?!\d))/g, "")));
}
