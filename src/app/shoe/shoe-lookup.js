/**
 * The pipe-shoe database's lookups: the workbook's rules, so a standard shoe fills in from a class, an NPS, a pad
 * choice, the design pressure and the design temperature, as the retired workbook did (docs/PIPE-SHOE-DATABASE.md).
 *
 * Where the workbook took a shortcut, the app does the general thing and says so:
 *  - Sh at any temperature interpolates the grade's row between neighbouring columns (D5). At the temperatures of the
 *    workbook's own class table (200 and 400 °C) its value is used. A class whose own values are not its row's (CRA)
 *    gets no Sh elsewhere: the reason says to type it (D3).
 *  - Stainless 316/316L takes 316L's or 316's values throughout, by choice; 316L unless chosen (D3, the owner
 *    2026-12-19). The workbook mixed them: 316L's Sh with 316's Sc and shoe plate. Only two 316L values are on file, at
 *    200 and 400 °C. An allowable never rises with temperature, so the next hotter one is used in between and for Sc:
 *    always the safe side. Nothing is interpolated or made up.
 *  - The weld check's shoe allowable is the support material at the design temperature: the fillet sits on the pipe,
 *    so the workbook's fixed shoe temperature (CS 206 °C, SS 450 °C) is unconservative on a hotter pipe (D4).
 *  - The plate of an SS shoe is stainless unless carbon steel is chosen (the owner, 2026-12-19): the workbook's material
 *    table says A240 316/316L, its weld check takes A283 Gr.C (D7).
 *  - The workbook has two tables of standard shoes that disagree (D2). The weld sheet's is the standard, for the pipe and
 *    the weld alike (the owner, 2026-12-19). The other stays, marked older, for the classes and sizes only it has.
 * The owner's rule (2026-12-17): the workbook is not followed where it is technically wrong.
 * Pure: no DOM.
 */
import { KSI_TO_MPA, SHOE_DB } from './shoe-db.js';
import { KELLOGG_TOTAL_LIMIT_MPA } from './shoe-case.js';

/** The table a standard shoe is taken from unless another is chosen (D2, settled by the owner 2026-12-19). */
export const STANDARD_TABLE = 'weld';
/** The tables' names wherever a shoe says which it came from, the standard first. */
export const SHOE_TABLES = Object.freeze({ weld: SHOE_DB.shoeTables.weld.label, localStress: `${SHOE_DB.shoeTables.localStress.label} (older)` });
export const WORKBOOK_CRITERIA_LABEL = 'Shoe workbook rules';
const AGREE = 1e-3;

export const cToF = (c) => c * 1.8 + 32;
const fmt = (v, d = 1) => Number(v.toFixed(d)).toString();

/** The grades of a temperature table ('allowables' or 'hotYield'). */
export const gradesOf = (table = 'allowables') => Object.keys(SHOE_DB[table].grades);

/**
 * A grade's value at a temperature (°C), linear between neighbouring columns (°F); the first column covers -20 to
 * 100 °F. Returns { ok: true, ksi, MPa, source } or { ok: false, problem }.
 */
export function valueAt(grade, tempC, table = 'allowables') {
  const t = SHOE_DB[table];
  const row = t.grades[grade]?.S;
  const what = table === 'allowables' ? 'allowable stress' : 'hot yield stress';
  if (!row) return { ok: false, problem: `No ${what} row for "${grade}" in the database.` };
  if (!Number.isFinite(tempC)) return { ok: false, problem: 'The temperature must be a number.' };
  const F = cToF(tempC);
  const temps = t.temperaturesF;
  if (F < -20) return { ok: false, problem: `${fmt(tempC)} °C is below the table (-20 °F).` };
  let ksi; let between;
  if (F <= temps[0]) { ksi = row[0]; between = '-20 to 100 °F'; } else {
    const i = temps.findIndex((x) => x >= F);
    if (i < 0) return { ok: false, problem: `${fmt(tempC)} °C (${fmt(F)} °F) is above the table (${temps.at(-1)} °F).` };
    const [lo, hi] = [row[i - 1], row[i]];
    if (temps[i] === F) { ksi = hi; between = `${temps[i]} °F`; } else {
      if (lo === null || hi === null) ksi = null;
      else ksi = lo + ((F - temps[i - 1]) / (temps[i] - temps[i - 1])) * (hi - lo);
      between = `between ${temps[i - 1]} and ${temps[i]} °F`;
    }
  }
  if (ksi === null || ksi === undefined) return { ok: false, problem: `The table has no ${what} for ${grade} at ${fmt(tempC)} °C (${fmt(F)} °F).` };
  return { ok: true, ksi, MPa: ksi * KSI_TO_MPA, source: `${grade} at ${fmt(tempC)} °C, ${between}` };
}

/** The stainless choice (D3), the default first. */
export const STAINLESS = Object.freeze({ '316L': '316L', 316: '316, or certified as both' });
export const DEFAULT_STAINLESS = '316L';
/** The workbook's own mixture, for the checks against it only; never offered. */
export const WORKBOOK_STAINLESS = 'WORKBOOK';
/** The 316/316L row drops at 850 °F and rises again at 900 °F, so it is read only up to here (D3). */
const ROW_316_TO_F = 800;

/** True for the pipe and plate grades marked 316/316L. */
export const isStainless = (grade) => /TP316\/316L$/u.test(String(grade));

/** A 316/316L grade's allowable at a temperature (°C) by the choice; the pipe's and the plate's rows are the same. */
function stainlessAt(grade, tempC, choice) {
  if (choice === WORKBOOK_STAINLESS) return valueAt(grade, tempC);
  const row = valueAt(grade, tempC);
  if (choice === '316') {
    if (Number.isFinite(tempC) && cToF(tempC) > ROW_316_TO_F + 1e-9) return { ok: false, problem: `no 316 value is used above 427 °C: the table's 316 row is not consistent there (D3).` };
    return row.ok ? { ...row, source: `316: ${row.source}` } : row;
  }
  if (!Number.isFinite(tempC) || cToF(tempC) < -20) return row;
  const { temperaturesC, MPa } = SHOE_DB.classHotAllowable;
  const i = temperaturesC.findIndex((T) => T >= tempC);
  if (i < 0) return { ok: false, problem: `no 316L value is on file above ${temperaturesC.at(-1)} °C (D3).` };
  const at = temperaturesC[i];
  return { ok: true, MPa: MPa.SS[i], source: at === tempC ? `316L at ${at} °C` : `316L at ${at} °C, the safe side at ${fmt(tempC)} °C (D3)` };
}

/** Any grade's allowable at a temperature (°C); 316/316L by the stainless choice. */
export const allowableAt = (grade, tempC, stainless = DEFAULT_STAINLESS) => (isStainless(grade) ? stainlessAt(grade, tempC, stainless) : valueAt(grade, tempC));

/** What to know about the stainless values chosen; null for the workbook's mixture. */
export function stainlessNote(choice) {
  if (choice === '316L') return 'Stainless: 316L values. Only those at 200 and 400 °C are on file, so Sc is the 200 °C one, and in between the next hotter one is used: the safe side. Type the code\'s values if you have them.';
  if (choice === '316') return 'Stainless: 316 values, higher than 316L\'s. Right only for material certified as 316, or as both 316 and 316L.';
  return null;
}

/** Sc: the grade's allowable in the "-20 to 100 °F" column, in MPa; 316/316L by the stainless choice. */
export function coldAllowable(grade, stainless = DEFAULT_STAINLESS) {
  if (isStainless(grade) && stainless !== WORKBOOK_STAINLESS) return stainlessAt(grade, 20, stainless);
  const row = SHOE_DB.allowables.grades[grade]?.S;
  if (!row || row[0] === null) return { ok: false, problem: `No cold allowable for "${grade}" in the database.` };
  return { ok: true, MPa: row[0] * KSI_TO_MPA, source: `${grade}, -20 to 100 °F` };
}

/** True when a class's own hot values agree with its grade's row at every temperature they are given. */
function classAgreesWithRow(cls) {
  const own = SHOE_DB.classHotAllowable.MPa[cls];
  const grade = SHOE_DB.classGrade[cls];
  if (!own || !grade) return false;
  return SHOE_DB.classHotAllowable.temperaturesC.every((T, i) => {
    if (own[i] === null) return true;
    const r = valueAt(grade, T);
    return r.ok && Math.abs(r.MPa - own[i]) <= AGREE * own[i];
  });
}

/**
 * Sh of a class's pipe at a temperature (°C): the workbook's own class value at its temperatures, else the grade's
 * row interpolated, where the class's own values agree with its row (D3, D5). SS: by the stainless choice.
 */
export function hotAllowable(cls, tempC, stainless = DEFAULT_STAINLESS) {
  const grade = SHOE_DB.classGrade[cls];
  if (!grade) return { ok: false, problem: `No pipe grade for class "${cls}".` };
  if (isStainless(grade) && stainless !== WORKBOOK_STAINLESS) {
    const r = stainlessAt(grade, tempC, stainless);
    return r.ok ? r : { ...r, problem: `Type Sh: ${r.problem}` };
  }
  const temps = SHOE_DB.classHotAllowable.temperaturesC;
  const own = SHOE_DB.classHotAllowable.MPa[cls] ?? [];
  const i = temps.indexOf(tempC);
  if (i >= 0 && own[i] !== null && own[i] !== undefined) return { ok: true, MPa: own[i], source: `the workbook's ${cls} hot allowable at ${tempC} °C` };
  if (!classAgreesWithRow(cls)) {
    const at = temps.filter((_, k) => own[k] !== null && own[k] !== undefined).join(' and ');
    return { ok: false, problem: `Type Sh: the workbook gives ${cls} its own hot allowable only at ${at} °C, and the ${grade} row gives higher values (D3).` };
  }
  return valueAt(grade, tempC);
}

/** The plate of a stainless pipe's shoe (D7), the default first. CARBON is the workbook's weld rule. */
export const SHOE_PLATES = Object.freeze({ STAINLESS: 'Stainless, A240 316/316L', CARBON: 'Carbon steel, the workbook\'s weld rule' });
export const DEFAULT_PLATE = 'STAINLESS';
/** True for the classes whose shoe plate is a choice. */
export const hasPlateChoice = (cls) => cls === 'SS';

/**
 * The support (shoe) material and its temperature for the weld check, by pipe class and NPS. With `tempC` (the
 * design temperature, as the app uses) the material is picked and checked at it; without, at the workbook's fixed
 * shoe temperature (D4). `plate`: for SS, STAINLESS is the material table's own shoe plate at any size and temperature.
 */
export function supportMaterial(cls, nps, tempC, plate = DEFAULT_PLATE) {
  const rule = SHOE_DB.rules.support[cls === 'CS' ? 'CS' : 'SS'];
  const temperatureC = Number.isFinite(tempC) ? tempC : rule.temperatureC;
  if (hasPlateChoice(cls) && plate === 'STAINLESS') return { grade: SHOE_DB.classes.find((c) => c.code === cls).shoe, temperatureC };
  let grade = rule.grade;
  if (rule.smallUpToNps !== undefined && nps <= rule.smallUpToNps) {
    const pipeGrade = SHOE_DB.weldClassGrade[cls] ?? SHOE_DB.classGrade[cls];
    grade = SHOE_DB.classes.find((c) => c.pipe === pipeGrade)?.[rule.smallFrom] ?? grade;
  } else if (rule.hotFromC !== undefined && temperatureC >= rule.hotFromC) grade = rule.hotGrade;
  return { grade, temperatureC };
}

/** The workbook's interpolation of the weld sheet: between whole hundreds of °F (D6). */
export function valueAtHundreds(grade, tempC) {
  const t = SHOE_DB.allowables;
  const row = t.grades[grade]?.S;
  if (!row) return { ok: false, problem: `No allowable stress row for "${grade}".` };
  const F = cToF(tempC);
  const lo = Math.floor(F / 100) * 100; const hi = Math.ceil(F / 100) * 100;
  const at = (x) => row[t.temperaturesF.indexOf(x)];
  if (lo === hi) return at(lo) === null || at(lo) === undefined ? { ok: false, problem: 'No value.' } : { ok: true, ksi: at(lo), MPa: at(lo) * KSI_TO_MPA };
  const a = at(lo); const b = at(hi);
  if (a === null || a === undefined || b === null || b === undefined) return { ok: false, problem: 'No value.' };
  const ksi = ((F - lo) / (hi - lo)) * (b - a) + a;
  return { ok: true, ksi, MPa: ksi * KSI_TO_MPA };
}

/** The NPS sizes of a shoe table for a class (the SS table serves every class but CS). */
export function tableSizes(table, cls) {
  const t = SHOE_DB.shoeTables[table];
  if (!t) return [];
  return t[cls === 'CS' ? 'CS' : 'SS'].map((r) => r[0]);
}

/** The classes a table offers. */
export const tableClasses = (table) => Object.keys(table === 'weld' ? SHOE_DB.weldClassGrade : SHOE_DB.classGrade);

/** What to say of a shoe from the older table: the standard differs, or does not have it. Null for the standard. */
export function olderTableNote(table, cls, nps) {
  if (table === STANDARD_TABLE) return null;
  const name = SHOE_DB.shoeTables[STANDARD_TABLE].label;
  if (tableClasses(STANDARD_TABLE).includes(cls) && tableSizes(STANDARD_TABLE, cls).includes(Number(nps))) return `This shoe is from the older table. The standard for NPS ${nps} ${cls} is in the ${name}, and it differs (D2).`;
  return `This shoe is from the older table: the standard, the ${name}, has no NPS ${nps} ${cls} (D2).`;
}

/** The arrangement (local stress) or shoe section (weld) the workbook picks for an NPS. */
export function ruleType(rules, nps) {
  for (const r of rules) {
    if (r.below !== undefined ? nps < r.below : r.upTo !== undefined ? nps <= r.upTo : true) return r.type;
  }
  return null;
}

/** The correction of a schedule cell, or null: a value the owner replaced, with the workbook's own (D8). */
export const scheduleCorrection = (nps, column) => SHOE_DB.corrections.find((c) => c.table === 'schedule' && c.nps === Number(nps) && c.column === column) ?? null;

export const millToleranceFor = (nps) => ({ ...(nps > SHOE_DB.rules.millTolerance.npsAbove ? SHOE_DB.rules.millTolerance.large : SHOE_DB.rules.millTolerance.small) });

/**
 * The workbook's criteria set, in the calculator's form, with Kellogg's limit of 30,000 psi on any allowable (Subject
 * 3810, Table B note 1; K2: the workbook has no limit, so its allowables could pass it).
 */
export const workbookCriteria = () => ({
  label: WORKBOOK_CRITERIA_LABEL,
  example: false,
  cap: KELLOGG_TOTAL_LIMIT_MPA,
  rules: Object.fromEntries(Object.entries(SHOE_DB.rules.criteria).map(([k, v]) => [k, { ...v }])),
});

/**
 * A standard shoe, as the workbook would set it up. Input: { table: 'localStress' | 'weld', cls, nps, pad (bool),
 * pressure (bar g), tempC, shoeTempC (optional: the shoe's own temperature; blank = the design temperature),
 * stainless ('316L' or '316', for 316/316L pipe and shoe plate), plate ('STAINLESS' or 'CARBON', an SS shoe's),
 * workbookSchedule (true: the workbook's own wall and pad thickness where they were corrected, D8; only the checks
 * against the workbook use it) }. Returns { ok, problems, notes, fields, sources, weldSection }: `fields` are the
 * calculator case's pipe, pad, pressure, materials, shoe, criteria and cases; `sources` says where each field came
 * from (a path such as "pipe.wall" → words). The weld table's shoe is the weld sheet's own section
 * (`weldSection`: type and d, b1, b2), which the caller turns into plates.
 */
export function standardShoe({ table = STANDARD_TABLE, cls, nps, pad = true, pressure, tempC, shoeTempC = '', stainless = DEFAULT_STAINLESS, plate = DEFAULT_PLATE, workbookSchedule = false } = {}) {
  const problems = []; const notes = []; const sources = {};
  const db = SHOE_DB;
  const t = db.shoeTables[table];
  if (!t) return { ok: false, problems: [`Unknown table "${table}".`] };
  if (!tableClasses(table).includes(cls)) return { ok: false, problems: [`${t.label}: choose a class of ${tableClasses(table).join(', ')}.`] };
  if (!(stainless in STAINLESS) && stainless !== WORKBOOK_STAINLESS) return { ok: false, problems: [`Choose the stainless values: ${Object.keys(STAINLESS).join(' or ')}.`] };
  if (!(plate in SHOE_PLATES)) return { ok: false, problems: ['Choose the shoe plate: stainless or carbon steel.'] };
  const tc = cls === 'CS' ? 'CS' : 'SS';
  const n = Number(nps);
  const row = t[tc].find((r) => r[0] === n);
  if (!row) return { ok: false, problems: [`${t.label} has no NPS ${nps} for ${tc}.`] };
  const col = (name) => row[db.shoeTables.columns.indexOf(name)];
  const sched = db.schedule.rows.find((r) => r[0] === n);
  const S = (name) => (sched ? sched[db.schedule.columns.indexOf(name)] : null);
  const od = db.outsideDiameters.find((r) => r[0] === n)?.[1];
  if (!sched) problems.push(`The schedule has no NPS ${n}.`);
  if (od === undefined) problems.push(`The OD table has no NPS ${n}.`);
  if (!(Number.isFinite(Number(pressure)) && String(pressure).trim() !== '')) problems.push('Give the design pressure (bar g).');
  if (!(Number.isFinite(Number(tempC)) && String(tempC).trim() !== '')) problems.push('Give the design temperature (°C).');
  if (problems.length) return { ok: false, problems };

  const T = Number(tempC);
  const grade = (table === 'weld' ? db.weldClassGrade : db.classGrade)[cls];
  const ca = cls === 'CS' ? db.rules.corrosionAllowance.CS : db.rules.corrosionAllowance.other;
  const mill = millToleranceFor(n);
  const [wallColumn, padColumn] = tc === 'CS' ? ['csWall', 'csPadThickness'] : ['ssWall', 'ssPadThickness'];
  const wallFix = scheduleCorrection(n, wallColumn);
  const padFix = scheduleCorrection(n, padColumn);
  const wall = wallFix && workbookSchedule ? wallFix.workbook : S(wallColumn);
  const schedName = tc === 'CS' ? S('csSchedule') : S('ssSchedule');
  const padT = padFix && workbookSchedule ? padFix.workbook : S(padColumn);
  const pipe = { outsideDiameter: od, wall, corrosionAllowance: ca, millTolerance: mill };
  sources['pipe.outsideDiameter'] = `NPS ${n}, OD table`;
  sources['pipe.wall'] = `NPS ${n} schedule ${schedName} (${tc})`;
  if (wallFix && !workbookSchedule) {
    sources['pipe.wall'] += `: ${wallFix.source}`;
    notes.push(`Pipe wall: ${wallFix.value} mm, from ${wallFix.source}. The retired workbook had ${wallFix.workbook} mm.`);
  }
  sources['pipe.corrosionAllowance'] = `rule: ${cls === 'CS' ? 'CS' : 'not CS'}`;
  sources['pipe.millTolerance'] = `rule: NPS ${n > db.rules.millTolerance.npsAbove ? 'above' : 'up to'} ${db.rules.millTolerance.npsAbove}`;
  const padFields = { on: pad === true, width: col('padWidth'), length: col('padLength'), thickness: padT, millTolerance: { ...mill } };
  sources['pad.width'] = `${t.label}, NPS ${n}`; sources['pad.length'] = sources['pad.width'];
  sources['pad.thickness'] = `NPS ${n} schedule (${tc} pad)`;
  if (padFix && pad === true && !workbookSchedule) {
    sources['pad.thickness'] += `: ${padFix.source}`;
    notes.push(`Pad thickness: ${padFix.value} mm, ${padFix.source}. The retired workbook had ${padFix.workbook} mm.`);
  }

  const Sc = coldAllowable(grade, stainless);
  const Sh = hotAllowable(table === 'weld' ? (cls === 'CS' ? 'CS' : 'SS') : cls, T, stainless);
  const ownShoeT = String(shoeTempC).trim() !== '' && Number.isFinite(Number(shoeTempC));
  const support = supportMaterial(cls, n, ownShoeT ? Number(shoeTempC) : T, plate);
  const shoeS = allowableAt(support.grade, support.temperatureC, stainless);
  if (hasPlateChoice(cls) && !isStainless(support.grade)) notes.push(`Shoe plate: ${support.grade} on a stainless pipe, as the workbook's weld check takes it. Its own material table says stainless (D7).`);
  const usesStainless = isStainless(grade) || isStainless(support.grade);
  if (usesStainless && stainlessNote(stainless)) notes.push(stainlessNote(stainless));
  const materials = { Sc: Sc.ok ? Sc.MPa : '', Sh: Sh.ok ? Sh.MPa : '', shoeS: shoeS.ok ? shoeS.MPa : '' };
  if (Sc.ok) sources['materials.Sc'] = Sc.source; else problems.push(Sc.problem);
  if (Sh.ok) sources['materials.Sh'] = Sh.source; else notes.push(Sh.problem);
  if (shoeS.ok) sources['materials.shoeS'] = `support material ${shoeS.source}, ${ownShoeT ? 'the shoe temperature you set' : 'the design temperature'} (D4)`; else notes.push(`Type the shoe allowable: ${shoeS.problem}`);

  const blank = (v, what) => {
    if (v !== null && v !== undefined) return v;
    notes.push(`${t.label}, NPS ${n}: no ${what}; taken as 0, as the workbook does.`);
    return 0;
  };
  const W = blank(col('axial'), 'vertical ("axial") force') / 1000;
  const WL = blank(col('longitudinal'), 'longitudinal force') / 1000;
  const WC = blank(col('circumferential'), 'circumferential force') / 1000;
  const cases = db.rules.loadCases.map(([name, kind]) => ({ name, kind, W, WL, WC, pressure: '' }));
  sources.cases = `${t.label}, NPS ${n}: vertical = "axial" force, N → kN`;

  let shoe; let weldSection = null;
  if (table === 'weld') {
    const type = ruleType(db.rules.weldSection, n);
    weldSection = { type, d: col('W'), b1: col('WT'), b2: col('H') };
    shoe = { type: type === 'A' ? 'A' : 'E', webLength: col('W'), gussetLength: col('H'), plateThickness: col('WT'), height: db.rules.weldLeverArm, weldLeg: db.rules.weldLeg };
    sources.shoe = `${t.label}, NPS ${n}: weld sheet section ${type}, lever arm ${db.rules.weldLeverArm} mm`;
    // The weld sheet bends every shoe at one lever arm, whatever height its own table gives.
    if (col('L') !== db.rules.weldLeverArm) notes.push(`The table gives this shoe a height of ${col('L')} mm; ${db.rules.weldLeverArm} mm is filled in, the weld sheet's lever arm for every size, which is ${col('L') < db.rules.weldLeverArm ? 'on the safe side' : 'NOT on the safe side'}. Put in the real height if you know it.`);
  } else {
    const type = ruleType(db.rules.localArrangement, n);
    shoe = { type, webLength: col('W'), gussetLength: col('H'), plateThickness: col('WT'), height: col('L'), weldLeg: db.rules.weldLeg };
    sources.shoe = `${t.label}, NPS ${n}: arrangement ${type} by the NPS rule`;
  }
  const older = olderTableNote(table, cls, n);
  if (older) notes.push(older);
  sources['criteria.cap'] = 'Kellogg 3810 Table B note 1: no allowable above 30,000 psi (K2; the workbook has no limit)';
  const fields = { pipe, pad: padFields, pressure: Number(pressure), materials, shoe, criteria: workbookCriteria(), cases };
  return {
    ok: problems.length === 0, problems, notes, fields, sources, weldSection, grade,
    support: { ...support, MPa: shoeS.ok ? shoeS.MPa : null },
    choice: { table, cls, nps: n, pad: pad === true, pressure: Number(pressure), tempC: T, shoeTempC: ownShoeT ? Number(shoeTempC) : '', stainless: usesStainless ? stainless : '', plate: hasPlateChoice(cls) ? plate : '' },
  };
}

/** One row of a shoe table as named numbers (null where blank). */
export function tableRow(table, cls, nps) {
  const t = SHOE_DB.shoeTables[table];
  const row = t?.[cls === 'CS' ? 'CS' : 'SS'].find((r) => r[0] === Number(nps));
  return row ? Object.fromEntries(SHOE_DB.shoeTables.columns.map((c, i) => [c, row[i]])) : null;
}
