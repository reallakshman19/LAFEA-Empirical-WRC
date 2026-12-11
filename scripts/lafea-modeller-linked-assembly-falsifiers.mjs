import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-linked-assembly-check.mjs';
export const FALSIFIERS=[
{name:'Critical: leave bore diameter stale',covers:['M01-R'],mutations:[{file:'src/app/modeller/assembly-links.js',find:'radius:r-p.thickness',replace:'radius:r'}]},
{name:'Critical: discard azimuth during combined placement',covers:['M01-R'],mutations:[{file:'src/app/modeller/assembly-links.js',find:"['station','azimuth','offset','inclination','roll'].filter(changed)",replace:"['station','offset','inclination','roll'].filter(changed)"}]},
{name:'Critical: cut each nozzle from the original wall',covers:['M02-R'],mutations:[{file:'src/app/modeller/assembly-recipes.js',find:"[previous,borePlacement]",replace:"[spec.host,borePlacement]"}]},
{name:'General: scale station with host length',covers:['M01-R'],mutations:[{file:'src/app/modeller/assembly-links.js',find:'{station:x/L}',replace:'{station:placement.params.station}'}]},
{name:'General: preserve deleted cut instead of bypassing it',covers:['M02-R'],mutations:[{file:'src/app/modeller/assembly-links.js',find:'input===cut.id?cut.inputs[0]:input',replace:'input'}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
