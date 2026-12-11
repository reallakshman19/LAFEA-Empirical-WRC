import {makeBox,makeCompound,cast,getOC,Face,measureShapeVolumeProperties,measureShapeSurfaceProperties} from 'replicad';
/** Exchange representation only: preserve exact original material and separate complementary native pieces. */
export function isEllipticalLineage(entry){return entry?.lineage?.host?.kind==='extended-shell'&&entry.lineage.host.family==='ellipsoid';}
export function forwardShape(shape,transform){
 const chain=[];for(let t=transform;t;t=t.previous)chain.push(t);
 let result=shape.clone();
 try{for(const t of chain.reverse()){const p=t.params;result=t.op==='translate'?result.translate(p.vector):result.rotate(p.angle,p.pivot,p.axis);}return result;}
 catch(error){result.delete();throw error;}
}
function halfBoxes(entry){
 const {R,H}=entry.lineage.host,transform=entry.lineage.transform;
 const boxes=[makeBox([-2*R,-2*R,-2*H],[0,2*R,2*H]),makeBox([0,-2*R,-2*H],[2*R,2*R,2*H])];
 try{return boxes.map(b=>forwardShape(b,transform));}finally{for(const b of boxes)b.delete();}
}
function common(a,b){
 const oc=getOC(),progress=new oc.Message_ProgressRange_1();let op;
 try{op=new oc.BRepAlgoAPI_Common_3(a.wrapped,b.wrapped,progress);op.Build(progress);
  if(!op.IsDone())throw Error('Native exchange partition failed');
  const raw=op.Shape();try{return raw.IsNull()?null:cast(raw);}finally{raw.delete();}
 }finally{op?.delete();progress.delete();}
}
function measure(shape,face){const props=face?measureShapeSurfaceProperties(shape):measureShapeVolumeProperties(shape);try{return face?props.area:props.volume;}finally{props.delete();}}
/** Sum of non-overlapping half-domain measures must preserve original source; no guessed repairs. */
export function checkPartition(reference,parts,relativeTolerance){
 if(!Number.isFinite(reference)||reference<=0||!parts.length||parts.some(x=>!Number.isFinite(x)||x<=0)||!Number.isFinite(relativeTolerance)||relativeTolerance<=0)throw Error('Invalid native partition measures');
 const actual=parts.reduce((n,x)=>n+x,0);
 if(Math.abs(actual-reference)>reference*relativeTolerance)throw Error('Native exchange partition does not conserve measure');
 return actual;
}
export function partitionNative(shape,entry,relativeTolerance,face=false){
 if(!isEllipticalLineage(entry))return [shape.clone()];
 const boxes=halfBoxes(entry),pieces=[];
 try{
  for(const box of boxes){
   const part=common(shape,box);
   if(!part)continue;
   if(face){try{const faces=part instanceof Face?[part.clone()]:part.faces;for(const f of faces){if(measure(f,true)>0)pieces.push(f);else f.delete();}}finally{part.delete();}}
   else if(measure(part,false)>0)pieces.push(part);else part.delete();
  }
  checkPartition(measure(shape,face),pieces.map(p=>measure(p,face)),relativeTolerance);
  return pieces;
 }catch(error){for(const p of pieces)p.delete();throw error;}
 finally{for(const b of boxes)b.delete();}
}
export async function writePartitionedBody(shape,entry,tolerance,write){
 if(!isEllipticalLineage(entry))return {step:await write(shape),exchangeRepresentation:'native-solid'};
 const pieces=partitionNative(shape,entry,tolerance);let compound;
 try{
  // Replicad makeCompound consumes its operands; keep owned originals for cleanup.
  compound=makeCompound(pieces.map(piece=>piece.clone()));
  return {step:await write(compound),exchangeRepresentation:'native-complementary-solid-partition',partitionCount:pieces.length};
 }finally{compound?.delete();for(const piece of pieces)piece.delete();}
}
