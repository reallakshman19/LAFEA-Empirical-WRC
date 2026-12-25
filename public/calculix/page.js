/**
 * The results page: draws results.json (written by tools/calculix/run.mjs), convergence.json, solid.json and sizes.json. It judges nothing and
 * holds no result of its own. The same page, in its light look, is what is printed and what "Download record" saves.
 */
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (v, digits = 4) => (v === null || v === undefined ? '—' : v.toLocaleString('en-US', { minimumSignificantDigits: digits, maximumSignificantDigits: digits }).replace('-', '−'));
const percent = (d) => (d === null ? '—' : Math.abs(d) < 0.0005 ? '0.0 %' : `${d < 0 ? '−' : '+'}${Math.abs(d * 100).toFixed(Math.abs(d) < 0.0995 ? 1 : 0)} %`);

/** How each compared number is made: equation and source, for the record. */
const STEPS = [
  ['Difference', 'app ÷ CalculiX − 1', 'Definition; a count (lobes) must be equal'],
  ['Pass mark', '|difference| ≤ 3 %', 'The acceptance set for this comparison (roadmap step 1.4): 2 to 3 %'],
  ['Surface stress from CalculiX', 'σ = (σ₁ + σ₂)/2 ± √3·(σ₁ − σ₂)/2, with σ₁, σ₂ at the two points through the wall', 'CalculiX solves an S8R shell as a 20-node solid with 2 × 2 × 2 points (CalculiX CrunchiX manual, S8R); a straight line through ±1/√3 of the half wall'],
  ['Hot-spot stress', 'σ = 1.67·σ(0.4·t) − 0.67·σ(1.0·t) from the weld toe', 'IIW structural hot-spot stress, linear extrapolation, as the app reads it'],
  ['Flexibility k', 'the cap\'s turn less the beam parts, as a length of pipe in its own diameters: EPRI\'s definition', 'EPRI TR-110162 (trunnion), EPRI TR-110996 (branch); the app\'s own function, given CalculiX\'s turns'],
  ['Solid model', 'rigid cap moved by unit amounts; the unit loads are the sums of those steps whose reactions give them', 'CalculiX C3D20R, 20-node bricks; no weld bead unless a leg is named; the pad joined to the pipe over its whole face, as both shell codes take it'],
  ['Hot-spot stress in the solid', 'the same equation, on the surface, from the toe on the outside of the wall', 'IIW structural hot-spot stress; the shells place their toe on the mid-wall'],
  ['Largest stress intensity, by size', 'max(|σₕ|, |σₓ|, |σₕ − σₓ|), σₕ round the pipe and σₓ along it, the pipe\'s beam stress included', 'Tresca, at the points on the attachment\'s two axes that the load bends, outside and inside; no shear there by symmetry'],
  ['Buckling pressure', 'p = factor × reference pressure × (1 + t/(2·Rm))', 'CalculiX *BUCKLE; the last term brings its pressure, on the outer face, to the app\'s mid-wall'],
];

export function differenceBar(d, scale, mark) {
  const W = 190; const x = (v) => ((v - scale.min) / (scale.max - scale.min)) * W;
  if (d === null) return '';
  const end = x(Math.max(scale.min, Math.min(scale.max, d)));
  const colour = mark === 'PASS' ? 'var(--ok)' : 'var(--bad)';
  return `<svg viewBox="0 0 ${W} 14" role="img" aria-label="${esc(percent(d))}" data-tip="${esc(`${percent(d)}, limit ±3 %`)}">
    <rect class="band" x="${x(-scale.limit)}" y="0" width="${x(scale.limit) - x(-scale.limit)}" height="14"/>
    <rect x="${Math.min(x(0), end)}" y="4" width="${Math.max(1, Math.abs(end - x(0)))}" height="6" rx="1" fill="${colour}"/>
    <line class="axis" x1="${x(0)}" x2="${x(0)}" y1="0" y2="14"/><rect x="0" y="0" width="${W}" height="14" fill="transparent"/></svg>`;
}

/** Value against number of elements (log scale) for both codes. */
export function convergencePlot(study, row) {
  const W = 480; const H = 230; const M = { l: 62, r: 88, t: 12, b: 38 };
  const all = [...study.app, ...study.calculix];
  const lo = Math.min(...all.map((p) => p.value), row.known ?? Infinity); const hi = Math.max(...all.map((p) => p.value), row.known ?? -Infinity);
  const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.02;
  const step = [1, 2, 2.5, 5, 10].map((k) => k * 10 ** Math.floor(Math.log10((hi - lo + 2 * pad) / 4))).find((s) => (hi - lo + 2 * pad) / s <= 5);
  const y0 = Math.floor((lo - pad) / step) * step; const y1 = Math.ceil((hi + pad) / step) * step;
  const e0 = Math.min(...all.map((p) => p.elements)) / 1.3; const e1 = Math.max(...all.map((p) => p.elements)) * 1.3;
  const x = (e) => M.l + (Math.log(e / e0) / Math.log(e1 / e0)) * (W - M.l - M.r); const y = (v) => H - M.b - ((v - y0) / (y1 - y0)) * (H - M.t - M.b);
  const ticks = Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step);
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9) + (step / 10 ** Math.floor(Math.log10(step)) === 2.5 ? 1 : 0));
  const elementTicks = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].filter((e) => e > e0 && e < e1);
  const shown = elementTicks.length > 5 ? elementTicks.filter((e) => /^[15]0+$/.test(String(e))) : elementTicks;
  const series = [['app', 'App', 'var(--app)'], ['calculix', 'CalculiX', 'var(--ccx)']].map(([key, name, colour]) => {
    const points = study[key]; const last = points.at(-1);
    return `<polyline points="${points.map((p) => `${x(p.elements)},${y(p.value)}`).join(' ')}" fill="none" stroke="${colour}" stroke-width="2"/>${points.map((p) => `<circle cx="${x(p.elements)}" cy="${y(p.value)}" r="${p.used ? 6 : 4}" fill="${colour}" stroke="var(--panel)" stroke-width="2" tabindex="0" data-tip="${esc(`${name}: ${num(p.value, 5)} ${row.unit} with ${p.elements.toLocaleString('en-US')} elements${p.used ? ' (the mesh compared)' : ''}`)}"/>`).join('')}<text class="strong end" x="${x(last.elements) + 11}" y="${y(last.value) + 4}">${name}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Mesh convergence: ${row.quantity}`)}">
    ${ticks.map((v) => `<line class="hair" x1="${M.l}" x2="${W - M.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${M.l - 8}" y="${y(v) + 4}" text-anchor="end">${v.toFixed(decimals)}</text>`).join('')}
    ${shown.map((e) => `<text x="${x(e)}" y="${H - M.b + 16}" text-anchor="middle">${e.toLocaleString('en-US')}</text>`).join('')}
    <text x="${(M.l + W - M.r) / 2}" y="${H - 5}" text-anchor="middle">Elements</text>
    ${row.known === undefined ? '' : `<line class="axis" stroke-dasharray="5 4" x1="${M.l}" x2="${W - M.r}" y1="${y(row.known)}" y2="${y(row.known)}"/>`}
    ${series}</svg>`;
}

/** Dimension line with end ticks and its value. */
function dimension(x1, y1, x2, y2, text) {
  const flat = y1 === y2; const [cx, cy] = [(x1 + x2) / 2, (y1 + y2) / 2];
  const tick = (x, y) => `<line class="dim" x1="${x - 4}" y1="${y + 4}" x2="${x + 4}" y2="${y - 4}"/>`;
  return `<line class="dim" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>${tick(x1, y1)}${tick(x2, y2)}<text class="strong" x="${flat ? cx : cx + 7}" y="${flat ? cy - 6 : cy + 4}" text-anchor="${flat ? 'middle' : 'start'}">${esc(text)}</text>`;
}

/** The model from the side, dimensions in mm; proportions as the model's, except where the caption says so. */
export function sketchSvg(s) {
  const W = 480; const H = 230;
  if (s.kind === 'flange') {
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Half section of a weld neck flange"><path class="fill" d="M120 190 H330 V145 H215 L170 75 V30 H120 Z"/><line class="dim" stroke-dasharray="10 4 2 4" x1="60" x2="60" y1="20" y2="205"/><text x="66" y="215">axis</text>
      <text class="strong" x="182" y="50">pipe stub</text><text class="strong" x="212" y="105">hub</text><text class="strong" x="250" y="172">ring</text><text x="345" y="172">not to scale</text></svg>`;
  }
  if (s.kind === 'wall') {
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Half section of the hollow cylinder"><line class="dim" stroke-dasharray="10 4 2 4" x1="60" x2="60" y1="20" y2="200"/><text x="66" y="30">axis</text><rect class="fill" x="200" y="60" width="140" height="80"/>
      <text class="strong" x="192" y="104" text-anchor="end">100 °C</text><text class="strong" x="385" y="104">0 °C</text>${dimension(60, 170, 200, 170, `${s.a}`)}${dimension(60, 200, 340, 200, `${s.b}`)}${dimension(356, 60, 356, 140, '')}<text class="strong" x="364" y="76">${s.L}</text></svg>`;
  }
  const up = s.attachment ? s.attachment.height : 0;
  const k = Math.min(330 / s.L, 150 / (s.D + up)); const [w, h] = [s.L * k, s.D * k];
  const [x0, top] = [40 + (330 - w) / 2, 14 + up * k];
  const parts = [`<rect class="fill" x="${x0}" y="${top}" width="${w}" height="${h}"/>`, `<line class="dim" stroke-dasharray="10 4 2 4" x1="${x0 - 14}" x2="${x0 + w + 14}" y1="${top + h / 2}" y2="${top + h / 2}"/>`];
  const wall = (x, dir) => Array.from({ length: Math.max(2, Math.floor(h / 10)) }, (_, i) => `<line class="dim" x1="${x}" y1="${top + i * 10}" x2="${x + dir * 8}" y2="${top + i * 10 + 8}"/>`).join('');
  if (s.attachment) {
    const a = s.attachment.width * k; const cx = x0 + w / 2;
    parts.push(wall(x0, -1), s.free ? '' : wall(x0 + w, 1), `<rect class="fill" x="${cx - a / 2}" y="${top - up * k}" width="${a}" height="${up * k}"/>`, `<text class="strong" x="${cx + a / 2 + 8}" y="${top - up * k + 12}">${esc(s.attachment.label)}</text>`);
    if (s.attachment.tall) parts.push(dimension(cx - a / 2 - 12, top - up * k, cx - a / 2 - 12, top, ''), `<text class="strong" x="${cx - a / 2 - 20}" y="${top - (up * k) / 2 + 4}" text-anchor="end">${esc(s.attachment.tall)}</text>`);
    if (s.pad) parts.push(`<line class="ink" stroke-width="4" x1="${cx - (s.pad * k) / 2}" x2="${cx + (s.pad * k) / 2}" y1="${top}" y2="${top}"/><text class="strong" x="${cx + (s.pad * k) / 2 + 6}" y="${top - 5}">pad ${s.pad}</text>`);
  }
  parts.push(dimension(x0, top + h + 22, x0 + w, top + h + 22, `${s.L}`), dimension(x0 + w + 26, top, x0 + w + 26, top + h, `⌀ ${s.D}`), `<text x="${x0}" y="${top + h + 40}">wall ${s.t}${s.load ? `, loads: ${esc(s.load)}` : ''}${s.note ? `; ${esc(s.note)}` : ''}</text>`);
  return `<svg viewBox="0 0 ${W} ${Math.max(150, top + h + 50)}" role="img" aria-label="The model from the side">${parts.join('')}</svg>`;
}

function caseHtml(c, study, scale, limit) {
  const passed = c.rows.filter((r) => r.mark === 'PASS').length;
  const known = c.rows.some((r) => r.known !== undefined); const judged = c.rows.some((r) => r.solid !== undefined);
  const sources = [...new Set(c.rows.map((r) => r.knownSource).filter(Boolean))];
  const plotted = study && c.rows.find((r) => r.id === study.quantity);
  const row = (r) => `<tr><td>${esc(r.quantity)}</td>${known ? `<td class="n">${num(r.known)}</td>` : ''}<td class="n">${r.whole ? r.app : num(r.app)}</td><td class="n">${r.whole ? r.calculix : num(r.calculix)}</td>${judged ? `<td class="n">${num(r.solid)}</td>` : ''}<td>${esc(r.unit)}</td><td class="n">${percent(r.difference)}</td><td class="bar">${differenceBar(r.difference, { ...scale, limit }, r.mark)}</td><td class="mark ${r.mark.split(' ')[0]}">${r.mark}</td></tr>`;
  return `<section class="card" id="${esc(c.id)}">
    <div class="casehead"><h2>${esc(c.title)}</h2><span class="mark ${passed === c.rows.length ? 'PASS' : 'MISS'}">${passed} of ${c.rows.length} within 3 %</span></div>
    <p>${esc(c.about.compares)}</p>${c.errors.map((e) => `<p class="mark MISS">${esc(e)}</p>`).join('')}
    <div class="scroll"><table><tr><th>Quantity</th>${known ? '<th class="n">Published or exact</th>' : ''}<th class="n">App</th><th class="n">CalculiX${judged ? ' shells' : ''}</th>${judged ? '<th class="n">Solid model</th>' : ''}<th>Unit</th><th class="n">Difference</th><th>Band: ±3 %</th><th>Mark</th></tr>${c.rows.map(row).join('')}</table></div>
    ${judged ? '<p class="muted">Where there is a solid model\'s value, the difference and the mark are against it; otherwise against CalculiX\'s shells.</p>' : ''}
    ${sources.map((s) => `<p class="muted">Published or exact: ${esc(s)}.</p>`).join('')}
    <div class="pair"><div><h3>Model${c.about.sketch.name ? ` (${esc(c.about.sketch.name)})` : ''}, mm</h3>${sketchSvg(c.about.sketch)}</div>
    <div>${plotted ? `<h3>Mesh convergence: ${esc(plotted.quantity)}${plotted.unit ? `, ${esc(plotted.unit)}` : ''}</h3><div class="legend"><span><i style="background:var(--app)"></i>App</span><span><i style="background:var(--ccx)"></i>CalculiX</span>${plotted.known === undefined ? '' : '<span>Dashed: published or exact</span>'}<span>Large dot: the mesh compared</span></div>${convergencePlot(study, plotted)}` : `<h3>Mesh convergence</h3><p class="muted">${c.id === 'flange' ? 'Both codes solve the same mesh, so none is plotted.' : 'None: both codes give the closed-form answer already.'}</p>`}</div></div>
    <div class="scroll"><table><tr><th>Input</th><th>Value</th><th>Unit</th><th>Source</th></tr>${c.about.inputs.map((i) => `<tr><td>${esc(i.label)}</td><td>${esc(i.value)}</td><td>${esc(i.unit)}</td><td class="muted">${esc(i.source)}</td></tr>`).join('')}</table></div>
  </section>`;
}

/** solid.json (tools/calculix/solid/run.mjs) beside the two shell codes' numbers, which stay in results.json. */
export function solidHtml(results, solid) {
  const rows = solid.rows.map((s) => ({ ...s, ...results.cases.find((c) => c.id === s.case).rows.find((r) => r.id === s.id), solid: s.solid }));
  const off = (v, of) => (Math.sign(v) === Math.sign(of) ? percent(v / of - 1) : 'opposite sign');
  const closer = (r) => {
    if (Math.sign(r.app) !== Math.sign(r.solid) && Math.sign(r.calculix) !== Math.sign(r.solid)) return 'Neither';
    return Math.abs(r.app - r.solid) < Math.abs(r.calculix - r.solid) ? 'App' : 'Shells';
  };
  const label = (r) => (r.case === 'branch' ? `Branch ${r.quantity[0].toLowerCase()}${r.quantity.slice(1)}` : r.case === 'shoe' ? `Shoe, ${r.quantity}` : r.quantity);
  const cells = (r) => `<td class="n">${num(r.solid)}</td><td class="n">${num(r.app)}</td><td class="n">${off(r.app, r.solid)}</td><td class="n">${num(r.calculix)}</td><td class="n">${off(r.calculix, r.solid)}</td>`;
  const head = (last, unit = true) => `<tr><th>Quantity</th>${unit ? '<th>Unit</th>' : ''}<th class="n">Solid</th><th class="n">App</th><th class="n">App against solid</th><th class="n">CalculiX shells</th><th class="n">Shells against solid</th>${last}</tr>`;
  const table = (list) => `<div class="scroll"><table>${head('<th class="n">Finer mesh moved it</th><th>Nearer the solid</th>', list.some((r) => r.unit))}${list.map((r) => `<tr><td>${esc(label(r))}</td>${r.unit ? `<td>${esc(r.unit)}</td>` : ''}${cells(r)}<td class="n">${percent(r.finer)}</td><td>${closer(r)}</td></tr>`).join('')}</table></div>`;
  const flexible = rows.filter((r) => r.unit === ''); const published = flexible.filter((r) => r.known !== undefined);
  const spot = rows.find((r) => r.shellSpot !== undefined);
  const names = Object.fromEntries(results.cases.find((c) => c.id === 'trunnion').rows.map((r) => [r.id, r]));
  const within = published.filter((r) => Math.abs(r.app / r.solid - 1) <= results.limit).length;
  return `<section class="card" id="solid"><div class="casehead"><h2>Against a solid model</h2><span class="muted">CalculiX ${esc(solid.calculix)}, C3D20R, run ${esc(solid.date)}; the judge of these quantities</span></div>
    <p>Both codes above treat a wall as a shell. A solid model does not, so it shows which of them to believe where they differ. On the ${published.length} EPRI flexibilities the app is nearer the solid on ${published.filter((r) => closer(r) === 'App').length}, and within 3 % of it on ${within}.</p>
    <h3>Flexibility k</h3>${table(flexible)}
    <h3>Hot-spot stress at the weld toe</h3>${table(rows.filter((r) => r.unit !== ''))}
    ${spot ? `<p>${esc(label(spot))}: with half the pad on each side of the wall and read at the shells' own spot, the solid gives ${num(spot.shellSpot)} ${esc(spot.unit)}. The app differs from that by ${off(spot.app, spot.shellSpot)}, the shells by ${off(spot.calculix, spot.shellSpot)}.</p>` : ''}
    <p class="muted">The example trunnion's wall is too thick for a shell: neither code is right there, even where they agree. No weld bead is modelled, so stresses at a toe are evidence, not exact values.</p>
    <h3>Control: the example trunnion with every wall at ${esc(solid.thin)} of its thickness</h3>
    <p>On thin walls shell theory holds, so the solid should agree with the shells. Stresses are read at the shells' own spot.</p>
    <div class="scroll"><table>${head('<th class="n">Finer mesh moved it</th>')}${solid.control.map((r) => `<tr><td>${esc(names[r.id].quantity)}</td><td>${esc(names[r.id].unit)}</td>${cells(r)}<td class="n">${percent(r.finer)}</td></tr>`).join('')}</table></div>
  </section>`;
}

/** sizes.json (tools/calculix/solid/sizes.mjs): the app's stress against the solid's, size by size. */
export function sizesHtml(sizes, limit) {
  const of = (family) => sizes.rows.filter((r) => r.family === family);
  /** null where the app has no stress to read: beside a large trunnion on a thick wall or pad. */
  const off = (app, r, load) => (app[load] === null ? null : app[load] / r.solid[load] - 1);
  const span = (all) => { const list = all.filter((v) => v !== null); const [a, b] = [Math.min(...list), Math.max(...list)]; return `${percent(a)} to ${percent(b)}`.replaceAll(' %', '\u00a0%'); };
  const cell = (d) => `<td class="n${d !== null && d < -limit ? ' MISS' : ''}">${percent(d)}</td>`;
  const table = (head, rows) => `<div class="scroll"><table>${head}${rows.map((r) => `<tr>${r.join('')}</tr>`).join('')}</table></div>`;
  const given = (...values) => values.map((v) => `<td class="n">${v === undefined ? '—' : esc(v)}</td>`);
  const heads = (...names) => names.map((n) => `<th class="n">${n}</th>`).join('');
  const across = (rows, app, load) => span(rows.map((r) => off(app(r), r, load)));
  const plain = of('trunnion'); const welded = [...of('trunnion-weld'), ...of('branch-weld')]; const branches = of('branch-weld');
  const against = (r, run, load) => (r.across[run][load] === null ? null : r.across[run][load] / r.across.solid[load] - 1); const wide = (rows, run, load) => span(rows.map((r) => against(r, run, load))); const bare = of('trunnion-weld').filter((r) => !r.pad);
  const joints = (first, second, value) => table(`<tr><th rowspan="2">Joint</th>${['Rm/T', 'd/D', 't/T', 'Leg/T', 'Pad'].map((n) => `<th class="n" rowspan="2">${n}</th>`).join('')}<th class="n" colspan="3">${first}</th><th class="n" colspan="3">${second}</th></tr><tr>${heads('FA', 'MC', 'ML', 'FA', 'MC', 'ML')}</tr>`,
    welded.map((r) => [`<td>${r.family === 'branch-weld' ? 'Branch' : r.example ? 'Trunnion, the tab\'s example' : 'Trunnion'}</td>`, ...given(r.radius, r.size, r.tube, r.leg, r.pad), ...[0, 1].flatMap((k) => ['FA', 'MC', 'ML'].map((load) => cell(value(r, k, load))))]));
  const walls = (r) => r.radius * r.size; const nozzles = of('nozzle').sort((a, b) => walls(a) - walls(b) || a.radius - b.radius);
  const [small, large] = [nozzles.filter((r) => walls(r) <= 10.01), nozzles.filter((r) => walls(r) > 12.01)]; const same = (r) => r.app;
  const low = plain.every((r) => ['FA', 'MC'].every((load) => off(r.app, r, load) < 0));
  const moved = Math.max(...sizes.rows.flatMap((r) => Object.values(r.finer ?? {}).map(Math.abs)));
  return `<section class="card" id="sizes"><div class="casehead"><h2>By size: the app's joint stresses against the solid</h2><span class="muted">CalculiX ${esc(sizes.calculix)}, C3D20R, run ${esc(sizes.date)}; app run ${esc(sizes.appDate)}; changes no mark</span></div>
    <p>App ÷ solid − 1 for the hot-spot stress at the toe, on ${sizes.rows.length} sizes. Red: the app reads low by more than ${limit * 100} %. Rm and T are the pipe's mean radius and wall, d/D the two outside diameters, t the trunnion's or branch's wall. Pad: its share of pipe and pad together.</p>
    <h3>Beside a trunnion, no weld bead</h3>
    <p>Stress round the pipe, outside. The app reads ${low ? 'low on every size under both loads: ' : ''}${across(plain, same, 'FA')} for a push (FA), ${across(plain, same, 'MC')} for a moment round the pipe (MC).${low ? ' It places the toe on the pipe\'s mid-wall; the real one is on the outside, nearer the trunnion.' : ' It reads at the toe where the two outside surfaces meet.'}${plain.some((r) => r.app.FA === null) ? ' A dash: the toe is so close to the shells\' own weld line that the app has no stress to read, and it says so.' : ''}</p>
    ${table(`<tr>${heads('Rm/T', 'd/D', 't/T', 'Pad', 'FA', 'MC')}</tr>`, plain.map((r) => [...given(r.radius, r.size, r.tube, r.pad), cell(off(r.app, r, 'FA')), cell(off(r.app, r, 'MC'))]))}
    <h3>With a fillet weld: the two joints the tabs compare</h3>
    <p>Largest stress intensity at the weld's toe on the pipe. The Branch and Trunnion tabs show both joints: joined at the weld line, and rigid over the weld's leg. On the ${branches.length} branches, under a moment round the run (MC), the joint at the weld line reads ${across(branches, (r) => r.app.line, 'MC')} and the rigid weld ${across(branches, (r) => r.app.rigid, 'MC')}. Leg/T: the weld's leg in walls of the pipe.</p>
    ${joints('At the weld line', 'Rigid weld', (r, k, load) => off([r.app.line, r.app.rigid][k], r, load))}
    <h3>With a fillet weld: the tabs' main result, which has no weld</h3>
    <p>Largest stress across the weld's toe: along the pipe on its axis, round the pipe beside the joint. A fatigue check uses this stress. The solid has the weld; the tabs' main run does not.</p>
    <p>On the ${branches.length} branches, under a moment round the run (MC), the main run reads ${wide(branches, 'main', 'MC')} and the rigid weld ${wide(branches, 'rigid', 'MC')}. On the ${bare.length} trunnions without a pad, the main run reads ${wide(bare, 'main', 'FA')} under FA, ${wide(bare, 'main', 'MC')} under MC and ${wide(bare, 'main', 'ML')} under ML.${low ? ' Beside a trunnion the app\'s toe is too far round the pipe, which happens to be near where a real weld ends: a close figure there does not show that the reading is right.' : ''}</p>
    ${joints('Main run, no weld', 'Rigid weld', (r, k, load) => against(r, ['main', 'rigid'][k], load))}
    <h3>Round the nozzle check's attachment</h3>
    <p>Largest stress intensity at the attachment's edge. The app's attachment is a plate ${esc(sizes.plate)} walls thick; the solid's is a full steel bar. The attachment's radius in pipe walls, r0/T, orders the differences. Up to 10 walls the app reads ${across(small, same, 'FA')} under a push (P). Above 12 walls it reads ${across(large, same, 'FA')} under P, ${across(large, same, 'MC')} under Mc and ${across(large, same, 'ML')} under Ml.</p>
    ${table(`<tr>${heads('r0/T', 'Rm/T', 'r0/Rm', 'P', 'Mc', 'Ml')}</tr>`, nozzles.map((r) => [...given(walls(r).toFixed(1), r.radius, r.size), ...['FA', 'MC', 'ML'].map((load) => cell(off(r.app, r, load)))]))}
    <p class="muted">Pipe outside diameter ${esc(sizes.pipe.outsideDiameter)} mm, ${esc(sizes.pipe.length)} mm long, clamped at both ends (the tab's example keeps its own sizes); one load at a time; no pressure. ${sizes.rows.filter((r) => r.finer).length} of the solids were solved again on a finer mesh, which moved no stress shown by more than ${percent(moved).slice(1)}. The stresses are in sizes.json.</p>
  </section>`;
}

export function pageHtml(results, convergence, solid, sizes) {
  const rows = results.cases.flatMap((c) => c.rows);
  const count = (mark) => rows.filter((r) => r.mark === mark).length;
  const found = rows.map((r) => r.difference).filter((d) => d !== null);
  const scale = { min: Math.floor(Math.min(-0.05, ...found) * 20) / 20, max: Math.ceil(Math.max(0.05, ...found) * 20) / 20 };
  const stiffer = rows.filter((r) => r.mark === 'MISS').every((r) => (r.id === 'pressure' ? r.difference > 0 : r.difference < 0));
  const core = results.cases.find((c) => c.id === 'cylinder')?.rows.at(-1);
  const line = (c) => { const ok = c.rows.filter((r) => r.mark === 'PASS').length; const worst = c.rows.reduce((a, b) => (Math.abs(b.difference ?? Infinity) > Math.abs(a.difference ?? Infinity) ? b : a)); return `<tr><td><a href="#${esc(c.id)}">${esc(c.title)}</a></td><td class="n">${ok} of ${c.rows.length}</td><td class="n">${percent(worst.difference)}</td><td class="mark ${ok === c.rows.length ? 'PASS' : 'MISS'}">${ok === c.rows.length ? 'PASS' : 'MISS'}</td></tr>`; };
  return `<header class="head"><div><h1>App FE against CalculiX</h1><div class="muted">CalculiX ${esc(results.calculix)}, run ${esc(results.date)}. A second finite element code on the same cases, each on its own mesh (the flange: the same mesh).</div></div>
    <div class="actions"><button type="button" data-do="print">Print</button><button type="button" data-do="download">Download record</button></div></header>
    <section class="card"><div class="casehead"><h2>${count('PASS')} of ${rows.length} quantities within 3 %</h2><span class="mark ${count('PASS') === rows.length ? 'PASS' : 'MISS'}">${count('PASS') === rows.length ? 'PASS' : `${rows.length - count('PASS')} outside`}</span></div>
    ${core ? `<p>Which code to believe: on a cylinder with an exact answer (${esc(core.quantity.split(',')[1].trim())}), CalculiX is ${percent(core.calculix / core.known - 1)} from it and the app ${percent(core.app / core.known - 1)}.${stiffer ? ' Wherever a number below is outside 3 %, the app is the stiffer code: it moves less, shows lower stress, or buckles at a higher pressure.' : ''} At a joint, or on a thick wall, a shell is not the judge: ${rows.filter((r) => r.solid !== undefined).length} quantities there are judged against <a href="#solid">the solid model</a>, the others against CalculiX's shells.</p>` : ''}
    <div class="scroll"><table><tr><th>Case</th><th class="n">Within 3 %</th><th class="n">Largest difference</th><th>Mark</th></tr>${results.cases.map(line).join('')}</table></div>
    <p class="muted">CalculiX's own shell elements were first run on the repository's NC01 benchmarks: ${results.elementChecks.filter((e) => e.ok).length} of ${results.elementChecks.length} pass.</p></section>
    ${results.cases.map((c) => caseHtml(c, convergence[c.id], scale, results.limit)).join('')}
    ${solidHtml(results, solid)}
    ${sizesHtml(sizes, results.limit)}
    <section class="card"><h2>How the numbers are made</h2><div class="scroll"><table><tr><th>Step</th><th>Equation</th><th>Source</th></tr>${STEPS.map((s) => `<tr>${s.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>
    <p class="muted">Not compared: peak stresses on a weld line, which rise with every finer mesh in both codes. The decks and the scripts are in tools/calculix.</p></section>`;
}

async function start() {
  const page = document.getElementById('page'); const tip = document.getElementById('tip');
  const read = async (file) => { const r = await fetch(file); if (!r.ok) throw new Error(`${file} did not load (${r.status}).`); return r; };
  let results;
  try {
    results = await (await read('./results.json')).json();
    page.innerHTML = pageHtml(results, await (await read('./convergence.json')).json(), await (await read('./solid.json')).json(), await (await read('./sizes.json')).json());
  } catch (error) { page.textContent = `The results could not be shown: ${error.message}`; return; }
  const show = (e) => {
    const target = e.target.closest?.('[data-tip]');
    if (!target) { tip.hidden = true; return; }
    tip.textContent = target.dataset.tip; tip.hidden = false;
    const box = target.getBoundingClientRect(); const x = e.clientX || box.left; const y = e.clientY || box.top;
    tip.style.left = `${Math.min(x + 12, document.documentElement.clientWidth - tip.offsetWidth - 4) + window.scrollX}px`; tip.style.top = `${y + 14 + window.scrollY}px`;
  };
  for (const type of ['pointermove', 'focusin']) document.addEventListener(type, show);
  window.addEventListener('beforeprint', () => document.body.classList.add('record'));
  window.addEventListener('afterprint', () => document.body.classList.remove('record'));
  page.addEventListener('click', async (e) => {
    const action = e.target.dataset?.do;
    if (action === 'print') window.print();
    if (action !== 'download') return;
    const css = await (await read('./page.css')).text();
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>App FE against CalculiX, ${esc(results.date)}</title><style>${css}</style></head><body class="record"><main>${page.innerHTML}</main></body></html>`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); link.download = `app-against-calculix-${results.date}.html`; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
}
if (typeof document !== 'undefined') await start();
