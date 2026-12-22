/**
 * The validation suites' one rule (roadmap R5, docs/TRUNNION-RECORD.md): a check passes when the app's value is within
 * the source's tolerance of the source's value, relative when the check says so. Pure.
 */
export function judge(check, actual) {
  const diff = actual - check.expected;
  const measure = check.relative ? Math.abs(diff) / Math.abs(check.expected) : Math.abs(diff);
  return { ...check, actual, diff, pass: Number.isFinite(actual) && measure <= check.tolerance };
}
