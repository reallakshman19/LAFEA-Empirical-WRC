import assert from 'node:assert/strict';
import {roundedRectangle} from '../src/app/modeller/rounded-profile.js';
import {inspectBoreVolumes,inspectPadVolumes,sameBoreAxis,volumeIntegrationBudget} from '../src/app/modeller/connection-evidence.js';
for(let i=0;i<12;i++){const width=20+i,height=30+i,radius=2+i/4,depth=5;assert.ok(Math.abs(roundedRectangle({width,height,radius,depth}).volume-((width-2*radius)*height+2*radius*(height-2*radius)+Math.PI*radius**2)*depth)<1e-9);}
const m={"nativeVolume":100,"openedVolume":90,"removed":10,"residual":0,"startInside":5,"endInsideOuter":0,"tubeOverlap":0,"probeVolume":5};
assert.equal(inspectBoreVolumes(m,.01).state,'measured');
assert.equal(inspectBoreVolumes({...m,startInside:0},.01).state,'warning');
assert.equal(inspectBoreVolumes({...m,residual:1},.01).state,'warning');
assert.equal(inspectPadVolumes({hostOverlap:0,attachmentOverlap:1,contactArea:10},.01).state,'warning');
assert.equal(sameBoreAxis({radius:5,start:[0,0,0],end:[0,0,20]},{radius:5,start:[0,0,0],end:[0,1,20]},.001),false);
assert.throws(()=>roundedRectangle({width:10,height:20,radius:6,depth:1}));
assert.equal(inspectPadVolumes({hostOverlap:0,attachmentOverlap:0,contactArea:10},.01).state,'measured');
assert.equal(inspectPadVolumes({hostOverlap:0,attachmentOverlap:0,contactArea:0},.01).state,'warning');
assert.equal(inspectBoreVolumes({...m,openedVolume:95},.01).state,'warning');
console.log('21 connection and curved profile checks passed');

for(const scale of [0,2000,2984513]){const eps=volumeIntegrationBudget(scale,.01);assert.ok(eps>0&&eps<=.001&&eps*scale<=.01/8);}
assert.throws(()=>volumeIntegrationBudget(2000,0));
assert.ok(volumeIntegrationBudget(2984513,.01)<volumeIntegrationBudget(2000,.01));
