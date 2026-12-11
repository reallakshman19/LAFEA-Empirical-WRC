import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-clash-broadphase-check.mjs';
export const FALSIFIERS=[
{name:'Critical touching boxes excluded',covers:[],mutations:[{file:'src/app/modeller/clash-broadphase.js',find:'gapLowerBound(a.b,b.b)<=limit',replace:'gapLowerBound(a.b,b.b)<limit'}]},
{name:'Critical missing native bounds silently dropped',covers:[],mutations:[{file:'src/app/modeller/clash-broadphase.js',find:'for(const b of good)yield [a.id,b.id];',replace:'for(const b of [])yield [a.id,b.id];'}]},
{name:'Critical sweep discards potential near neighbour',covers:[],mutations:[{file:'src/app/modeller/clash-broadphase.js',find:'b.b[0][0]-a.b[1][0]>limit',replace:'b.b[0][0]-a.b[0][0]>limit'}]},
{name:'General invalid inverted bounding box accepted',covers:[],mutations:[{file:'src/app/modeller/clash-broadphase.js',find:'b[0].every((v,i)=>v<=b[1][i])',replace:'true'}]},
{name:'General wrong spatial distance metric',covers:[],mutations:[{file:'src/app/modeller/clash-broadphase.js',find:'Math.hypot(...a[0].map',replace:'Math.max(...a[0].map'}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
