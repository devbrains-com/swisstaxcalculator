import json, math, sys
R='/Users/mbo/Documents/Development/swisstaxcalculator/'
def rnd(x): return math.floor(x+0.5+1e-9)
def f100(x): return math.floor(x/100+1e-12)*100
def tarifs(cid): return json.load(open(R+f'data/parsed/2026/tarifs/{cid}.json'))
def factors(cid): return {f['Location']['BfsID']:f for f in json.load(open(R+f'data/parsed/2026/factors/{cid}.json'))}
def pick(cid, ttype, rel, ch):
    ts=[t for t in tarifs(cid) if t['taxType']==ttype]
    if len(ts)==1: return ts[0]
    want = 'VERHEIRATET' if rel in('m','rp') else ('LEDIG_MIT_KINDER' if ch>0 else 'LEDIG_OHNE_KINDER')
    for t in ts:
        if want in t['group'].split(','): return t
    raise Exception((cid,ttype,rel,ch))
def calc(t, x):
    tab=t['table']; tt=t['tableType']
    if tt=='ZUERICH' and any(r['taxes']>0 for r in tab): tt='BUND'
    if tt=='FLATTAX': return x*tab[0]['percent']/100
    if tt=='BUND':
        rows=[r for r in tab if r['amount']<=x]
        if not rows: return 0
        r=rows[-1]; return r['taxes']+(x-r['amount'])*r['percent']/100
    if tt=='ZUERICH':
        tax=0; rem=x
        for i,r in enumerate(tab):
            use = r['amount'] if (i<len(tab)-1 and rem>=r['amount']) else rem
            tax+=use*r['percent']/100; rem-=use
            if rem<=0: break
        return tax
    raise Exception(tt)
def withsplit(t, x, rel, ch):
    s=t['splitting']
    if s and (rel in ('m','rp') or ch>0) and 'VERHEIRATET' in t['group'] or (s and t['group']=='ALLE' and (rel in ('m','rp') or ch>0)):
        if (rel in ('m','rp') or ch>0):
            r=calc(t, x/s)/(x/s) if x>0 else 0
            return x*r
    return calc(t,x)

# --- canton models (simple tax, before Steuerfuss) ---
def simple(canton, cid, cap, rel, ch):
    married = rel in ('m','rp')
    if canton=='GL':   # flat 4 %
        return cap*0.04
    if canton=='AR':   # own tarif, capital rounded down to 100
        return calc(pick(3,'VORSORGESTEUER',rel,ch), f100(cap))
    if canton=='GR':   # rate of 1/15 of capital in VORSORGESTEUER tarif, min 1.5 %, max 2 %
        t=pick(10,'VORSORGESTEUER',rel,ch)
        x=cap/15
        x=f100(x)
        if t['splitting'] and (married or ch>0):
            xs=x/t['splitting']; rate=calc(t,xs)/xs if xs else 0
        else: rate=calc(t,x)/x if x else 0
        rate=min(max(rate,0.015),0.02)
        return cap*rate
    if canton=='AI':   # rate of ordinary income tarif on full capital * 1/4? min .5 max 2%
        t=pick(2,'EINKOMMENSSTEUER',rel,ch)
        x=f100(cap)
        if married or ch>0:
            xs=x/t['splitting']; tax=calc(t,xs)/xs*x
        else: tax=calc(t,x)
        tax=tax*AI_F
        return min(max(tax,cap*0.005),cap*0.02)
    if canton=='TI':
        t=pick(21,'EINKOMMENSSTEUER',rel,ch)
        x=f100(cap*TI_F)
        rate=calc(t,x)/x if x else 0
        rate=min(max(rate,0.02),0.03)
        return cap*rate
AI_F=float(sys.argv[1]) if len(sys.argv)>1 else 0.25
TI_F=float(sys.argv[2]) if len(sys.argv)>2 else 0.0506
CID={'AR':3,'AI':2,'GL':9,'GR':10,'TI':21}
d=json.load(open(R+'data/fixtures/capital/2026.json'))
tot={}
for c in d['cases']:
    k=c['location']['Canton']
    if k not in CID: continue
    cid=CID[k]; f=factors(cid)[c['location']['BfsID']]; s=c['scenario']; e=c['estv']
    st=simple(k,cid,s['capital'],s['relationship'],s['children'])
    can=rnd(st*f['IncomeRateCanton']/100); city=rnd(st*f['IncomeRateCity']/100)
    def cr(conf):
        return {'roman':f['IncomeRateRoman'],'protestant':f['IncomeRateProtestant'],'christ':f['IncomeRateChrist']}.get(conf,0)
    if s['relationship'] in ('m','rp'):
        church=rnd(st*(cr(s['confession1'])+cr(s['confession2']))/2/100)
    else: church=rnd(st*cr(s['confession1'])/100)
    ok=(can,city,church)==(e['taxesIncomeCanton'],e['taxesIncomeCity'],e['taxesIncomeChurch'])
    t=tot.setdefault(k,[0,0]); t[1]+=1; t[0]+=ok
    if not ok or '-v' in sys.argv:
        print(k,s['relationship'],s['children'],s['capital'],s['confession1'],s['confession2'],'mine',(can,city,church),'estv',(e['taxesIncomeCanton'],e['taxesIncomeCity'],e['taxesIncomeChurch']), round(st,2))
print(tot)
