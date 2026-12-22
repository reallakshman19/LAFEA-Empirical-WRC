/**
 * Pipe shoe, the inputs a check cannot run without (roadmap R5.3, docs/SHOE-RECORD.md criterion S8).
 *
 * A required input left blank is named, so the case says "Input required" instead of running on a value nobody
 * entered. Only what the case uses is required: the pad's inputs only with a pad, the arrangement's dimensions only for
 * an arrangement (its own plates otherwise), the criteria's multipliers for the kinds of load case it has. A blank
 * load-case pressure is the design pressure and a blank criteria limit is no limit, by design, so neither is required.
 * The labels are those of shoeCaseProblems() (shoe-case.js), so the plain problem for the same input can be dropped.
 * Pure: no DOM.
 */
const blank = (v) => v === '' || v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
const KIND_WORDS = Object.freeze({
  SUSTAINED: 'Sustained', THERMAL: 'Thermal (expansion)', OCCASIONAL: 'Occasional', HYDROTEST: 'Hydrotest', BLAST: 'Blast', OTHER: 'Other',
});

/** The always-required inputs: [value, label]. */
function baseInputs(c) {
  return [
    [c.pipe.outsideDiameter, 'The pipe outside diameter'], [c.pipe.wall, 'The pipe wall'],
    [c.pipe.corrosionAllowance, 'The corrosion allowance'], [c.pipe.millTolerance.value, 'The pipe mill tolerance'],
    [c.pressure, 'The design pressure'],
    [c.materials.Sc, 'Sc (the pipe\'s cold allowable)'], [c.materials.Sh, 'Sh (the pipe\'s hot allowable)'],
    [c.materials.shoeS, 'The shoe material\'s hot allowable'],
    [c.shoe.height, 'The shoe height'], [c.shoe.weldLeg, 'The weld leg'],
  ];
}

/** The pad's, the shoe's own and the load cases' required inputs: [value, label]. */
function caseInputs(c) {
  const out = [];
  if (c.pad.on) {
    out.push([c.pad.width, 'The pad width'], [c.pad.length, 'The pad length'], [c.pad.thickness, 'The pad thickness'],
      [c.pad.millTolerance.value, 'The pad mill tolerance']);
  }
  if (Array.isArray(c.shoe.plates)) {
    c.shoe.plates.forEach((p, i) => {
      const name = `${p.kind === 'gusset' ? 'Gusset' : 'Web'} ${i + 1}`;
      out.push([p.length, `${name}: its length`], [p.thickness, `${name}: its thickness`], [p.x, `${name}: its position along`], [p.y, `${name}: its position around`]);
    });
  } else {
    out.push([c.shoe.webLength, 'The web length'], [c.shoe.gussetLength, 'The gusset length'], [c.shoe.plateThickness, 'The plate thickness']);
  }
  (c.cases ?? []).forEach((lc, i) => {
    for (const k of ['W', 'WL', 'WC']) out.push([lc[k], `Load case ${i + 1} (${lc.name}): ${k}`]);
  });
  for (const kind of new Set((c.cases ?? []).map((lc) => lc.kind))) {
    const rule = c.criteria?.rules?.[kind] ?? {};
    out.push([rule.a, `Criteria, ${KIND_WORDS[kind] ?? kind}: a`], [rule.b, `Criteria, ${KIND_WORDS[kind] ?? kind}: b`]);
  }
  return out;
}

/** The labels of the required inputs left blank in a normalized case, in the screen's order; [] when none. */
export function missingShoeInputs(c) {
  return [...baseInputs(c), ...caseInputs(c)].filter(([v]) => blank(v)).map(([, label]) => label);
}

/** The problems of a case with blanks: one "Input required" line, then the rest, less those about the blanks. */
export function inputRequiredProblems(missing, problems) {
  const rest = problems.filter((p) => !missing.some((m) => p.startsWith(`${m} `)));
  return [`Input required: ${missing.join(', ')}.`, ...rest];
}
