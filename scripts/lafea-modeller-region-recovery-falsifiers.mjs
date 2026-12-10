import {isMain,runFalsifiers} from './lib/falsify.mjs';
export const CHECK='scripts/lafea-modeller-region-recovery-check.mjs';
export const FALSIFIERS=[
  {
    "name": "Critical: accept unrelated host lineage",
    "covers": [
      "LS02C-AC1"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/engineering-regions.js",
        "find": "entry.lineage?.root!==request.root",
        "replace": "false"
      }
    ]
  },
  {
    "name": "Critical: map outer surface as inner",
    "covers": [
      "LS02C-AC2"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/engineering-regions.js",
        "find": "radial(p)-radius[i]",
        "replace": "radial(p)-radius[1-i]"
      }
    ]
  },
  {
    "name": "Critical: resolve ambiguous surface role",
    "covers": [
      "LS02C-AC3"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/engineering-regions.js",
        "find": "if(roles.length!==1)",
        "replace": "if(false)"
      }
    ]
  },
  {
    "name": "General: lose saved document revision",
    "covers": [
      "LS02C-AC4"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/recovery.js",
        "find": "return restoreDocument(JSON.stringify(parsed.document));",
        "replace": "return restoreDocument(JSON.stringify({...parsed.document,revision:0}));"
      }
    ]
  },
  {
    "name": "General: accept invalid recovery schema",
    "covers": [
      "LS02C-AC5"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/recovery.js",
        "find": "if(parsed.schema!=='local-stress-recovery/1')",
        "replace": "if(false)"
      }
    ]
  }
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
