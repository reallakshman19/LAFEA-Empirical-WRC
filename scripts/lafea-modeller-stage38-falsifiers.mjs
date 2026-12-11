import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-stage38-check.mjs';
export const FALSIFIERS=[
 {name:"Critical: same revision different document",covers:['IMP-042'],mutations:[{file:"src/app/modeller/mesh-handoff.js",find:"bundle.sourceBinding===current.sourceBinding",replace:"true"}]},
 {name:"Critical: incorrect native body volume",covers:['IMP-042'],mutations:[{file:"src/app/modeller/mesh-handoff.js",find:"sameMeasure(mesh.referenceVolumeMm3,body.volumeMm3)",replace:"true"}]},
 {name:"Critical: foreign physical root",covers:['IMP-042'],mutations:[{file:"src/app/modeller/mesh-handoff.js",find:"ref.root!==r.root",replace:"false"}]},
 {name:"General: missing expected region",covers:['IMP-042'],mutations:[{file:"src/app/modeller/mesh-handoff.js",find:"expectedRegions.some(r=>!mesh.regions.some(m=>m.id===r.id))",replace:"false"}]},
 {name:"General: falsely declare solver-ready",covers:['IMP-042'],mutations:[{file:"src/app/modeller/mesh-handoff.js",find:"solverReady:false,interfaceStatus:",replace:"solverReady:true,interfaceStatus:"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
