import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-stage29-check.mjs';
const file='src/app/modeller/region-cache.js';
export const FALSIFIERS=[
 {name:'Critical: ignore native attachment generation',covers:['IMP-033'],mutations:[{file,find:'[id,current.get(id)?.generation??null]',replace:'[id,id]'}]},
 {name:'Critical: omit physical host ownership',covers:['IMP-033'],mutations:[{file,find:'request.target,request.root,request.host,request.attachment',replace:'request.target,request.root,request.attachment'}]},
 {name:'Critical: omit inspection parameters',covers:['IMP-033'],mutations:[{file,find:'JSON.stringify([request,ids.map',replace:'JSON.stringify([request.id,ids.map'}]},
 {name:'General: cache transient unresolved result',covers:['IMP-033'],mutations:[{file,find:"if(result.state!=='unresolved')cache.set",replace:'if(true)cache.set'}]},
 {name:'General: reuse stale cache entry',covers:['IMP-033'],mutations:[{file,find:'old?.key===key',replace:'!!old'}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
