import {solidOperationNames} from './solid-operations.js';
export const fields=Object.freeze({
  annulus:[['outerRadius','Outer radius (mm)'],['thickness','Thickness (mm)']],
  'line-path':[['length','Length (mm)']],
  'arc-path':[['radius','Bend radius (mm)'],['angle','Bend angle (degrees)']],
  'sweep-annulus':[],
  'sphere-shell':[['outerRadius','Outer radius (mm)'],['thickness','Thickness (mm)']],
  'solid-box':[['x','X length (mm)'],['y','Y length (mm)'],['z','Z length (mm)']],
  'solid-cylinder':[['radius','Radius (mm)'],['length','Length (mm)']],
  'solid-sphere':[['radius','Radius (mm)']],
  translate:[['dx','X displacement (mm)'],['dy','Y displacement (mm)'],['dz','Z displacement (mm)']],
  rotate:[['ax','Axis X'],['ay','Axis Y'],['az','Axis Z'],['px','Pivot X (mm)'],['py','Pivot Y (mm)'],['pz','Pivot Z (mm)'],['angle','Angle (degrees)']],
  union:[],subtract:[],intersect:[],trim:[]
});
export const labels=Object.freeze({
  annulus:'Annular section','line-path':'Straight path','arc-path':'Circular path','sweep-annulus':'Sweep section along path','sphere-shell':'Spherical shell',
  'solid-box':'Solid box','solid-cylinder':'Solid cylinder','solid-sphere':'Solid sphere',translate:'Translate body',rotate:'Rotate body',union:'Union bodies',subtract:'Subtract tool',intersect:'Intersect bodies',trim:'Trim attachment to host'
});
export function referenceFields(op){
  if(op==='sweep-annulus')return [['Section',['annulus']],['Path',['line-path','arc-path']]];
  if(['translate','rotate'].includes(op))return [['Source body',solidOperationNames]];
  if(op==='trim')return [['Attachment body',solidOperationNames],['Host tool',solidOperationNames]];
  if(['union','subtract','intersect'].includes(op))return [['Target body',solidOperationNames],['Tool body',solidOperationNames]];
  return [];
}
