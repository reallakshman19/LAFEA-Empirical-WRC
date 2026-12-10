import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK="scripts/lafea-modeller-maturity-check.mjs";
export const FALSIFIERS=[
  {
    "name": "Critical: horizontal profile residual tests the wrong axis",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/profile-constraints.js",
        "find": "if(c.kind==='horizontal')residual=Math.abs(dy)",
        "replace": "if(c.kind==='horizontal')residual=Math.abs(dx)"
      }
    ]
  },
  {
    "name": "Critical: planar placement reverses native normal",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/planar-face-frame.js",
        "find": "const z=plane.normal.map(v=>v/n)",
        "replace": "const z=plane.normal.map(v=>-v/n)"
      }
    ]
  },
  {
    "name": "Critical: reverse force moment-arm cross product",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/local-loads.js",
        "find": "cross(r,F)",
        "replace": "cross(F,r)"
      }
    ]
  },
  {
    "name": "General: export a stale source revision",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/engineering-ownership.js",
        "find": "revision:document.revision,units:",
        "replace": "revision:0,units:"
      }
    ]
  },
  {
    "name": "General: disable reuse of unchanged evaluator dependencies",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/document.js",
        "find": "if (previous?.signature === signature)",
        "replace": "if (false && previous?.signature === signature)"
      }
    ]
  }
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
