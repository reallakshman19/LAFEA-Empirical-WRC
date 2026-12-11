const positive=n=>Number.isFinite(n)&&n>0;
export function materialDefinition(p,inputs){
  if(inputs.length!==0||typeof p.grade!=='string'||!p.grade.trim()||typeof p.source!=='string'||!p.source.trim()||!positive(p.elasticModulus)||!positive(p.density)||!Number.isFinite(p.poissonRatio)||p.poissonRatio<=-1||p.poissonRatio>=.5)throw Error('Enter material grade, source, elastic modulus, Poisson ratio and density');
  return {kind:'material-definition',grade:p.grade.trim(),source:p.source.trim(),elasticModulus:p.elasticModulus,poissonRatio:p.poissonRatio,densityKgM3:p.density};
}
export function materialAssignment(p,inputs){
  if(inputs.length!==2||!['annular-sweep','sphere-shell','extended-shell','solid-recipe','engineering-region'].includes(inputs[0]?.kind)||inputs[1]?.kind!=='material-definition'||!positive(p.thickness))throw Error('Select body or region, material definition, and positive thickness');
  return {kind:'engineering-assignment',material:inputs[1].grade,thickness:p.thickness,targetKind:inputs[0].kind,properties:inputs[1]};
}
export function resolvedMaterialSettings(settings,assignments){
  const warnings=[],resolved={...settings};
  for(const [part,prefix] of [['host','host'],['attachment','tube']]){
    const choices=assignments.filter(a=>a.part===part);
    if(choices.length!==1||!choices[0].properties)continue;
    const {elasticModulus,poissonRatio}=choices[0].properties;
    if(resolved[prefix+'E']!==elasticModulus||resolved[prefix+'Nu']!==poissonRatio)warnings.push(part+': explicit referenced material replaces legacy elastic fields for physical shell preparation');
    resolved[prefix+'E']=elasticModulus;resolved[prefix+'Nu']=poissonRatio;
  }
  return {settings:resolved,warnings};
}
