import {solidOperationNames} from './solid-operations.js';
import {feNumericFields} from './legacy-fe.js';
import {physicalShellFields} from './physical-shell.js';
import {FORCE_UNITS,MOMENT_UNITS} from '../wrc/wrc-units.js';
export const fields=Object.freeze({
  annulus:[['outerRadius','Outer radius (mm)'],['thickness','Thickness (mm)']],
  'line-path':[['length','Length (mm)']],
  'arc-path':[['radius','Bend radius (mm)'],['angle','Bend angle (degrees)']],
  'sweep-annulus':[],
  'sphere-shell':[['outerRadius','Outer radius (mm)'],['thickness','Thickness (mm)']],
  'cone-shell':[['startRadius','Start outer radius (mm)'],['endRadius','End outer radius (mm)'],['length','Axial length (mm)'],['thickness','Normal wall thickness (mm)']],
  'ellipsoid-head':[['outerRadius','Outer equatorial radius (mm)'],['outerDepth','Outer crown depth (mm)'],['innerRadius','Inner equatorial radius (mm)'],['innerDepth','Inner crown depth (mm)']],
  'torisphere-head':[['rimRadius','Outer rim radius (mm)'],['crownRadius','Outer crown radius (mm)'],['knuckleRadius','Outer knuckle radius (mm)'],['thickness','Normal wall thickness (mm)']],
  'solid-box':[['x','X length (mm)'],['y','Y length (mm)'],['z','Z length (mm)']],
  'solid-cylinder':[['radius','Radius (mm)'],['length','Length (mm)']],
  'solid-sphere':[['radius','Radius (mm)']],
  'profile-check':[['checks','Constraint checks (JSON; zero-based vertices)','text'],['tolerance','Constraint residual tolerance (mm)']],
  'curved-profile-extrude':[['segments','Closed line and arc segments (JSON, mm)','text'],['depth','Extrusion depth (mm)']],
  'rounded-rectangle-extrude':[['width','Rounded profile width (mm)'],['height','Rounded profile height (mm)'],['radius','Corner radius (mm)'],['depth','Extrusion depth (mm)']],
  'box-face-region':[['role','Box support face',['x-','x+','y-','y+','z-','z+']],['tolerance','Region tolerance (mm)']],
  'bore-inspection':[['tolerance','Geometry tolerance (mm)'],['volumeTolerance','Volume tolerance (mm³)'],['probeLength','End probe length (mm)']],
  'pad-inspection':[['tolerance','Geometry tolerance (mm)'],['volumeTolerance','Volume tolerance (mm³)']],
  'dimensioned-extrude':[['points','Closed XY profile points (JSON, mm)','text'],['constraints','Dimension constraints (JSON)','text'],['tolerance','Solve tolerance (mm)'],['maxIterations','Solve iteration limit'],['depth','Extrusion depth (mm)']],
  'place-on-box-face':[['role','Box face role',['x-','x+','y-','y+','z-','z+']],['u','Face U offset (mm)'],['v','Face V offset (mm)'],['offset','Normal offset (mm)']],
  'polygon-extrude':[['points','Closed XY profile points (JSON, mm)','text'],['depth','Extrusion depth (mm)']],
  'polygon-revolve':[['points','Closed XY profile points (JSON, mm)','text'],['angle','Revolution angle (degrees)']],
  'sector-extrude':[['radius','Sector radius (mm)'],['angle','Sector angle (degrees)'],['depth','Extrusion depth (mm)']],
  'place-in-frame':[['ox','Plane origin X (mm)'],['oy','Plane origin Y (mm)'],['oz','Plane origin Z (mm)'],['ux','Plane X direction X'],['uy','Plane X direction Y'],['uz','Plane X direction Z'],['nx','Plane normal X'],['ny','Plane normal Y'],['nz','Plane normal Z']],
  'curved-pad':[['bandThickness','Radial pad thickness (mm)']],
  translate:[['dx','X displacement (mm)'],['dy','Y displacement (mm)'],['dz','Z displacement (mm)']],
  rotate:[['ax','Axis X'],['ay','Axis Y'],['az','Axis Z'],['px','Pivot X (mm)'],['py','Pivot Y (mm)'],['pz','Pivot Z (mm)'],['angle','Angle (degrees)']],
  'place-on-surface':[['station','Host station (0–1)'],['azimuth','Azimuth (degrees)'],['offset','Normal offset (mm)'],['inclination','Inclination (degrees)'],['roll','Roll (degrees)']],
  'physical-shell':[...physicalShellFields,['boundary','Local cut boundary intent',['fixed','free']],['thrustBasis','Pressure thrust basis',['included','excluded','not-applicable']]],
  'legacy-fe':[...feNumericFields,['preconditioner','Preconditioner',['IC0','JACOBI']]],
  'wrc-screen':[['designPressure','Design pressure (MPa)'],['corrosionAllowance','Shell corrosion allowance (mm)'],['pressureStressMethod','Pressure stress method',['THIN','LAME']],['coordinate','Gamma interpolation',['LINEAR_GAMMA','LOG_GAMMA']],['thrustBasis','Entered nozzle pressure thrust',['included','excluded','not-applicable']],['Kn','Membrane SCF Kn'],['Kb','Bending SCF Kb'],['allowableS','Allowable S (MPa, optional)',null,true],['allowableSps','Secondary limit SPS (MPa, blank uses calculator 3S rule)',null,true],['bendingClass','WRC bending classification',['Q','PB'],true],...['P','V1','V2','M1','M2','MT'].map(key=>[key,'Section 3: '+key,null,true]),['forceUnit','Section 3 force unit',Object.keys(FORCE_UNITS),true],['momentUnit','Section 3 moment unit',Object.keys(MOMENT_UNITS),true]],
  'local-load':[['frame','Load coordinate frame',['attachment','global']],['forceUnit','Force unit',Object.keys(FORCE_UNITS)],['momentUnit','Moment unit',Object.keys(MOMENT_UNITS)],...['Fx','Fy','Fz','Mx','My','Mz'].map(k=>[k,k]),['rx','Application offset local X (mm)'],['ry','Application offset local Y (mm)'],['rz','Application offset local Z (mm)']],
  'weld-interface':[['intent','Attachment intent',['external','penetrating']],['weldType','Weld type',['fillet','groove']],['size','Weld size (mm)'],['tolerance','Geometry tolerance (mm)']],
  'support-intent':[['x','Global X translation',['free','fixed']],['y','Global Y translation',['free','fixed']],['z','Global Z translation',['free','fixed']]],
  'pressure-intent':[['pressure','Internal pressure (MPa)'],['thrustBasis','Pressure thrust basis',['included','excluded','not-applicable']]],
  'material-definition':[['grade','Material grade','text'],['source','Property source / temperature basis','text'],['elasticModulus','Elastic modulus (MPa)'],['poissonRatio','Poisson ratio'],['density','Density (kg/m³, optional)',null,true]],
  'material-assignment':[['thickness','Engineering thickness (mm)']],
  'engineering-assignment':[['material','Material identifier (explicit)','text'],['thickness','Engineering thickness (mm)']],
  'engineering-region':[['family','Native host family',['pipe','elbow','sphere','cone','ellipsoid','torisphere']],['role','Physical region',['inner','outer','start','end']],['tolerance','Region tolerance (mm)']],
  'trim-exterior':[],union:[],subtract:[],intersect:[],trim:[]
});
export const labels=Object.freeze({
  annulus:'Annular section','line-path':'Straight path','arc-path':'Circular path','sweep-annulus':'Sweep section along path','sphere-shell':'Spherical shell','cone-shell':'Conical shell','ellipsoid-head':'Ellipsoidal head (explicit inner axes)','torisphere-head':'Torispherical head',
  'solid-box':'Solid box','solid-cylinder':'Solid cylinder','solid-sphere':'Solid sphere','profile-check':'Inspect profile constraints','curved-profile-extrude':'Extrude custom line/arc profile','rounded-rectangle-extrude':'Extrude radius-dimensioned rounded rectangle','box-face-region':'Persistent box support region','bore-inspection':'Inspect native bore clearance','pad-inspection':'Inspect pad contact and interference','dimensioned-extrude':'Dimension and extrude polygon','place-on-box-face':'Associative primitive box face placement','polygon-extrude':'Extrude custom polygon','polygon-revolve':'Revolve custom polygon about Y','sector-extrude':'Extrude circular sector','place-in-frame':'Place on explicit workplane','curved-pad':'Trim reinforcement to curved host band',translate:'Translate body',rotate:'Rotate body',union:'Union bodies',subtract:'Subtract tool',intersect:'Intersect bodies','physical-shell':'Physical shell preparation','legacy-fe':'Cylindrical shell FE reference','wrc-screen':'WRC 537 screening','local-load':'Local load case','weld-interface':'Weld interface','engineering-region':'Engineering region reference','engineering-assignment':'Assign engineering material and thickness','material-definition':'Define engineering material','material-assignment':'Assign referenced material','support-intent':'Assign region support intent','pressure-intent':'Assign internal pressure intent',trim:'Trim attachment by host material','place-on-surface':'Place on host surface','trim-exterior':'Trim outside host envelope'
});
export function referenceFields(op){
  if(op==='physical-shell')return [['Local load reference',['local-load']]];
  if(op==='legacy-fe')return [['WRC screen reference',['wrc-screen']]];
  if(op==='wrc-screen')return [['Local load reference',['local-load','weld-interface']]];
  if(op==='local-load')return [['Weld reference',['weld-interface']]];
  if(op==='weld-interface')return [['Trimmed attachment',['trim-exterior']],['Physical host',['sweep-annulus','sphere-shell','cone-shell','ellipsoid-head','torisphere-head','subtract']]];
  if(op==='profile-check')return [['Profile body',['polygon-extrude','polygon-revolve','sector-extrude']]];
  if(['support-intent','pressure-intent'].includes(op))return [['Physical region',['engineering-region','box-face-region']]];
  if(op==='material-assignment')return [['Engineering target',[...solidOperationNames,'engineering-region']],['Material definition',['material-definition']]];
  if(op==='engineering-assignment')return [['Engineering target',[...solidOperationNames,'engineering-region']]];
  if(op==='engineering-region')return [['Target body',solidOperationNames],['Native root',['sweep-annulus','sphere-shell','cone-shell','ellipsoid-head','torisphere-head']]];
  if(op==='sweep-annulus')return [['Section',['annulus']],['Path',['line-path','arc-path']]];
  if(['translate','rotate','place-in-frame'].includes(op))return [['Source body',solidOperationNames]];
  if(op==='box-face-region')return [['Target body',solidOperationNames],['Primitive box root',['solid-box']]];
  if(op==='bore-inspection')return [['Opened host',['subtract']],['Trimmed attachment',['trim-exterior']]];
  if(op==='pad-inspection')return [['Curved pad',['curved-pad']],['Trimmed attachment',['trim-exterior']]];
  if(op==='place-on-box-face')return [['Source body',solidOperationNames],['Support box',['solid-box']]];
  if(op==='curved-pad')return [['Attachment body',solidOperationNames],['Native shell host',['sweep-annulus','sphere-shell']]];
  if(['place-on-surface','trim-exterior'].includes(op))return [['Attachment body',solidOperationNames],['Native shell host',['sweep-annulus','sphere-shell','cone-shell','ellipsoid-head','torisphere-head']]];
  if(op==='trim')return [['Attachment body',solidOperationNames],['Host tool',solidOperationNames]];
  if(['union','subtract','intersect'].includes(op))return [['Target body',solidOperationNames],['Tool body',solidOperationNames]];
  return [];
}
