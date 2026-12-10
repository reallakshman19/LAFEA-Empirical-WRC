import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK="scripts/lafea-modeller-connection-evidence-check.mjs";
export const FALSIFIERS=[
  {
    "name": "CF1 blind bore",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/connection-evidence.js",
        "find": "if(Math.abs(m.startInside-m.probeVolume)>tol)",
        "replace": "if(false)"
      }
    ]
  },
  {
    "name": "CF2 residual wall",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/connection-evidence.js",
        "find": "if(m.residual>tol)",
        "replace": "if(false)"
      }
    ]
  },
  {
    "name": "CF3 pad interference",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/connection-evidence.js",
        "find": "if(m.attachmentOverlap>tol)",
        "replace": "if(false)"
      }
    ]
  },
  {
    "name": "GF1 endpoint offset",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/connection-evidence.js",
        "find": "&&dist(a.end,b.end)<=tolerance",
        "replace": ""
      }
    ]
  },
  {
    "name": "GF2 radius bound",
    "covers": [],
    "mutations": [
      {
        "file": "src/app/modeller/rounded-profile.js",
        "find": "||2*r>=Math.min(w,h)",
        "replace": ""
      }
    ]
  }
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
