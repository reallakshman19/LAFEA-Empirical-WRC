import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-production-check.mjs';
export const FALSIFIERS=[
{name:'Critical: diameter mistaken for radius',covers:['M01-C1'],mutations:[{file:'src/app/modeller/engineering-template.js',find:"positive('hostOD')/2",replace:"positive('hostOD')"}]},
{name:'Critical: linked bore update bypassed',covers:['M01-C2'],mutations:[{file:'src/app/modeller/parameter-manager.js',find:'return linkedFeatureChanges(model,{...f,params:{...f.params,[key]:value}});',replace:"return [{type:'put',feature:{...f,params:{...f.params,[key]:value}}}];"}]},
{name:'Critical: free support counted as restrained',covers:['M02-C1'],mutations:[{file:'src/app/modeller/solver-intent.js',find:'restrained:v.fixed.length>0',replace:'restrained:true'}]},
{name:'Critical: case key not consumed',covers:['M03-C1'],mutations:[{file:'src/app/project/modeller-handoff.js',find:'storage.removeItem(key);',replace:'/* mutation: retain transfer */'}]},
{name:'General: no-op changes model',covers:['M01-G1'],mutations:[{file:'src/app/modeller/parameter-manager.js',find:'if(value===row.value)return [];',replace:"if(value===row.value)return [{type:'put'}];"}]},
{name:'General: comparison hides changes',covers:['M04-G1'],mutations:[{file:'src/app/modeller/model-comparison.js',find:".filter(([id,f])=>prior.has(id)&&JSON.stringify(f)!==JSON.stringify(prior.get(id)))",replace:".filter(()=>false)"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
