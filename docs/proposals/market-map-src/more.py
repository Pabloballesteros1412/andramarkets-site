import json,re,sqlite3,collections,shapely,pyogrio.raw as r
src=open('prep2.py').read();exec(src[:src.index('A=[]')])
M={}
q0=src.index('def parts');exec(src[q0:src.index('pp={}')])
F=json.load(open('coal.geojson'))['features'];o=[];own=lambda s:re.sub(r'\[(\d+)\.0+%\]',r'(\1%)',s or '').replace(' (100%)','').replace('[unknown %]','').strip()
def fl(v):
    try:return float(v)
    except:return 0
for f in F:
    p=f['properties'];v=fl(p['prod-coal']) or fl(p['capacity'])
    if p['status']!='operating' or v<5 or(p['all-countries']=='United States' and v>20 and not p['prod-year-coal']):continue
    o.append([r4(p['Longitude']),r4(p['Latitude']),fx(p['name']),fx(p['all-countries']),v,fx(own(p['owner'])),p['coal-grade'],p['mine-type'],(p['prod-year-coal'] or '')[:4] if fl(p['prod-coal']) else ''])
M['coal']=sorted(o,key=lambda x:-x[4]);print('coal',len(o),M['coal'][:3])
o=[];C=collections.Counter()
for g,n,k,t,op,a,oo in c.execute("select geom,NAME,COUNTRY,RESERVOIR_TYPE,OPERATOR,AREA_KM2,ON_OFFSHORE from Oil_and_Natural_Gas_Fields where NAME!='N/A' and AREA_KM2>=100"):
    b=shapely.wkb.loads(g[8+[0,32,48,48,64][(g[3]>>1)&7]:]).representative_point();C[k]+=1;o.append([r4(b.x),r4(b.y),tc(n),ct(k),round(a),tc(op),tc(t).capitalize(),tc(oo).capitalize()])
o.sort(key=lambda x:-x[4]);print('field',len(o),C.most_common(25),[x[2:7] for x in o[:25]]);M['field']=o
o=[];C=collections.Counter();s=set()
for la,lo,n,k,op,t,st,y in c.execute("select LATITUDE,LONGITUDE,FAC_NAME,COUNTRY,OPERATOR,FAC_TYPE,OGIM_STATUS,INSTALL_DATE from Offshore_Platforms where OGIM_STATUS not in('ABANDONED','INACTIVE')"):
    q=(round(lo,2),round(la,2))
    if q in s:continue
    s.add(q);C[k]+=1;o.append([r4(lo),r4(la),tc(n) or 'Offshore platform',ct(k),0,tc(op),tc(t).capitalize(),y[:4] if y[:4]!='1900' else ''])
print('plat',len(o),C.most_common(12),o[:2]);M['plat']=o
o=[]
for la,lo,n,k,op,t,cap,tk in c.execute("select LATITUDE,LONGITUDE,FAC_NAME,COUNTRY,OPERATOR,FAC_TYPE,LIQ_CAPACITY_BPD,NUM_STORAGE_TANKS from Petroleum_Terminals where FAC_NAME!='N/A' and OGIM_STATUS not in('ABANDONED','INACTIVE')"):
    if k=='UNITED STATES OF AMERICA' and cap<2e6 or k=='CANADA' and cap<1e6:continue
    if cap>6e7:continue
    if k!='UNITED STATES OF AMERICA':cap=0
    if 'AIRPORT' in t or 'ASPHALT' in t:continue
    o.append([r4(lo),r4(la),tc(n),ct(k),max(0,cap),tc(op),tc(t).capitalize(),max(0,tk or 0)])
o.sort(key=lambda x:-x[4]);print('store',len(o),collections.Counter(x[3] for x in o).most_common(9),[(x[2],x[3],x[4]) for x in o[:12]],[(x[2],x[3],x[4]) for x in o if x[3]!='United States'][:14]);M['store']=o
m,_,g,f=r.read('river.zip');fi=list(m['fields']);nm=f[fi.index('name')];RV=[]
for t,al,k,cg in(('Mississippi',['Mississippi'],'United States','Grain, oil products, coal'),('Ohio River',['Ohio'],'United States','Coal, steel, grain'),('Rhine',['Rhine','Rhein'],'Switzerland, Germany, Netherlands','Oil products, chemicals, ore, containers'),('Danube',['Danube','Donau'],'Germany to Romania','Grain, ore'),('Yangtze',['Yangtze','Chang Jiang'],'China','Coal, ore, containers'),('Xi River',['Xi'],'China','Building materials, coal'),('Volga',['Volga'],'Russia','Oil products, grain'),('Paraná',['Paraná'],'Brazil, Paraguay, Argentina','Soybeans, corn, iron ore'),('Elbe',['Elbe'],'Czechia, Germany','Grain, chemicals'),('Mekong',['Mekong'],'China to Vietnam','Rice, sand'),('Amazon',['Amazonas'],'Peru, Brazil','Soybeans, bauxite'),('Don',['Don'],'Russia','Grain')):
    ls=[l for n,x in zip(nm,g) if n in al for s in[shapely.from_wkb(x)] for l in getattr(s,'geoms',[s])];q=linemerge(MultiLineString(ls)) if len(ls)>1 else ls[0]
    RV.append([t,cg,k,round(ln(q)),parts(q,.012)]);print(t,RV[-1][3],len(RV[-1][4]),end='; ')
M['river']=RV;json.dump(M,open('M.json','w'),ensure_ascii=False,separators=(',',':'));print({k:(len(v),len(json.dumps(v))//1024) for k,v in M.items()})
b=json.load(open('cbank.json'))['results']['bindings']
for w in('European Central','Federal Reserve','Bank of England','Bank of Japan',"People's Bank",'Swiss National','Reserve Bank of A','Reserve Bank of N','Bank of Canada','Reserve Bank of I','Central Bank of Brazil','Brazil','Bank of Mexico','Bank of Korea','Turkey','Türkiye','Russia','Saudi','South African','Indonesia','Riksbank','Norges','Singapore','Argentina'):
    print(w,[(x['sLabel']['value'],x['c']['value']) for x in b if w in x['sLabel']['value']][:3])
