import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-solid-operations-check.mjs';
export const FALSIFIERS=[
  {
    "name": "Critical: stale dependent BRep cache",
    "covers": [
      "LS02A-AC1"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/solid-operations.js",
        "find": "return JSON.stringify([value,dependencies.map(entry=>entry.generation)]);",
        "replace": "return JSON.stringify([value,dependencies.length]);"
      }
    ]
  },
  {
    "name": "Critical: incorrect translation component order",
    "covers": [
      "LS02A-AC2"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/solid-operations.js",
        "find": "['dx','dy','dz'].map(k=>readFinite(p,k))",
        "replace": "['dy','dx','dz'].map(k=>readFinite(p,k))"
      }
    ]
  },
  {
    "name": "Critical: wrong intersection volume bound",
    "covers": [
      "LS02A-AC3"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/solid-operations.js",
        "find": "if(op==='intersect')return [0,Math.min(a,b)];",
        "replace": "if(op==='intersect')return [0,Math.max(a,b)];"
      }
    ]
  },
  {
    "name": "General: hide host after trimming",
    "covers": [
      "LS02A-AC4"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/solid-operations.js",
        "find": "['trim','place-on-surface','trim-exterior','curved-pad','place-on-box-face'].includes(value.op)?inputs.slice(0,1):inputs",
        "replace": "inputs"
      }
    ]
  },
  {
    "name": "General: ignore construction visibility setting",
    "covers": [
      "LS02A-AC5"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/solid-operations.js",
        "find": "if(!showInputs)for",
        "replace": "if(true)for"
      }
    ]
  }
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
