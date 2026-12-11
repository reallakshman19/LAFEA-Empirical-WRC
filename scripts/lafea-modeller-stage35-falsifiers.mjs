import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-stage35-check.mjs';
export const FALSIFIERS=[
 {name:"Critical: inverted tetrahedron accepted",covers:['IMP-039'],mutations:[{file:"src/app/modeller/solid-mesh-audit.js",find:"const jac=dot(sub(b,a),cross(sub(c,a),sub(d,a)));",replace:"const jac=Math.abs(dot(sub(b,a),cross(sub(c,a),sub(d,a))));"}]},
 {name:"Critical: non-exterior face accepted",covers:['IMP-039'],mutations:[{file:"src/app/modeller/solid-mesh-audit.js",find:"!exterior.has(key)||boundary.has(key)",replace:"boundary.has(key)"}]},
 {name:"Critical: foreign region ownership accepted",covers:['IMP-039'],mutations:[{file:"src/app/modeller/solid-mesh-audit.js",find:"r.target!==mesh.bodyId",replace:"false"}]},
 {name:"General: volume error ignored",covers:['IMP-039'],mutations:[{file:"src/app/modeller/solid-mesh-audit.js",find:"volumeError>volumeRelativeTolerance",replace:"false"}]},
 {name:"General: missing exterior face ignored",covers:['IMP-039'],mutations:[{file:"src/app/modeller/solid-mesh-audit.js",find:"boundary.size!==exterior.size",replace:"false"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
