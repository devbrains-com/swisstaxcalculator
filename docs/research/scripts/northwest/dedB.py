import json, math, sys
R='/Users/mbo/Documents/Development/swisstaxcalculator/'
d=json.load(open(R+'data/fixtures/detailed/2026.json'))
def clamp(x,a,b): return max(a,min(b,x))
def prof3(n): return clamp(math.floor(n*0.03),2000,4000) if n>0 else 0
def ctx(c):
    s=c['scenario']; e=c['estv']
    rel=s['relationship']; married=rel in('m','rp'); kids=s['childrenAges']; n=len(kids)
    nets=[p['net'] for p in e['persons'] if p['gross']>0]
    bvg=any(p.get('bvg',0)>0 for p in e['persons'])
    return s,e,rel,married,kids,n,nets,bvg
def BE(c):
    s,e,rel,married,kids,n,nets,bvg=ctx(c); D={}
    D['prof']=sum(prof3(x) for x in nets)
    ins=(4900 if married else 2450) if bvg else (7200 if married else 3600)
    D['ins']=ins+700*n
    if married and len(nets)==2:
        small=min(nets)-prof3(min(nets))
        D['zweit']=min(math.floor(0.02*sum(nets)),9500,small)
    D['kid']=8300*n
    if rel=='s' and n: D['alleinerz']=1300*n
    D['pers']=10600 if married else 5300
    if rel=='s': D['haushalt']=2400
    TF=max(0,s['fortune']-(18000 if married else 0)-18000*n)
    ti=sum(nets)-sum(D.values())
    anr=ti+0.10*TF
    if married: base,lim,step=2200+600*n,22300,300
    else: base,lim,step=1100+600*n,16700,150
    low=base if anr<=lim else max(0,base-math.floor((anr-lim)/2000)*step)
    if low>0: D['low']=low
    return max(0,ti-low),TF,D
def BL(c):
    s,e,rel,married,kids,n,nets,bvg=ctx(c); D={}
    D['prof']=500*len(nets)
    D['ins']=(4000 if married else 2000)+450*n
    if married and len(nets)==2: D['zweit']=min(min(nets),1000)
    TF=max(0,s['fortune']-(180000 if (married or n) else 90000))
    return max(0,sum(nets)-sum(D.values())),TF,D
def BS(c):
    s,e,rel,married,kids,n,nets,bvg=ctx(c); D={}
    D['prof']=4200*len(nets)
    D['ins']=8400 if married else 4200
    if married and len(nets)==2: D['zweit']=min(min(nets),1100)
    D['kid']=9000*n
    D['pers']=38000 if married else (32600 if (rel=='s' and n) else 19500)
    minors=sum(1 for a in kids if a<18)
    TF=max(0,s['fortune']-(150000 if (married or (rel=='s' and n)) else 75000)-15000*minors)
    return max(0,sum(nets)-sum(D.values())),TF,D
def SO(c):
    s,e,rel,married,kids,n,nets,bvg=ctx(c); D={}
    D['prof']=sum(prof3(x) for x in nets)
    ins=(5200 if married else 2600)+700*n
    D['ins']=ins if bvg else ins*1.5
    if married and len(nets)==2: D['zweit']=min(min(nets),1000)
    D['kid']=9300*n
    TF=max(0,s['fortune']-(100000 if (married or n) else 60000)-20000*n)
    return max(0,sum(nets)-sum(D.values())),TF,D
def AG(c):
    s,e,rel,married,kids,n,nets,bvg=ctx(c); D={}
    D['prof']=sum(prof3(x) for x in nets)
    D['ins']=7600 if married else 3800
    if married and len(nets)==2: D['zweit']=min(min(nets),600)
    D['kid']=sum(9300 if a<14 else (10300 if a<18 else 12400) for a in kids)
    x=sum(nets)-sum(D.values())
    low=12000 if x<15000 else 7500 if x<20000 else 3000 if x<25000 else 2000 if x<30000 else 1000 if x<35000 else 0
    if low: D['low']=low
    TF=max(0,s['fortune']-(260000 if married else 130000)-16000*n)
    return max(0,x-low),TF,D
F={'BE':BE,'BL':BL,'BS':BS,'SO':SO,'AG':AG}
for k,fn in F.items():
    cs=[c for c in d['cases'] if c['location']['Canton']==k]
    okI=okF=0; bad=[]
    for c in cs:
        ti,tf,D=fn(c); e=c['estv']
        okI+= round(ti)==e['taxableIncomeCanton']; okF+= round(tf)==e['taxableFortuneCanton']
        if round(ti)!=e['taxableIncomeCanton'] or round(tf)!=e['taxableFortuneCanton']:
            s=c['scenario']; bad.append((s['relationship'],s['childrenAges'],s['gross1'],s['gross2'],'TI',round(ti),e['taxableIncomeCanton'],'TF',tf,e['taxableFortuneCanton'],D))
    print(f'{k}: taxable income {okI}/{len(cs)}, taxable fortune {okF}/{len(cs)}')
    for b in bad: print('   ',b)
MAP={'TXT_30':'prof','TXT_31':'prof','TXT_49':'ins','TXT_34':'zweit','TXT_53':'kid','TXT_68':'alleinerz','TXT_60':'pers','TXT_57':'pers','TXT_464':'pers','TXT_61':'pers','TXT_69':'haushalt','TXT_461':'low','TXT_67':'low'}
print('cases in fixture:',len(d['cases']))
for k,fn in F.items():
    cs=[c for c in d['cases'] if c['location']['Canton']==k]
    ok=tot=0; unk=set(); bad=[]
    for c in cs:
        ti,tf,D=fn(c); agg={}
        for eid,name,fed,cant in c['estv']['entries']:
            if eid in MAP and cant: agg[MAP[eid]]=agg.get(MAP[eid],0)-cant
            elif cant<0 and eid not in MAP and eid not in ('TXT_101','TXT_102','TXT_103','TXT_104','TXT_107'): unk.add((eid,name))
        keys=set(agg)|set(k2 for k2,v in D.items() if v)
        for key in keys:
            tot+=1
            if round(D.get(key,0))==agg.get(key,0): ok+=1
            else: bad.append((c['scenario']['relationship'],c['scenario']['childrenAges'],key,round(D.get(key,0)),agg.get(key,0)))
    print(f'{k}: income deduction entries {ok}/{tot}', 'unmapped:',unk or '-', bad or '')
