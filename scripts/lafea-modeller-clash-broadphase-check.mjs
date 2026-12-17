import assert from 'node:assert/strict';
import {candidatePairs,gapLowerBound,validBounds} from '../src/app/modeller/clash-broadphase.js';
const key=(a,b)=>[a,b].sort().join(':');
const box=(x,y,z)=>[[x,y,z],[x+10,y+10,z+10]];
for(const n of [16,64,128]){
 const ids=Array.from({length:n},(_,i)=>'B'+i),bounds=new Map(ids.map((id,i)=>[id,box(i*14,0,0)]));
 const actual=[...candidatePairs(ids,bounds,5)].map(p=>key(...p)).sort();
 assert.deepEqual(actual,ids.slice(1).map((id,i)=>key(ids[i],id)).sort());
 assert.equal(actual.length,n-1);
}
const ids=['a','b','c','d','e'],bounds=new Map([['a',box(0,0,0)],['b',box(10,0,0)],['c',box(0,14,14)],['d',box(30,0,0)],['e',[[0,0,0],[NaN,1,1]]]]);
assert.equal(gapLowerBound(bounds.get('a'),bounds.get('c')),Math.sqrt(32));
assert.equal(gapLowerBound(bounds.get('a'),bounds.get('b')),0);
assert.equal(gapLowerBound(bounds.get('a'),bounds.get('e')),null);
assert.equal(validBounds([[2,0,0],[1,1,1]]),false);
for(const limit of [0,4,6,50]){
 const want=[];for(const [i,a] of ids.entries())for(const b of ids.slice(i+1)){
  const d=gapLowerBound(bounds.get(a),bounds.get(b));if(d===null||d<=limit)want.push(key(a,b));
 }
 assert.deepEqual([...candidatePairs(ids,bounds,limit)].map(p=>key(...p)).sort(),want.sort());
}
console.log('Three sparse sizes and four mixed-bound limits; conservative candidates match independent brute-force enumeration.');
