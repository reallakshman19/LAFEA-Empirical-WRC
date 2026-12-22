import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-feature-marks-check.mjs';
const contact='src/app/modeller/attachment-contact.js',marks='src/app/modeller/selection-marks.js',frames='src/app/modeller/display-frames.js',preview='src/app/modeller/assembly-preview.js';
export const FALSIFIERS=[
{name:'Critical gap sign reversed',covers:[],mutations:[{file:contact,find:'.map(h=>-h)',replace:'.map(h=>h)'}]},
{name:'Critical floating attachment not reported',covers:[],mutations:[{file:contact,find:"['full','unknown'].includes(contact.state)",replace:"['full','unknown','clear'].includes(contact.state)"}]},
{name:'Critical host measured at its inner wall',covers:[],mutations:[{file:contact,find:'Math.hypot(x,y)<=host.section.outer',replace:'Math.hypot(x,y)<=host.section.inner'}]},
{name:'Critical suggested offset rounded away from the host',covers:[],mutations:[{file:contact,find:'Math.floor((params.offset',replace:'Math.ceil((params.offset'}]},
{name:'Critical base past the pipe end accepted',covers:[],mutations:[{file:contact,find:'z<=host.path.length&&',replace:''}]},
{name:'General placement has no mark',covers:[],mutations:[{file:marks,find:"value.op==='place-on-surface'){\n",replace:"value.op==='place-on-surface'){return [];\n"}]},
{name:'General body shown before it is placed',covers:[],mutations:[{file:frames,find:'frame:compose(next.frame,stepFrame(value))',replace:'frame:next.frame'}]},
{name:'General preview shows the bore tool',covers:[],mutations:[{file:preview,find:'drafts.filter(d=>!d.tool)',replace:'drafts.slice()'}]},
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
