import { isMain, runFalsifiers } from './lib/falsify.mjs';
export const CHECK = 'scripts/lafea-modeller-kernel-protocol-check.mjs';
export const FALSIFIERS = [
  {
    "name": "Critical: accept stale geometry result",
    "covers": [
      "LS01B-AC1"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/kernel-protocol.js",
        "find": "const accepted = id === serial;",
        "replace": "const accepted = true;"
      }
    ]
  },
  {
    "name": "Critical: suppress volume discrepancy",
    "covers": [
      "LS01B-AC2"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/kernel-protocol.js",
        "find": "relativeError<=relativeTolerance",
        "replace": "true"
      }
    ]
  },
  {
    "name": "Critical: accept nonpositive physical volume",
    "covers": [
      "LS01B-AC2"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/kernel-protocol.js",
        "find": "actual<=0 || reference<=0",
        "replace": "false"
      }
    ]
  },
  {
    "name": "General: lose newest queued edit",
    "covers": [
      "LS01B-AC1"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/kernel-protocol.js",
        "find": "pending=request; return null;",
        "replace": "pending ??= request; return null;"
      }
    ]
  },
  {
    "name": "General: reuse request identities after reset",
    "covers": [
      "LS01B-AC3"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/kernel-protocol.js",
        "find": "serial++;\n      active=null;",
        "replace": "serial=0;\n      active=null;"
      }
    ]
  }
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
