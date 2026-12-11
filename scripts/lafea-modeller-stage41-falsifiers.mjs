import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-stage41-check.mjs';
export const FALSIFIERS=[
 {name:"Critical: body-local IDs mistaken for shared nodes",covers:['IMP-043','IMP-044'],mutations:[{file:"src/app/modeller/shared-interface-audit.js",find:"bundle.nodeIdentity!=='assembly-global'",replace:"false"}]},
 {name:"Critical: wrong shared node coordinate",covers:['IMP-043','IMP-044'],mutations:[{file:"src/app/modeller/shared-interface-audit.js",find:"Math.hypot(...sub(p,q))>coordinateToleranceMm",replace:"false"}]},
 {name:"Critical: same-side tetrahedra",covers:['IMP-043','IMP-044'],mutations:[{file:"src/app/modeller/shared-interface-audit.js",find:"da*db>=0",replace:"false"}]},
 {name:"General: wrong declared interface triangle",covers:['IMP-043','IMP-044'],mutations:[{file:"src/app/modeller/shared-interface-audit.js",find:"shared.some(k=>!declared.has(k))",replace:"false"}]},
 {name:"General: full wall thickness as midpoint offset",covers:['IMP-043','IMP-044'],mutations:[{file:"src/app/modeller/native-midwall.js",find:"outer:value.section.outer-t/2",replace:"outer:value.section.outer-t"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
