import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-stage43-check.mjs';
export const FALSIFIERS=[
 {name:"Critical: missing native root accepted",covers:['IMP-049'],mutations:[{file:"src/app/modeller/shell-reference.js",find:"!root||!entry.lineage.root",replace:"!root"}]},
 {name:"Critical: modified wall inherits uncut surface",covers:['IMP-049'],mutations:[{file:"src/app/modeller/shell-reference.js",find:"clipToMaterial:entry.value!==root",replace:"clipToMaterial:false"}]},
 {name:"Critical: wrong ellipsoid inner intersection",covers:['IMP-049'],mutations:[{file:"src/app/modeller/shell-reference.js",find:"innerOffsetMm=intersect(source.r,source.h)",replace:"innerOffsetMm=intersect(source.R,source.H)"}]},
 {name:"General: wrong average reference axis",covers:['IMP-049'],mutations:[{file:"src/app/modeller/shell-reference.js",find:"R:(root.R+root.r)/2",replace:"R:root.R"}]},
 {name:"General: incorrect physical wall thickness",covers:['IMP-049'],mutations:[{file:"src/app/modeller/shell-reference.js",find:"thicknessMm:outerOffsetMm-innerOffsetMm",replace:"thicknessMm:outerOffsetMm+innerOffsetMm"}]}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
