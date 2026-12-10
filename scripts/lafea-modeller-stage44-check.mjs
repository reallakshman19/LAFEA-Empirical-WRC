import assert from 'node:assert/strict';
import {checkPartition,isEllipticalLineage} from '../src/app/modeller/native-exchange-partition.js';
const ell={lineage:{host:{kind:'extended-shell',family:'ellipsoid'}}};
assert.equal(isEllipticalLineage(ell),true);assert.equal(isEllipticalLineage({lineage:{host:{kind:'extended-shell',family:'cone'}}}),false);
for(let i=1;i<=100;i++){const ref=i*123.456;assert.equal(checkPartition(ref,[ref/2,ref/2],1e-9),ref);}
assert.throws(()=>checkPartition(100,[60,60],1e-6),/conserve/);
assert.throws(()=>checkPartition(100,[50],1e-6),/conserve/);
assert.throws(()=>checkPartition(100,[100,-1],1e-6),/Invalid/);
assert.throws(()=>checkPartition(100,[100],0),/Invalid/);
assert.throws(()=>checkPartition(100,[],1e-6),/Invalid/);
console.log('Native exchange partition arithmetic and explicit material scope passed');
