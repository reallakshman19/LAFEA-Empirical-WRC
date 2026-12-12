import {engineeringTemplate} from '../../src/app/modeller/engineering-template.js';
import {EXAMPLE_CASES} from '../../src/app/wrc/wrc-calc.js';
export const sourceCase=EXAMPLE_CASES.PAD_36IN;
const l=sourceCase.loads;
export const benchmarkInputs={prefix:'a1-nozzle',hostOD:sourceCase.shellOutsideDiameter,hostWall:sourceCase.shellThickness,
 hostLength:12000,station:.5,azimuth:0,projection:550,overlap:125,attachmentOD:sourceCase.attachmentOutsideDiameter,attachmentWall:16,
 padOutsideDiameter:sourceCase.padOutsideDiameter,padThickness:sourceCase.padThickness,weldType:'fillet',weldSize:6,
 tolerance:.001,createRegions:true,Fx:l.Vl,Fy:-l.Vc,Fz:l.P,Mx:-l.Mc,My:-l.Ml,Mz:-l.Mt,
 pressure:sourceCase.designPressure,corrosionAllowance:sourceCase.corrosionAllowance,pressureMethod:'THIN',coordinate:'LINEAR_GAMMA',
 forceUnit:sourceCase.forceUnit,momentUnit:sourceCase.momentUnit,Kn:sourceCase.Kn??1,Kb:sourceCase.Kb??1,thrustBasis:'excluded'};
export const benchmarkModel=geometryOnly=>engineeringTemplate('nozzle-on-pipe',{...benchmarkInputs,geometryOnly});
