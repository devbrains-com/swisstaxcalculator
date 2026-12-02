"""Reproduce ESTV cantonal deduction entries (data/fixtures/detailed/2026.json) for LU NW SZ ZG UR OW.
Insurance premiums: ESTV assumes actual premiums (inferred: 4560 per adult, 1200 per minor child); the legal caps are what we verify."""
import json, math, sys
R='/Users/mbo/Documents/Development/swisstaxcalculator/data/'
FX=json.load(open(R+'fixtures/detailed/2026.json'))['cases']
fl=lambda x: math.floor(x+1e-9)
def ins(cap,s,adults,kids):
    # ESTV premium assumption (data, not law): 4560 per adult, 1200 per child <19, adult children high (cap binds)
    prem=4560*adults+sum(1200 if a<19 else 99999 for a in kids)
    return min(cap,prem)
def pf(p): return p['bvg']>0          # contributions to pillar 2 (ESTV scenarios have no 3a)
def run_case(c,s,e):
    P=e['persons']; m=s['relationship'] in('m','rp'); kids=s['childrenAges']; n=len(kids)
    minors=[a for a in kids if a<18]; adultk=[a for a in kids if a>=18]
    alone_with_kids = s['relationship']=='s' and n>0     # 'c' = concubinage: not "alone"
    nets=[p['net'] for p in P if p['gross']>0]
    withBVG=any(pf(p) for p in P)
    d={}; F=s['fortune']
    if c==12:  # LU
        for i,p in enumerate(P):
            if p['gross']>0: d['TXT_3%d'%i]=-min(max(fl(p['net']*0.03),2000),4000)
        if m and len(nets)==2: d['TXT_34']=-min(5000, min(P[0]['net']+d['TXT_30'], P[1]['net']+d['TXT_31']))
        base=5200 if m else 2600
        if not withBVG: base+= 1500 if m else 700
        d['TXT_49']=-ins(base+700*n,s,2 if m else 1,kids)
        rein=sum(nets)+sum(v for v in d.values())
        thr=80700 if (m or n>0) else 50400        # § 57 Abs. 2 tariff for married and persons with children
        if rein<thr: d['TXT_461']=-fl((thr-rein)*0.14)
        u14=[a for a in kids if a<14]
        if u14: d['TXT_58']=-2000*len(u14)
        if n: d['TXT_53']=-8100*n
        fdeduct=(125000 if m else 62500)+12500*n
        d['TXT_102' if m else 'TXT_103']=0  # fortune entries handled separately
    if c==14:  # NW
        for i,p in enumerate(P):
            if p['gross']>0: d['TXT_3%d'%i]=-min(fl(p['net']*0.05),7000)
        if m and len(nets)==2: d['TXT_34']=-1200
        base=3700 if m else 1800
        if not withBVG: base=fl(base*1.5)
        d['TXT_49']=-ins(base+700*n,s,2 if m else 1,kids)
        u14=[a for a in kids if a<14]
        if u14: d['TXT_58']=-3200*len(u14)
        if n: d['TXT_53']=-6400*n
        fdeduct=(70000 if m else 35000)+15000*len(minors)
    if c==19:  # SZ
        for i,p in enumerate(P):
            if p['gross']>0: d['TXT_3%d'%i]=-min(fl(p['net']*0.20),6900)
        if m and len(nets)==2: d['TXT_34']=-2100
        base=8400 if m else 4200
        if not withBVG: base=fl(base*1.5)
        d['TXT_49']=-ins(base+500*n,s,2 if m else 1,kids)
        rein=sum(nets)+sum(d.values())
        if m: d['TXT_57']=-8400
        else: d['TXT_60']=-4200
        if minors: d['TXT_53']=-10000*len(minors)
        if adultk: d['TXT_457']=-12000*len(adultk)
        if not m and minors: d['TXT_61']=-7800
        bm=(70000 if m else 35000)+25000*n-rein-0.1*F
        if bm>0: d['TXT_497']=-fl(0.3*bm)
        fdeduct=(250000 if m else 125000)+30000*n
    if c==25:  # ZG
        for i,p in enumerate(P):
            if p['gross']>0: d['TXT_3%d'%i]=-min(max(fl(p['net']*0.03),2000),4000)
        if m and len(nets)==2: d['TXT_34']=-4600
        base=9200 if m else 4600
        if not withBVG: base=fl(base*1.5)
        d['TXT_49']=-ins(base+1600*n,s,2 if m else 1,kids)
        if m or n: d['TXT_57' if m else 'TXT_61']=-24000
        else: d['TXT_60']=-12000
        if n: d['TXT_53']=-sum(24800 if a>=15 else 12600 for a in kids)
        u15=[a for a in kids if a<15]
        if u15: d['TXT_58']=-12200*len(u15)
        rent=0.25*sum(nets)      # ESTV assumption (data): rent = 25 % of net wages
        d['TXT_59']=-min(fl(0.3*rent),10800)
        fdeduct=(408000 if m else 204000)+102000*len(minors)
    if c==22:  # UR
        for i,p in enumerate(P):
            if p['gross']>0: d['TXT_3%d'%i]=-min(max(fl(p['net']*0.03),2000),4000)
        if m and len(nets)==2:
            low=min(P[0]['net']+d['TXT_30'],P[1]['net']+d['TXT_31'])
            d['TXT_34']=-min(3700,max(0,low-15300))
        base=3700 if m else 1800
        if not withBVG: base=fl(base*1.5)
        d['TXT_49']=-ins(base+700*n,s,2 if m else 1,kids)
        if m: d['TXT_57']=-26900
        elif alone_with_kids: d['TXT_61']=-21200
        else: d['TXT_60']=-15300
        if n: d['TXT_53']=-8500*n
        fdeduct=(211700 if m else 105800)+31800*len(minors)
    if c==15:  # OW
        for i,p in enumerate(P):
            if p['gross']>0: d['TXT_3%d'%i]=-min(max(fl(p['net']*0.03),2000),4000)
        if m and len(nets)==2: d['TXT_34']=-3400
        base=3300 if m else 1700
        if not withBVG: base=fl(base*1.5)
        d['TXT_49']=-ins(base+700*n,s,2 if m else 1,kids)
        rein=sum(nets)+sum(d.values())
        if m or alone_with_kids: d['TXT_57' if m else 'TXT_61']=-min(max(fl(0.2*rein),4300),10000)
        if n: d['TXT_53']=-6200*n
        d['TXT_67']=-10000
        thr=100000 if n else (75000 if m else 50000)
        if rein<thr: d['TXT_461']=-fl(0.1*(thr-rein))
        fdeduct=(50000 if m else 25000)+10000*n
    d={k:v for k,v in d.items() if v}
    return d, fdeduct
names={12:'LU',14:'NW',19:'SZ',25:'ZG',22:'UR',15:'OW'}
SKIP={'TXT_1','TXT_2','TXT_54','TXT_85','TXT_93','TXT_102','TXT_103','TXT_101'}
tot={}
for case in FX:
    c=case['location']['CantonID']
    if c not in names: continue
    s=case['scenario']; e=case['estv']
    d,fd=run_case(c,s,e)
    est={i:k for i,n,f,k in e['entries'] if i not in SKIP and k!=0}
    estF={i:k for i,n,f,k in e['entries'] if i in('TXT_102','TXT_103')}
    keys=set(d)|set(est)
    bad={k:(d.get(k),est.get(k)) for k in keys if d.get(k)!=est.get(k)}
    tic=max(0,sum(p['net'] for p in e['persons'])+sum(d.values()))
    tfc=max(0,s['fortune']-fd)
    t=tot.setdefault(names[c],[0,0,0,0,0,[]]); t[0]+=1; t[1]+=not bad; t[2]+=tic==e['taxableIncomeCanton']; t[3]+=tfc==e['taxableFortuneCanton']; t[4]+=len(keys)-len(bad)
    if bad or tic!=e['taxableIncomeCanton'] or tfc!=e['taxableFortuneCanton']:
        t[5].append((s['relationship'],s['childrenAges'],s['gross1'],s['gross2'],bad,'tic',tic,e['taxableIncomeCanton'],'tfc',tfc,e['taxableFortuneCanton']))
for k,v in tot.items():
    print('%s cases %d: all entries match %d, taxableIncomeCanton %d, taxableFortuneCanton %d'%(k,v[0],v[1],v[2],v[3]))
    for x in v[5]: print('   ',x)
