/**
 * Modeller → legacy cylindrical shell FE bridge (src/app/modeller/legacy-fe.js).
 * On the CAESAR II γ = 48 nozzle geometry, for both attachment intents and three patch densities, the
 * modeller request must keep the WRC junction loads and mesh options, and the existing nozzle shell
 * source must build a mesh that grows with refinement. Mesh and adapter evidence only, not convergence.
 * Moved out of wrc-nozzle-fe-check.mjs so the WRC FE cross-check does not depend on modeller code.
 */
import assert from 'node:assert/strict';
import { wrcLoadsToShell } from '../src/app/lafea/nozzle-shell.js';
import { EXAMPLE_CASES, deriveWrcGeometry } from '../src/app/wrc/wrc-calc.js';

const base = { ...EXAMPLE_CASES.CAESAR_GAMMA48 };
const g = deriveWrcGeometry(base);
const geometry = { meanRadius: g.Rm, thickness: g.T, attachmentRadius: g.r0, length: g.L, station: g.x };

/** Real reference + actual mesh construction, two attachment intents, six load directions, three refinements.
 * Existing six-resultant solver suites remain the numerical oracle. This is mesh and adapter evidence, not convergence.
 */
const {legacyFeOperation,legacyFeRequest}=await import('../src/app/modeller/legacy-fe.js');
const {wrcFeReference}=await import('../src/app/wrc/wrc-calc.js');
const {buildNozzleShellSource}=await import('../src/app/lafea/nozzle-shell.js');
const settings={patchFactor:2.5,patchDivisions:16,rings:10,ringGrading:1.7,plugRings:3,loadRing:1,plugFactor:4,outerGrowth:1.35,maxOuterElement:400,elasticModulus:200000,poissonRatio:.3,preconditioner:'IC0'};
let mappedCases=0;
for(const attachmentType of ['ROUND','TRUNNION']){
  let previousCount=0;
  for(const divisions of [8,12,16]){
    const input={...base,shellType:'CYLINDER',attachmentType,designPressure:1,Kn:1.2,Kb:1.3,forceUnit:'N',momentUnit:'N·mm',loads:{P:10000,Vc:200,Vl:300,Mc:40000,Ml:50000,Mt:60000}};
    const ref=wrcFeReference(input);
    const config=legacyFeOperation({...settings,patchDivisions:divisions},[{kind:'wrc-screen'}]);
    const request=legacyFeRequest({state:'ready',input},config,ref);
    assert.equal(request.state,'ready',JSON.stringify(request));
    assert.deepEqual(request.payload.wrcResult.loadsBase,input.loads);
    assert.equal(request.payload.options.patchDivisions,divisions);
    const loads=Object.fromEntries(Object.entries(input.loads).map(([k,v])=>[k,wrcLoadsToShell({[k]:v})]));
    const built=buildNozzleShellSource(geometry,loads,request.payload.options);
    assert.ok(built.mesh.nodeCount>previousCount);
    previousCount=built.mesh.nodeCount;
    mappedCases++;
  }
}
assert.equal(mappedCases,6);
console.log('Modeller legacy FE: two intents, three mesh levels, six directional inputs; actual mesh generation');
