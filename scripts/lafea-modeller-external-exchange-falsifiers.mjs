import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-external-exchange-check.mjs';
export const FALSIFIERS=[
{name:'Critical imported oblique bore length detached',covers:[],mutations:[{file:'src/app/modeller/external-exchange.js',find:'patch(l.bore,{length:feature.params.length})',replace:'patch(l.bore,{length:l.bore.params.length})'}]},
{name:'Critical conflicting source identity accepted',covers:[],mutations:[{file:'src/app/modeller/external-exchange.js',find:'src.componentId!==wsrc?.componentId',replace:'false'}]},
{name:'Critical imported world frame no longer shared',covers:[],mutations:[{file:'src/app/modeller/external-exchange.js',find:'patch(l.world,changed)',replace:'patch(l.world,{})'}]},
{name:'General wrong engineering revision accepted',covers:[],mutations:[{file:'src/app/modeller/external-exchange.js',find:'packet.source?.revision!==packet.revision',replace:'false'}]},
{name:'General producer warning lost',covers:[],mutations:[{file:'src/app/modeller/external-exchange.js',find:'f.params.dxFExportWarnings.map(String)',replace:'[]'}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
