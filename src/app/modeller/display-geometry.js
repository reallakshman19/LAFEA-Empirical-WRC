import * as THREE from 'three';
import {baseOutline} from './base-outline.js';
import {extendedSurface} from './extended-shell.js';

/** Display-only tessellation. The exact analytic source is owned by the document. */
export function sweepMesh(value, segments) {
  const { section, path } = value;
  const steps = path.kind === 'line-path' ? 1 : Math.max(2, Math.ceil(segments * path.angle / 360));
  const vertices = [], indices = [];
  const ring = segments + 1, surface = (steps + 1) * ring;
  const curved = path.kind === 'arc-path';
  for (const radius of [section.outer, section.inner]) {
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      for (let j = 0; j <= segments; j++) {
        const v = 2 * Math.PI * j / segments;
        if (path.kind === 'line-path') {
          vertices.push(radius * Math.cos(v), radius * Math.sin(v), u * path.length);
        } else {
          const angle = u * path.angle * Math.PI / 180;
          const r = path.radius + radius * Math.cos(v);
          vertices.push(r * Math.cos(angle), r * Math.sin(angle), radius * Math.sin(v));
        }
      }
    }
  }
  const quad = (a,b,c,d,reverse) => {
    indices.push(...(reverse ? [a,c,b,a,d,c] : [a,b,c,a,c,d]));
  };
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < segments; j++) {
        const a = side * surface + i * ring + j;
        quad(a,a+1,a+ring+1,a+ring,(side === 1) !== curved);
      }
    }
  }
  for (const i of [0,steps]) {
    for (let j = 0; j < segments; j++) {
      const a = i * ring + j;
      quad(a,a+1,a+1+surface,a+surface,(i === 0) !== curved);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** The outer surface of a cone or dished head, as rings along its profile. */
function shellMesh(host,segments){
  const steps=host.family==='cone'?1:Math.max(8,Math.ceil(segments/2)),vertices=[],indices=[],row=segments+1;
  for(let i=0;i<=steps;i++)for(let j=0;j<=segments;j++)vertices.push(...extendedSurface(host,i/steps,360*j/segments).point);
  for(let i=0;i<steps;i++)for(let j=0;j<segments;j++){const a=i*row+j;indices.push(a,a+1,a+row+1,a,a+row+1,a+row);}
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}
/** A quick shape straight from a body's own sizes, for previews and marks; null for a body made from other bodies. */
export function analyticGeometry(value,segments){
  if(value?.kind==='annular-sweep')return sweepMesh(value,segments);
  if(value?.kind==='sphere-shell')return new THREE.SphereGeometry(value.outer,segments,Math.max(4,Math.ceil(segments/2)));
  if(value?.kind==='extended-shell')return shellMesh(value,segments);
  const p=value?.params;
  if(value?.op==='solid-cylinder')return new THREE.CylinderGeometry(p.radius,p.radius,p.length,segments).rotateX(Math.PI/2).translate(0,0,p.length/2);
  if(value?.op==='solid-sphere')return new THREE.SphereGeometry(p.radius,segments,Math.max(4,Math.ceil(segments/2)));
  if(value?.op==='polygon-revolve')return new THREE.LatheGeometry([...p.points,p.points[0]].map(([x,y])=>new THREE.Vector2(x,y)),segments,Math.PI/2,p.angle*Math.PI/180);
  const outline=baseOutline(value);
  return outline?new THREE.ExtrudeGeometry(new THREE.Shape(outline.outer.map(([x,y])=>new THREE.Vector2(x,y))),{depth:outline.height,bevelEnabled:false}):null;
}
