import json, math
R='/Users/mbo/Documents/Development/swisstaxcalculator/'
d=json.load(open(R+'data/fixtures/detailed/2026.json'))['cases']
fl=math.floor
def ded_ZH(s,P):
    m=s['relationship'] in('m','rp'); kids=s['childrenAges']; n=len(kids); e={}
    for i,p in enumerate(P):
        if p['gross']>0: e['30' if i==0 else '31']=min(max(fl(p['net']*0.03),2000),4000)   # VPBU Ziff. I/3, truncated
    has2=any(p['bvg']>0 for p in P)   # proxy: no 3a input in scenario
    base=(5800 if m else 2900)*(1 if has2 else 1.5)
    e['49']=base+1300*n
    if m and all(p['gross']>0 for p in P): e['34']=min(6200, min(p['net']-e['31'] for p in P[1:]))  # § 31 Abs.2
    if n: e['53']=9400*n
    return e, 0
def ded_SH(s,P):
    m=s['relationship'] in('m','rp'); kids=s['childrenAges']; n=len(kids); e={}
    for i,p in enumerate(P):
        if p['gross']>0: e['30' if i==0 else '31']=min(max(fl(p['net']*0.03),2000),4000)
    e['49']=(7500 if m else 3750)+1000*n
    if m and all(p['gross']>0 for p in P): e['34']=800
    rein=sum(p['net'] for p in P)-sum(v for k,v in e.items())
    fam= m or n>0     # ESTV: single parents get the married amount (NOT in law text)
    base,thr=(7050,25200) if fam else (3525,16800)
    ent=max(0, base-150*math.ceil(max(0,rein-thr)/800))
    if ent: e['461']=ent
    if n: e['53']=8400*n
    u5=sum(1 for a in kids if a<5)
    if u5: e['454']=3000*u5
    fort=(100000 if m else 50000)+30000*sum(1 for a in kids if a<18)  # adult children are taxed separately (selbständig besteuert)
    return e, fort
def ded_TG(s,P):
    m=s['relationship'] in('m','rp'); kids=s['childrenAges']; n=len(kids); e={}
    for i,p in enumerate(P):
        if p['gross']>0: e['30' if i==0 else '31']=min(max(fl(p['net']*0.03),2000),4000)
    e['49']=(7000 if m else 3500)+1000*n
    if n: e['53']=sum(7400 if a<18 else (8500 if a<20 else 10600) for a in kids)  # ESTV ages; law: >16 in education 8500, >20 10600
    fort=(200000 if m else 100000)+100000*sum(1 for a in kids if a<18)
    return e, fort
def ded_SG(s,P):
    m=s['relationship'] in('m','rp'); kids=s['childrenAges']; n=len(kids); e={}
    for i,p in enumerate(P):
        if p['gross']>0: e['30' if i==0 else '31']=min(700+fl(p['net']*0.10),2400)   # Art. 21 StV
    has2=any(p['bvg']>0 for p in P)
    e['49']=(6800 if m else 3400)+((0 if has2 else (1100 if m else 500)))+1100*n
    if m and all(p['gross']>0 for p in P): e['34']=500
    o6=[a for a in kids if a>=7]; u7=[a for a in kids if a<7]     # ESTV split (<7); law: schulpflichtig from 1 Aug after 4th birthday
    if o6: e['53']=10800*len(o6)
    if u7: e['454']=7600*len(u7)
    fort=(150000 if m else 75000)+20000*sum(1 for a in kids if a<18)
    return e, fort
F={'ZH':ded_ZH,'SH':ded_SH,'TG':ded_TG,'SG':ded_SG}
for can,f in F.items():
    ok=okT=okF=tot=0
    for c in d:
        if c['location']['Canton']!=can: continue
        s=c['scenario'];E=c['estv'];P=E['persons']; tot+=1
        e,fort=f(s,P)
        est={x[0][4:]:-x[3] for x in E['entries'] if x[0] not in('TXT_1','TXT_2','TXT_54','TXT_85','TXT_93') and not x[0].startswith('TXT_10') and x[3]!=0}
        mine={k:v for k,v in e.items() if v}
        taxable=sum(p['net'] for p in P)-sum(mine.values())
        tf=max(0,s['fortune']-fort)
        good= est==mine; okT+= taxable==E['taxableIncomeCanton']; okF+= tf==E['taxableFortuneCanton']; ok+=good
        if not good or taxable!=E['taxableIncomeCanton'] or tf!=E['taxableFortuneCanton']:
            print(can,s['relationship'],s['childrenAges'],s['gross1'],s['gross2'],'\n   ESTV',est,E['taxableIncomeCanton'],E['taxableFortuneCanton'],'\n   mine',mine,taxable,tf)
    print(f'{can}: entries match {ok}/{tot}, taxable income {okT}/{tot}, taxable fortune {okF}/{tot}')
