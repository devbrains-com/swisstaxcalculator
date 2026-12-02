import sys; sys.path.insert(0, sys.argv[1])
from lib import *
# BE: separate VORSORGESTEUER tarif (group by relationship), capital floored to 100
def be(s,f):
    t=tarif_group(4,'VORSORGESTEUER',s['relationship'],s['children'])
    simple=taxes(t, r100(s['capital']))
    return simple*f['IncomeRateCanton']/100, simple*f['IncomeRateCity']/100, simple*church_units(f,s)/100
report('BE',capcases('BE'),be)
# BS: VORSORGESTEUER ZUERICH bands, floored to 100; canton/city = Steuerfuss 50/50; church ?
def bs(s,f):
    t=tarif(6,'VORSORGESTEUER')
    simple=taxes(t, r100(s['capital']))
    return simple*f['IncomeRateCanton']/100, simple*f['IncomeRateCity']/100, 0
report('BS',capcases('BS'),bs)
# BL: VORSORGESTEUER 2% to 400000, 6% above, max 4.5% of capital; church roman % of cantonal; ref/ck % of capital/5
def bl(s,f):
    t=tarif(5,'VORSORGESTEUER')
    x=r100(s['capital'])
    simple=min(taxes(t,x), 0.045*x)
    ct=simple*f['IncomeRateCanton']/100
    rel=s['relationship']; confs=[s['confession1'],s['confession2']] if rel in('m','rp') else [s['confession1']]
    sh=1/len(confs); ch=0
    for c in confs:
        if c=='roman': ch+=sh*ct*f['IncomeRateRoman']/100
        elif c in('protestant','christ'): ch+=sh*x/5*church_rate(f,c)/100
    return ct, simple*f['IncomeRateCity']/100, ch
report('BL',capcases('BL'),bl)
def bl2(s,f):
    t=tarif(5,'VORSORGESTEUER')
    x=s['capital']   # no rounding
    simple=min(taxes(t,x), 0.045*x)
    ct=simple*f['IncomeRateCanton']/100
    rel=s['relationship']; confs=[s['confession1'],s['confession2']] if rel in('m','rp') else [s['confession1']]
    sh=1/len(confs); ch=0
    for c in confs:
        if c=='roman': ch+=sh*ct*f['IncomeRateRoman']/100
        elif c in('protestant','christ'): ch+=sh*x/5*church_rate(f,c)/100
    return ct, simple*f['IncomeRateCity']/100, ch
report('BL (final: capital not rounded)',capcases('BL'),bl2)
