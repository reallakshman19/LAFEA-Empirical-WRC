/**
 * Shared drawing step K1: the drawings are frozen before the drawing code moves (src/app/sketch/).
 *
 * The fingerprints below were taken on main (e83fa9d), before any drawing code was moved. Any later step
 * that touches the drawing code must leave them as they are, unless the step says the drawing changes on
 * purpose and updates them here with its reason.
 *
 * Checks, for every example vessel and every example case (each as a one-attachment vessel):
 *  1. the side view and end section of each attachment: on screen, printed, and on screen with the other
 *     attachments and the editing hooks (canvas steps S1 and S2), in SI and in US units;
 *  2. the unrolled shell, in SI and in US units;
 *  3. every drawing (<svg>) in the whole-vessel report, with a fixed date.
 *
 * Run with --print to show the fingerprints instead of checking them.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DEFAULT_CASE, EXAMPLE_CASES } from '../src/app/wrc/wrc-calc.js';
import { EXAMPLE_VESSELS, caseFor, normalizeVessel, vesselFromCase } from '../src/app/wrc/vessel-model.js';
import { vesselReportContent } from '../src/app/wrc/vessel-report.js';
import { buildVesselSketchHtml } from '../src/app/wrc/vessel-sketch.js';
import { buildUnrolledHtml } from '../src/app/wrc/vessel-unrolled.js';
import { convertCaseUnits } from '../src/app/wrc/wrc-units.js';

// Spheres and heads have no drawing in the report (Step E1), so theirs is the fingerprint of nothing.
const FROZEN = {
  'TWO_NOZZLES_LUG SI sketch': '1603f6d830cb1903',
  'TWO_NOZZLES_LUG SI unrolled': '0291186b0cf24191',
  'TWO_NOZZLES_LUG US sketch': '1937dd5bf60866ba',
  'TWO_NOZZLES_LUG US unrolled': '52d0d473bfc466be',
  'TWO_NOZZLES_LUG report drawings': 'b841eadfad34279e',
  'CAESAR_GLOBAL SI sketch': '449b14d000bb1d6c',
  'CAESAR_GLOBAL SI unrolled': '5aded9e7a76d575c',
  'CAESAR_GLOBAL US sketch': 'afc48afc19a752fa',
  'CAESAR_GLOBAL US unrolled': 'b7d21f176b8bcc92',
  'CAESAR_GLOBAL report drawings': 'd406926e14a3ded7',
  'CASE_DEFAULT SI sketch': 'ba8b35b48b01c951',
  'CASE_DEFAULT SI unrolled': '41002d3c7afe0e3f',
  'CASE_DEFAULT US sketch': '74daa76a7f0ad2e6',
  'CASE_DEFAULT US unrolled': '2fc71493e8c4fa1d',
  'CASE_DEFAULT report drawings': '2809faa187bbe9f4',
  'CASE_GAMMA5_ORACLE SI sketch': '1ddad0544789c593',
  'CASE_GAMMA5_ORACLE SI unrolled': '06ba2a5f5a9374d9',
  'CASE_GAMMA5_ORACLE US sketch': '9ef183beb9db6503',
  'CASE_GAMMA5_ORACLE US unrolled': '8429f23ca1248ee6',
  'CASE_GAMMA5_ORACLE report drawings': '3344e7a4fe4f78b1',
  'CASE_CAESAR_GAMMA48 SI sketch': '449b14d000bb1d6c',
  'CASE_CAESAR_GAMMA48 SI unrolled': '5aded9e7a76d575c',
  'CASE_CAESAR_GAMMA48 US sketch': 'afc48afc19a752fa',
  'CASE_CAESAR_GAMMA48 US unrolled': 'b7d21f176b8bcc92',
  'CASE_CAESAR_GAMMA48 report drawings': 'a57fae7ee009892c',
  'CASE_PAD_36IN SI sketch': '92f623970a8cf409',
  'CASE_PAD_36IN SI unrolled': '6e16f1f1ec143775',
  'CASE_PAD_36IN US sketch': 'd95df0fa1be39ce3',
  'CASE_PAD_36IN US unrolled': '83981c1a26e7ddc0',
  'CASE_PAD_36IN report drawings': '2fa736a1435b806f',
  'CASE_TRUNNION_10IN SI sketch': 'b0e3c929fa9342d0',
  'CASE_TRUNNION_10IN SI unrolled': 'b3379d303ecdfae2',
  'CASE_TRUNNION_10IN US sketch': '8f2b04a89b022dee',
  'CASE_TRUNNION_10IN US unrolled': '0b3ef3222bd9f632',
  'CASE_TRUNNION_10IN report drawings': 'aacd591884f19147',
  'CASE_LUG_200X100 SI sketch': 'a8da729f81b2d0a0',
  'CASE_LUG_200X100 SI unrolled': 'a9654ba4f8420f1f',
  'CASE_LUG_200X100 US sketch': 'c78189521afe1231',
  'CASE_LUG_200X100 US unrolled': '44be67673da7fd10',
  'CASE_LUG_200X100 report drawings': '18785e295a586207',
  'CASE_SPHERE_NOZZLE SI sketch': 'fc2aecdc84183784',
  'CASE_SPHERE_NOZZLE SI unrolled': 'ea52721b2b60fe8a',
  'CASE_SPHERE_NOZZLE US sketch': '30d3f935451729df',
  'CASE_SPHERE_NOZZLE US unrolled': '02ffb1b729a628b6',
  'CASE_SPHERE_NOZZLE report drawings': 'e3b0c44298fc1c14',
  'CASE_HEAD_TRUNNION SI sketch': 'f4980c1de22df368',
  'CASE_HEAD_TRUNNION SI unrolled': 'cf6dc75445ff84c5',
  'CASE_HEAD_TRUNNION US sketch': '786a7e8723a1e100',
  'CASE_HEAD_TRUNNION US unrolled': '1e831405471ceef7',
  'CASE_HEAD_TRUNNION report drawings': 'e3b0c44298fc1c14',
};

const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const svgs = (html) => (html.match(/<svg[\s\S]*?<\/svg>/gu) ?? []).join('\n');

const vessels = {
  ...Object.fromEntries(Object.entries(EXAMPLE_VESSELS).map(([k, v]) => [k, normalizeVessel(structuredClone(v))])),
  ...Object.fromEntries(Object.entries({ DEFAULT: DEFAULT_CASE, ...EXAMPLE_CASES })
    .map(([k, c]) => [`CASE_${k}`, normalizeVessel(vesselFromCase(structuredClone(c)))])),
};

const found = {};
for (const [name, vessel] of Object.entries(vessels)) {
  const n = vessel.attachments.length;
  for (const units of ['SI', 'US']) {
    const cases = Array.from({ length: n }, (_, i) => convertCaseUnits(caseFor(vessel, i), units));
    const sketch = [];
    for (let i = 0; i < n; i += 1) {
      const others = cases.filter((_, k) => k !== i);
      const otherIndexes = cases.map((_, k) => k).filter((k) => k !== i);
      sketch.push(
        buildVesselSketchHtml(cases[i]),
        buildVesselSketchHtml(cases[i], { theme: 'print' }),
        buildVesselSketchHtml(cases[i], { others, otherIndexes, interactive: true }),
        buildVesselSketchHtml(cases[i], { theme: 'print', others, otherIndexes, interactive: true }),
      );
    }
    found[`${name} ${units} sketch`] = sha(sketch.join('\n'));
    found[`${name} ${units} unrolled`] = sha(buildUnrolledHtml(cases, 0));
  }
  const report = vesselReportContent(vessel, { generatedAt: new Date('2026-01-01T00:00:00Z') }).content;
  found[`${name} report drawings`] = sha(svgs(report));
}

if (process.argv.includes('--print')) {
  console.log(JSON.stringify(found, null, 2));
} else {
  assert.deepEqual(Object.keys(found).sort(), Object.keys(FROZEN).sort(), 'the same drawings are fingerprinted');
  for (const [key, value] of Object.entries(found)) assert.equal(value, FROZEN[key], `${key}: drawing unchanged`);
  console.log(`wrc-drawing-freeze-check: ${Object.keys(found).length} drawing fingerprints unchanged`);
}
