import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-surface-check.mjs';
export const FALSIFIERS=[
  {
    "name": "Critical: reverse elbow outward normal",
    "covers": [
      "LS02B-AC1"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/surface-frame.js",
        "find": "normal=[c*ct,c*st,s]",
        "replace": "normal=[-c*ct,-c*st,-s]"
      }
    ]
  },
  {
    "name": "Critical: place against wrong spherical radius",
    "covers": [
      "LS02B-AC2"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/surface-frame.js",
        "find": "point=scale(normal,host.outer)",
        "replace": "point=scale(normal,host.inner)"
      }
    ]
  },
  {
    "name": "Critical: reverse normal offset",
    "covers": [
      "LS02B-AC3"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/surface-frame.js",
        "find": "scale(normal,offset)",
        "replace": "scale(normal,-offset)"
      }
    ]
  },
  {
    "name": "General: ignore attachment roll",
    "covers": [
      "LS02B-AC4"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/surface-frame.js",
        "find": "b=rad(roll)",
        "replace": "b=0"
      }
    ]
  },
  {
    "name": "General: ignore host radius in pipe frame",
    "covers": [
      "LS02B-AC5"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/surface-frame.js",
        "find": "scale(normal,host.section.outer),[0,0,station*host.path.length]",
        "replace": "scale(normal,host.section.inner),[0,0,station*host.path.length]"
      }
    ]
  }
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
