import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-clash-check.mjs';
export const FALSIFIERS=[
{name:'Critical positive interference classified clear',covers:[],mutations:[{file:'src/app/modeller/clash-classification.js',find:"return 'interference'",replace:"return 'separated'"}]},
{name:'Critical sub-tolerance overlap treated as clear',covers:[],mutations:[{file:'src/app/modeller/clash-classification.js',find:"return 'below-volume-tolerance'",replace:"return 'separated'"}]},
{name:'Critical contact classified separated',covers:[],mutations:[{file:'src/app/modeller/clash-classification.js',find:"return 'contact'",replace:"return 'separated'"}]},
{name:'General exact minimum clearance classified warning',covers:[],mutations:[{file:'src/app/modeller/clash-classification.js',find:'distanceMm<clearanceMm',replace:'distanceMm<=clearanceMm'}]},
{name:'General invalid measurement accepted',covers:[],mutations:[{file:'src/app/modeller/clash-classification.js',find:'Number.isFinite(v)&&v>=0',replace:'true'}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
