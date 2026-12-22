/** Input contract for the existing cylindrical rigid-plug shell FE reference.
 * Settings are explicit in the feature, not a second mesh or mechanical solver.
 */
import {readFeLimits} from './fe-limits.js';
export const feNumericFields=[
 ['patchFactor','Patch half-size / attachment radius'],['patchDivisions','Patch divisions per side'],['rings','Shell rings'],
 ['ringGrading','Ring grading'],['plugRings','Plug rings'],['loadRing','Load ring index'],['plugFactor','Plug thickness / shell thickness'],
 ['outerGrowth','Outer element growth'],['maxOuterElement','Maximum outer element (mm)'],
 ['elasticModulus','Elastic modulus (MPa)'],['poissonRatio','Poisson ratio']
];
export function legacyFeOperation(p,inputs){
  if(inputs.length!==1||inputs[0]?.kind!=='wrc-screen')throw Error('Select WRC screening feature');
  const options=Object.fromEntries(feNumericFields.map(([k])=>[k,p[k]]));
  if(!Object.values(options).every(Number.isFinite)||!['IC0','JACOBI'].includes(p.preconditioner))throw Error('Enter all mesh and material settings');
  if(options.patchFactor<=1||options.patchDivisions<4||options.patchDivisions%2!==0||!Number.isInteger(options.patchDivisions)||!Number.isInteger(options.rings)||options.rings<2||!Number.isInteger(options.plugRings)||options.plugRings<1||!Number.isInteger(options.loadRing)||options.loadRing<1||options.loadRing>options.plugRings||options.ringGrading<=0||options.plugFactor<=0||options.outerGrowth<=1||options.maxOuterElement<=0||options.elasticModulus<=0||options.poissonRatio<=-1||options.poissonRatio>=0.5)throw Error('Invalid mesh or elastic material settings');
  return {kind:'legacy-fe',options:{...options,preconditioner:p.preconditioner},limits:readFeLimits(p)};
}
export function legacyFeRequest(plan,settings,reference){
  if(plan?.state!=='ready'||plan.input?.shellType!=='CYLINDER'||!['TRUNNION','ROUND'].includes(plan.input.attachmentType)||reference?.feMode!=='COMPARE'||!reference.ok||reference.geometry?.rectangular)return {state:'unavailable',reason:'Shell FE is offered here only for a round attachment on a straight pipe that WRC 537 also covers.'};
  const keys=['P','Vc','Vl','Mc','Ml','Mt'];
  if(!keys.every(k=>Number.isFinite(reference.loadsBase?.[k])&&reference.loadsBase[k]===plan.input.loads[k]))return {state:'unavailable',reason:'The FE loads would differ from the loads at the junction, so it is not run.'};
  if(!keys.some(k=>reference.loadsBase[k]!==0))return {state:'unavailable',reason:'No external load: this FE model does not solve pressure on its own.'};
  const g=reference.geometry;
  if(![g.Rm,g.T,g.r0,g.L,g.x].every(Number.isFinite)||g.Rm<=0||g.T<=0||g.r0<=0||g.L<=0)return {state:'unavailable',reason:'A size of the pipe or the attachment is missing.'};
  return {state:'ready',payload:{wrcResult:reference,options:{...settings.options}},warning:'Shell model of the pipe with a rigid attachment, external loads only: no pressure, stress factors, bore or weld in the FE.'};
}
