"""Reproduce ESTV cantonal deduction entries + taxableIncomeCanton/taxableFortuneCanton for AR, AI, GL, GR, TI.
Rules = official law (see alpine.md). The insurance cap 'ESTV_PREMIUM' is an empirical ESTV assumption, not law."""
import json, math, sys
R='/Users/mbo/Documents/Development/swisstaxcalculator/'
def rnd(x): return math.floor(x+0.5)
ESTV_ADULT_PREMIUM=4560; ESTV_CHILD_PREMIUM=1200   # empirical (same value in GR, GL, TI, ZG, SZ fixtures)
def premium_cap(adults, ages):
    return ESTV_ADULT_PREMIUM*adults + sum(ESTV_CHILD_PREMIUM if a<18 else ESTV_ADULT_PREMIUM for a in ages)

def rules(canton, sc, persons):
    rel=sc['relationship']; married=rel in('m','rp'); ages=sc['childrenAges']; n=len(ages)
    nets=[p['net'] for p in persons if p['gross']>0]
    hasBvg=[p['bvg']>0 for p in persons if p['gross']>0]
    allBvg=all(hasBvg) if married else hasBvg[0]
    anyBvg=any(hasBvg)
    E={}   # entryId -> cantonal amount (positive)
    adults=2 if married else 1
    if canton=='GR':
        prof=[min(max(math.floor(0.10*x),1400),3300) for x in nets]
        base=(9200 if married else 4600) + (0 if anyBvg else (2400 if married else 1200))
        ins=base+1000*n
        second=2200 if len(nets)==2 else 0
        kids=sum(9900 if a<7 else 13700 for a in ages)
        fort=(138000 if married else 69000)+28000*n
    elif canton=='AR':
        prof=[min(700+math.floor(0.10*x),2400) for x in nets]
        ins=(5400 if married else 2700)+1000*n
        second=min(max(math.floor(0.10*(min(nets)-min(700+math.floor(0.10*min(nets)),2400))),2500),5200) if len(nets)==2 else 0
        kids=sum(5300 if a<5 else (7400 if a<=15 else 11600) for a in ages)   # ESTV ids: <5, 5..15, >15
        fort=(150000 if married else 75000)+25000*sum(1 for a in ages if a<18)
    elif canton=='AI':
        prof=[min(1000+math.floor(0.05*x),5000) for x in nets]   # 'Nettoeinkünfte' = gross - AHV/ALV/BVG (ESTV net)
        ins=(5800 if married else 2900)+(0 if anyBvg else (1000 if married else 500))+600*n
        second=500 if len(nets)==2 else 0
        kids=sum(6000 if i<2 else 8000 for i,_ in enumerate(ages))
        fort=50000*adults+20000*sum(1 for a in ages if a<18)
    elif canton=='GL':
        prof=[min(max(math.floor(0.03*x),2000),4000) for x in nets]
        ins=(6200 if married else 3100)*(1 if anyBvg else 1.5)+1000*n
        second=min(max(math.floor(0.10*(min(nets)-min(max(math.floor(0.03*min(nets)),2000),4000))),3600),10300) if len(nets)==2 else 0
        kids=7200*n
        fort=(154700 if (married or n>0) else 77400)+25800*sum(1 for a in ages if a<18)
    elif canton=='TI':
        prof=[3500 for x in nets]
        ins=(10900 if married else 5500)+(0 if anyBvg else (4500 if married else 2300))+1200*n
        second=8100 if len(nets)==2 else 0
        kids=11500*n
        fort=(60000 if married else 0)+30000*sum(1 for a in ages if a<18)
    insE=min(ins, premium_cap(adults, ages))
    taxable=sum(nets)-sum(prof)-insE-second-kids
    return dict(prof=prof, ins=insE, insLaw=ins, second=second, kids=kids, taxable=taxable, fortDed=fort)

CID={'AR':3,'AI':2,'GL':9,'GR':10,'TI':21}
d=json.load(open(R+'data/fixtures/detailed/2026.json'))
stat={}
for c in d['cases']:
    k=c['location']['Canton']
    if k not in CID: continue
    sc=c['scenario']; e=c['estv']; ent={x[0]:-x[3] for x in e['entries']}
    r=rules(k,sc,e['persons'])
    estvKids=sum(v for kk,v in ent.items() if kk in('TXT_53','TXT_468','TXT_454','TXT_455','TXT_456','TXT_457','TXT_469'))
    checks={
      'prof1': (r['prof'][0] if r['prof'] else 0, ent.get('TXT_30',0)),
      'prof2': (r['prof'][1] if len(r['prof'])>1 else 0, ent.get('TXT_31',0)),
      'ins': (r['ins'], ent.get('TXT_49',0)),
      'second': (r['second'], ent.get('TXT_34',0)),
      'taxableIncome': (r['taxable'], e['taxableIncomeCanton']),
      'taxableFortune': (max(sc['fortune']-r['fortDed'],0), e['taxableFortuneCanton']),
    }
    s=stat.setdefault(k,{}); 
    for name,(mine,estv) in checks.items():
        t=s.setdefault(name,[0,0]); t[1]+=1; t[0]+= (round(mine)==estv)
        if round(mine)!=estv: print(k, sc['relationship'], sc['childrenAges'], sc['gross1'], sc['gross2'], name, 'mine', round(mine), 'estv', estv, '(law ins %d)'%r['insLaw'] if name in('ins','taxableIncome') else '')
for k,v in stat.items(): print(k, {n:f'{a}/{b}' for n,(a,b) in v.items()})
