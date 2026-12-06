"""
E1: extract the WRC 537 (2013) spherical-shell curve data from the licensed bulletin PDF.

Writes src/core/emp1/emp1-wrc537-spherical-data.generated.js. Run it locally only: the PDF is licensed
and is never committed. Needs Python 3.10+ and PyMuPDF (`pip install pymupdf`).

    python -I scripts/emp1-wrc537-spherical-extract.py <path to WRC537_2013.pdf>

What it does, for Figures SR-1..SR-3, SP-1..SP-10 and SM-1..SM-10:
 1. reads the curve-fit coefficient table (a..j for each column) from the coefficient page;
 2. reads every plotted curve from the figure page's vector drawing, maps it to U and Y with the
    figure's own axis labels (or, for the four figures whose labels are not text, the axis read by eye
    from the rendered page), and matches it to the coefficient column whose fit lies closest;
 3. records each curve's plotted U range (the fit is only valid there: past it some fits turn
    negative) and the median and 90th-percentile log10 distance between fit and plotted curve.
It refuses to write if the PDF hash is not the governed one, a coefficient row is incomplete, or a
column has no plotted curve.
"""
import hashlib
import json
import math
import re
import sys
from pathlib import Path

import fitz  # PyMuPDF

SOURCE_SHA256 = '698fcdc3e676e3bc6bbf710bc28ea8b666ac9511a81a0067a5d01088ae4c27b2'
OUT = Path(__file__).resolve().parent.parent / 'src' / 'core' / 'emp1' / 'emp1-wrc537-spherical-data.generated.js'
PRINTED_PAGE_OFFSET = 12  # printed page = PDF page - 12
NAME = {'xM': 'Mx', 'yM': 'My', 'maxyM': 'My(max)', 'maxxM': 'Mx(max)',
        'xN': 'Nx', 'maxxN': 'Nx(max)', 'yN': 'Ny', 'maxyN': 'Ny(max)'}
# Figures whose axis labels are drawn, not text: (log10 of the lowest, log10 of the highest decade), U from 0 to 2.5.
AXES_BY_EYE = {'SR-1': (-2, 2), 'SP-3': (-3, 0), 'SM-3': (-3, 1), 'SM-9': (-3, 1)}
# WRC 537 page 33, "List of nondimensional curves for spherical shells".
HOLLOW = {1: (5, 0.25), 2: (5, 1), 3: (5, 2), 4: (5, 4), 5: (15, 1), 6: (15, 2), 7: (15, 4), 8: (15, 10), 9: (50, 4), 10: (50, 10)}


def fit_y(c, u):
    a, b, cc, d, e, f, g, h, i, j = c
    return (a + cc * u + e * u ** 2 + g * u ** 3 + i * u ** 4) / (1 + b * u + d * u ** 2 + f * u ** 3 + h * u ** 4 + j * u ** 5)


def line_fit(pairs):
    n = len(pairs)
    sx = sum(p for p, _ in pairs); sy = sum(v for _, v in pairs)
    sxx = sum(p * p for p, _ in pairs); sxy = sum(p * v for p, v in pairs)
    k = (n * sxy - sx * sy) / (n * sxx - sx * sx)
    return k, (sy - k * sx) / n


def coefficient_tables(doc):
    out = {}
    for index in range(doc.page_count):
        body = doc[index].get_text()
        m = re.search(r'Curve Fit Coefficients for Figure (S[RPM]-\d+)', body)
        if not m:
            continue
        fig = m.group(1)
        lines = [l.strip() for l in body.splitlines()]
        first = lines.index('Coefficients')
        a_at = lines.index('a', first)
        if fig == 'SR-1':
            cols = ['M', 'P']
        else:
            header = re.sub(r'[^A-Za-z]', '', ''.join(lines[first + 1:a_at]))
            header = re.sub(r'^iMiN', '', header)
            cols = [NAME[t] for t in re.findall(r'(?:max)?[xy][MN]', header)]
            if ''.join(re.findall(r'(?:max)?[xy][MN]', header)) != header:
                raise SystemExit(f'{fig}: cannot read the column header "{header}"')
        rows = {}
        letter, buf, notes = None, [], []
        for line in lines[a_at:] + ['END']:
            numeric = re.fullmatch(r'[-0-9. E+]*', line) is not None
            if re.fullmatch(r'[a-j]', line) or not numeric:
                if letter:
                    # Numbers are in the fixed format d.dddddddE+dd or a bare 0; join split pieces, then split.
                    rest = re.sub(r'\s+', '', ''.join(buf))
                    vals = re.findall(r'-?\d\.\d+E[+-]\d{2}|0', rest)
                    if ''.join(vals) != rest:
                        raise SystemExit(f'{fig} row {letter}: cannot read "{rest}"')
                    rows[letter] = [float(v) for v in vals]
                letter, buf = (line if re.fullmatch(r'[a-j]', line) and 'j' not in rows else None), []
                if letter is None and 'j' in rows:
                    tail = [l for l in lines[lines.index(line) if line in lines else len(lines):] if l]
                    text = re.sub(r'\s+', ' ', ' '.join(tail).replace('', '(').replace('', ')')).strip()
                    text = text.replace('( ) max x M', 'Mx(max)')
                    if text.startswith('Note'):
                        notes.append(text)
                    break
            elif letter:
                buf.append(line)
        if sorted(rows) != list('abcdefghij') or any(len(v) != len(cols) for v in rows.values()):
            raise SystemExit(f'{fig}: incomplete coefficient table')
        out[fig] = {'coefficientPage': index + 1, 'notes': notes, 'columns': {c: [rows[k][i] for k in 'abcdefghij'] for i, c in enumerate(cols)}}
    return out


def plotted_curves(page, fig):
    m = page.rotation_matrix
    words = [(fitz.Rect(w[:4]) * m, w[4]) for w in page.get_text('words')]
    nums = [(r, float(t)) for r, t in words if re.fullmatch(r'\d+(\.\d+)?', t)]
    xl = [(r, v) for r, v in nums if 415 < (r.y0 + r.y1) / 2 < 445 and r.x0 > 147 and r.x1 < 655 and abs(v * 2 - round(v * 2)) < 1e-9]
    yl = [(r, v) for r, v in nums if r.x1 < 150 and v > 0]
    drawings = page.get_drawings()
    if len(xl) >= 2 and len(yl) >= 2:
        kx, mx = line_fit([((r.x0 + r.x1) / 2, v) for r, v in xl])
        ky, my = line_fit([((r.y0 + r.y1) / 2, math.log10(v)) for r, v in yl])
        axes = 'text labels'
    else:
        lo, hi = AXES_BY_EYE[fig]
        ends = []
        for p in drawings:
            for it in p['items']:
                if it[0] == 'l':
                    a, b = it[1] * m, it[2] * m
                    if abs(a.x - b.x) > 300 or abs(a.y - b.y) > 300:
                        ends += [a, b]
        x0 = min(q.x for q in ends); x1 = max(q.x for q in ends)
        y0 = min(q.y for q in ends); y1 = max(q.y for q in ends)
        kx = 2.5 / (x1 - x0); mx = -x0 * kx
        ky = -(hi - lo) / (y1 - y0); my = lo - y1 * ky
        axes = f'read by eye: U 0 to 2.5, Y 1e{lo} to 1e{hi}'
    curves = []
    for p in drawings:
        dashed = p.get('dashes') not in (None, '[] 0')
        # A plotted curve is a long polyline; a short "MAX" curve can be a dashed path of a few segments.
        if len(p['items']) < (3 if dashed else 15):
            continue
        pts = []
        for it in p['items']:
            if it[0] == 'l':
                pts += [it[1] * m, it[2] * m]
            elif it[0] == 'c':
                pts += [it[1] * m, it[4] * m]
        uy = sorted({(kx * q.x + mx, 10 ** (ky * q.y + my)) for q in pts})
        if uy[-1][0] - uy[0][0] < 0.02:
            continue
        curves.append({'dashed': dashed, 'points': uy})
    return curves, axes


def log_errors(coefficients, points):
    out = []
    for u, y in points:
        v = fit_y(coefficients, u)
        out.append(abs(math.log10(v) - math.log10(y)) if v > 0 else 9.0)
    return sorted(out)


def main(pdf):
    digest = hashlib.sha256(Path(pdf).read_bytes()).hexdigest()
    if digest != SOURCE_SHA256:
        raise SystemExit(f'PDF hash {digest} is not the governed WRC 537 (2013) hash {SOURCE_SHA256}')
    doc = fitz.open(pdf)
    tables = coefficient_tables(doc)
    figures = {}
    for fig, table in tables.items():
        figure_page = table['coefficientPage'] - 1
        curves, axes = plotted_curves(doc[figure_page - 1], fig)
        columns = {}
        for name, coefficients in table['columns'].items():
            best = None
            for c in curves:
                errs = log_errors(coefficients, c['points'])
                med = errs[len(errs) // 2]
                if best is None or med < best[0]:
                    best = (med, errs[int(len(errs) * 0.9)], c)
            if best is None or best[0] > 0.02:
                raise SystemExit(f'{fig} {name}: no plotted curve matches the fit (best median log10 error {best and best[0]})')
            med, p90, c = best
            columns[name] = {
                'coefficients': coefficients,
                'U': [round(c['points'][0][0], 2), round(c['points'][-1][0], 2)],
                'dashed': c['dashed'],
                'fitCheck': {'medianLog10Error': round(med, 4), 'p90Log10Error': round(p90, 4)},
            }
        kind, number = fig.split('-')
        number = int(number)
        figures[fig] = {
            'load': {'SR': 'P' if number == 2 else 'M' if number == 3 else 'MAX', 'SP': 'P', 'SM': 'M'}[kind],
            'attachment': 'RIGID' if kind == 'SR' else 'HOLLOW',
            'gamma': HOLLOW[number][0] if kind != 'SR' else None,
            'tau': HOLLOW[number][1] if kind != 'SR' else None,
            'figurePage': figure_page,
            'coefficientPage': table['coefficientPage'],
            'printedPages': [figure_page - PRINTED_PAGE_OFFSET, table['coefficientPage'] - PRINTED_PAGE_OFFSET],
            'axes': axes,
            'notes': table['notes'],
            'curves': columns,
        }
    order = sorted(figures, key=lambda f: ({'SR': 0, 'SP': 1, 'SM': 2}[f[:2]], int(f.split('-')[1])))
    if len(order) != 23:
        raise SystemExit(f'expected 23 figures, found {len(order)}')
    body = json.dumps({f: figures[f] for f in order}, indent=1, ensure_ascii=False)
    # Keep each list of numbers (coefficients, U range, pages) on one line.
    body = re.sub(r'\[\s*(-?[\d.eE+-]+(?:,\s*-?[\d.eE+-]+)*)\s*\]', lambda m: '[' + re.sub(r',\s*', ', ', m.group(1)) + ']', body)
    OUT.write_text(f"""// GENERATED by scripts/emp1-wrc537-spherical-extract.py from the licensed WRC 537 (2013) PDF. Do not edit.
// Step E1. The PDF is never committed; its SHA-256 is below. Coefficients a..j are as printed for the fit
// Y = (a + cU + eU^2 + gU^3 + iU^4) / (1 + bU + dU^2 + fU^3 + hU^4 + jU^5).
// U is each curve's plotted range (the fit is valid only there). fitCheck is the log10 distance between the
// fit and the plotted curve (0.004 is about 1%): a second check that each column belongs to its curve.
export const EMP1_WRC537_SPH_SOURCE_SHA256 = '{SOURCE_SHA256}';
export const EMP1_WRC537_SPH_FIGURES = deepFreeze({body});
function deepFreeze(value) {{ if (value && typeof value === 'object') {{ Object.values(value).forEach(deepFreeze); Object.freeze(value); }} return value; }}
""", encoding='utf-8', newline='\n')
    print(f'wrote {OUT} with {len(order)} figures')
    for f in order:
        worst = max(c['fitCheck']['medianLog10Error'] for c in figures[f]['curves'].values())
        print(f'  {f}: {", ".join(f"{n} {c["U"][0]}-{c["U"][1]}" for n, c in figures[f]["curves"].items())} (worst median log10 error {worst})')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
