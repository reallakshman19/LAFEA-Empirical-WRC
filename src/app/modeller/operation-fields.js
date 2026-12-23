import {solidOperationNames} from './solid-operations.js';
import {feNumericFields} from './legacy-fe.js';
import {feLimitFields} from './fe-limits.js';
import {physicalShellFields,physicalShellOptionalFields} from './physical-shell.js';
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
  'profile-check':[['checks','Constraint checks (JSON; zero-based vertices)','text'],['tolerance','Size tolerance (mm)']],
  'curved-profile-extrude':[['segments','Closed line and arc segments (JSON, mm)','text'],['depth','Extrusion depth (mm)']],
  'rounded-rectangle-extrude':[['width','Rounded profile width (mm)'],['height','Rounded profile height (mm)'],['radius','Corner radius (mm)'],['depth','Extrusion depth (mm)']],
  'box-face-region':[['role','Box support face',['x-','x+','y-','y+','z-','z+']],['tolerance','Surface tolerance (mm)']],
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
  'physical-shell':[...physicalShellFields,['boundary','Host ends',['fixed','free']],['thrustBasis','Pressure thrust basis',['included','excluded','not-applicable']],...physicalShellOptionalFields],
  'legacy-fe':[...feNumericFields,['preconditioner','Preconditioner',['IC0','JACOBI']],...feLimitFields],
  'wrc-screen':[['designPressure','Design pressure (MPa)'],['corrosionAllowance','Shell corrosion allowance (mm)'],['pressureStressMethod','Pressure stress method',['THIN','LAME']],['coordinate','Gamma interpolation',['LINEAR_GAMMA','LOG_GAMMA']],['thrustBasis','Entered nozzle pressure thrust',['included','excluded','not-applicable']],['Kn','Membrane SCF Kn'],['Kb','Bending SCF Kb']],
  'local-load':[['frame','Axes of the load, typed as CAESAR II reports it (on the pipe)',['attachment','global']],['forceUnit','Force unit',Object.keys(FORCE_UNITS)],['momentUnit','Moment unit',Object.keys(MOMENT_UNITS)],...['Fx','Fy','Fz','Mx','My','Mz'].map(k=>[k,k]),['rx','Application offset local X (mm)'],['ry','Application offset local Y (mm)'],['rz','Application offset local Z (mm)']],
  'weld-interface':[['intent','Attachment intent',['external','penetrating']],['weldType','Weld type',['fillet','groove']],['size','Weld size (mm)'],['tolerance','Geometry tolerance (mm)']],
  'engineering-assignment':[['material','Material name','text'],['thickness','Thickness (mm)']],
  'engineering-region':[['family','Host type',['pipe','elbow','sphere','cone','ellipsoid','torisphere']],['role','Surface',['inner','outer','start','end']],['tolerance','Surface tolerance (mm)']],
  'trim-exterior':[],union:[],subtract:[],intersect:[],trim:[]
});
export const labels=Object.freeze({
  annulus:'Annular section','line-path':'Straight path','arc-path':'Circular path','sweep-annulus':'Sweep section along path','sphere-shell':'Spherical shell','cone-shell':'Conical shell','ellipsoid-head':'Ellipsoidal head','torisphere-head':'Torispherical head',
  'solid-box':'Solid box','solid-cylinder':'Solid cylinder','solid-sphere':'Solid sphere','profile-check':'Check profile sizes','curved-profile-extrude':'Extrude a line and arc profile','rounded-rectangle-extrude':'Extrude a rounded rectangle','box-face-region':'Named face of a box','bore-inspection':'Check bore clearance','pad-inspection':'Check pad contact','dimensioned-extrude':'Extrude a dimensioned polygon','place-on-box-face':'Place on a box face','polygon-extrude':'Extrude a polygon','polygon-revolve':'Revolve a polygon about Y','sector-extrude':'Extrude a circular sector','place-in-frame':'Place on a plane','curved-pad':'Reinforcing pad (cut to the host)',translate:'Translate body',rotate:'Rotate body',union:'Union bodies',subtract:'Subtract tool',intersect:'Intersect bodies','physical-shell':'Shell FE of host and attachment','legacy-fe':'Shell FE of the pipe (rigid attachment)','wrc-screen':'WRC 537 screening','local-load':'Local load case','weld-interface':'Weld interface','engineering-region':'Named surface of a shell','engineering-assignment':'Material and thickness label',trim:'Trim by another body','place-on-surface':'Place on host surface','trim-exterior':'Trim to the host surface'
});
export function referenceFields(op){
  if(op==='physical-shell')return [['Local load reference',['local-load']]];
  if(op==='legacy-fe')return [['WRC screen reference',['wrc-screen']]];
  if(op==='wrc-screen')return [['Local load reference',['local-load']]];
  if(op==='local-load')return [['Weld reference',['weld-interface']]];
  if(op==='weld-interface')return [['Trimmed attachment',['trim-exterior']],['Physical host',['sweep-annulus','sphere-shell','cone-shell','ellipsoid-head','torisphere-head','subtract']]];
  if(op==='profile-check')return [['Profile body',['polygon-extrude','polygon-revolve','sector-extrude']]];
  if(op==='engineering-assignment')return [['Engineering target',[...solidOperationNames,'engineering-region']]];
  if(op==='engineering-region')return [['Target body',solidOperationNames],['Host shell',['sweep-annulus','sphere-shell','cone-shell','ellipsoid-head','torisphere-head']]];
  if(op==='sweep-annulus')return [['Section',['annulus']],['Path',['line-path','arc-path']]];
  if(['translate','rotate','place-in-frame'].includes(op))return [['Source body',solidOperationNames]];
  if(op==='box-face-region')return [['Target body',solidOperationNames],['Box',['solid-box']]];
  if(op==='bore-inspection')return [['Opened host',['subtract']],['Trimmed attachment',['trim-exterior']]];
  if(op==='pad-inspection')return [['Curved pad',['curved-pad']],['Trimmed attachment',['trim-exterior']]];
  if(op==='place-on-box-face')return [['Source body',solidOperationNames],['Support box',['solid-box']]];
  if(op==='curved-pad')return [['Attachment body',solidOperationNames],['Host shell',['sweep-annulus','sphere-shell']]];
  if(['place-on-surface','trim-exterior'].includes(op))return [['Attachment body',solidOperationNames],['Host shell',['sweep-annulus','sphere-shell','cone-shell','ellipsoid-head','torisphere-head']]];
  if(op==='trim')return [['Attachment body',solidOperationNames],['Host tool',solidOperationNames]];
  if(['union','subtract','intersect'].includes(op))return [['Target body',solidOperationNames],['Tool body',solidOperationNames]];
  return [];
}
