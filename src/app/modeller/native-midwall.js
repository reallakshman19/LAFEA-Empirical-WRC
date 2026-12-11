/** Native unmodified constant normal-thickness shell only. No inferred trimmed surface. */
export function nativeMidwall(value){
 if(value?.kind==='annular-sweep'){
  const t=value.section.outer-value.section.inner;
  return {thicknessMm:t,reference:{...value,section:{...value.section,outer:value.section.outer-t/2}}};
 }
 if(value?.kind==='sphere-shell'){
  const t=value.outer-value.inner;
  return {thicknessMm:t,reference:{...value,outer:value.outer-t/2}};
 }
 if(value?.kind==='extended-shell'){
  const t=value.thickness;
  if(value.family==='cone')return {thicknessMm:t,reference:{...value,r0:(value.r0+value.i0)/2,r1:(value.r1+value.i1)/2}};
  if(value.family==='torisphere')return {thicknessMm:t,reference:{...value,R:value.R-t/2,C:value.C-t/2,K:value.K-t/2}};
  if(value.family==='ellipsoid')return {reason:'Unequal inner and outer axes require a variable-normal-thickness midsurface; not inferred.'};
 }
 return {reason:'Only unmodified native uniform-wall roots are supported; final trimmed or opened shell cannot inherit an uncut midsurface.'};
}
