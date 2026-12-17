import assert from 'node:assert/strict';
import {preparePhysicalShell,physicalShellOperation} from '../src/app/modeller/physical-shell.js';
import {surfaceFrame} from '../src/app/modeller/surface-frame.js';
import {workplane} from '../src/app/modeller/workplane.js';
import {mapLocalLoad} from '../src/app/modeller/local-loads.js';
import {clashResultPage} from '../src/app/modeller/clash-result-page.js';
const host={kind:'annular-sweep',section:{outer:100,inner:90},path:{kind:'line-path',length:500}},tube={kind:'annular-sweep',section:{outer:10,inner:8},path:{kind:'line-path',length:70}},placement={station:.5,azimuth:30,offset:-25,inclination:0,roll:15};
const settings=physicalShellOperation({patchRadius:30,sectors:12,hostRings:3,tubeRings:3,hostE:200000,hostNu:.3,tubeE:190000,tubeNu:.29,pressure:0,boundary:'fixed',thrustBasis:'not-applicable'},[{kind:'local-load'}]);
const local=surfaceFrame(host,placement),load={frame:'attachment',force:[1000,-300,500],moment:[2000,4000,-1000],offset:[2,4,7]};
const base=preparePhysicalShell(host,placement,tube,'penetrating',{state:'mapped',...mapLocalLoad(load,local,'pipe',0)},settings);
const close=(a,b)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-7,JSON.stringify({a,b})));
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
for(const [origin,rotate,params] of [
 [[125,200,300],v=>[v[2],v[0],v[1]],{ux:0,uy:1,uz:0,nx:1,ny:0,nz:0}],
 [[-250,170,420],v=>[-v[1],v[2],-v[0]],{ux:0,uy:0,uz:-1,nx:0,ny:1,nz:0}],
 [[1000,-20,500],v=>v,{ux:1,uy:0,uz:0,nx:0,ny:0,nz:1}]
]){
 const frame=workplane({ox:origin[0],oy:origin[1],oz:origin[2],...params}),wf=Object.fromEntries(Object.entries(local).map(([k,v])=>[k,['origin','point'].includes(k)?add(origin,rotate(v)):rotate(v)]));
 const mapped={state:'mapped',...mapLocalLoad(load,wf,'pipe',0)},mesh=preparePhysicalShell(host,placement,tube,'penetrating',mapped,settings,frame);
 assert.deepEqual(mesh.elements,base.elements);assert.deepEqual(mesh.cutNodes,base.cutNodes);
 for(const [i,n] of mesh.nodes.entries()){close(n.position,add(origin,rotate(base.nodes[i].position)));close(n.director,rotate(base.nodes[i].director));close(n.rotationBasis1,rotate(base.nodes[i].rotationBasis1));close(n.rotationBasis2,rotate(base.nodes[i].rotationBasis2));}
 for(const [i,p] of mesh.interfacePairs.entries())close(p.offset,rotate(base.interfacePairs[i].offset));
 for(const [i,f] of mesh.freeEndForces.entries())close(f.force,rotate(base.freeEndForces[i].force));
 const by=new Map(mesh.nodes.map(n=>[n.nodeId,n.position])),F=[0,0,0],M=[0,0,0];
 for(const row of mesh.freeEndForces){const m=cross(sub(by.get(row.nodeId),mapped.reference),row.force);for(let i=0;i<3;i++){F[i]+=row.force[i];M[i]+=m[i];}}
 close(F,['Fx','Fy','Fz'].map(k=>mapped.global[k]));close(M,['Mx','My','Mz'].map(k=>mapped.global[k]));
 assert.throws(()=>preparePhysicalShell(host,placement,tube,'penetrating',{...mapped,reference:[0,0,0]},settings,frame),/reference/);
}
const rows=Array.from({length:531},(_,i)=>i);
for(const size of [20,50,100,200]){let got=[];for(let i=0;i<Math.ceil(rows.length/size);i++)got.push(...clashResultPage(rows,i,size).rows);assert.deepEqual(got,rows);assert.equal(clashResultPage(rows,999,size).end,rows.length);}
console.log('Three rigid world frames: transformed shell geometry, directions, interface offsets and independent force/moment conservation; 531 observation paging with no loss.');
