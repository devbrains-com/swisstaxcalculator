"""Pension capital tax 2026 for FR/VD/VS/GE/NE/JU, checked against data/fixtures/capital/2026.json.
Run: python3 -I cap.py [canton ...]"""
import json, math, sys
from fractions import Fraction as Fr
R = '/Users/mbo/Documents/Development/swisstaxcalculator/'
CASES = json.load(open(R + 'data/fixtures/capital/2026.json'))['cases']
def tarifs(c): return json.load(open(R + f'data/parsed/2026/tarifs/{c}.json'))
def factors(c): return {f['Location']['BfsID']: f for f in json.load(open(R + f'data/parsed/2026/factors/{c}.json'))}
def get(c, tt, group=None, target=None):
    for t in tarifs(c):
        if t['taxType'] == tt and t.get('target') == target and (group is None or group in t['group'].split(',')):
            return t
def F(x): return Fr(str(x))
def apply(t, x):
    tab = t['table']; typ = t['tableType']
    if typ == 'BUND':
        r = None
        for row in tab:
            if row['amount'] <= x: r = row
        return F(r['taxes']) + (x - r['amount']) * F(r['percent']) / 100
    if typ == 'FREIBURG':
        prev = tab[0]
        for row in tab:
            if row['amount'] >= x and row['amount'] > prev['amount']:
                p = F(prev['percent']) + (F(row['percent']) - F(prev['percent'])) * (x - prev['amount']) / (row['amount'] - prev['amount'])
                return x * p / 100
            prev = row
        return x * F(tab[-1]['percent']) / 100
    if typ == 'ZUERICH':
        tax = Fr(0); rest = Fr(x)
        for i, row in enumerate(tab):
            a = rest if i == len(tab) - 1 else min(rest, row['amount'])
            tax += a * F(row['percent']) / 100; rest -= a
            if rest <= 0: break
        return tax
def f100(x): return x // 100 * 100
def rnd(v): return math.floor(v + Fr(1, 2))
CH = {'roman': 'IncomeRateRoman', 'protestant': 'IncomeRateProtestant', 'christ': 'IncomeRateChrist'}
def church(s, f, base):
    pair = s['relationship'] in ('m', 'rp')
    confs = [s['confession1']] + ([s['confession2']] if pair else [])
    return sum(base * F(f[CH[c]]) / 100 / len(confs) for c in confs if c in CH)
def family(s):  # married / registered partners, or living with children
    return s['relationship'] in ('m', 'rp') or s['children'] > 0

# ---------------- FR: art. 39 LICD (fixed scale, art. 2 al. 2 LICD: no annual coefficient)
def fr(s, f):
    cap = s['capital'] - (10000 if family(s) else 0)          # art. 39 al. 2bis
    cap = max(f100(cap), 0)                                     # ESTV rounds down to 100 (no legal source found)
    if s['capital'] <= 10000: base = Fr(0)                      # art. 39 al. 4 (<10'000 exempt; ESTV: also =10'000)
    else:
        base = Fr(0); rest = cap
        for w, p in ((50000, 1), (50000, 2), (50000, 3), (50000, 4), (10**12, 5)):
            a = min(rest, w); base += Fr(a * p, 100); rest -= a
    return base, base * F(f['IncomeRateCity']) / 100, church(s, f, base)

# ---------------- VD: art. 49 LI: 1/5 of the art. 47 rates, quotient 1.8 for spouses (art. 49 al. 4)
def vd(s, f, single_parent_q=None):
    t = get(23, 'EINKOMMENSSTEUER', 'VERHEIRATET')
    q = Fr(18, 10) if s['relationship'] in ('m', 'rp') else Fr(1)
    if single_parent_q and s['children'] > 0 and s['relationship'] == 's': q = single_parent_q
    I = f100(s['capital'])
    det = f100(I / q)
    simple = apply(t, det) / det * I / 5 if det > 0 else Fr(0)
    return simple * F(f['IncomeRateCanton']) / 100, simple * F(f['IncomeRateCity']) / 100, church(s, f, simple)

# ---------------- VS: art. 33b LF: rate of periodic prestations, min/max 4 %, family reduction 2 % max 2'450
VS_COMMUNE = {6002: (Fr(1), 176)}   # Brig-Glis: coefficient, indexation % (vs.ch Coefficients_Indexations_Communes_2022-2027)
def deindex(x, p):
    k = Fr(11, 10) ** ((p - 100) // 10) * (1 + Fr((p - 100) % 10, 100)); return x / k
def vs_rate(t, ann, p):
    a = f100(ann)
    if a <= 0: return Fr(0)
    x = deindex(a, p)
    return apply(t, x) / x   # FREIBURG: percent at x
def vs(s, f, conv=Fr(5077, 100000), minr=Fr(2, 100), red_max=2440, bfs=None):  # 50.77 per 1000: ESTV table man 65; 2440: ESTV (official 2450)
    tc = get(24, 'EINKOMMENSSTEUER'); tg = get(24, 'EINKOMMENSSTEUER', target='GEMEINDE')
    coef, cidx = VS_COMMUNE[bfs]
    out = []
    for t, p, mult in ((tc, 173, 1), (tg, cidx, coef)):
        r = vs_rate(t, s['capital'] * conv, p)
        r = min(max(r, minr), Fr(4, 100))
        tax = s['capital'] * r * mult
        if family(s): tax -= min(tax * Fr(2, 100), red_max)
        out.append(tax)
    return out[0], out[1], church(s, f, out[1])

# ---------------- GE: art. 45 LIPP: 1/5 of the art. 41 scale, splitting 50 % (art. 41 al. 2-4)
def ge(s, f):
    t = get(8, 'EINKOMMENSSTEUER')
    I = s['capital']
    if family(s): si = 2 * apply(t, Fr(I, 2))      # ESTV: no rounding of the capital
    else: si = apply(t, Fr(I))
    si = si / 5
    canton = si * Fr(1475, 1000) * Fr(88, 100) + si * Fr(1, 100)
    return canton, si * F(f['IncomeRateCity']) / 100, church(s, f, si)

# ---------------- NE: art. 42 LCdir: 1/4 of the scale (52 % rate splitting), basic tax rate >= 2.5 %
def ne(s, f, split=True):
    t = get(13, 'EINKOMMENSSTEUER')
    I = f100(s['capital'])
    if split and family(s):
        q = f100(I * Fr(52, 100)); rate = apply(t, q) / q if q else Fr(0)
    else:
        rate = apply(t, I) / I if I else Fr(0)
    # rate/4 on the capital rounded down to 100; if below 2.5 %, ESTV takes 2.5 % of the unrounded capital
    simple = I * rate / 4 if rate / 4 >= Fr(25, 1000) else s['capital'] * Fr(25, 1000)
    return simple * F(f['IncomeRateCanton']) / 100, simple * F(f['IncomeRateCity']) / 100, church(s, f, simple)

# ---------------- JU: art. 37 LI: own scale (married / single parents vs others)
def ju(s, f):
    # art. 35 al. 1 scale: married / registered partners and single parents (s + children); ESTV: c + children = others
    fam = s['relationship'] in ('m', 'rp') or (s['relationship'] == 's' and s['children'] > 0)
    t = get(11, 'VORSORGESTEUER', 'VERHEIRATET' if fam else 'LEDIG_OHNE_KINDER')
    simple = apply(t, f100(s['capital']))
    canton = simple * F(f['IncomeRateCanton']) / 100
    return canton, simple * F(f['IncomeRateCity']) / 100, church(s, f, canton)   # JU church = % of the cantonal tax

FUN = {7: fr, 23: vd, 24: vs, 8: ge, 13: ne, 11: ju}
def check(cid, fun=None, verbose=True, **kw):
    fun = fun or FUN[cid]; fs = factors(cid); ok = n = 0; bad = []
    for c in CASES:
        if c['location']['CantonID'] != cid: continue
        s = c['scenario']; e = c['estv']; f = fs[c['location']['BfsID']]
        if cid == 24: kw['bfs'] = c['location']['BfsID']
        got = fun(s, f, **kw)
        for k, v in zip(('taxesIncomeCanton', 'taxesIncomeCity', 'taxesIncomeChurch'), got):
            n += 1
            if rnd(v) == e[k]: ok += 1
            else: bad.append((k[10:], s['relationship'], s['children'], s['capital'], s['confession1'], float(v), e[k]))
    if verbose:
        print(cid, ok, '/', n)
        for b in bad: print('   ', b)
    return ok, n, bad
if __name__ == '__main__':
    for a in (sys.argv[1:] or FUN):
        check(int(a))
