import json,csv,collections
from array import array
D='/tmp/claude-0/s/200873879096/scratchpad/dl/baci/x/';import glob
f=sorted(glob.glob(D+'BACI*Y2024*.csv'))[0]
hs=collections.defaultdict(float);to=collections.defaultdict(float);tot=collections.defaultdict(float);w=collections.defaultdict(float)
h6=collections.defaultdict(float)
with open(f) as fh:
    next(fh)
    for l in fh:
        a=l.split(',');v=float(a[4]);i=a[1];k=a[3].zfill(6)[:4]
        hs[i,k]+=v;to[i,a[2]]+=v;tot[i]+=v;w[k]+=v
C={r['country_code']:r for r in csv.DictReader(open(glob.glob(D+'country_codes*')[0]))}
by=collections.defaultdict(list)
for (i,k),v in hs.items():by[i].append((v,k))
ds=collections.defaultdict(list)
for (i,j),v in to.items():ds[i].append((v,j))
rk={}
for k in w:
    r=sorted(((v,i) for (i,q),v in hs.items() if q==k),reverse=True)[:5] if w[k]>8e6 else []
    for n,(v,i) in enumerate(r):rk[i,k]=(n+1,v/w[k])
out={};use=collections.Counter()
for i in tot:
    if tot[i]<3e5:continue
    c=C[i];t=sorted(by[i],reverse=True)[:6]
    for v,k in t:use[k]+=1
    out[c['country_iso3']]={'n':c['country_name'],'i2':c['country_iso2'],'num':i,'t':round(tot[i]/1e6,1),'x':[[k,round(v/1e6,2),*(rk.get((i,k)) or (0,0))] for v,k in t],'d':[[C[j]['country_iso2'],C[j]['country_name'],round(v/tot[i],3)] for v,j in sorted(ds[i],reverse=True)[:4]]}
json.dump(out,open('/tmp/claude-0/s/200873879096/scratchpad/x/trade.json','w'))
P={}
for r in csv.DictReader(open(glob.glob(D+'product_codes*')[0])):P.setdefault(r['code'].zfill(6)[:4],r['description'][:70])
print(len(out),len(use));print(json.dumps({k:P.get(k,'') for k,_ in use.most_common()},ensure_ascii=False))
print(out['CHL'],out['ESP'])
