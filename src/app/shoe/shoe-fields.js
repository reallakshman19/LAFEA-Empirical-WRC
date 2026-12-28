/**
 * The shoe form's fields and their words, shared by the panel (shoe-panel.js) and the report (shoe-report.js).
 */

/** The form's fields: [path, label, unit, help, { required }]. */
export const FIELDS = Object.freeze({
  pipe: [
    ['pipe.outsideDiameter', 'Outside diameter', 'mm'],
    ['pipe.wall', 'Wall (nominal)', 'mm'],
    ['pipe.corrosionAllowance', 'Corrosion allowance', 'mm'],
    ['pipe.millTolerance.value', 'Mill tolerance', 'unit:pipe.millTolerance.unit'],
  ],
  pad: [
    ['pad.width', 'Width (around the pipe)', 'mm'],
    ['pad.length', 'Length (along the pipe)', 'mm'],
    ['pad.thickness', 'Thickness (nominal)', 'mm'],
    ['pad.millTolerance.value', 'Mill tolerance', 'unit:pad.millTolerance.unit'],
  ],
  design: [
    ['pressure', 'Design pressure', 'bar g'],
    ['materials.Sc', 'Sc, pipe cold allowable', 'MPa'],
    ['materials.Sh', 'Sh, pipe hot allowable', 'MPa'],
    ['materials.shoeS', 'Shoe material hot allowable', 'MPa'],
    ['materials.Sps', 'Secondary limit S_PS of the pipe', 'MPa', 'For the stress categories of the shell FE only, in a thermal case. From your own copy of the code; blank takes 3·Sh.', { required: false }],
  ],
  shoe: [
    ['shoe.webLength', 'Web length L1 (along the pipe)', 'mm'],
    ['shoe.gussetLength', 'Gusset length L2 (around the pipe)', 'mm'],
    ['shoe.plateThickness', 'Plate thickness', 'mm'],
    ['shoe.height', 'Height to the load line', 'mm'],
    ['shoe.weldLeg', 'Fillet weld leg', 'mm'],
  ],
});

export const FIELD_LABELS = Object.fromEntries(Object.entries(FIELDS).flatMap(([group, list]) => list.map(([path, label]) => [path, `${group === 'pad' ? 'Pad ' : ''}${label}`.replace('Pad Width', 'Pad width')])));
const CASE_WORDS = { name: 'name', kind: 'kind', W: 'W', WL: 'WL', WC: 'WC', pressure: 'pressure' };
/** Words for a filled field's path (shoe-case.js filledValues). */
export function sourceLabel(path) {
  if (FIELD_LABELS[path]) return FIELD_LABELS[path];
  const m = /^cases\.(\d+)\.(\w+)$/u.exec(path);
  if (m) return `Load case ${Number(m[1]) + 1} ${CASE_WORDS[m[2]] ?? m[2]}`;
  return {
    cases: 'Number of load cases', shoe: 'The shoe (arrangement, plates, height, weld leg)', 'pipe.millTolerance': 'Mill tolerance', 'shoe.plates': 'The plates', 'shoe.type': 'Arrangement', 'pad.on': 'Pad',
    'criteria.label': 'Criteria', 'criteria.cap': 'Allowable at most', 'pipe.millTolerance.unit': 'Mill tolerance unit', 'pad.millTolerance.unit': 'Pad mill tolerance unit',
  }[path] ?? (path.startsWith('criteria.rules.') ? `Criteria ${path.slice(15).replace('.', ' ')}` : path);
}
export const showValue = (v) => {
  if (v === null || v === '') return 'blank';
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(3)));
  return String(v).length > 30 ? 'edited' : String(v);
};
