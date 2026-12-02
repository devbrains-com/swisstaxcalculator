import json, math
R='/Users/mbo/Documents/Development/swisstaxcalculator/'
def capcases(canton, year=2026):
    d=json.load(open(R+f'data/fixtures/capital/{year}.json'))
    return [c for c in d['cases'] if c['location']['Canton']==canton]
def tarifs(cid, year=2026):
    return json.load(open(R+f'data/parsed/{year}/tarifs/{cid}.json'))
def tarif(cid, taxType, group=None, year=2026):
    for t in tarifs(cid,year):
        if t['taxType']==taxType and (group is None or group in t['group'].split(',')):
            # first match; for groups, prefer exact
            return t
def tarif_group(cid,taxType,rel,children,year=2026):
    ts=[t for t in tarifs(cid,year) if t['taxType']==taxType]
    if len(ts)==1: return ts[0]
    want = 'VERHEIRATET' if rel in ('m','rp') else ('LEDIG_MIT_KINDER' if children>0 else ('LEDIG_KONKUBINAT' if rel=='c' else 'LEDIG_ALLEINE'))
    for t in ts:
        if t['group'].split(',')[-1]==want or (want in t['group'].split(',') and want in ('VERHEIRATET','LEDIG_MIT_KINDER')): return t
    for t in ts:
        if want in t['group'].split(','): return t
def factors(cid, year=2026):
    return {f['Location']['BfsID']:f for f in json.load(open(R+f'data/parsed/{year}/factors/{cid}.json'))}
def ev(formula, wert):
    f=formula.replace('$wert$','(%r)'%float(wert)).replace('log','math.log')
    return eval(f)
def taxes(t, x):
    tt=t['tableType']; tb=t['table']
    if tt=='ZUERICH' and any(r['taxes']>0 for r in tb): tt='BUND'
    if tt=='FLATTAX': return x*tb[0]['percent']/100
    if tt=='ZUERICH':
        s=0; rem=x
        for i,r in enumerate(tb):
            use = r['amount'] if (i<len(tb)-1 and rem>=r['amount']) else rem
            s+=use*r['percent']/100; rem-=use
            if rem<=0: break
        return s
    if tt in ('BUND','FORMEL'):
        rows=[r for r in tb if r['amount']<=x]
        if not rows: return 0.0
        r=rows[-1]
        if tt=='FORMEL' and r['formula']: return ev(r['formula'],x)
        return r['taxes']+(x-r['amount'])*r['percent']/100
    raise Exception(tt)
def r100(x): return math.floor(x/100)*100
def rnd(x): return math.floor(x+0.5)
def church_rate(f, conf):
    return {'roman':f['IncomeRateRoman'],'protestant':f['IncomeRateProtestant'],'christ':f['IncomeRateChrist']}.get(conf,0)
def church_units(f, s):
    rel=s['relationship']
    if rel in ('m','rp'):
        return 0.5*church_rate(f,s['confession1'])+0.5*church_rate(f,s['confession2'])
    return church_rate(f,s['confession1'])
def report(name, cases, fn, show=True):
    ok=[0,0,0]; n=0; bad=[]
    for c in cases:
        s=c['scenario']; e=c['estv']; f=factors(c['location']['CantonID'])[c['location']['BfsID']]
        ct,ci,ch=fn(s,f)
        exp=(e['taxesIncomeCanton'],e['taxesIncomeCity'],e['taxesIncomeChurch'])
        got=(rnd(ct),rnd(ci),rnd(ch))
        n+=1
        for i in range(3): ok[i]+= got[i]==exp[i]
        if got!=exp: bad.append((s['relationship'],s['children'],s['capital'],s['confession1'],s['confession2'],'got',got,'estv',exp, (round(ct,3),round(ci,3),round(ch,3))))
    print(f'{name}: canton {ok[0]}/{n} city {ok[1]}/{n} church {ok[2]}/{n}')
    if show:
        for b in bad: print('   ',b)
    return ok,n,bad
