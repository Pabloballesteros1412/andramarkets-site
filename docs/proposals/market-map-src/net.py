import json,collections
from searoute.data.marnet_dict import edge_list as E,node_list as N
print(type(E),len(E),type(N),len(N));e=list(E)[:2] if not isinstance(E,dict) else list(E.items())[:2];print(e)
P=[];ids={}
def I(p):
    p=((round(p[0],3)+180)%360-180,round(p[1],3));p=(round(p[0],3),p[1])
    if p not in ids:ids[p]=len(P);P.append(p)
    return ids[p]
o=set();C=collections.Counter()
for a,q in E.items():
    for b,d in q.items():
        i,j=I(a),I(b)
        if i!=j and (j,i,d.get('passage') or '') not in o:o.add((i,j,d.get('passage') or ''));C[d.get('passage')]+=1
o=sorted(o);print(C,len(P),len(o))
K=[k for k in C if k not in(None,'segment','pacific_ocean')]
json.dump({'p':[round(v*1000) for p in P for v in p],'e':[v for a,b,k in o for v in(a,b)],'k':{k:[i for i,q in enumerate(o) if q[2]==k] for k in K}},open('net.json','w'),separators=(',',':'))
import os;print(os.path.getsize('net.json')//1024,'KB')
