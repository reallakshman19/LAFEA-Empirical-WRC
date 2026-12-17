import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-world-shell-check.mjs';
export const FALSIFIERS=[
{name:'Critical mesh node misses world translation',covers:[],mutations:[{file:'src/app/modeller/physical-shell.js',find:'node.position=add(origin,direction(node.position))',replace:'node.position=direction(node.position)'}]},
{name:'Critical interface offset not rotated',covers:[],mutations:[{file:'src/app/modeller/physical-shell.js',find:'pair.offset=direction(pair.offset)',replace:'pair.offset=pair.offset.map(v=>v)'}]},
{name:'Critical free-end wrench uses local axis',covers:[],mutations:[{file:'src/app/modeller/physical-shell.js',find:'loadAxis=direction(frame.normal)',replace:'loadAxis=frame.normal'}]},
{name:'General mismatched junction accepted',covers:[],mutations:[{file:'src/app/modeller/physical-shell.js',find:'if(Math.hypot(...sub(expected,load.reference))>1e-8*Math.max(1,Math.hypot(...expected)))',replace:'if(false)'}]},
{name:'General result page skips first row',covers:[],mutations:[{file:'src/app/modeller/clash-result-page.js',find:'rows.slice(index*size,(index+1)*size)',replace:'rows.slice(index*size+1,(index+1)*size)'}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
