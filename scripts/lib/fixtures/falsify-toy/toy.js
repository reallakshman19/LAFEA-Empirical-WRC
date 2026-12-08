// A toy module for the falsifier harness's own check (scripts/wrc-falsify-harness-check.mjs).
export function add(a, b) {
  return a + b;
}
export function twice(a) {
  return a * 2;
}
export const UNCHECKED = 1; // no check reads this
export const ALSO = 1;
