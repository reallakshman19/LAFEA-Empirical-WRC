import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-view-style-check.mjs';
const file='src/app/modeller/view-style.js';
export const FALSIFIERS=[
  {name:'Give every body the first colour',covers:['MP2-AC1'],mutations:[{file,find:'BODY_COLOURS[i%BODY_COLOURS.length]',replace:'BODY_COLOURS[0]'}]},
  {name:'Drop the model revision from the PNG name',covers:['MP2-AC5'],mutations:[{file,find:"'local-stress-model-r'+revision+'.png'",replace:"'local-stress-model.png'"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
