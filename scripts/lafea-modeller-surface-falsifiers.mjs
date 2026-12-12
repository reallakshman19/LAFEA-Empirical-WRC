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
  },
{
  "name": "Critical: label intrados as extrados",
  "covers": [
    "LS02C2-EX1"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/surface-frame.js",
      "find": "{label:'Extrados (outer bend)',angle:0}",
      "replace": "{label:'Extrados (outer bend)',angle:180}"
    }
  ]
},
{
  "name": "Critical: swap bend radial direction",
  "covers": [
    "LS02C2-EX2"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/surface-frame.js",
      "find": "normal=[c*ct,c*st,s];",
      "replace": "normal=[-c*ct,-c*st,s];"
    }
  ]
},
{
  "name": "Critical: compute elbow position from inner pipe radius",
  "covers": [
    "LS02C2-EX3"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/surface-frame.js",
      "find": "scale(normal,host.section.outer));",
      "replace": "scale(normal,host.section.inner));"
    }
  ]
},
{
  "name": "General: fail to wrap equivalent full turns",
  "covers": [
    "LS02C2-EX4"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/surface-frame.js",
      "find": "const normalized=((azimuth%360)+360)%360;",
      "replace": "const normalized=azimuth;"
    }
  ]
},
{
  "name": "General: offer elbow positions for a straight pipe",
  "covers": [
    "LS02C2-EX5"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/surface-frame.js",
      "find": "host.path?.kind==='arc-path'",
      "replace": "host.path?.kind==='arc-path'||host.path?.kind==='line-path'"
    }
  ]
},
{
  "name": "Critical: put periodic seam on attachment rather than opposite",
  "covers": [
    "LS02C2-S1"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/surface-frame.js",
      "find": "const target=attachmentAzimuth+180;",
      "replace": "const target=attachmentAzimuth;"
    }
  ]
},
{
  "name": "Critical: omit major radius in section coordinates",
  "covers": [
    "LS02C2-S2"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/surface-frame.js",
      "find": "startPoint[0]-centerRadius",
      "replace": "startPoint[0]"
    }
  ]
},
{
  "name": "Critical: reverse section azimuth sense",
  "covers": [
    "LS02C2-S3"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/surface-frame.js",
      "find": "Math.atan2(startPoint[2],",
      "replace": "Math.atan2(-startPoint[2],"
    }
  ]
},
{
  "name": "General: lose selected placement angle in kernel recipe",
  "covers": [
    "LS02C2-S4"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/solid-operations.js",
      "find": "hostAzimuth:p.azimuth",
      "replace": "hostAzimuth:0"
    }
  ]
},
{
  "name": "General: fail to normalize periodic section rotation",
  "covers": [
    "LS02C2-S5"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/surface-frame.js",
      "find": "((target-start+180)%360+360)%360-180",
      "replace": "target-start"
    }
  ]
},
{
  "name": "Critical: omit eccentric force moment",
  "covers": [
    "LS04A-L1"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/local-loads.js",
      "find": "const atJunction=add(M,cross(r,F));",
      "replace": "const atJunction=M;"
    }
  ]
},
{
  "name": "Critical: reverse moment arm cross product",
  "covers": [
    "LS04A-L2"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/local-loads.js",
      "find": "cross(r,F)",
      "replace": "cross(F,r)"
    }
  ]
},
{
  "name": "Critical: omit force unit conversion",
  "covers": [
    "LS04A-L3"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/local-loads.js",
      "find": "p[k]*FORCE_UNITS[p.forceUnit]",
      "replace": "p[k]"
    }
  ]
},
{
  "name": "General: issue WRC mapping for toroidal or spherical host",
  "covers": [
    "LS04A-L4"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/local-loads.js",
      "find": "family==='pipe'&&inclination===0",
      "replace": "inclination===0"
    }
  ]
},
{
  "name": "General: ignore mismatched weld host identity",
  "covers": [
    "LS04A-L5"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/local-loads.js",
      "find": "if(nativeRoot(physicalHost)!==root||(weld.params.intent==='external'&&physicalHost!==root)||(weld.params.intent==='penetrating'&&features.get(physicalHost)?.op!=='subtract'))",
      "replace": "if(false)"
    }
  ]
},
{
  "name": "Critical: use shell radius as diameter",
  "covers": [
    "LS04A2-1"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/wrc-screen.js",
      "find": "shellOutsideDiameter:2*host.section.outer",
      "replace": "shellOutsideDiameter:host.section.outer"
    }
  ]
},
{
  "name": "Critical: lose explicit pressure",
  "covers": [
    "LS04A2-2"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/wrc-screen.js",
      "find": "curveEnd:'REFUSE',designPressure:settings.designPressure,",
      "replace": "curveEnd:'REFUSE',designPressure:0,"
    }
  ]
},
{
  "name": "Critical: treat external attachment as opening",
  "covers": [
    "LS04A2-3"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/wrc-screen.js",
      "find": "intent==='external'?'TRUNNION':'ROUND'",
      "replace": "'ROUND'"
    }
  ]
},
{
  "name": "General: lose normalized station scaling",
  "covers": [
    "LS04A2-4"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/wrc-screen.js",
      "find": "attachmentStation:placement.station*host.path.length",
      "replace": "attachmentStation:placement.station"
    }
  ]
},
{
  "name": "General: ignore unknown nozzle thrust basis",
  "covers": [
    "LS04A2-5"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/wrc-screen.js",
      "find": "if(intent==='penetrating'&&settings.designPressure>0&&settings.thrustBasis==='not-applicable')return unresolved(",
      "replace": "if(false)return unresolved("
    }
  ]
},
{
  "name": "Critical: allow singular incompressible elastic material",
  "covers": [
    "LS04B1-1"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/legacy-fe.js",
      "find": "options.poissonRatio>=0.5",
      "replace": "options.poissonRatio>0.5"
    }
  ]
},
{
  "name": "Critical: permit zero stiffness",
  "covers": [
    "LS04B1-2"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/legacy-fe.js",
      "find": "options.elasticModulus<=0",
      "replace": "options.elasticModulus<0"
    }
  ]
},
{
  "name": "Critical: permit load ring beyond modeled plug",
  "covers": [
    "LS04B1-3"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/legacy-fe.js",
      "find": "options.loadRing>options.plugRings",
      "replace": "false"
    }
  ]
},
{
  "name": "General: accept odd patch divisions",
  "covers": [
    "LS04B1-4"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/legacy-fe.js",
      "find": "options.patchDivisions%2!==0",
      "replace": "false"
    }
  ]
},
{
  "name": "General: lose configured plug stiffness",
  "covers": [
    "LS04B1-5"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/legacy-fe.js",
      "find": "options:{...options,preconditioner:p.preconditioner}",
      "replace": "options:{...options,plugFactor:20,preconditioner:p.preconditioner}"
    }
  ]
},
{
  "name": "Critical: use outer instead of mean host radius",
  "covers": [
    "LS04B2-1"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/physical-shell.js",
      "find": "const R=(host.section.outer+host.section.inner)/2",
      "replace": "const R=host.section.outer"
    }
  ]
},
{
  "name": "Critical: cut away external trunnion host wall",
  "covers": [
    "LS04B2-2"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/physical-shell.js",
      "find": "if(intent==='external'){",
      "replace": "if(intent==='penetrating'){"
    }
  ]
},
{
  "name": "Critical: omit free-end lever arm",
  "covers": [
    "LS04B2-3"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/physical-shell.js",
      "find": "const atCenter=sub(M,cross(sub(center,reference),F));",
      "replace": "const atCenter=M;"
    }
  ]
},
{
  "name": "General: omit attachment material input",
  "covers": [
    "LS04B2-4"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/physical-shell.js",
      "find": "elasticModulus:s.tubeE",
      "replace": "elasticModulus:s.hostE"
    }
  ]
},
{
  "name": "General: lose interface offset",
  "covers": [
    "LS04B2-5"
  ],
  "mutations": [
    {
      "file": "src/app/modeller/physical-shell.js",
      "find": "offset:sub(rootPoint,hostPoint)",
      "replace": "offset:[0,0,0]"
    }
  ]
},
{
  "name": "Critical: reverse rigid offset rotation",
  "covers": [
    "LS04B3-1"
  ],
  "mutations": [
    {
      "file": "src/core/local-shell/offset-coupling.js",
      "find": "cross(a,offset)[j]",
      "replace": "cross(offset,a)[j]"
    }
  ]
},
{
  "name": "Critical: lose attachment offset",
  "covers": [
    "LS04B3-2"
  ],
  "mutations": [
    {
      "file": "src/core/local-shell/offset-coupling.js",
      "find": "[[h,[0,0,0]],[t,d]]",
      "replace": "[[h,[0,0,0]],[t,[0,0,0]]]"
    }
  ]
},
{
  "name": "Critical: reverse virtual work transfer",
  "covers": [
    "LS04B3-3"
  ],
  "mutations": [
    {
      "file": "src/core/local-shell/offset-coupling.js",
      "find": "result[j]+=v*f[i]",
      "replace": "result[j]-=v*f[i]"
    }
  ]
},
{
  "name": "General: ignore fixed cut boundary",
  "covers": [
    "LS04B3-4"
  ],
  "mutations": [
    {
      "file": "src/core/local-shell/offset-coupling.js",
      "find": "if(fixed.has(n.nodeId)||used.has(n.nodeId))",
      "replace": "if(used.has(n.nodeId))"
    }
  ]
},
{
  "name": "General: omit element stiffness contribution",
  "covers": [
    "LS04B3-5"
  ],
  "mutations": [
    {
      "file": "src/core/local-shell/offset-coupling.js",
      "find": "+=u*K[a][b]*v",
      "replace": "+=0*u*K[a][b]*v"
    }
  ]
}
];
if(isMain(import.meta.url))runFalsifiers(CHECK,FALSIFIERS);
