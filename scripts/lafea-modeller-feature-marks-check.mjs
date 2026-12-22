/**
 * What the modeller's 3-D view shows for a selected feature, and its warning when an attachment misses its host:
 *  1. Gap of a flat base against closed-form values: pipe r²/2R sagitta, sphere, elbow extrados, tilted and boxed bases.
 *  2. State words: full, partial, line, clear, off-host, unknown; the offset the message suggests closes the gap.
 *  3. Every feature of both samples is either a finished body or has a mark; the weld line lies on the pipe.
 *  4. A preview shows the edited body at its place, not the bore tool; plain words replace the internal codes.
 */
import assert from 'node:assert/strict';
import {createDocument,createEvaluator,transact} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {sampleFeatures} from '../src/app/modeller/samples.js';
import {attachmentContact,attachmentContacts,contactWarning} from '../src/app/modeller/attachment-contact.js';
import {markKind,markText,selectionMarks} from '../src/app/modeller/selection-marks.js';
import {assemblyDrafts} from '../src/app/modeller/assembly-preview.js';
import {linkedFeatureChanges} from '../src/app/modeller/assembly-links.js';
import {kernelPlan,visibleBodies} from '../src/app/modeller/solid-operations.js';
import {bodyPlaces} from '../src/app/modeller/display-frames.js';
import {connectionText,plainReason,regionText} from '../src/app/modeller/plain-words.js';

const evaluate=(op,params,inputs=[])=>operations[op](params,inputs);
const near=(a,b,tol,what)=>assert.ok(Math.abs(a-b)<=tol,what+': '+a+' should be '+b);
const at=(offset,more={})=>({station:.5,azimuth:0,offset,inclination:0,roll:0,...more});
const pipe=evaluate('sweep-annulus',{},[evaluate('annulus',{outerRadius:110,thickness:20}),evaluate('line-path',{length:300})]);
const elbow=evaluate('sweep-annulus',{},[evaluate('annulus',{outerRadius:100,thickness:10}),evaluate('arc-path',{radius:300,angle:90})]);
const sphere=evaluate('sphere-shell',{outerRadius:200,thickness:10});
const post=radius=>evaluate('solid-cylinder',{radius,length:70});
const sagitta=(R,r)=>R-Math.sqrt(R*R-r*r);

// 1. Closed form. At the widest point of the base the pipe surface has dropped by the sagitta.
for(const r of [10,25,60])for(const offset of [-1,0,5]){
  const c=attachmentContact(pipe,at(offset),post(r));
  near(c.gapMost,offset+sagitta(110,r),1e-6,'pipe r='+r+' offset='+offset);near(c.gapLeast,offset===-1?-1:offset,1e-6,'nearest point of the base');
}
near(attachmentContact(sphere,at(3),post(40)).gapMost,3+sagitta(200,40),1e-6,'sphere');
// Elbow at the extrados: round the pipe the surface drops by the pipe's sagitta, along the bend by that of radius 300 + 100.
{const c=attachmentContact(elbow,at(0),post(30));near(c.gapMost,sagitta(100,30),1e-6,'elbow extrados');assert.ok(c.gapMost>sagitta(400,30));}
// A 100 × 60 box base has its corner on the axis: 60 mm round the pipe.
near(attachmentContact(pipe,at(0),evaluate('solid-box',{x:100,y:60,z:50})).gapMost,sagitta(110,60),1e-6,'box');
// Tilted by a along the pipe: the edge at height r·sin(a) above the surface, measured along the attachment axis.
{const a=20*Math.PI/180,c=attachmentContact(pipe,at(0,{inclination:20}),post(25));near(Math.max(...c.trace.map(p=>p[2]))-150,25/Math.cos(a),1e-6,'tilted weld line');near(c.gapMost>25*Math.tan(a)-1e-6?1:0,1,0,'tilted gap');}

// 2. States, and the suggested offset closes the gap.
const state=(host,p,source)=>attachmentContact(host,p,source).state;
assert.equal(state(pipe,at(-10),post(25)),'full');assert.equal(state(pipe,at(-1),post(25)),'partial');assert.equal(state(pipe,at(0),post(25)),'line');
assert.equal(state(pipe,at(20),post(25)),'clear');assert.equal(state(pipe,at(-10,{station:.99}),post(25)),'off-host');assert.equal(state(pipe,at(-10),post(120)),'off-host');
assert.equal(state(pipe,at(0),evaluate('solid-sphere',{radius:20})),'unknown');
for(const [host,p,source] of [[pipe,at(0),post(25)],[pipe,at(20),post(60)],[sphere,at(5),post(40)],[elbow,at(0,{azimuth:90}),post(30)],[pipe,at(0,{inclination:15}),post(25)]]){
  const c=attachmentContact(host,p,source);
  assert.ok(c.seating<p.offset);assert.equal(state(host,{...p,offset:c.seating},source),'full');
  if(!p.inclination)assert.notEqual(state(host,{...p,offset:c.seating+.1},source),'full','the suggested offset is the smallest, to 0.1 mm');
}
const run=document=>createEvaluator(operations).evaluate(document).values;
const trunnion=createDocument(sampleFeatures('trunnion-on-pipe'),0),nozzle=createDocument(sampleFeatures('nozzle-on-pipe'),0);
const edit=(document,id,params)=>{const f=document.features.find(x=>x.id===id);return linkedFeatureChanges(document,{...f,params:{...f.params,...params}});};
const warn=offset=>{const d=transact(trunnion,edit(trunnion,'trunnion-placed',{offset}));return contactWarning('trunnion',attachmentContacts(d,run(d)).get('trunnion'));};
assert.equal(warn(-10),'');
assert.equal(warn(20),'trunnion does not touch the pipe: its base is 20.0 mm clear of it. Set "Normal offset" of trunnion-placed to -2.9 mm or lower.');
assert.match(warn(0),/only touches the pipe along a line.*2\.9 mm/u);assert.match(warn(-1),/a gap of up to 1\.9 mm/u);
assert.equal(contactWarning('x',{state:'unknown'}),'');

// 3. No feature is selected without a sign of it on the view.
for(const document of [trunnion,nozzle]){
  const values=run(document),visible=visibleBodies(kernelPlan(document,values),false),contacts=attachmentContacts(document,values);
  for(const f of document.features){
    const marks=selectionMarks(document,values,f.id,{visible,contacts});
    assert.equal(marks.length>0,!visible.has(f.id),f.id);
    if(marks.length)assert.ok(markText(markKind(values.get(f.id)),marks),f.id+' has words');
    for(const m of marks)for(const p of m.points??[])assert.ok(p.every(Number.isFinite));
  }
}
{const values=run(trunnion),marks=selectionMarks(trunnion,values,'trunnion-weld',{contacts:attachmentContacts(trunnion,values)});
  for(const [x,y] of marks[0].points)near(Math.hypot(x,y),110,1e-6,'the weld line lies on the pipe');
  const force=selectionMarks(trunnion,values,'trunnion-load',{contacts:new Map()}).find(m=>m.type==='arrow'&&!m.double);
  near(Math.hypot(...force.direction),1,1e-12,'force direction');near(force.from[0],110,1e-9,'the force acts at the junction');
  near(bodyPlaces(trunnion,values,'trunnion-body')[0].frame.origin[0],100,1e-9,'the body is shown where it is placed');}

// 4. Preview: a nozzle size edit shows the nozzle, not the tool that cuts its bore; a pipe edit moves the attachment with it.
const preview=(document,changes)=>{const next=transact(document,changes);return assemblyDrafts(next,run(next),changes.map(c=>c.feature.id));};
{const drafts=preview(nozzle,edit(nozzle,'nozzle-section',{outerRadius:35}));
  assert.deepEqual(drafts.map(d=>d.id),['nozzle-attachment']);assert.equal(drafts[0].source.section.outer,35);}
assert.deepEqual(preview(trunnion,edit(trunnion,'pipe-section',{outerRadius:120})).map(d=>d.id).sort(),['pipe','trunnion']);
assert.deepEqual(preview(trunnion,edit(trunnion,'trunnion-body',{length:90})).map(d=>d.source.params.length),[90]);
assert.deepEqual(preview(trunnion,edit(trunnion,'trunnion-load',{Fz:1})),[]);
const connection=connectionText({id:'w',intent:'external',hostWall:'uncut-native-source',contact:null,bore:[],pads:[],warnings:['Current native contact footprint unavailable or unresolved']});
assert.match(connection,/on the outside of the wall · host wall not cut/u);assert.doesNotMatch(connection,/native|footprint|coupling/u);
assert.equal(regionText({kind:'weld-interface',id:'w',weldType:'fillet',size:6,intent:'external'},{state:'unresolved',reason:'No matching trimmed host-contact face'}),'w (fillet weld 6 mm, on the outside of the wall): No contact: no face of the attachment lies on the host.');
assert.equal(plainReason('anything else'),'anything else');
console.log('lafea-modeller-feature-marks-check: PASS (gaps against closed form, states, suggested offsets, a mark for every feature, previews, plain words)');
