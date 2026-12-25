import sqlite3,shapely.wkb,collections,pickle
from shapely.ops import linemerge,unary_union
c=sqlite3.connect('file:og.gpkg?mode=ro',uri=True)
def wkb(b): return shapely.wkb.loads(b[8+[0,32,48,48,64][(b[3]>>1)&7]:])
q="select geom,FAC_NAME,OPERATOR,COMMODITY,COUNTRY,OGIM_STATUS,PIPE_LENGTH_KM,LIQ_CAPACITY_BPD,SRC_REF_ID from Oil_and_Natural_Gas_Pipelines where SRC_REF_ID in ('22','158','166','95','261','31','32','267','115','124','241') and PIPE_LENGTH_KM>=?"
R=[]
for r in c.execute(q,(20,)):
    s=r[8];cm=r[3].upper()
    if ('OIL' in cm or 'CRUDE' in cm or s=='95') and 'GAS' not in cm.replace('GASOLINE',''): R.append((wkb(r[0]).simplify(.006),)+r[1:])
pickle.dump(R,open('oil.pkl','wb'));print(len(R),collections.Counter(r[8] for r in R),sum(r[6] for r in R))
R.sort(key=lambda r:-r[6])
for r in []:
    b=[g for g in getattr(r[0],'geoms',[r[0]])];a=b[0].coords[0];z=b[-1].coords[-1];print(r[8],r[1][:28],'|',r[2][:18],'|',r[3][:10],r[4][:34],round(r[6]),len(b),[round(v,1) for v in(*a[:2],*z[:2])])
