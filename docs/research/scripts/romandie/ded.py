"""Cantonal income/fortune deductions 2026 for FR/VD/VS/GE/NE/JU, checked against data/fixtures/detailed/2026.json.
Every ESTV cantonal entry (estv.entries[i][3] != 0) must be produced by the rules below; taxable income and
taxable fortune are recomputed from them.  Run: python3 -I ded.py [cantonId ...] [-v]"""
import json, math, sys
R = '/Users/mbo/Documents/Development/swisstaxcalculator/'
CASES = json.load(open(R + 'data/fixtures/detailed/2026.json'))['cases']
def ceil_tr(x, step): return max(0, math.ceil(x / step)) if x > 0 else 0   # number of started tranches
def clamp(v, lo, hi): return max(lo, min(hi, v))

def base(c):
    s = c['scenario']; e = c['estv']
    nets = [p['net'] for p in e['persons']]
    married = s['relationship'] in ('m', 'rp')
    kids = s['childrenAges']
    earners = [n for n in nets if n > 0]
    # BVG contribution per person (ESTV: bvg > 0 means "with pillar 2")
    bvg = [p['bvg'] > 0 for p in e['persons']]
    return s, e, nets, married, kids, earners, bvg

# ---------------------------------------------------------------- FR
def fr(c):
    s, e, nets, married, kids, earners, bvg = base(c); D = {}
    prof = [clamp(int(n * 0.03), 2000, 4000) for n in earners]          # art. 6 OFP
    D['TXT_30'] = -prof[0]
    if len(prof) > 1: D['TXT_31'] = -prof[1]
    prem = 4560 * (2 if married else 1) + sum(1200 if a < 18 else 4560 for a in kids)   # ESTV assumed premiums
    cap = 4810 * (2 if married else 1) + sum(1140 if a < 18 else 4210 for a in kids)    # art. 1 OPAMA
    D['TXT_466'] = -min(prem, cap)
    if married and len(earners) == 2: D['TXT_34'] = -500                  # art. 34 al. 2 LICD
    net = sum(nets) + sum(v for v in D.values())
    n = len(kids)
    if n:                                                                   # art. 36 al. 1 let. a LICD
        limit = 62700 + 10100 * (n - 1)
        red = 100 * ceil_tr(net - limit, 1000)
        D['TXT_53'] = -sum(max((8600 if i < 2 else 9600) - red, 7100 if i < 2 else 8100) for i in range(n))
    # art. 36 al. 2 let. a/b LICD; ESTV takes the net income BEFORE the al. 1 deductions (law: after)
    dep = married or n > 0
    amount, lim = (5100, 24300) if dep else (4100, 20300)
    low = max(0, amount - 200 * ceil_tr(net - lim, 1000))
    if low: D['TXT_461'] = -low
    ti = net + D.get('TXT_53', 0) + D.get('TXT_461', 0)
    # fortune: art. 61 LICD (shown by ESTV as TXT_102 married / TXT_104 single parent)
    f = s['fortune']
    if dep: fd = max(0, 105000 - 20000 * ceil_tr(f - 125000, 35000)); key = 'TXT_102' if married else 'TXT_104'
    else: fd = max(0, 55000 - 10000 * ceil_tr(f - 75000, 25000)); key = 'TXT_103'
    if fd: D[key] = -fd
    return D, ti, f - fd

# ---------------------------------------------------------------- VD
def vd(c, rent_pct=0.25):
    s, e, nets, married, kids, earners, bvg = base(c); D = {}
    prof = [clamp(int(n * 0.03), 2000, 4000) for n in earners]          # Tableau des principales déductions 2026
    D['TXT_30'] = -prof[0]
    if len(prof) > 1: D['TXT_31'] = -prof[1]
    n = len(kids)   # all fixture children are minors or in education -> 0.5 part each
    prem = 4560 * (2 if married else 1) + sum(1200 if a < 18 else 4560 for a in kids)
    D['TXT_459'] = -min(prem, (9900 if married else 5000) + 1300 * n)    # art. 37 al. 1 let. g LI
    if married and len(earners) == 2: D['TXT_34'] = -1700                 # art. 37 al. 2 LI
    net = sum(nets) + sum(v for v in D.values())
    single_parent = s['relationship'] == 's' and n > 0                     # art. 43 al. 2 let. c LI
    # art. 39 LI rent deduction; rent = ESTV assumption (about 25 % of the net salary), capped
    rent = min(rent_pct * sum(nets), (13700 if married or single_parent else 11100) + 3700 * n)
    rd = clamp(rent - 0.2 * net, 0, 6800)
    if rd > 0: D['TXT_59'] = -round(rd)
    # art. 42 LI low income; ESTV: base = net income WITHOUT subtracting the art. 39 rent deduction
    # ESTV also grants the art. 43 al. 2 let. c increase (3200) to concubins with children (law/IG: not to concubins)
    ded = 17000 + (5700 if married else 0) + (3200 if (not married and n > 0) else 0) + 3500 * n
    low = max(0, ded - 100 * ceil_tr(net - (ded + 99), 200))
    if low: D['TXT_461'] = -low
    # art. 42a LI family deduction (married / single parent + per child), net income per art. 42a al. 3
    fam = (1300 if married else 0) + (2800 if single_parent else 0) + 1000 * n
    if married or single_parent or n:
        red = 100 * ceil_tr(min(net, 164200) - 126400, 2100) + 100 * ceil_tr(net - 164200, 1000)
        fam = max(0, fam - red)
        if fam: D['TXT_462'] = -fam
    ti = net + D.get('TXT_59', 0) + D.get('TXT_461', 0) + D.get('TXT_462', 0)
    return D, max(ti, 0), s['fortune']

# ---------------------------------------------------------------- VS
def vs(c):
    s, e, nets, married, kids, earners, bvg = base(c); D = {}
    prof = [clamp(int(n * 0.03), 2000, 4000) for n in earners]
    D['TXT_30'] = -prof[0]
    if len(prof) > 1: D['TXT_31'] = -prof[1]
    n = len(kids)
    prem = 4560 * (2 if married else 1) + sum(1200 if a < 18 else 4560 for a in kids)
    D['TXT_49'] = -min(prem, (7600 if married else 3800) + 1130 * n)     # art. 29 al. 1 let. g LF
    if married and len(earners) == 2: D['TXT_34'] = -min(7000, min(earners))   # art. 29 al. 2 LF
    own = 3130 * sum(1 for a in kids if a < 14)                            # art. 29 al. 1 let. l LF (indexed)
    if own: D['TXT_58'] = -own
    # art. 31 al. 1 let. b LF (indexed 2026): ESTV ages: <=6, 7..16, 17, adults
    groups = {'TXT_454': 0, 'TXT_455': 0, 'TXT_456': 0, 'TXT_457': 0}
    for a in kids:
        if a <= 6: groups['TXT_454'] += 7860
        elif a <= 16: groups['TXT_455'] += 8940
        elif a == 17: groups['TXT_456'] += 11930
        else: groups['TXT_457'] += 11930
    for k, v in groups.items():
        if v: D[k] = -v
    if n >= 3: D['TXT_453'] = -1240 * (n - 2)
    net = sum(nets) + D['TXT_30'] + D.get('TXT_31', 0) + D['TXT_49'] + D.get('TXT_34', 0) + D.get('TXT_58', 0)
    ti = net + sum(D.get(k, 0) for k in ('TXT_454', 'TXT_455', 'TXT_456', 'TXT_457', 'TXT_453'))
    # art. 32 al. 3 let. b/c LF: single without children (not 'c'), table of the Déductions forfaitaires 2026
    if s['relationship'] == 's' and n == 0:
        low = 0 if net > 35470 else 21250 - 2125 * ceil_tr(net - 21250, 1580)
        if low > 0: D['TXT_461'] = -low; ti -= low
    fam = married or n > 0
    fd = 90000 if fam else 45000                                           # art. 59 LF
    D['TXT_102' if married else ('TXT_104' if fam else 'TXT_103')] = -fd
    return D, max(ti, 0), s['fortune'] - fd

# ---------------------------------------------------------------- GE
def ge(c):
    s, e, nets, married, kids, earners, bvg = base(c); D = {}
    prof = [clamp(int(n * 0.03), 641, 1817) for n in earners]            # art. 29 al. 2 LIPP, art. 6 RCEPF
    D['TXT_30'] = -prof[0]
    if len(prof) > 1: D['TXT_31'] = -prof[1]
    if married and len(earners) == 2: D['TXT_34'] = -1054                  # art. 36 LIPP, art. 10 RCEPF
    prem = 4560 * (2 if married else 1) + sum(1200 if a < 18 else 4560 for a in kids)
    D['TXT_500'] = -prem          # art. 32 let. a LIPP: up to 2x average premium (not reached)
    n = len(kids)
    if n: D['TXT_53'] = -13698 * n                                         # art. 39 LIPP, art. 13 RCEPF
    ti = sum(nets) + sum(D.values())
    fam = married or n > 0
    fd = 175743 if fam else 87872                                          # art. 58 LIPP, art. 16 RCEPF
    D['TXT_102' if married else ('TXT_104' if fam else 'TXT_103')] = -fd
    if n: D['TXT_101'] = -43936 * n
    return D, ti, max(s['fortune'] - fd - 43936 * n, 0)

# ---------------------------------------------------------------- NE
def ne(c):
    s, e, nets, married, kids, earners, bvg = base(c); D = {}
    prof = [clamp(int(n * 0.03), 2000, 4000) for n in earners]           # art. 29 al. 3 RELCdir
    D['TXT_30'] = -prof[0]
    if len(prof) > 1: D['TXT_31'] = -prof[1]
    n = len(kids)
    nobvg = not any(bvg)
    capi = (4900 if married else 2500) * (1.25 if nobvg else 1) + 800 * n   # art. 36 al. 1 let. g LCdir
    prem = 4560 * (2 if married else 1) + sum(1200 if a < 18 else 4560 for a in kids)
    D['TXT_49'] = -min(prem, capi)
    if married and len(earners) == 2: D['TXT_34'] = -min(1200, round(0.25 * min(earners)))   # art. 36 al. 2
    before_ins = sum(nets) + D['TXT_30'] + D.get('TXT_31', 0)
    net = before_ins + D['TXT_49'] + D.get('TXT_34', 0)
    # art. 38 LCdir; ESTV: al. 1 only for married, base = income before the insurance deduction
    if married: low = max(0, 3800 - 200 * ceil_tr(before_ins + D.get('TXT_34', 0) - 48000, 1000))
    else: low = max(0, 2100 - 100 * ceil_tr(before_ins - 26000, 1000))
    if low: D['TXT_461'] = -low
    # art. 39d LCdir: 0-4: 6200, 4-14: 6700, >14: 8200 (ESTV: <4, 4..13, >=14?)
    if n: D['TXT_53'] = -sum(6200 if a < 4 else (6700 if a <= 13 else 8200) for a in kids)
    ti = net + D.get('TXT_461', 0) + D.get('TXT_53', 0)
    return D, ti, s['fortune']

# ---------------------------------------------------------------- JU
def ju(c):
    s, e, nets, married, kids, earners, bvg = base(c); D = {}
    prof = [min(int(n * 0.2), 4100) for n in earners]                    # art. 24 LI, ADLI 2026
    D['TXT_506'] = -prof[0]
    if len(prof) > 1: D['TXT_508'] = -prof[1]
    n = len(kids)
    adults = 2 if married else 1
    nob = sum(1 for i in range(adults) if not bvg[i]) if married else (0 if bvg[0] else 1)
    capi = (6800 if married else 3400) + 790 * nob + sum(1020 if a < 18 else 3400 for a in kids)   # art. 31 let. d
    prem = 4560 * adults + sum(1200 if a < 18 else 4560 for a in kids)
    D['TXT_49'] = -min(prem, capi)
    if married and len(earners) == 2: D['TXT_34'] = -2700                   # art. 32 al. 2
    if married: D['TXT_57'] = -3700                                         # art. 34 al. 1 let. i
    if n: D['TXT_53'] = -sum(5700 if n < 3 else 6400 for _ in kids)         # art. 34 al. 1 let. d
    if s['relationship'] == 's' and n: D['TXT_61'] = -2700                  # art. 34 al. 1 let. h
    if s['relationship'] == 's' and not n: D['TXT_60'] = -1800              # ESTV (law: art. 34 let. b only divorced/separated)
    ti = sum(nets) + sum(D.values())
    fd = 57000 if married else 28500                                        # art. 47 LI, art. 3 ADLI 2026
    D['TXT_102' if married else 'TXT_103'] = -fd
    if n: D['TXT_101'] = -28500 * n
    return D, ti, s['fortune'] - fd - 28500 * n

FUN = {7: fr, 23: vd, 24: vs, 8: ge, 13: ne, 11: ju}
def check(cid, verbose=False):
    ok_e = n_e = ok_ti = ok_tf = n = 0; out = []
    for c in CASES:
        if c['location']['CantonID'] != cid: continue
        n += 1; e = c['estv']
        D, ti, tf = FUN[cid](c)
        est = {}
        for a, name, fed, cant in e['entries']:
            if a in ('TXT_1', 'TXT_2', 'TXT_54', 'TXT_85', 'TXT_93') or cant == 0: continue
            est[a] = est.get(a, 0) + cant
        keys = set(est) | {k for k, v in D.items() if v}
        for k in sorted(keys):
            n_e += 1
            if abs(D.get(k, 0) - est.get(k, 0)) <= 0: ok_e += 1
            else: out.append(('entry', k, c['scenario']['relationship'], c['scenario']['childrenAges'], c['scenario']['gross1'], c['scenario']['gross2'], D.get(k, 0), est.get(k, 0)))
        if round(ti) == e['taxableIncomeCanton']: ok_ti += 1
        else: out.append(('TI', c['scenario']['relationship'], c['scenario']['childrenAges'], c['scenario']['gross1'], c['scenario']['gross2'], round(ti), e['taxableIncomeCanton']))
        if round(tf) == e['taxableFortuneCanton']: ok_tf += 1
        else: out.append(('TF', c['scenario']['relationship'], c['scenario']['childrenAges'], round(tf), e['taxableFortuneCanton']))
    print(f'{cid}: entries {ok_e}/{n_e}, taxable income {ok_ti}/{n}, taxable fortune {ok_tf}/{n}')
    if verbose:
        for o in out: print('   ', o)
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '-v']
    for a in (args or FUN): check(int(a), '-v' in sys.argv)
