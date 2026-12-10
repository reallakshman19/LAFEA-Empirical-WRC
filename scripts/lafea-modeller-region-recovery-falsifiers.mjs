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
  },
{
  "name": "Critical: inverse translation has wrong sign",
  "covers": [
    "LS02C-R1"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/engineering-regions.js",
      "find": "p=p.map((v,i)=>v-q.vector[i]);",
      "replace": "p=p.map((v,i)=>v+q.vector[i]);"
    }
  ]
},
{
  "name": "Critical: inverse rotation has wrong sense",
  "covers": [
    "LS02C-R2"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/engineering-regions.js",
      "find": "const theta=-q.angle*Math.PI/180;",
      "replace": "const theta=q.angle*Math.PI/180;"
    }
  ]
},
{
  "name": "Critical: rotation ignores physical pivot",
  "covers": [
    "LS02C-R3"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/engineering-regions.js",
      "find": "p=rotated.map((v,i)=>v+q.pivot[i]);",
      "replace": "p=rotated;"
    }
  ]
},
{
  "name": "General: chained transformation loses prior lineage",
  "covers": [
    "LS02C-R4"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/engineering-regions.js",
      "find": "previous:lineage.transform??null",
      "replace": "previous:null"
    }
  ]
},
{
  "name": "General: subtract drops transformed region lineage",
  "covers": [
    "LS02C-R5"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/engineering-regions.js",
      "find": "if(value.op==='subtract')return lineage??null;",
      "replace": "if(value.op==='subtract')return lineage?.transform?null:lineage??null;"
    }
  ]
},
{
  "name": "Critical: bind weld to different native host",
  "covers": [
    "LS02C2-W1"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/weld-interface.js",
      "find": "attachment.inputIds?.[1]!==host.lineage?.root",
      "replace": "false"
    }
  ]
},
{
  "name": "Critical: accept external weld on opened pressure wall",
  "covers": [
    "LS02C2-W2"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/weld-interface.js",
      "find": "request.intent==='external'&&!hostFamily(host.value)",
      "replace": "false"
    }
  ]
},
{
  "name": "Critical: classify bore-side face as weld footprint",
  "covers": [
    "LS02C2-W3"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/weld-interface.js",
      "find": "roles.includes('outer')",
      "replace": "roles.includes('inner')"
    }
  ]
},
{
  "name": "General: silently combine split footprint lengths",
  "covers": [
    "LS02C2-W4"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/weld-interface.js",
      "find": "if(matches.length!==1)",
      "replace": "if(!matches.length)"
    }
  ]
},
{
  "name": "General: promote unverified nozzle overlap",
  "covers": [
    "LS02C2-W5"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/weld-interface.js",
      "find": "request.intent==='external'?'footprint':'candidate'",
      "replace": "'footprint'"
    }
  ]
}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
