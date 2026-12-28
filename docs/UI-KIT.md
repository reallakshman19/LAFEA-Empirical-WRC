# Shared page kit (`src/app/ui-kit/`)

One look and one set of input rules for every tab. The branch connection is the first tab on it
(`src/app/branch/branch-panel.js` is the example to copy). Check: `scripts/wrc-ui-kit-check.mjs`, with falsifiers.

A page reads top to bottom: header, input card, dimensioned sketch, results with utilisation bars, limits; and a record
to print or download.

| File | What it gives |
|---|---|
| `fields.js` | A field's description, where its value came from (`fieldStates`), which required ones are blank (`missingInputs`), and `citation()` |
| `field-view.js` | The input or dropdown with its source line (`fieldHtml`, `groupHtml`), filling and reading controls, marking states |
| `page.js` | `headerHtml`, `inputCardHtml`, `sketchPanelHtml`, `openRecord` (print or download); brings in `ui-kit.css` |
| `undo.js` | `UNDO_ACTIONS` (the two buttons) and `mountUndo()`: Undo and Redo of the case, by button and by key |
| `utilisation.js` | `utilisationHtml(rows)`: values against allowables, for the tab and the record |
| `record.js` | `buildRecordHtml()`: the calculation record. Load it with `import()` when asked for |
| `sketch.js` | The SVG frame, dimension lines with arrowheads, leader notes |

## The rules it holds

1. **Required unless said otherwise.** A blank required input shows `INPUT_REQUIRED`, is named at the top of the card, and
   the calculation is refused. The tab must stop on `missingInputs()`; the kit never fills a value.
2. **No database value without its source.** A database value is `{ value, source: { standard, edition, table, note? } }`;
   one without a standard, an edition and a table throws.
3. **An override is marked** and shows what the database gives. A dropdown that only fills other inputs shows what it fills (`note`), not a source.
4. **A dropdown opens on "Choose…"**, never on a value nobody picked.
5. **Every allowable names its source.** A bar passes at 1.0 or less and fails above. There is no "nearly" colour: no
   source sets one.
6. **A record step needs an equation, numbers and a source**, or the record is refused.

7. **A run button waits.** `showRunNeeds()` turns it off while an input that the run needs is blank or impossible, and the line under it says which.

## Undo and Redo

The tab keeps one `show(case)`, which puts a case on the page and saves it, and one `commit(case, key)`, which shows it and records a step. Every change goes through
`commit`: an input (its path as the key while it is typed in, so that the typing in one box is one step), starting again, an opened project. Undo and Redo call `show`
themselves. A step is the whole case, so what a choice filled in goes back with it.

## Putting a tab on the kit

1. Add the class `kit` to the host beside `wrc`. Keep the tab's own data attribute (`data-tk`, `data-sk`…): pass it as
   `attr`, so its tests keep their selectors.
2. Keep the field tuples; add `{ group, required, kind, options }` as a fifth item only where needed.
3. Build the page from `headerHtml`, `inputCardHtml` with `groupHtml`, and `<div class="kit__main">` holding
   `sketchPanelHtml` and the tab's `wrc__results`.
4. On each change: `showFieldStates`, `showInputStatus(inputStatus(missing, states))`, then the sketch and the results.
5. For the record, pass the numbers the check already worked out; do not work them out again.

No engineering value lives in the kit. The database's values wait for the owner's choice of source and edition.

Screens of the first tab: [before](ui-kit/branch-before.png), [after](ui-kit/branch-after.png),
[blank inputs](ui-kit/branch-input-required.png), [the record](ui-kit/branch-record.png).
