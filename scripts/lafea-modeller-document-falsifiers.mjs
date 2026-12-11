import { isMain, runFalsifiers } from './lib/falsify.mjs';
export const CHECK = 'scripts/lafea-modeller-document-check.mjs';
export const FALSIFIERS = [
  {
    "name": "Critical: ignore dependency revision",
    "covers": [
      "LS01-AC1"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/document.js",
        "find": "deps.map(d => d.version)",
        "replace": "[]"
      }
    ]
  },
  {
    "name": "Critical: incorrect elbow arc length",
    "covers": [
      "LS01-AC2"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/analytic-operations.js",
        "find": "radius * angle * Math.PI / 180",
        "replace": "radius * angle / 180"
      }
    ]
  },
  {
    "name": "Critical: use outside radius as bore radius",
    "covers": [
      "LS01-AC2"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/analytic-operations.js",
        "find": "const inner = outer - thickness;\n  return { kind: 'annulus'",
        "replace": "const inner = outer - thickness / 2;\n  return { kind: 'annulus'"
      }
    ]
  },
  {
    "name": "General: retain redo after divergent edit",
    "covers": [
      "LS01-AC3"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/document.js",
        "find": "future.length = 0;",
        "replace": "/* deliberately retain obsolete future */"
      }
    ]
  },
  {
    "name": "General: lose revision on restore",
    "covers": [
      "LS01-AC4"
    ],
    "mutations": [
      {
        "file": "src/app/modeller/document.js",
        "find": "createDocument(parsed.features, parsed.revision)",
        "replace": "createDocument(parsed.features, 0)"
      }
    ]
  }
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
