/**
 * One part of a list, so CI can run the node checks as parallel jobs: part "i/n" takes every n-th name from the i-th.
 * Neighbours in the list go to different parts, which spreads a check and its falsifiers (often both slow) between them.
 * Every name is in exactly one of the parts 1/n … n/n. No part given: the whole list.
 */
export function shardOf(names, part) {
  if (part === undefined) return [...names];
  const match = /^([1-9]\d*)\/([1-9]\d*)$/u.exec(part);
  const [i, n] = match ? [Number(match[1]), Number(match[2])] : [];
  if (!match || i > n) throw new RangeError(`--shard=${part}: give a part and the number of parts, such as 1/2`);
  return names.filter((_, k) => k % n === i - 1);
}
