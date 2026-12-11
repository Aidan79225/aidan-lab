export function wholePercent(part, whole) {
  return Math.floor(Math.max(0, Math.min(1, part / whole)) * 100);
}
