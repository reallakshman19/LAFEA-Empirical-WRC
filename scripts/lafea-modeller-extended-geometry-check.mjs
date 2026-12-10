import assert from 'node:assert/strict';
import {extendedShell,extendedSurface} from '../src/app/modeller/extended-shell.js';
import {boundaryContact} from '../src/app/modeller/contact-boundary.js';
for(let i=0;i<3;i++){
 const a=100+i*10,b=65+i*5,L=150+i*10,t=5+i,h=extendedShell('cone-shell',{startRadius:a,endRadius:b,length:L,thickness:t},[]),gap=t*Math.hypot(1,(b-a)/L);
 assert.ok(Math.abs(h.volume-Math.PI*L*(gap*(a+b)-gap*gap))<1e-7);
 const s=extendedSurface(h,.4,35);assert.ok(Math.abs(Math.hypot(...s.point.slice(0,2))-(a+.4*(b-a)))<1e-10);
 const e=extendedShell('ellipsoid-head',{outerRadius:100+i*10,outerDepth:50+i*5,innerRadius:95+i*10,innerDepth:45+i*5},[]);
 assert.ok(Math.abs(e.volume-2*Math.PI/3*(e.R**2*e.H-e.r**2*e.h))<1e-8);
 const h2=extendedShell('torisphere-head',{rimRadius:100+i*5,crownRadius:190+i*10,knuckleRadius:15+i,thickness:4+i*.25},[]);
 const numeric=(C,K)=>{let sum=0;for(const [start,end,r,center] of [[0,h2.a,K,h2.c],[h2.a,Math.PI/2,C,0]]){const d=(end-start)/20000;for(let j=0;j<20000;j++){const q=start+(j+.5)*d;sum+=Math.PI*(center+r*Math.cos(q))**2*r*Math.cos(q)*d;}}return sum;};
 assert.ok(Math.abs(h2.volume-(numeric(h2.C,h2.K)-numeric(h2.C-h2.thickness,h2.K-h2.thickness)))/h2.volume<1e-7);
}
assert.throws(()=>extendedShell('cone-shell',{startRadius:10,endRadius:4,length:20,thickness:5},[]));
assert.throws(()=>extendedShell('ellipsoid-head',{outerRadius:10,outerDepth:5,innerRadius:10,innerDepth:4},[]));
assert.throws(()=>extendedShell('torisphere-head',{rimRadius:100,crownRadius:190,knuckleRadius:10,thickness:10},[]));
const E=(id,a,b)=>({id,length:Math.hypot(...b.map((x,i)=>x-a[i])),points:[a,a.map((x,i)=>(x+b[i])/2),b]});
for(let i=1;i<=6;i++){
 const a=[0,0,0],b=[i,0,0],c=[i,4,0],d=[0,4,0],mid=[i/2,0,0],top=[i/2,4,0],seam=E(7,mid,top);
 const single={id:1,area:4*i,edges:[E(1,a,b),E(2,b,c),E(3,c,d),E(4,d,a)]};
 const split=[{id:1,area:2*i,edges:[E(1,a,mid),seam,E(2,top,d),E(3,d,a)]},{id:2,area:2*i,edges:[E(4,mid,b),E(5,b,c),E(6,c,top),seam]}];
 for(const faces of [[single],split]){const q=boundaryContact(faces,.001);assert.equal(q.ok,true);assert.equal(q.loops,1);assert.equal(q.traceLength,2*(i+4));}
 if(i===1){assert.equal(boundaryContact([{...single,edges:single.edges.slice(1)}],.001).ok,false);assert.equal(boundaryContact([single,single],.001).ok,false);assert.equal(boundaryContact([{...single,edges:[...single.edges,{...single.edges[0],id:99}]}],.001).ok,false);}
}
console.log('Extended analytic shells and noncircular boundary checks passed');
