import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-world-handoff-check.mjs';
export const FALSIFIERS=[
{name:'Critical multiple world hosts silently admitted',covers:[],mutations:[{file:'src/app/modeller/external-exchange.js',find:'if(hosts.length>1)throw Error(',replace:'if(false)throw Error('}]},
{name:'Critical stale physical cut accepted',covers:[],mutations:[{file:'src/app/modeller/physical-shell-source.js',find:'hostWorld.inputs[0]!==weld.inputs[1]||',replace:''}]},
{name:'Critical incorrect world attachment accepted',covers:[],mutations:[{file:'src/app/modeller/physical-shell-source.js',find:'||attachmentWorld.inputs[0]!==trim.id',replace:''}]},
{name:'General stale revision accepted',covers:[],mutations:[{file:'src/app/modeller/mesh-preparation.js',find:'mesh.sourceRevision===revision&&',replace:''}]},
{name:'General missing selected attachment accepted',covers:[],mutations:[{file:'src/app/modeller/mesh-preparation.js',find:'&&selected.has(ids.attachment)',replace:''}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
