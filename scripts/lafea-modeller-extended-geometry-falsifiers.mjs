import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK="scripts/lafea-modeller-extended-geometry-check.mjs";
export const FALSIFIERS=[
  {
    "name": "Critical: cone loses normal thickness correction",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/extended-shell.js",
        "find": "gap=thickness*Math.hypot(1,slope)",
        "replace": "gap=thickness"
      }
    ]
  },
  {
    "name": "Critical: ellipsoid inner crown uses outer depth",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/extended-shell.js",
        "find": "R*R*H-r*r*h",
        "replace": "R*R*H-r*r*H"
      }
    ]
  },
  {
    "name": "Critical: torisphere inner knuckle loses thickness",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/extended-shell.js",
        "find": "V(C-thickness,K-thickness)",
        "replace": "V(C-thickness,K)"
      }
    ]
  },
  {
    "name": "General: count internal shared seams as boundary",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/contact-boundary.js",
        "find": ".filter(e=>e.count===1)",
        "replace": ".filter(()=>true)"
      }
    ]
  },
  {
    "name": "General: accept an open or branching boundary",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/contact-boundary.js",
        "find": "if(nodes.some(n=>n.links.length!==2))",
        "replace": "if(false)"
      }
    ]
  }
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
