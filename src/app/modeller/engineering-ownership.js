/** Explicit engineering intent, not a solver override. */
export function engineeringAssignment(p,inputs){
  if(inputs.length!==1||!['annular-sweep','sphere-shell','solid-recipe','engineering-region'].includes(inputs[0]?.kind))throw Error('Select an engineering body or region');
  const material=typeof p.material==='string'?p.material.trim():'';
  if(!material||!Number.isFinite(p.thickness)||p.thickness<=0)throw Error('Explicit material identifier and positive thickness required');
  return {kind:'engineering-assignment',material,thickness:p.thickness,targetKind:inputs[0].kind};
}

export function engineeringSnapshot(document,values){
  const assignments=[],geometry=[],warnings=[],loadReferences=[],regionReferences=[],interfaces=[];
  const seen=new Map();
  for(const f of document.features){
    const v=values.get(f.id);
    if(!v){warnings.push(f.id+': unresolved feature');continue;}
    if(v.kind==='engineering-assignment'){
      const target=f.inputs[0];
      if(seen.has(target))warnings.push('Multiple assignments for '+target+'; no precedence assumed');
      seen.set(target,f.id);assignments.push({id:f.id,target,material:v.material,thicknessMm:v.thickness});
    }else if(['annular-sweep','sphere-shell','solid-recipe'].includes(v.kind))geometry.push({id:f.id,operation:f.op,inputs:f.inputs,definition:v});
    else if(v.kind==='engineering-region')regionReferences.push({id:f.id,inputs:f.inputs,definition:v});
    else if(v.kind==='weld-interface')interfaces.push({id:f.id,inputs:f.inputs,definition:v});
    else if(v.kind==='local-load')loadReferences.push({id:f.id,inputs:f.inputs,definition:v});
  }
  return {schema:'local-stress-engineering/1',revision:document.revision,units:{length:'mm',force:'N',stress:'MPa',moment:'N mm'},source:document,geometry,assignments,regionReferences,interfaces,loadReferences,warnings,limitations:['Source definitions only; no mesh, native face hashes or calculated results.','Assignments are persisted intent; existing analysis inputs remain explicit and are not silently overridden.']};
}
