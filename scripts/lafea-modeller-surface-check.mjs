import assert from 'node:assert/strict';
import {surfaceFrame,frameRotation,transformPoint,frameHandedness} from '../src/app/modeller/surface-frame.js';
import {solidOperations,visibleBodies} from '../src/app/modeller/solid-operations.js';
const pipe={kind:'annular-sweep',section:{outer:100,inner:90},path:{kind:'line-path',length:500}};
const elbow={kind:'annular-sweep',section:{outer:100,inner:90},path:{kind:'arc-path',radius:300,angle:90}};
const sphere={kind:'sphere-shell',outer:200,inner:190};
const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<t,'Expected '+b+' got '+a);
const dot3=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const vector=(a,b)=>a.forEach((v,i)=>near(v,b[i]));
function rotateVector(v,{axis:k,angle}){
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),d=dot3(k,v);
  const cross=[k[1]*v[2]-k[2]*v[1],k[2]*v[0]-k[0]*v[2],k[0]*v[1]-k[1]*v[0]];
  return v.map((x,i)=>x*c+cross[i]*s+k[i]*d*(1-c));
}
let cases=0;
for(const host of [pipe,elbow,sphere])for(const station of [0.2,0.8])for(const azimuth of [0,90,180,270,37]){
  const p={station,azimuth,offset:-12,inclination:17,roll:31},f=surfaceFrame(host,p);
  const [x,y,z]=f.point,r=Math.hypot(x,y);
  if(host===pipe){near(r,100);near(z,station*500);}
  if(host===elbow){near(Math.hypot(r-300,z),100);near(Math.atan2(y,x),station*Math.PI/2);}
  if(host===sphere){near(Math.hypot(x,y,z),200);near(z,200*Math.cos(station*Math.PI));}
  const radial=azimuth*Math.PI/180;
  if(host===pipe)vector(f.normal,[Math.cos(radial),Math.sin(radial),0]);
  if(host===elbow)vector(f.normal,[Math.cos(radial)*Math.cos(station*Math.PI/2),Math.cos(radial)*Math.sin(station*Math.PI/2),Math.sin(radial)]);
  if(host===sphere)vector(f.normal,[Math.sin(station*Math.PI)*Math.cos(radial),Math.sin(station*Math.PI)*Math.sin(radial),Math.cos(station*Math.PI)]);
  near(dot3(f.origin.map((v,i)=>v-f.point[i]),f.normal),-12);
  near(frameHandedness(f),1);
  near(dot3(f.z,f.normal),Math.cos(17*Math.PI/180));
  near(dot3(f.x,f.transverse),Math.sin(31*Math.PI/180));
  const rotation=frameRotation(f);
  vector(rotateVector([1,0,0],rotation),f.x);
  vector(rotateVector([0,1,0],rotation),f.y);
  vector(rotateVector([0,0,1],rotation),f.z);
  vector(transformPoint(f,[0,0,0]),f.origin);
  cases++;
}
assert.equal(cases,30);
const p={station:0.5,azimuth:0,offset:-10,inclination:0,roll:0};
const body={kind:'solid-recipe',op:'solid-box',params:{},volume:600};
const a=solidOperations['place-on-surface'](p,[body,pipe]);
vector(a.params.origin,[90,0,250]);
const resized={...pipe,section:{outer:120,inner:110}};
vector(solidOperations['place-on-surface'](p,[body,resized]).params.origin,[110,0,250]);
assert.equal(a.volume,600);
assert.throws(()=>surfaceFrame(pipe,{...p,station:2}),/Invalid/);
assert.throws(()=>surfaceFrame(pipe,{...p,inclination:90}),/Invalid/);
assert.throws(()=>surfaceFrame(body,p),/native/);
assert.throws(()=>solidOperations['trim-exterior']({},[body,body]),/native/);
const plan=[['host',pipe,[]],['body',body,[]],['placed',a,['body','host']],['trim',solidOperations['trim-exterior']({},[a,pipe]),['placed','host']]];
assert.deepEqual([...visibleBodies(plan,false)].sort(),['host','trim']);
assert.equal(visibleBodies(plan,true).size,4);
console.log('LS02-B 30 surface frames and placement dependency checks passed');
