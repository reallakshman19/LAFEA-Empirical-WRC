import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-stage30-check.mjs';
const file='src/app/modeller/region-face-ownership.js';
export const FALSIFIERS=[
 {name:"Critical: wrong target inherits native region",covers:['IMP-034'],mutations:[{file,find:"observation.target!==request.target",replace:"false"}]},
 {name:"Critical: foreign worker session accepted",covers:['IMP-034'],mutations:[{file,find:"if(!sameNativeSession(body,observation))return fail",replace:"if(false)return fail"}]},
 {name:"Critical: stale native generation accepted",covers:['IMP-034'],mutations:[{file,find:"body.generation!==observation.nativeGeneration)return fail",replace:"false)return fail"}]},
 {name:"Critical: promote mismatched display area",covers:['IMP-034'],mutations:[{file,find:"if(!areaMatches)return",replace:"if(false)return"}]},
 {name:"Critical: unrelated face claimed",covers:['IMP-034'],mutations:[{file,find:"if(!ids.every(id=>byId.has(id)))return fail('unresolved','A native region face has no current display association');",replace:"if(!ids.every(id=>byId.has(id)))return {...record,state:'mapped',displayFaces:[]};"}]},
 {name:"General: duplicate native membership accepted",covers:['IMP-034'],mutations:[{file,find:"||new Set(ids).size!==ids.length",replace:""}]},
 {name:"General: stale export revision",covers:['IMP-034'],mutations:[{file,find:"sourceRevision:document.revision",replace:"sourceRevision:0"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
