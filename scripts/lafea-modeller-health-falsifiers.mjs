import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK = 'scripts/lafea-modeller-health-check.mjs';
const file = 'src/app/modeller/health-rules.js';
export const FALSIFIERS = [
  {name:'Accept invalid BRep', covers:['MP6-AC1'], mutations:[{file,find:"!valid || solids !== 1 ? 'invalid'",replace:"solids !== 1 ? 'invalid'"}]},
  {name:'Accept split solids', covers:['MP6-AC1'], mutations:[{file,find:"!valid || solids !== 1 ? 'invalid'",replace:"!valid ? 'invalid'"}]},
  {name:'Ignore small edges', covers:['MP6-AC1'], mutations:[{file,find:'minEdgeMm < thresholds.edgeMm',replace:'false'}]},
  {name:'Ignore small faces', covers:['MP6-AC1'], mutations:[{file,find:'minFaceMm2 < thresholds.faceMm2',replace:'false'}]},
  {name:'Ignore requested mesh size', covers:['MP6-AC2'], mutations:[{file,find:'const edgeMm = size / 2',replace:'const edgeMm = 0.5'}]}
];
if (isMain(import.meta.url)) runFalsifiers(CHECK,FALSIFIERS);
