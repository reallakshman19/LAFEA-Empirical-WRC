import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-assembly-ownership-check.mjs';
export const FALSIFIERS=[
{name:'Critical duplicate bore ownership',covers:[],mutations:[{file:'src/app/modeller/assembly-ownership.js',find:'counts.get(l[role].id)>1',replace:'false'}]},
{name:'Critical reverse bore dimension',covers:[],mutations:[{file:'src/app/modeller/assembly-links.js',find:'thickness:r-inner',replace:'thickness:inner'}]},
{name:'Critical wrong seam clearance',covers:[],mutations:[{file:'src/app/modeller/host-seam.js',find:'-b.w));',replace:'+b.w));'}]},
{name:'General draft omits selected body',covers:[],mutations:[{file:'src/app/modeller/assembly-preview.js',find:'some(id=>ids.has(id))',replace:'some(()=>false)'}]},
{name:'General copy retains old azimuth',covers:[],mutations:[{file:'src/app/modeller/assembly-copy.js',find:'prefix,station,azimuth,offset:p.offset',replace:'prefix,station,azimuth:p.azimuth,offset:p.offset'}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
