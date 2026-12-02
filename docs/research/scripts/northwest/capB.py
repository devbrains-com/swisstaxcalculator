import sys; sys.path.insert(0, sys.argv[1])
from lib import *
import math
def fam(s): return s['relationship'] in ('m','rp') or s['children']>0
def split_tax(cid, x, div):
    t=tarif(cid,'EINKOMMENSSTEUER')
    if div==1: return taxes(t,x)
    q=x/div
    return taxes(t,q)/q*x if q>0 else 0
# SO: 1/4 of ordinary tarif, splitting 1.9 for married and single with children, table taken literally, no rounding
def so(s,f, rnd100=False):
    x=s['capital']
    simple=split_tax(18,x,1.9 if fam(s) else 1)/4
    return simple*f['IncomeRateCanton']/100, simple*f['IncomeRateCity']/100, simple*church_units(f,s)/100
report('SO table literal',capcases('SO'),so)
def so_law(s,f):
    x=s['capital']; div=1.9 if fam(s) else 1
    q=x/div
    t=tarif(18,'EINKOMMENSSTEUER')
    tq = 0.105*q if q>=319900 else taxes(t,q)
    simple=tq/q*x/4 if q>0 else 0
    return simple*f['IncomeRateCanton']/100, simple*f['IncomeRateCity']/100, simple*church_units(f,s)/100
report('SO law (10.5% whole income at top)',capcases('SO'),so_law)
for fac in (0.3,1/3,0.25):
  for floor in (False,True):
    def ag(s,f):
        x=s['capital']
        simple=split_tax(1,x,2 if fam(s) else 1)*fac
        simple=max(simple,0.01*x)
        if floor: simple=math.floor(simple)
        return simple*f['IncomeRateCanton']/100, simple*f['IncomeRateCity']/100, simple*church_units(f,s)/100
    report(f'AG factor {fac:.4f} floorFranc={floor}',capcases('AG'),ag, show=(fac==0.3 and not floor))
def ag100(s,f):
    x=r100(s['capital'])
    simple=split_tax(1,x,2 if fam(s) else 1)*0.3
    simple=max(simple,0.01*x)
    return simple*f['IncomeRateCanton']/100, simple*f['IncomeRateCity']/100, simple*church_units(f,s)/100
report('AG factor 0.3, capital floor100, splitting 2, min 1%',capcases('AG'),ag100)
def so_law(s,f): pass
