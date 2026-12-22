import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-licence-notice-check.mjs';
const notice='src/app/modeller/licences/notice.js';
export const FALSIFIERS=[
{name:'Critical kernel changed but the notice was not',covers:[],mutations:[{file:notice,find:"sha256:'2e07",replace:"sha256:'3e07"}]},
{name:'Critical wrong OCCT version named',covers:[],mutations:[{file:notice,find:"occt:'7.6.2'",replace:"occt:'7.8.1'"}]},
{name:'General package version out of date',covers:[],mutations:[{file:notice,find:"['three','0.170.0','MIT']",replace:"['three','0.169.0','MIT']"}]},
{name:'General bundled package not named',covers:[],mutations:[{file:notice,find:",['flatqueue','3.1.0','ISC']",replace:''}]},
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
