import {engineeringTemplate} from '../../src/app/modeller/engineering-template.js';
import {benchmarkModel,benchmarkInputs} from './attachment-edit-model.js';
import {createDocument,transact} from '../../src/app/modeller/document.js';

export function bentTrunnion(){
 return engineeringTemplate('trunnion-on-elbow',{...benchmarkInputs,prefix:'elbow-pilot',hostOD:220,hostWall:20,
  bendRadius:330,bendAngle:90,attachmentOD:60,attachmentWall:5,construction:'hollow',projection:75,overlap:25,
  padOutsideDiameter:'',padThickness:'',forceUnit:'N',momentUnit:'N·mm',Fx:500,Fy:-400,Fz:3000,
  Mx:-150000,My:-250000,Mz:-80000});
}
export function outsidePad(){
 const model=benchmarkModel(false),pad=model.features.find(f=>f.id==='a1-nozzle-pad-section');
 const diameter=1500;
 return transact(model,[{type:'put',feature:{...pad,params:{...pad.params,outerRadius:diameter/2,thickness:(diameter-benchmarkInputs.attachmentOD)/2}}}]);
}
export function incompleteCase(){
 const model=benchmarkModel(false),old=model.features.find(f=>f.op==='wrc-screen');
 const params={...old.params};delete params.designPressure;
 return createDocument(model.features.map(f=>f===old?{...old,params}:f),model.revision);
}
