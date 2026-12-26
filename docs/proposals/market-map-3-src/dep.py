"""dep.py <BACI folder> <out.json>: for each good, who sells it and, for each buyer, what share of its imports each seller is (BACI HS22, 2024)."""
import csv,json,sys
from collections import Counter,defaultdict as D
d,o=sys.argv[1:3]
G='''1001 Wheat|1005 Corn|1006 Rice|1201 Soybeans|1511 Palm oil|1512 Sunflower oil|1509 Olive oil|1701 Sugar|0901 Coffee|1801 Cocoa beans|0202 Frozen beef|0203 Pork|0803 Bananas|5201 Cotton|4001 Natural rubber|4703 Wood pulp|2709 Crude oil|2710 Refined oil|271111 LNG|271121 Gas by pipeline|2701 Coal|2601 Iron ore|2603 Copper ore|7403 Refined copper|2606 Bauxite|2818 Alumina|7601 Aluminium|2604 Nickel ore|7202 Ferroalloys|8105 Cobalt|283691 Lithium carbonate|2846 Rare earth compounds|850511 Metal magnets|250410 Natural graphite|8104 Magnesium|8001 Tin|7110 Platinum and palladium|7108 Gold|7106 Silver|7102 Diamonds|2602 Manganese ore|2610 Chromium ore|280429 Helium and rare gases|3102 Nitrogen fertiliser|3104 Potash|2510 Phosphate rock|7208 Hot-rolled steel|7207 Semi-finished steel|854231 Processors|854232 Memory chips|8542 Chips|8486 Chipmaking machines|8524 Flat screens|850760 Lithium batteries|854143 Solar panels|8517 Phones and network gear|8471 Computers|8703 Cars|8708 Car parts|8704 Trucks|3004 Medicines|3002 Vaccines and blood products|9018 Medical instruments|8802 Aircraft|8411 Jet engines and turbines|8901 Ships|8504 Transformers|8544 Wire and cable|2208 Spirits|2204 Wine|9102 Watches|6403 Leather shoes|6109 T-shirts|4202 Bags and cases'''
G=dict((x.split(' ',1)) for x in G.split('|'))
C={r['country_code']:r['country_iso2'] for r in csv.DictReader(open(d+'/country_codes_V202601.csv'))};C['490']='TW'
m={k:D(Counter) for k in G}
with open(d+'/BACI_HS22_Y2024_V202601.csv') as f:
    r=csv.reader(f);next(r)
    for t,i,j,k,v,q in r:
        k=k.strip().zfill(6)
        for g in (k,k[:4]):
            if g in G:m[g][j][i]+=float(v)
out=[]
for k,n in G.items():
    X=Counter()
    for c in m[k].values():X.update(c)
    T=sum(X.values());assert T,k
    L=sorted(((sum(c.values()),j,c) for j,c in m[k].items()),key=lambda z:-z[0])
    b=[[C[j],round(s/T*100,2),[[C[i],round(v/s*100)] for i,v in c.most_common(12) if v/s>=.02]] for s,j,c in L if s/T>=.0008]
    out.append([n,round(T/1e6,2),[[C[i],round(v/T*100,1)] for i,v in X.most_common(60) if v/T>=.002],b])
json.dump(out,open(o,'w'),separators=(',',':'));import os;print(len(out),os.path.getsize(o)//1024,'KB')
for x in out:print(x[0],x[1],x[2][:3],end=' | ')
