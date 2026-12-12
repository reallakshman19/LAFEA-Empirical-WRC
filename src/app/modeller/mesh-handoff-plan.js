const solidPacketName='local-stress-mesh-preparation.json',solidOutput='mesh-output';

/** Build a non-executing recipe from explicit settings and the actual exported packet. */
export function solidMeshCommand(packet,{extraSizes,distanceTolerance,measureTolerance}) {
  if(packet?.schema!=='local-stress-mesh-preparation/1'||packet.idealization!=='solid'||packet.units?.length!=='mm')
    throw Error('The solid Gmsh command requires a millimetre STEP + engineering JSON packet.');
  if(!packet.bodies.some(body=>body.state==='exported'))throw Error('No native body was exported.');
  const extra=extraSizes.trim().split(/[\s,]+/u).filter(Boolean).map(Number);
  const sizes=[packet.meshSizeMm,...extra], positive=x=>Number.isFinite(x)&&x>0;
  if(!sizes.every(positive)||new Set(sizes).size!==sizes.length)throw Error('Enter distinct positive base mesh sizes.');
  const distance=Number(distanceTolerance),measure=Number(measureTolerance);
  if(![distance,measure].every(positive))throw Error('Enter both positive Gmsh matching tolerances.');
  const local=packet.localSizing??[];
  if(local.length>1)throw Error('Configure one local refinement region for this command.');
  const ratio=local.length?local[0].sizeMm/sizes[0]:null;
  if(ratio!==null&&(!Number.isFinite(ratio)||ratio<=0||ratio>=1))throw Error('Local mesh size must be smaller than the base size.');
  const args=['tools/lafea-mesh/native_solid_mesh.py',solidPacketName,'--output',solidOutput,
    '--sizes',...sizes.map(String),'--distance-tolerance-mm',String(distance),'--measure-relative-tolerance',String(measure)];
  if(sizes.length>1&&ratio!==null)args.push('--local-size-ratio',String(ratio));
  const returns=sizes.map((sizeMm,index)=>{
    const folder='mesh-return-density-'+String(index).padStart(2,'0');
    const args=['tools/lafea-mesh/pack_mesh_handoff.py',solidPacketName,solidOutput,'--output',folder,'--density-index',String(index)];
    return {sizeMm,folder,args,text:['python',...args].join(' ')};
  });
  return {args,text:['python',...args].join(' '),sizes,localSizes:ratio===null?[]:sizes.map(size=>size*ratio),returns};
}
