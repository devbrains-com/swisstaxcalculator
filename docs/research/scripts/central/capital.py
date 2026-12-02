"""Verify pension capital rules for LU NW SZ ZG UR OW against data/fixtures/capital/2026.json"""
import json, math, sys
R='/Users/mbo/Documents/Development/swisstaxcalculator/data/'
fx=json.load(open(R+'fixtures/capital/2026.json'))['cases']
def rnd(x): return math.floor(x+0.5+1e-9)
def f100(x): return math.floor(x/100+1e-9)*100
def tarifs(c): return json.load(open(R+'parsed/2026/tarifs/%d.json'%c))
def factors(c,bfs):
    for a in json.load(open(R+'parsed/2026/factors/%d.json'%c)):
        if a['Location']['BfsID']==bfs: return a
def find(c,tax,grp,target=None):
    for t in tarifs(c):
        if t.get('taxType')==tax and grp in t['group'].split(',') and t.get('target')==target: return t
def calc(t,x):
    tb=t['table']
    if t['tableType']=='FLATTAX': return x*tb[0]['percent']/100
    if t['tableType']=='BUND':
        row=[r for r in tb if r['amount']<=x][-1]; return row['taxes']+(x-row['amount'])*row['percent']/100
    if t['tableType']=='ZUERICH':
        tax=0; rem=x
        for i,r in enumerate(tb):
            u=rem if i==len(tb)-1 else min(rem,r['amount']); tax+=u*r['percent']/100; rem-=u
            if rem<=0: break
        return tax
def grp(s):
    if s['relationship'] in('m','rp'): return 'VERHEIRATET'
    if s['children']>0: return 'LEDIG_MIT_KINDER'
    return 'LEDIG_ALLEINE'
CONF={'roman':'Roman','protestant':'Protestant','christ':'Christ'}
def church_units(s,f):
    persons=[s['confession1']]+([s['confession2']] if s['relationship'] in('m','rp') else [])
    share=1/len(persons)
    return sum(share*f['IncomeRate'+CONF[p]] for p in persons if p in CONF)

def simple(c,s):
    K=s['capital']; g=grp(s); x=f100(K)
    if c==12:   # § 58 Abs. 2 / § 259f StG LU (2025-2027): 0.5 % first 40'000, 1.4 % above
        t=find(c,'VORSORGESTEUER',g); return calc(t,x),None
    if c==22:   # Art. 45 Abs. 2 StG UR: 1.9 % canton/municipality, 0.5 % church
        return K*0.019, K*0.005
    if c==15:   # Art. 40 Abs. 2 StG OW: 2/5 of the tariff (Art. 38: flat 1.8 %)
        return 0.4*x*0.018, None
    if c==14:   # Art. 42 Abs. 3 StG NW: 1/4 of Art. 40 rates, min 0.5 %; married/children divisor 1.85
        t=find(c,'EINKOMMENSSTEUER','ALLE')
        div=1.85 if g in('VERHEIRATET','LEDIG_MIT_KINDER') else 1
        ri=f100(x/div) if div!=1 else x
        rate=calc(t,ri)/ri if ri else 0
        return max(0.25*rate,0.005)*x, None
    if c==25:   # § 37 Abs. 2 StG ZG: 30 % of tariff for first 216'000, 40 % above; min 1 %
        g2='VERHEIRATET' if g in('VERHEIRATET','LEDIG_MIT_KINDER') else 'LEDIG_ALLEINE'
        t=find(c,'EINKOMMENSSTEUER',g2)
        full=calc(t,x)
        a=min(x,216000)
        a=min(x,230600)   # indexed threshold 2026 (zg.ch "Sozialabzüge ab 2001-2026")
        tax=0.3*calc(t,a)+0.4*(full-calc(t,a))
        return max(tax,0.01*x), None
    if c==19:   # § 38 StG SZ (version 21.5.2025): rate of annuity 1/25, max 1.5 %
        g2='VERHEIRATET' if g=='VERHEIRATET' else 'LEDIG_ALLEINE'   # no splitting for single parents (§ 36 Abs. 2)
        annuity=K/25
        out=[]
        for target in (None,'GEMEINDE'):
            t=find(c,'EINKOMMENSSTEUER',g2,target)
            div=1.9 if g2=='VERHEIRATET' else 1     # § 36 Abs. 2 StG SZ
            ri=f100(f100(annuity)/div) if MODE.get('sz')=='f2' else (f100(annuity/div) if MODE.get('sz')=='f1' else annuity/div)
            rate=calc(t,ri)/ri if ri else 0
            out.append(min(rate*x,0.015*K))   # rate on capital rounded down to 100; the 1.5 % cap on the unrounded capital
        return out[0], out[1]   # (canton tariff § 36a, municipal tariff § 36)
MODE={}
def run(verbose=True):
    res={}
    for case in fx:
        c=case['location']['CantonID']
        if c not in (12,14,19,25,22,15): continue
        s=case['scenario']; e=case['estv']; f=factors(c,case['location']['BfsID'])
        st,st2=simple(c,s)
        cu=church_units(s,f)
        if c==22: can=rnd(st*f['IncomeRateCanton']/100); city=rnd(st*f['IncomeRateCity']/100); ch=rnd(st2*cu/100)
        elif c==19: can=rnd(st*f['IncomeRateCanton']/100); city=rnd(st2*f['IncomeRateCity']/100); ch=rnd(st2*cu/100)
        else: can=rnd(st*f['IncomeRateCanton']/100); city=rnd(st*f['IncomeRateCity']/100); ch=rnd(st*cu/100)
        ok=(can==e['taxesIncomeCanton'],city==e['taxesIncomeCity'],ch==e['taxesIncomeChurch'])
        r=res.setdefault(case['location']['Canton'],[0,0,0,0,[]]); r[3]+=1
        for i in range(3): r[i]+=ok[i]
        if not all(ok): r[4].append((s['relationship'],s['children'],s['capital'],s['confession1'],(can,city,ch),(e['taxesIncomeCanton'],e['taxesIncomeCity'],e['taxesIncomeChurch'])))
    for k,v in res.items():
        print(k,'canton %d/%d city %d/%d church %d/%d'%(v[0],v[3],v[1],v[3],v[2],v[3]))
        if verbose:
            for m in v[4]: print('   miss',m)
if __name__=='__main__':
    if len(sys.argv)>1: MODE['sz']=sys.argv[1]
    run()
