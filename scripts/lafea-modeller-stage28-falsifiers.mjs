import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-stage28-check.mjs';
const g='src/app/modeller/engineering-regions.js',n='src/app/modeller/feature-navigation.js';
export const FALSIFIERS=[
 {name:'Critical: cross-root union inherits wrong ownership',covers:['IMP-030'],mutations:[{file:g,find:'lineage.root!==other.root',replace:'false'}]},
 {name:'Critical: different frame union inherits wrong ownership',covers:['IMP-030'],mutations:[{file:g,find:'JSON.stringify(lineage.transform??null)!==JSON.stringify(other.transform??null)',replace:'false'}]},
 {name:'Critical: deletion misses transitive dependents',covers:['IMP-031'],mutations:[{file:n,find:'index.users.get(queue[cursor])',replace:'index.users.get(root)'}]},
 {name:'General: trim loses original support',covers:['IMP-030'],mutations:[{file:g,find:"if(value.op==='trim')return lineage??null;",replace:"if(value.op==='trim')return null;"}]},
 {name:'General: deletion omits selected source',covers:['IMP-031'],mutations:[{file:n,find:"return queue.map(id=>({type:'remove',id}));",replace:"return queue.slice(1).map(id=>({type:'remove',id}));"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
