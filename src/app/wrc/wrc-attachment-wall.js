/**
 * The wall of a round attachment where it meets the shell, with its own corrosion allowance taken off. Every calculation
 * that uses the attachment's wall reads it here: the check of its own wall, the stress at the weld fillet, the sphere's
 * nozzle charts and the fatigue screen.
 *
 * A blank allowance takes nothing off, so a case saved before the allowance existed keeps its results. It is not silent:
 * the check of the own wall says so while the shell has an allowance (wrc-nozzle-wall.js). It is never filled in from the
 * shell's: whether the attachment corrodes too, and how much, is the user's to say.
 * Corrosion comes off the inside; the outside diameter stays. Lengths in mm. Pure.
 */
const blank = (v) => String(v ?? '').trim() === '';

/** { nominal (as typed), corrosion (0 when blank), given (an allowance was entered, 0 included), t }. NaN for what is no number. */
export function attachmentWall(input) {
  const nominal = blank(input?.attachmentThickness) ? NaN : Number(input.attachmentThickness);
  const given = !blank(input?.attachmentCorrosion);
  const corrosion = given ? Number(input.attachmentCorrosion) : 0;
  return { nominal, corrosion, given, t: corrosion >= 0 ? nominal - corrosion : NaN };
}

/** What is wrong with the allowance, or ''. A blank wall is not this function's business: each check asks for it itself. */
export function attachmentCorrosionProblem(input, noun = 'attachment') {
  const { nominal, corrosion, given } = attachmentWall(input);
  if (!given) return '';
  if (!(corrosion >= 0)) return `The corrosion allowance of the ${noun} must be zero or positive.`;
  return nominal > 0 && !(corrosion < nominal) ? `The corrosion allowance of the ${noun} must be less than its wall thickness.` : '';
}
