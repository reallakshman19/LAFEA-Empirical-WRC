import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-stage31-check.mjs';
export const FALSIFIERS=[
 {name:"Critical: exterior trim inherits host instead of attachment",covers:['IMP-035','IMP-036','IMP-037'],mutations:[{file:"src/app/modeller/engineering-regions.js",find:"if(value.op==='trim-exterior')return lineage??null;",replace:"if(value.op==='trim-exterior')return dependencies[1]?.lineage??null;"}]},
 {name:"Critical: native STEP accepts a foreign worker's face",covers:['IMP-035','IMP-036','IMP-037'],mutations:[{file:"src/app/modeller/mesh-preparation.js",find:"if(!sameNativeSession(entry,observation))return null;",replace:""}]},
 {name:"Critical: stale native region generation",covers:['IMP-035','IMP-036','IMP-037'],mutations:[{file:"src/app/modeller/mesh-preparation.js",find:"observation.nativeGeneration!==entry.generation",replace:"false"}]},
 {name:"Critical: stale document revision",covers:['IMP-035','IMP-036','IMP-037'],mutations:[{file:"src/app/modeller/mesh-preparation.js",find:"document.revision===request.revision",replace:"true"}]},
 {name:"General: wrong physical region role",covers:['IMP-035','IMP-036','IMP-037'],mutations:[{file:"src/app/modeller/mesh-preparation.js",find:"observation.role!==request.role",replace:"false"}]},
 {name:"General: silently omit mesh size",covers:['IMP-035','IMP-036','IMP-037'],mutations:[{file:"src/app/modeller/mesh-preparation.js",find:"meshSizeMm:request.meshSizeMm,bodyIds:",replace:"meshSizeMm:null,bodyIds:"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
