import assert from 'node:assert/strict';
import {classifyClash} from '../src/app/modeller/clash-classification.js';
const settings={volumeToleranceMm3:.01,clearanceMm:5,contactToleranceMm:.001};
for(const [v,d,state] of [[100,0,'interference'],[.02,0,'interference'],[.005,0,'below-volume-tolerance'],[0,0,'contact'],[0,.0005,'contact'],[0,1,'clearance-warning'],[0,4.99,'clearance-warning'],[0,5,'separated'],[0,6,'separated'],[0,100,'separated']])assert.equal(classifyClash(v,d,settings),state);
for(const bad of [-1,NaN,Infinity])assert.throws(()=>classifyClash(bad,1,settings),/Invalid/);
assert.equal(classifyClash(1,0,{...settings,volumeToleranceMm3:2}),'below-volume-tolerance');
assert.equal(classifyClash(0,6,{...settings,clearanceMm:7}),'clearance-warning');
assert.equal(classifyClash(0,.02,{...settings,contactToleranceMm:.1}),'contact');
console.log('Native advisory classifier: interference, tolerance, contact, clearance and invalid-input boundaries.');
