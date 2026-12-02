import sys,re
# usage: art.py file regex_start [maxlines]
L=open(sys.argv[1]).read().split('\n'); pat=re.compile(sys.argv[2]); mx=int(sys.argv[3]) if len(sys.argv)>3 else 120
for i,l in enumerate(L):
    if pat.match(l):
        out=[]
        for j in range(i,min(i+mx,len(L))):
            if j>i and re.match(r'^(Art\.|§|Artikel)\s?\d+[a-z]*(bis|ter|quater)?\s*(\*\*\\\*\*\*)?\s*$',L[j]): break
            if L[j].strip() and not re.match(r'^\|\s*(---|\s*\|)*\s*$',L[j]): out.append(L[j])
        print('\n'.join(out)); print('-----')
