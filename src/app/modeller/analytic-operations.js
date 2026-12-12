import {solidOperations} from './solid-operations.js';
import {extendedShell} from './extended-shell.js';
import {profileCheck} from './profile-constraints.js';
import {connectionInspection} from './connection-inspection.js';
import {boxRegionOperation} from './engineering-regions.js';
import {engineeringAssignment} from './engineering-ownership.js';
import {supportIntent,pressureIntent} from './solver-intent.js';
import {materialDefinition,materialAssignment} from './material-reference.js';
import {regionOperation} from './engineering-regions.js';
import {weldOperation} from './weld-interface.js';
import {localLoadOperation} from './local-loads.js';
import {wrcScreenOperation} from './wrc-screen.js';
import {legacyFeOperation} from './legacy-fe.js';
import {physicalShellOperation} from './physical-shell.js';

/** Exact analytic source definitions for local host geometry. Not a BRep or display mesh. All dimensions in mm. */
function positive(value, name) {
  if (!(typeof value === 'number' && Number.isFinite(value) && value > 0)) throw new Error(`${name} must be positive`);
  return value;
}

function count(inputs, expected) {
  if (inputs.length !== expected) throw new Error(`Expected ${expected} inputs`);
}

function annulus(p, inputs) {
  count(inputs, 0);
  const outer = positive(p.outerRadius, 'Outer radius'), thickness = positive(p.thickness, 'Thickness');
  if (thickness >= outer) throw new Error('Thickness must be less than outer radius');
  const inner = outer - thickness;
  return { kind: 'annulus', outer, inner, area: Math.PI * (outer ** 2 - inner ** 2) };
}

function linePath(p, inputs) {
  count(inputs, 0);
  return { kind: 'line-path', length: positive(p.length, 'Length') };
}

function arcPath(p, inputs) {
  count(inputs, 0);
  const radius = positive(p.radius, 'Bend radius'), angle = positive(p.angle, 'Bend angle');
  if (angle >= 360) throw new Error('Open bend angle must be less than 360 degrees');
  return { kind: 'arc-path', radius, angle, length: radius * angle * Math.PI / 180 };
}

function sweepAnnulus(p, inputs) {
  count(inputs, 2);
  const [section, path] = inputs;
  if (section.kind !== 'annulus' || !['line-path','arc-path'].includes(path.kind)) throw new Error('Sweep requires annulus and path');
  if (path.kind === 'arc-path' && path.radius <= section.outer) throw new Error('Bend radius must exceed outer section radius');
  return { kind: 'annular-sweep', section, path, volume: section.area * path.length };
}

function sphereShell(p, inputs) {
  count(inputs, 0);
  const outer = positive(p.outerRadius, 'Outer radius'), thickness = positive(p.thickness, 'Thickness');
  if (thickness >= outer) throw new Error('Thickness must be less than outer radius');
  const inner = outer - thickness;
  return { kind: 'sphere-shell', outer, inner, volume: 4 * Math.PI / 3 * (outer ** 3 - inner ** 3) };
}

export const operations = Object.freeze({...solidOperations,'cone-shell':(p,i)=>extendedShell('cone-shell',p,i),'ellipsoid-head':(p,i)=>extendedShell('ellipsoid-head',p,i),'torisphere-head':(p,i)=>extendedShell('torisphere-head',p,i),'profile-check':profileCheck,'box-face-region':boxRegionOperation,'bore-inspection':(p,i)=>connectionInspection('bore-inspection',p,i),'pad-inspection':(p,i)=>connectionInspection('pad-inspection',p,i),'engineering-assignment':engineeringAssignment,'material-definition':materialDefinition,'material-assignment':materialAssignment,'support-intent':supportIntent,'pressure-intent':pressureIntent,'engineering-region':regionOperation,'weld-interface':weldOperation,'local-load':localLoadOperation,'wrc-screen':wrcScreenOperation,'legacy-fe':legacyFeOperation,'physical-shell':physicalShellOperation,annulus, 'line-path':linePath, 'arc-path':arcPath, 'sweep-annulus':sweepAnnulus, 'sphere-shell':sphereShell});
