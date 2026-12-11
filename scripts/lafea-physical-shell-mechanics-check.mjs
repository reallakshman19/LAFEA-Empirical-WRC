import assert from 'node:assert/strict';
import {surfaceFrame} from '../src/app/modeller/surface-frame.js';
import {preparePhysicalShell,physicalShellOperation} from '../src/app/modeller/physical-shell.js';
import {solvePhysicalShellMechanical} from '../src/app/modeller/physical-shell-solve.js';

// Actual shell element assembly, exact constraints and existing sparse direct solve.
// These are mechanical equilibrium and linearity benchmarks, not stress-accuracy or convergence claims.
const pipe={kind:'annular-sweep',section:{outer:100,inner:90},path:{kind:'line-path',length:500}};
const elbow={...pipe,path:{kind:'arc-path',radius:300,angle:90}};
const tube={kind:'annular-sweep',section:{outer:10,inner:8},path:{kind:'line-path',length:70}};
const settings=physicalShellOperation({patchRadius:30,sectors:12,hostRings:3,tubeRings:3,hostE:200000,hostNu:.3,tubeE:190000,tubeNu:.29,pressure:0,boundary:'fixed',thrustBasis:'not-applicable'},[{kind:'local-load'}]);
const placement={station:.5,azimuth:0,offset:-25,inclination:0,roll:0};
const keys=['Fx','Fy','Fz','Mx','My','Mz'];
const close=(a,b,t,label)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),label+': expected '+b+' got '+a);
const results=[];
for(const [name,host,intent] of [['cylinder-nozzle',pipe,'penetrating'],['elbow-extrados',elbow,'external']]){
 const reference=surfaceFrame(host,placement).point;
 function solve(direction,amount){
   const v=keys.map((_,i)=>i===direction?amount:0);
   const mesh=preparePhysicalShell(host,placement,tube,intent,{state:'mapped',reference,global:Object.fromEntries(keys.map((key,i)=>[key,v[i]]))},settings);
   const r=solvePhysicalShellMechanical(mesh);
   const [x,y,z]=reference,[fx,fy,fz,mx,my,mz]=v;
   const moment=[mx+y*fz-z*fy,my+z*fx-x*fz,mz+x*fy-y*fx];
   assert.equal(r.structuralConnectivity,'ideal-rigid-offset');
   assert.equal(r.pressureApplied,false);
   assert.equal(r.fullDofs,5*mesh.nodes.length);
   assert.equal(r.reducedDofs,r.fullDofs-4*mesh.interfacePairs.length-5*mesh.cutNodes.length);
   r.appliedForce.forEach((a,i)=>close(a,v[i],1e-8,name+' force'));
   r.appliedMomentAboutOrigin.forEach((a,i)=>close(a,moment[i],1e-8,name+' moment'));
   assert.ok(Math.hypot(...r.forceResidual)<.5,name+' force balance '+r.forceResidual);
   assert.ok(Math.hypot(...r.momentResidual)<1,name+' moment balance '+r.momentResidual);
   assert.ok(r.reducedResidual<.5,name+' free residual '+r.reducedResidual);
   assert.ok(Number.isFinite(r.maximum?.vonMises)&&r.maximum.vonMises>0,name+' stress');
   assert.ok(Number.isFinite(r.strainEnergy)&&r.strainEnergy>0,name+' strain energy');
   close(r.strainEnergy,r.externalWork,1e-5,name+' energy');
   results.push({assembly:name,direction:keys[direction],amount,peak:r.maximum.vonMises,forceResidual:Math.hypot(...r.forceResidual),momentResidual:Math.hypot(...r.momentResidual),energyResidual:r.energyResidual,dofs:r.reducedDofs});
   return r;
 }
 let baseline;
 for(let i=0;i<6;i++){const r=solve(i,i<3?1000:10000);if(i===0)baseline=r;}
 const reverse=solve(0,-1000),double=solve(0,2000);
 close(reverse.maximum.vonMises,baseline.maximum.vonMises,1e-7,name+' sign symmetry');
 close(reverse.strainEnergy,baseline.strainEnergy,1e-7,name+' sign energy');
 close(double.maximum.vonMises,2*baseline.maximum.vonMises,1e-7,name+' linear stress');
 close(double.strainEnergy,4*baseline.strainEnergy,1e-7,name+' quadratic energy');
}
assert.equal(results.length,16);
console.log(JSON.stringify({check:'physical-shell-mechanics',status:'PASS',results}));
