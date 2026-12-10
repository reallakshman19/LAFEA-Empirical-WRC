import assert from 'node:assert/strict';
import {shellReference,ellipsoidNormalOffsets} from '../src/app/modeller/shell-reference.js';
const src={kind:'extended-shell',family:'ellipsoid',R:200,H:100,r:190,h:90};
const entry={value:src,lineage:{root:'root',host:src}};
const ref=shellReference(entry);
assert.equal(ref.root,'root');assert.equal(ref.clipToMaterial,false);assert.equal(ref.reference.R,195);assert.equal(ref.reference.H,95);assert.equal(ref.thicknessMm,null);
assert.equal(shellReference({...entry,value:{kind:'solid-recipe',op:'subtract'}}).clipToMaterial,true);
assert.ok(shellReference({value:src}).reason);
assert.ok(shellReference({value:src,lineage:{host:src}}).reason);
for(let i=0;i<=100;i++){
 const a=i*Math.PI/200,p=[195*Math.cos(a),0,95*Math.sin(a)];let v;
 assert.doesNotThrow(()=>{v=ellipsoidNormalOffsets(src,p);},'Valid reference points must yield physical signed offsets');
 assert.ok(v.outerOffsetMm>0&&v.innerOffsetMm<0);
 assert.ok(Math.abs(Math.hypot(...v.director)-1)<1e-12);
 assert.ok(Math.abs(v.thicknessMm-(v.outerOffsetMm-v.innerOffsetMm))<1e-12);
 for(const [offset,R,H] of [[v.outerOffsetMm,200,100],[v.innerOffsetMm,190,90]]){
   const q=p.map((x,j)=>x+v.director[j]*offset);
   assert.ok(Math.abs((q[0]**2+q[1]**2)/R**2+q[2]**2/H**2-1)<1e-10);
 }
}
assert.throws(()=>ellipsoidNormalOffsets(src,[300,0,0]),/bracketed/);
assert.equal(shellReference({value:{kind:'solid-recipe'},lineage:{root:'tube',host:{kind:'sphere-shell',outer:100,inner:90}}}).thicknessMm,10);
console.log('Native shell reference: signed ellipse intersections, root identity and final-body clipping intent');
