const positive=n=>Number.isFinite(n)&&n>0;
export function materialDefinition(p,inputs){
  if(inputs.length!==0)throw Error('A material definition does not take feature inputs.');
  if(typeof p.grade!=='string'||!p.grade.trim())throw Error('Enter a material name.');
  if(typeof p.source!=='string'||!p.source.trim())throw Error('Enter the property source and its temperature basis.');
  if(!positive(p.elasticModulus))throw Error('Elastic modulus must be more than 0.');
  if(!Number.isFinite(p.poissonRatio)||p.poissonRatio<=-1||p.poissonRatio>=.5)throw Error('Poisson ratio must be greater than -1 and less than 0.5.');
  const densityKgM3=p.density==null||p.density===''?null:p.density;
  if(densityKgM3!==null&&!positive(densityKgM3))throw Error('Enter a positive density or leave it blank.');
  return {kind:'material-definition',grade:p.grade.trim(),source:p.source.trim(),elasticModulus:p.elasticModulus,poissonRatio:p.poissonRatio,densityKgM3};
}
export function materialAssignment(p,inputs){
  if(inputs.length!==2||!['annular-sweep','sphere-shell','extended-shell','solid-recipe','engineering-region'].includes(inputs[0]?.kind)||inputs[1]?.kind!=='material-definition'||!positive(p.thickness))throw Error('Select body or region, material definition, and positive thickness');
  return {kind:'engineering-assignment',material:inputs[1].grade,thickness:p.thickness,targetKind:inputs[0].kind,properties:inputs[1]};
}
export function resolvedMaterialSettings(settings,assignments,copies=[]){
  const warnings=[],resolved={...settings};
  for(const [part,prefix] of [['host','host'],['attachment','tube']]){
    const choices=assignments.filter(a=>a.part===part);
    if(choices.length!==1||!choices[0].properties)continue;
    if(copies.some(c=>c.scope===part)){warnings.push(part+': explicit analysis copy or manual edit takes precedence over the linked body assignment');continue;}
    const {elasticModulus,poissonRatio}=choices[0].properties;
    if(resolved[prefix+'E']!==elasticModulus||resolved[prefix+'Nu']!==poissonRatio)warnings.push(part+': explicit referenced material replaces legacy elastic fields for physical shell preparation');
    resolved[prefix+'E']=elasticModulus;resolved[prefix+'Nu']=poissonRatio;
  }
  return {settings:resolved,warnings};
}

export const materialCopyFields=Object.freeze({
  'physical-shell':{host:{label:'Host material',keys:['hostE','hostNu']},attachment:{label:'Attachment material',keys:['tubeE','tubeNu']}},
  'legacy-fe':{reference:{label:'Shell FE material',keys:['elasticModulus','poissonRatio']}},
});

export function materialCopy(materialId,material,sourceRevision){
  return {materialId,grade:material.grade,source:material.source,elasticModulus:material.elasticModulus,poissonRatio:material.poissonRatio,densityKgM3:material.densityKgM3,sourceRevision};
}

/** A saved copy is evidence, never a live link or an automatic material update. */
export function materialCopyEvidence(feature,values){
  const scopes=Object.hasOwn(materialCopyFields,feature.op)?materialCopyFields[feature.op]:{};
  return Object.entries(scopes).flatMap(([scope,{keys:[e,nu]}])=>{
    const copy=feature.params.materialCopies?.[scope];
    if(!copy||typeof copy.materialId!=='string'||!copy.materialId||typeof copy.grade!=='string'||!copy.grade.trim()||typeof copy.source!=='string'||!copy.source.trim()||!positive(copy.elasticModulus)||!Number.isFinite(copy.poissonRatio)||copy.poissonRatio<=-1||copy.poissonRatio>=.5||!(copy.densityKgM3===null||positive(copy.densityKgM3))||!Number.isSafeInteger(copy.sourceRevision)||copy.sourceRevision<0)return [];
    const {materialId,grade,source,elasticModulus,poissonRatio,densityKgM3,sourceRevision}=copy;
    const current=values.get(materialId);
    const same=current?.kind==='material-definition'&&current.grade===grade&&current.source===source&&current.elasticModulus===elasticModulus&&current.poissonRatio===poissonRatio&&current.densityKgM3===densityKgM3;
    const effective={elasticModulus:feature.params[e],poissonRatio:feature.params[nu]};
    const matches=elasticModulus===effective.elasticModulus&&poissonRatio===effective.poissonRatio;
    const state=same?(matches?'copied':'overridden'):(matches?'source-changed':'source-changed-and-overridden');
    return [{scope,materialId,grade,source,elasticModulus,poissonRatio,densityKgM3,sourceRevision,effective,state}];
  });
}
