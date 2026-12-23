# The method for each attachment (roadmap 2.2)

The Local modeller's Results card starts with one row per attachment: the method that checks it, why, and what to do next.

The WRC 537 part is the vessel tab's own. The modeller's WRC 537 screen becomes the case file the WRC 537 tab opens, and
`attachmentMethod` (`src/app/wrc/vessel-methods.js`) reads the method from the calculator's results. The same case gives
the same method, label and reason in both places.

| What the vessel tab's method says | Sent to |
|---|---|
| WRC 537 round or rectangular | WRC 537, already calculated in the card |
| FE only (a lug refused only for limits its FE does not have) | the WRC 537 tab's shell FE: there, through "Export WRC case", or here (`OPEN-IN-MODELLER-LUG.md`) |
| Not calculated, a round trunnion on a straight pipe | Kellogg and the Pipe trunnion tab's shell FE (`OPEN-IN-MODELLER-TRUNNION.md`) |
| Not calculated, any other attachment | the modeller's own shell FE |
| Not calculated because of an input | nowhere: the input is named |

Attachments the vessel tab has no row for:

| | Sent to |
|---|---|
| Pipe shoe | the Pipe shoe tab |
| Inclined, or on an elbow, sphere, head or cone | the modeller's own shell FE |
| No WRC 537 screen yet | nowhere: the row says what to add |

The router starts no engine and makes no number.

## Limits

- The WRC 537 tab can check an attachment on a sphere or head (WRC 537 section 3). The modeller does not build that case
  yet, so it sends one to its own shell FE and says why.
- A row covers one load. An attachment with two WRC 537 screens has two rows.

## Checks

- `scripts/lafea-modeller-method-router-check.mjs`: every sample, and four models past WRC 537, typed by hand into a case
  and put through the vessel tab's `vesselChecks`; the method, label, tone and reason must be the same.
- `scripts/lafea-modeller-method-router-falsifiers.mjs`: nine breaks, each caught.
- `e2e/lafea-modeller-method-router.spec.js`: both samples, and a trunnion made too large, in the browser.

Pictures: `modeller-method-router-2-2/`.
