import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-stage44-check.mjs';
export const FALSIFIERS=[
 {name:"Critical: overlapping half material accepted",covers:['ISS-051'],mutations:[{file:"src/app/modeller/native-exchange-partition.js",find:"Math.abs(actual-reference)>reference*relativeTolerance",replace:"reference-actual>reference*relativeTolerance"}]},
 {name:"Critical: negative partition measure accepted",covers:['ISS-051'],mutations:[{file:"src/app/modeller/native-exchange-partition.js",find:"parts.some(x=>!Number.isFinite(x)||x<=0)",replace:"false"}]},
 {name:"Critical: missing partition silently accepted",covers:['ISS-051'],mutations:[{file:"src/app/modeller/native-exchange-partition.js",find:"const actual=parts.reduce((n,x)=>n+x,0);",replace:"const actual=parts.length===1?reference:parts.reduce((n,x)=>n+x,0);"}]},
 {name:"General: arbitrary host exchange altered",covers:['ISS-051'],mutations:[{file:"src/app/modeller/native-exchange-partition.js",find:"entry.lineage.host.family==='ellipsoid'",replace:"true"}]},
 {name:"General: zero tolerance accepted",covers:['ISS-051'],mutations:[{file:"src/app/modeller/native-exchange-partition.js",find:"relativeTolerance<=0",replace:"relativeTolerance<0"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
