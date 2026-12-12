import {healthThresholds} from './health-rules.js';

export function mountGeometryHealth(host, {getDoc, getBodyIds, getUnbuilt, getMeshSize, submit, highlight, onChange=()=>{}}) {
  const make = (tag, text) => Object.assign(document.createElement(tag), {textContent:text});
  const section = make('details', '');
  section.id = 'geometry-health';
  const run = make('button', 'Check geometry');
  run.type = 'button';
  const status = make('p', 'Not checked. This advisory does not block export.');
  status.setAttribute('role', 'status');
  status.dataset.state = 'idle';
  const thresholds = make('p', '');
  const list = make('ul', '');
  section.append(make('summary', 'Geometry health'), run, status, thresholds, list);
  host.querySelector('#mesh-handoff-summary').after(section);
  let sequence = 0, scan = null, currentReceipt = null;
  const fmt = value => value === null ? 'not available' : Number(value.toPrecision(6)).toString();
  function invalidate(message = 'Geometry health is out of date. Run Check geometry again.') {
    if (!scan) return;
    scan = null; currentReceipt = null;
    status.dataset.state = 'stale';
    status.textContent = message;
    thresholds.textContent = '';
    list.replaceChildren();
    highlight([], ''); onChange();
  }
  function refresh() {
    if (scan && (scan.source !== getDoc() || scan.meshSize !== getMeshSize())) invalidate();
  }
  function accept(receipt) {
    refresh();
    if (!scan || scan.id !== receipt?.id) return;
    const rows = [...receipt.results, ...scan.unbuilt];
    currentReceipt = receipt;
    list.replaceChildren();
    for (const row of rows) {
      const card = make('li', '');
      card.dataset.healthBody = row.id;
      card.dataset.state = row.state;
      const label = row.id + ' · ' + row.state;
      if (row.metrics) {
        const pick = make('button', label);
        pick.type = 'button';
        pick.onclick = () => highlight([row.id], 'Geometry health: ' + label);
        card.append(pick, make('p', row.metrics.solids + ' solid(s); shortest edge ' +
          fmt(row.metrics.minEdgeMm) + ' mm; smallest face ' + fmt(row.metrics.minFaceMm2) + ' mm².'));
      } else card.append(make('strong', label));
      if (row.findings.length) card.append(make('p', row.findings.join(' ')));
      list.append(card);
    }
    status.dataset.state = rows.length && rows.every(r => r.state === 'ok') ? 'ok' : 'review';
    status.textContent = rows.length ? ['ok','warning','invalid','unavailable']
      .map(state => rows.filter(r => r.state === state).length + ' ' + state).join(' · ') :
      'No final native bodies to inspect.';
    onChange();
  }
  run.onclick = () => {
    refresh();
    try {
      const meshSize = getMeshSize(), limits = healthThresholds(meshSize), bodyIds = getBodyIds();
      scan = {source:getDoc(), meshSize, id:++sequence, unbuilt:getUnbuilt()};
      currentReceipt = null; onChange();
      list.replaceChildren();
      highlight([], '');
      thresholds.textContent = 'Thresholds: edge ' + fmt(limits.edgeMm) + ' mm; face ' + fmt(limits.faceMm2) +
        ' mm² (' + (meshSize === '' ? 'defaults; no mesh size entered' : 'half the requested mesh size, then squared for area') + ').';
      status.dataset.state = 'pending';
      status.textContent = 'Inspecting current native geometry…';
      const request = {id:scan.id, thresholds:limits, bodyIds};
      if (!bodyIds.length) accept({...request, results:[]});
      else submit(request);
    } catch (error) {
      scan = null; currentReceipt = null; onChange();
      status.dataset.state = 'unavailable';
      status.textContent = error.message;
      thresholds.textContent = '';
      list.replaceChildren();
      highlight([], '');
    }
  };
  return {refresh, accept, invalidate, receipt:()=>scan?.source===getDoc()&&scan.meshSize===getMeshSize()?currentReceipt:null, interrupted:() => {
    if (status.dataset.state === 'pending') invalidate('Geometry check was interrupted. Run it again.');
  }};
}
