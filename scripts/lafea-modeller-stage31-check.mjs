import assert from 'node:assert/strict';
import {preparationRequest,preparationMatches,selectedRegionFaces,preparationPacket} from '../src/app/modeller/mesh-preparation.js';
import {nativeLineage,nativePoint,boxFaceRegion} from '../src/app/modeller/engineering-regions.js';
const root=nativeLineage('box',{op:'solid-box',params:{x:10,y:20,z:30}},[]);
const host=nativeLineage('other',{kind:'sphere-shell',inner:90,outer:100},[]);
for(const op of ['place-in-frame','place-on-surface','place-on-box-face']){
 const placed=nativeLineage('placed',{op,params:{axis:[0,0,1],angle:90,origin:[10,20,30]}},[{lineage:root},{lineage:host}]);
 const trimmed=nativeLineage('trim',{op:'trim-exterior'},[{lineage:placed},{lineage:host}]);
 assert.equal(trimmed.root,'box');const local=nativePoint([5,22,60],trimmed);assert.ok(Math.abs(local[0]-2)<1e-9);assert.ok(Math.abs(local[1]-5)<1e-9);assert.equal(local[2],30);
 const result=boxFaceRegion({root:'box',role:'z+',tolerance:.001},{lineage:trimmed},[{faceId:8,type:'PLANE',points:[[5,22,60],[0,20,60]],area:200}]);assert.equal(result.state,'resolved');assert.deepEqual(result.nativeFaceIds,[8]);
 assert.equal(boxFaceRegion({root:'other',role:'z+',tolerance:.001},{lineage:trimmed},[]).state,'unresolved');
}
const request=preparationRequest({revision:7,bodyIds:['box','trim'],idealization:'shell',meshSizeMm:2,format:'packet',includeShell:true,token:1});
const r={target:'trim',root:'box',role:'z+'},obs={...r,state:'resolved',nativeGeneration:3,nativeSession:'owner',nativeFaceIds:[8],faceCount:1},faces=[{hashCode:8},{hashCode:9}];
assert.deepEqual(selectedRegionFaces(r,{generation:3,nativeSession:'owner'},obs,faces),[faces[0]]);
assert.equal(selectedRegionFaces(r,{generation:4,nativeSession:'owner'},obs,faces),null);assert.equal(selectedRegionFaces(r,{generation:3,nativeSession:'owner'},{...obs,target:'box'},faces),null);assert.equal(selectedRegionFaces(r,{generation:3,nativeSession:'owner'},{...obs,root:'other'},faces),null);assert.equal(selectedRegionFaces(r,{generation:3,nativeSession:'owner'},{...obs,role:'z-'},faces),null);
assert.equal(selectedRegionFaces(r,{generation:3,nativeSession:'owner'},{...obs,nativeFaceIds:[99]},faces),null);assert.equal(selectedRegionFaces(r,{generation:3,nativeSession:'owner'},obs,[faces[0],faces[0]]),null);
for(let i=0;i<20;i++){
 const owner={generation:3,nativeSession:'owner-'+i};
 assert.deepEqual(selectedRegionFaces(r,owner,{...obs,nativeSession:owner.nativeSession},faces),[faces[0]]);
 assert.equal(selectedRegionFaces(r,owner,{...obs,nativeSession:'foreign-'+i},faces),null);
 assert.equal(selectedRegionFaces(r,owner,{...obs,nativeSession:null},faces),null);
}
console.log('20 matching and 20 foreign native STEP face selections checked.');
const reply={token:1,revision:7,bodyIds:['box','trim'],bodies:[{id:'box',state:'exported'},{id:'trim',state:'unresolved',reason:'Unavailable'}],regions:[{id:'region',state:'unresolved',reason:'Unresolved'}]};
const snapshot={revision:7,units:{length:'mm'},warnings:[]},shell={sourceRevision:7,sourceIds:{host:'box',attachment:'trim'}};
const packet=preparationPacket(request,reply,snapshot,[shell,{...shell,sourceRevision:6}]);assert.equal(packet.solverReady,false);assert.equal(packet.meshSizeMm,2);assert.deepEqual(packet.shellPreparations,[shell]);assert.ok(packet.warnings.length>=4);
assert.equal(preparationMatches(request,reply,{revision:8}),false);assert.equal(preparationMatches(request,{...reply,token:2},snapshot),false);assert.equal(preparationMatches(request,{...reply,bodyIds:['trim','box']},snapshot),false);
assert.throws(()=>preparationPacket(request,{...reply,bodies:[reply.bodies[0],reply.bodies[0]]},snapshot),/body set/);assert.throws(()=>preparationPacket(request,reply,{...snapshot,revision:8}),/different request/);
for(let i=0;i<100;i++){const q=preparationRequest({...request,revision:i,token:i+1});assert.equal(q.revision,i);assert.equal(preparationMatches(q,{...reply,revision:i,token:i+1},{revision:i}),true);assert.equal(preparationMatches(q,{...reply,revision:i,token:i+1},{revision:i+1}),false);}
assert.throws(()=>preparationRequest({...request,meshSizeMm:0}),/positive/);assert.throws(()=>preparationRequest({...request,format:'step'}),/one body/);
console.log('Placed source lineage, current native region selection, mesh preparation scope and 100 revision transitions passed');
