"""One source-bound assembly per density, with fixed per-body meshes shared."""
from pathlib import Path
import json
from native_trace_return import pair_observed_traces


def density_variants(bodies, sizes, overrides):
    """Each swept body contributes one mesh per level; fixed bodies are reused."""
    exported = [b['id'] for b in bodies if b.get('midwall', {}).get('state') == 'exported']
    return list(range(len(sizes))) if any(b not in overrides for b in exported) else [0]


def variant_rows(rows, index):
    """Retain unresolved rows as evidence, never substitute another density."""
    chosen = [r for r in rows if r.get('densityIndex') is None or r['densityIndex'] == index]
    if len({r['bodyId'] for r in chosen}) != len(chosen):
        raise ValueError('Duplicate shell body within one density variant')
    return chosen


def write_shell_return_batches(output, packet, rows, variants):
    """Emit a separate importable batch for each variant, including partial returns."""
    output = Path(output)
    index_rows = []
    manifest = []
    for index in variants:
        selected = variant_rows(rows, index)
        joints = pair_observed_traces(selected)
        manifest.extend(dict(j, densityIndex=index) for j in joints)
        files = [r['returnFile'] for r in selected if r['state'] == 'meshed']
        name = 'shell-return-batch.json' if len(variants) == 1 else 'shell-return-batch-%02d.json' % index
        header = {'schema': 'native-shell-return-batch/1', 'sourceRevision': packet.get('revision'),
                  'sourceBinding': packet.get('sourceBinding'), 'densityIndex': index, 'jointManifest': joints}
        with (output / name).open('w') as f:
            f.write(json.dumps(header, allow_nan=False)[:-1] + ', "bundles":[')
            for i, file in enumerate(files):
                if i:
                    f.write(',')
                f.write((output / file).read_text())
            f.write(']}')
        index_rows.append({'densityIndex': index, 'file': name,
                           'bodies': [{'bodyId': r['bodyId'], 'state': r['state'],
                                       'meshSizeMm': r.get('meshSizeMm'), 'reason': r.get('reason')}
                                      for r in selected]})
    (output / 'shell-return-index.json').write_text(json.dumps({
        'schema': 'native-shell-return-index/1', 'sourceRevision': packet.get('revision'),
        'sourceBinding': packet.get('sourceBinding'), 'variants': index_rows}, indent=2))
    return manifest
