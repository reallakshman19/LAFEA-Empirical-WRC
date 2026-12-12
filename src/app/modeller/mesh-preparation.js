import {sameNativeSession} from './region-face-ownership.js';

/** Explicit revision-scoped export, not a solver admission gate. */
export function preparationRequest({revision,bodyIds,idealization,meshSizeMm,format,includeShell,token}){
  if(!Number.isSafeInteger(revision)||revision<0||!Number.isSafeInteger(token)||token<1)throw Error('Invalid preparation request identity');
  if(!Array.isArray(bodyIds)||!bodyIds.length||bodyIds.some(id=>typeof id!=='string'||!id)||new Set(bodyIds).size!==bodyIds.length)throw Error('Select unique native bodies');
  if(!['solid','shell'].includes(idealization)||!['packet','step'].includes(format))throw Error('Select idealization and export format');
  if(meshSizeMm!==null&&(!Number.isFinite(meshSizeMm)||meshSizeMm<=0))throw Error('Mesh size must be positive or left unset');
  if(format==='step'&&bodyIds.length!==1)throw Error('Select one body for standalone STEP');
  return {revision,bodyIds:[...bodyIds],idealization,meshSizeMm,format,includeShell:includeShell===true&&idealization==='shell'&&format==='packet',token};
}
export function preparationMatches(request,response,document){
  return response?.token===request.token&&response.revision===request.revision&&document.revision===request.revision&&JSON.stringify(response.bodyIds)===JSON.stringify(request.bodyIds);
}
export function selectedRegionFaces(request,entry,observation,faces){
  if(!sameNativeSession(entry,observation))return null;
  if(!entry||observation?.state!=='resolved'||observation.target!==request.target||observation.root!==request.root||observation.role!==request.role||observation.nativeGeneration!==entry.generation)return null;
  const ids=observation.nativeFaceIds;
  if(!Array.isArray(ids)||!ids.length||ids.length!==observation.faceCount||new Set(ids).size!==ids.length)return null;
  const byId=new Map();
  for(const face of faces){if(byId.has(face.hashCode))return null;byId.set(face.hashCode,face);}
  return ids.every(id=>byId.has(id))?ids.map(id=>byId.get(id)):null;
}
export function shellMatchesSelectedBodies(mesh,selected,revision){
  const ids=Object.hasOwn(mesh,'physicalBodyIds')?mesh.physicalBodyIds:mesh.sourceIds;
  return mesh.sourceRevision===revision&&!!ids&&selected.has(ids.host)&&selected.has(ids.attachment);
}
export function preparationPacket(request,response,snapshot,shellMeshes=[]){
  if(!preparationMatches(request,response,snapshot))throw Error('Native preparation belongs to a different request or source revision');
  const selected=new Set(request.bodyIds),bodies=new Map(response.bodies.map(b=>[b.id,b]));
  if(response.bodies.length!==request.bodyIds.length||bodies.size!==request.bodyIds.length||request.bodyIds.some(id=>!bodies.has(id)))throw Error('Native preparation body set differs from request');
  const warnings=[...snapshot.warnings];
  for(const body of response.bodies){if(body.state!=='exported')warnings.push(body.id+': '+body.reason);else if(body.midwall?.state==='unresolved')warnings.push(body.id+' midpoint: '+body.midwall.reason);}
  for(const region of response.regions)if(region.state!=='exported')warnings.push(region.id+': '+region.reason);
  if(request.meshSizeMm===null)warnings.push('No mesh size supplied; downstream mesher requires explicit settings.');
  if(request.idealization==='shell')warnings.push('Native shell reference faces are separate from physical wall STEP bodies; clipped boundary and signed wall offsets do not establish structural coupling.');
  const prepared=shellMeshes.filter(m=>shellMatchesSelectedBodies(m,selected,request.revision));
  if(prepared.length!==shellMeshes.length)warnings.push('Shell artifacts outside the selected revision or body set were omitted.');
  return {schema:'local-stress-mesh-preparation/1',revision:request.revision,sourceBinding:snapshot.source?JSON.stringify(snapshot.source):null,units:snapshot.units,idealization:request.idealization,meshSizeMm:request.meshSizeMm,bodyIds:request.bodyIds,bodies:response.bodies,regions:response.regions,engineering:snapshot,shellPreparations:prepared,warnings,solverReady:false,limitations:['STEP bodies are native CAD inputs; individual region STEP faces require geometric matching in the receiving mesher.','No FE connectivity, solid element formulation, pressure application or structural coupling is inferred.','Optional existing shell preparations use their stated local analytical idealization; they are not generalized native BRep meshes.']};
}
