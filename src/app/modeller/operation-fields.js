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
  'place-on-surface':[['station','Host station (0–1)'],['azimuth','Azimuth (degrees)'],['offset','Normal offset (mm)'],['inclination','Inclination (degrees)'],['roll','Roll (degrees)']],
  'weld-interface':[['intent','Attachment intent',['external','penetrating']],['weldType','Weld type',['fillet','groove']],['size','Weld size (mm)'],['tolerance','Geometry tolerance (mm)']],
  'engineering-region':[['family','Native host family',['pipe','elbow','sphere']],['role','Physical region',['inner','outer','start','end']],['tolerance','Region tolerance (mm)']],
  'trim-exterior':[],union:[],subtract:[],intersect:[],trim:[]
});
export const labels=Object.freeze({
  annulus:'Annular section','line-path':'Straight path','arc-path':'Circular path','sweep-annulus':'Sweep section along path','sphere-shell':'Spherical shell',
  'solid-box':'Solid box','solid-cylinder':'Solid cylinder','solid-sphere':'Solid sphere',translate:'Translate body',rotate:'Rotate body',union:'Union bodies',subtract:'Subtract tool',intersect:'Intersect bodies','weld-interface':'Weld interface','engineering-region':'Engineering region reference',trim:'Trim attachment by host material','place-on-surface':'Place on host surface','trim-exterior':'Trim outside host envelope'
});
export function referenceFields(op){
  if(op==='weld-interface')return [['Trimmed attachment',['trim-exterior']],['Physical host',['sweep-annulus','sphere-shell','subtract']]];
  if(op==='engineering-region')return [['Target body',solidOperationNames],['Native root',['sweep-annulus','sphere-shell']]];
  if(op==='sweep-annulus')return [['Section',['annulus']],['Path',['line-path','arc-path']]];
  if(['translate','rotate'].includes(op))return [['Source body',solidOperationNames]];
  if(['place-on-surface','trim-exterior'].includes(op))return [['Attachment body',solidOperationNames],['Native shell host',['sweep-annulus','sphere-shell']]];
  if(op==='trim')return [['Attachment body',solidOperationNames],['Host tool',solidOperationNames]];
  if(['union','subtract','intersect'].includes(op))return [['Target body',solidOperationNames],['Tool body',solidOperationNames]];
  return [];
}
