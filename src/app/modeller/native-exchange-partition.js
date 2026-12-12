import {makeBox,makeCompound,cast,getOC,Face,measureShapeVolumeProperties,measureShapeSurfaceProperties} from 'replicad';
/** Exchange representation only: preserve exact original material and separate complementary native pieces. */
export function isEllipticalLineage(entry){return entry?.lineage?.host?.kind==='extended-shell'&&entry.lineage.host.family==='ellipsoid';}
/** Separate exchange witness: the crown-trimmed cylinder is not an ellipsoid
 * for drawing or analysis lineage. At the crown only, its circular footprint
 * and symmetric halves can be checked from the original analytic operands. */
export function ellipsoidCrownTrimExchange(placement,tube,host){
 if(placement?.op!=='place-on-surface'||tube?.op!=='solid-cylinder'||host?.kind!=='extended-shell'||host.family!=='ellipsoid')return null;
 const p=placement.params,{radius:a,length}=tube.params,{R,H}=host;
 if(!p?.origin||!p.axis||![...p.origin,...p.axis,p.angle,a,length,R,H].every(Number.isFinite))return null;
 const epsilon=Math.max(R,H)*Number.EPSILON*64,[x,y,start]=p.origin,end=start+length;
 if(Math.hypot(x,y)>epsilon||!(a>0&&a<R&&start>=0&&end>H&&end<=2*H))return null;
 if(Math.abs(p.angle)>64*Number.EPSILON&&Math.hypot(p.axis[0],p.axis[1])>64*Number.EPSILON)return null;
 const t=(a/R)**2;
 if(start>H*Math.sqrt(1-t))return null; // no shortened/partial final contact footprint
 const average=H*(2/3)*(-Math.expm1(1.5*Math.log1p(-t)))/t;
 const analyticVolume=Math.PI*a*a*(end-average);
 return Number.isFinite(analyticVolume)&&analyticVolume>0?{host,analyticVolume}:null;
}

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
// Intact ellipsoids have an exact analytic volume and two symmetric halves.
 // The 360-degree periodic native shape and the split halves can have different
 // OCCT integration errors; do not assume either whole-shape estimate is exact.
function measure(shape,face,relativeTolerance,analyticReference){
 if(!analyticReference){
  const props=face?measureShapeSurfaceProperties(shape):measureShapeVolumeProperties(shape);
  try{return face?props.area:props.volume;}finally{props.delete();}
 }
 const oc=getOC(),props=new oc.GProp_GProps_1();
 try{
  const accuracy=Math.min(1e-6,relativeTolerance/128);
  const error=oc.BRepGProp.VolumeProperties_2(shape.wrapped,props,accuracy,true,false);
  const value=props.Mass();
  if(!Number.isFinite(error)||error<0||!Number.isFinite(value))throw Error('Adaptive exchange measure unavailable');
  return value;
 }finally{props.delete();}
}
/** Sum of non-overlapping half-domain measures must preserve original source; no guessed repairs. */
export function checkPartition(reference,parts,relativeTolerance){
 if(!Number.isFinite(reference)||reference<=0||!parts.length||parts.some(x=>!Number.isFinite(x)||x<=0)||!Number.isFinite(relativeTolerance)||relativeTolerance<=0)throw Error('Invalid native partition measures');
 const actual=parts.reduce((n,x)=>n+x,0);
 if(Math.abs(actual-reference)>reference*relativeTolerance)throw Error('Native exchange partition does not conserve measure: source '+reference.toPrecision(10)+', pieces '+actual.toPrecision(10));
 return actual;
}
export function partitionNative(shape,entry,relativeTolerance,face=false){
 if(!isEllipticalLineage(entry))return [shape.clone()];
 const analyticReference=face?null:entry.lineage.analyticVolume??(entry.lineage.intactEllipsoid===true?entry.lineage.host.volume:null);
 const boxes=halfBoxes(entry),pieces=[],measures=[];
 const add=piece=>{
  let accepted=false;
  try{const value=measure(piece,face,relativeTolerance,analyticReference);if(value>0){pieces.push(piece);measures.push(value);accepted=true;}}
  finally{if(!accepted)piece.delete();}
 };
 try{
  for(const box of boxes){
   const part=common(shape,box);
   if(!part)continue;
   if(face){
    const faces=[];
    try{
     faces.push(...(part instanceof Face?[part.clone()]:part.faces));
     while(faces.length)add(faces.shift());
    }finally{for(const face of faces)face.delete();part.delete();}
   }else add(part);
  }
  if(analyticReference){
   if(measures.length!==2)throw Error('Intact ellipsoid exchange requires two complementary solids');
   for(const v of measures)checkPartition(analyticReference/2,[v],relativeTolerance);
  }
  checkPartition(analyticReference??measure(shape,face,relativeTolerance,null),measures,relativeTolerance);
  return pieces;
 }catch(error){for(const p of pieces)p.delete();throw error;}
 finally{for(const b of boxes)b.delete();}
}
export async function writePartitionedBody(shape,entry,tolerance,write){
 const exchangeEntry=entry.exchangePartition?{...entry,lineage:entry.exchangePartition}:entry;
 if(!isEllipticalLineage(exchangeEntry))return {step:await write(shape),exchangeRepresentation:'native-solid'};
 const pieces=partitionNative(shape,exchangeEntry,tolerance);let compound;
 try{
  // Replicad makeCompound consumes its operands; keep owned originals for cleanup.
  compound=makeCompound(pieces.map(piece=>piece.clone()));
  return {step:await write(compound),exchangeRepresentation:'native-complementary-solid-partition',partitionCount:pieces.length};
 }finally{compound?.delete();for(const piece of pieces)piece.delete();}
}
