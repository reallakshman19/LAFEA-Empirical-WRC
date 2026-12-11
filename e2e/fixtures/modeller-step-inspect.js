import {importSTEP,measureShapeVolumeProperties,measureShapeSurfaceProperties,setOC} from 'replicad';
import initOC from 'replicad-opencascadejs/src/replicad_single.js';
import wasmUrl from 'replicad-opencascadejs/src/replicad_single.wasm?url';
let ready;
export async function inspectNativeSTEP(step,kind){
  ready??=initOC({locateFile:()=>wasmUrl}).then(oc=>setOC(oc));await ready;
  const shape=await importSTEP(new Blob([step],{type:'application/STEP'}));
  try{
    const props=kind==='volume'?measureShapeVolumeProperties(shape):measureShapeSurfaceProperties(shape);
    try{return kind==='volume'?{volume:props.volume}:{area:props.area};}finally{props.delete();}
  }finally{shape.delete();}
}
