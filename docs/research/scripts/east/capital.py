import json, math, sys
R='/Users/mbo/Documents/Development/swisstaxcalculator/'
cases=json.load(open(R+'data/fixtures/capital/2026.json'))['cases']
def T(cid): return json.load(open(R+f'data/parsed/2026/tarifs/{cid}.json'))
def F(cid): return {f['Location']['BfsID']:f for f in json.load(open(R+f'data/parsed/2026/factors/{cid}.json'))}
def rnd(x): return math.floor(x+0.5)
def f100(x): return math.floor(x/100)*100
def zh_tarif(rows,x):  # ZUERICH type: (percent, width) brackets
    t=0;rest=x
    for r in rows:
        w=r['amount']; take=min(rest,w); t+=take*r['percent']/100; rest-=take
        if rest<=0: break
    return t
def bund_tarif(rows,x):
    r=[t for t in rows if t['amount']<=x][-1]; return r['taxes']+(x-r['amount'])*r['percent']/100
fam=lambda s: s['relationship'] in ('m','rp') or s['children']>0
def church(s,f,simple):
    tot=0
    n=2 if s['relationship'] in ('m','rp') else 1
    for i,c in enumerate([s['confession1'],s['confession2']][:n]):
        rate={'roman':f['IncomeRateRoman'],'protestant':f['IncomeRateProtestant'],'christ':f['IncomeRateChrist']}.get(c,0)
        tot+=simple*rate/100/n
    return tot
# simple tax models
def zh(s,t):
    rows=[x for x in t if x['taxType']=='EINKOMMENSSTEUER'][1 if fam(s) else 0]['table']
    K=s['capital']; ri=f100(K/10)
    simple=zh_tarif(rows,ri)          # tax on 1/10 = ri at the ordinary tarif
    simple=simple/ri*K/10 if ri else 0 # rate of 1/10 applied ... then x? see variants
    return simple
def zh_v(s,t,variant):
    rows=[x for x in t if x['taxType']=='EINKOMMENSSTEUER'][1 if fam(s) else 0]['table']
    K=s['capital']
    if variant=='tenth_tax_times10_div10':   # § 37: one tenth of tarif? simple = tarif(K/10)  (i.e. 1/10 * rate(K/10) * K)
        x=f100(K/10); return max(zh_tarif(rows,x), 0.02*K) if x else 0.02*K
    if variant=='tenth':
        x=K/10; return max(zh_tarif(rows,x),0.02*K)
def sh(s,t):
    rows=[x for x in t if x['taxType']=='EINKOMMENSSTEUER'][0]['table']
    K=f100(s['capital'])
    if fam(s):
        ri=f100(K/1.9); 
        if ri<=0: return 0
        rate=bund_tarif(rows,ri)/ri
        return K*rate/5
    return bund_tarif(rows,K)/5
def flat(cid,round100):
    def m(s,t):
        g=[x for x in t if x['taxType']=='VORSORGESTEUER'][1 if fam(s) else 0]
        K=f100(s['capital']) if round100 else s['capital']
        return K*g['table'][0]['percent']/100
    return m
def run(can,cid,model,label):
    t=T(cid);Fs=F(cid);n=0;tot=0;bad=[]
    for c in cases:
        if c['location']['Canton']!=can: continue
        s=c['scenario'];e=c['estv'];f=Fs[c['location']['BfsID']]
        simple=model(s,t)
        got=(rnd(simple*f['IncomeRateCanton']/100),rnd(simple*f['IncomeRateCity']/100),rnd(church(s,f,simple)))
        exp=(e['taxesIncomeCanton'],e['taxesIncomeCity'],e['taxesIncomeChurch'])
        tot+=1
        if got==exp: n+=1
        else: bad.append((s['relationship'],s['children'],s['capital'],s['confession1'],got,exp))
    print(f'{can} [{label}] matched {n}/{tot}')
    for b in bad: print('   ',b)
run('ZH',26,lambda s,t:zh_v(s,t,'tenth_tax_times10_div10'),'tarif(floor100(K/10)), min 2% of K')
run('ZH',26,lambda s,t:zh_v(s,t,'tenth'),'tarif(K/10) unrounded, min 2%')
run('SH',17,sh,'1/5 of Art.38 tarif (fam: rate of floor100(K/1.9)), K floor100')
run('TG',20,flat(20,True),'flat 2.4/2.0 % of floor100(K)')
run('TG',20,flat(20,False),'flat unrounded K')
run('SG',16,flat(16,False),'flat 2.2/2.0 % of K')
run('SG',16,flat(16,True),'flat floor100(K)')
print('---- refined')
def zh20(round100):
    def m(s,t):
        rows=[x for x in t if x['taxType']=='EINKOMMENSSTEUER'][1 if fam(s) else 0]['table']
        K=s['capital']; x=f100(K/20) if round100 else K/20
        rate=zh_tarif(rows,x)/x if x else 0
        return max(rate,0.02)*K
    return m
run('ZH',26,zh20(True),'rate of tarif(floor100(K/20)) x K, min 2%')
run('ZH',26,zh20(False),'rate of tarif(K/20) x K, min 2%')
def sh2(s,t):
    rows=[x for x in t if x['taxType']=='EINKOMMENSSTEUER'][0]['table']
    K=f100(s['capital'])
    ri=f100(K/1.9) if fam(s) else K
    if ri<=0: return 0
    rate=0.099 if ri>210100 else bund_tarif(rows,ri)/ri
    return K*rate/5
run('SH',17,sh2,'1/5 of Art.38; top bracket uniform 9.9% per Art.38 Abs.1 lit.n')
def sh3(s,t):
    rows=[x for x in t if x['taxType']=='EINKOMMENSSTEUER'][0]['table']
    K=f100(s['capital'])
    ri=f100(K/1.9) if fam(s) else K
    if ri<=0: return 0
    if ri>210100: return bund_tarif(rows,K)/5   # top bracket: ESTV table row (20806.9 at 210200, then 9.9%) on full K
    return K*bund_tarif(rows,ri)/ri/5
run('SH',17,sh3,'1/5 of Art.38 rate; above 210100 (rate-det.) table on full K')
def zh3(rx):
    def m(s,t):
        rows=[x for x in t if x['taxType']=='EINKOMMENSSTEUER'][1 if fam(s) else 0]['table']
        K=f100(s['capital']); x=rx(K/20)
        rate=zh_tarif(rows,x)/x if x else 0
        return max(rate,0.02)*K
    return m
run('ZH',26,zh3(f100),'K floor100; rate of tarif(floor100(K/20)); min 2%')
run('ZH',26,zh3(lambda v:v),'K floor100; rate of tarif(K/20); min 2%')
