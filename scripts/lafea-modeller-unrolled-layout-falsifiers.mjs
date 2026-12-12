import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-unrolled-layout-check.mjs';
export const FALSIFIERS=[
{name:'Critical stale result accepted from another document',covers:[],mutations:[{file:'src/app/modeller/vessel-layout-model.js',find:'store?.source===doc?store.entries:new Map()',replace:'store?.entries??new Map()'}]},
{name:'Critical combined placement loses azimuth',covers:[],mutations:[{file:'src/app/modeller/vessel-layout-model.js',find:'azimuth:location.angle',replace:'azimuth:placement.params.azimuth'}]},
{name:'Critical rectangular axes not swapped',covers:[],mutations:[{file:'src/app/modeller/rectangular-attachment.js',find:'quarter%2?{length:rect.width,width:rect.length}',replace:'quarter%2?{length:rect.length,width:rect.width}'}]},
{name:'General spacing uses outer rather than mean radius',covers:[],mutations:[{file:'src/app/modeller/vessel-layout-model.js',find:'edgeGap(feet[a],feet[b],rule.Rm)',replace:'edgeGap(feet[a],feet[b],cases[0].shellOutsideDiameter/2)'}]},
{name:'General incompatible pressure bases shown together',covers:[],mutations:[{file:'src/app/modeller/vessel-layout-model.js',find:'if(bases.size>1)',replace:'if(false)'}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
