import json,re,sqlite3,pickle,collections,shapely,shapely.wkb
from shapely.geometry import shape,MultiLineString,LineString
from shapely.ops import linemerge
c=sqlite3.connect('file:og.gpkg?mode=ro',uri=True);L=json.load(open('L1.json'));r4=lambda v:round(float(v),4)
def wkb(b): return shapely.wkb.loads(b[8+[0,32,48,48,64][(b[3]>>1)&7]:])
def fx(s):
    if not s:return ''
    if re.search('[ÃâÂÄÅÐÑ]',s):
        try:s=s.encode('cp1252').decode('utf8')
        except Exception:
            try:s=s.encode('latin1').decode('utf8')
            except Exception:pass
    return s.strip()
UP={'LNG','BP','SK','OMV','ENI','CNPC','PDVSA','LLC','LP','NNPC','ENAP','YPF','USA','II','III','IV','TPPI','CPC','SIR','PCK','MOL','INA','ORL','GS','S','JX','KNPC','ADNOC','PTT','RIL','NARL','MIRO','PKN','SOCAR','OAO','JSC','PLC'}
def tc(s):
    if s in('N/A','',None):return ''
    o=' '.join(w if w.strip('().,') in UP and len(w)>1 else '-'.join('/'.join(q[:1]+q[1:].lower() if q[:1]!='(' else q[:2]+q[2:].lower() for q in p.split('/')) for p in w.split('-')) for w in s.split())
    return re.sub(r'\b(Of|And|De|Del|Da|Do|La|Y|The|In|El)\b',lambda m:m[0].lower() if m.start() else m[0],o)
CO={'REPUBLIC OF KOREA':'South Korea','UNITED STATES OF AMERICA':'United States','RUSSIAN FEDERATION':'Russia','VIET NAM':'Vietnam'}
ct=lambda s:', '.join(CO.get(x.strip(),tc(x.strip())) for x in s.split(','))
ST={'OPERATIONAL':'Operating'}
FIXO={'SK CORP.':'SK Energy','LG-CALTEX':'GS Caltex','RELIANCE PETROLEUM LTD.':'Reliance Industries',"CONSUMER'S CO-OP REFINERIES LTD.":'Federated Co-operatives','SAUDI ARABIAN OIL CO. (SAUDI ARAMCO)':'Saudi Aramco'}
A=[]
for n,k,cap,op,st,la,lo,src,yr in c.execute('select FAC_NAME,COUNTRY,LIQ_CAPACITY_BPD,OPERATOR,OGIM_STATUS,LATITUDE,LONGITUDE,SRC_REF_ID,INSTALL_DATE from Crude_Oil_Refineries'):
    if n=='N/A' or st in('ABANDONED','INACTIVE'):continue
    cap=max(0,cap)
    if k=='CANADA':cap=cap/6.2898
    A.append([r4(lo),r4(la),tc(n)+('' if 'REFIN' in n else ' refinery'),ct(k),round(cap,-2 if cap>1000 else 0),FIXO.get(op,tc(op)),ST.get(st,''),yr[:4] if yr[:4]!='1900' else ''])
A.sort(key=lambda x:-x[4]);L['refinery']=A
F=json.load(open('gas.geojson'))['features'];own=lambda s:fx(re.sub(r'\[(\d+)\.0+%\]',r'(\1%)',s or '').replace('[unknown %]','')).replace(' (100%)','')
G={}
for f in F:
    p=f['properties']
    if f['geometry']['type']!='Point' or p['status'] not in('operating','construction'):continue
    kd='LNG export terminal' if 'export' in p['tracker-display'] else 'LNG import terminal';k=(p['name'],kd)
    g=G.setdefault(k,[r4(p['Longitude']),r4(p['Latitude']),fx(p['name']),fx(p['all-countries']),0,own(p['owner']),'','LNG','million tonnes a year',kd,0]);
    v=float(p['capacity'] or 0)
    if p['status']=='operating':g[4]+=v
    else:g[10]+=v
for g in G.values():
    g[6]='Operating'+(f', {g[10]:.3g} more being built' if g[10] else '') if g[4] else 'Under construction';g[4]=round(g[4] or g[10],2);g.pop()
L['lng']=sorted(G.values(),key=lambda x:-x[4])
# pipelines
def parts(g,t):
    g=g.simplify(t);o=[]
    for l in getattr(g,'geoms',[g]):
        if l.geom_type=='LineString' and l.length>.03:o.append([round(v,3 if t<.02 else 2) for q in l.coords for v in q[:2]])
    return o
R=6371;from math import radians as rd,sin,cos,asin,sqrt
def ln(g):
    s=0
    for l in getattr(g,'geoms',[g]):
        q=list(l.coords)
        for a,b in zip(q,q[1:]):s+=2*R*asin(sqrt(sin(rd(b[1]-a[1])/2)**2+cos(rd(a[1]))*cos(rd(b[1]))*sin(rd(b[0]-a[0])/2)**2))
    return s
pp={}
for f in F:
    p=f['properties']
    if f['geometry']['type']=='Point' or p['status'] not in('operating','construction','idled','mothballed'):continue
    g=shape(f['geometry']);cap=float(p['capacity'] or 0);n=fx(p['name']);u=fx(p['unit-name'])
    if g.length<.3 or (cap<4 and ln(g)<500):continue
    k=n+('' if not u or u=='Main Line' else ', '+u);d=pp.setdefault(k,[k,own(p['owner']),'Natural gas',cap,0,p['status'].capitalize(),fx(p['all-countries']).replace(';',','),[],'billion m³ a year',p['start-year']]);d[4]+=ln(g);d[7]+=parts(g,.009)
gas=[d for d in pp.values() if d[7]]
O=pickle.load(open('oil.pkl','rb'));NAME=[((86.4,44.3,71.6,48.7),'Kazakhstan–China oil pipeline'),((37.2,19.4,30.3,8.5),'Petrodar oil pipeline'),((37.3,19.4,28.4,11.7),'Greater Nile oil pipeline'),((39.3,-6.8,28.7,-13.0),'Tazama pipeline'),((9.9,3.0,16.8,8.5),'Chad–Cameroon oil pipeline'),((15.1,12.4,16.8,8.5),'Chad oil export line'),((45.0,24.7,38.7,23.9),'East–West oil pipeline (Petroline), western part'),((45.0,24.7,49.7,25.9),'East–West oil pipeline (Petroline), eastern part')]
REN={'TRANSARABIA':'Trans-Arabian Pipeline (Tapline)','KICE':'Kirkuk–Ceyhan oil pipeline','KIRKUK BANIYAS':'Kirkuk–Baniyas oil pipeline','MARIB RAS ISSA':'Marib–Ras Isa oil pipeline','BAKU-TIBLISI':'Baku–Tbilisi oil pipeline','BAKU-NOVORISSYSK':'Baku–Novorossiysk oil pipeline','BAKU SUSPA':'Baku–Supsa oil pipeline'}
oil=[];seen=set()
for g,n,op,cm,co,st,le,cap,src in O:
    if le<90:continue
    q=list(getattr(g,'geoms',[g]));e=[*q[0].coords[0][:2],*q[-1].coords[-1][:2]];nm=''
    for k,v in NAME:
        if max(abs(a-b) for a,b in zip(e,k))<.12:nm=v
    nm=nm or (REN.get(n) or (tc(n) if n!='N/A' and not re.fullmatch(r'[\d\W]*|PL\d+',n) else 'Oil pipeline'))
    key=(nm,round(e[0],1),round(e[2],1),round(le,-1))
    if key in seen:continue
    seen.add(key);oil.append([nm,tc(op),'Oil',0,round(le),ST.get(st,''),ct(co),parts(g,.009),'',''])
us=collections.defaultdict(list)
for g,op,cm,n in c.execute("select geom,OPERATOR,COMMODITY,FAC_NAME from Oil_and_Natural_Gas_Pipelines where SRC_REF_ID='95'"):us[(n,op,cm)].append(wkb(g))
print(len(us),[(k,len(v)) for k,v in list(us.items())[:12]],collections.Counter(k[2] for k in us))
for (n,op,cm),v in us.items():
    ls=[x for g in v for x in getattr(g,'geoms',[g])];m=linemerge(MultiLineString(ls));le=ln(m)
    if le<350:continue
    a=tc(n if n!='N/A' else op);oil.append([a,tc(op) if tc(op)!=a else '',tc(cm).capitalize() or 'Oil',0,round(le),'','United States',parts(m,.009),'',''])
for d in gas:d[4]=round(d[4])
gas.sort(key=lambda d:-d[3]);L['pipe']=[d for d in oil if d[7]]+gas
# iron and steel, Global Energy Monitor
def pts(f,mn):
    o={}
    for x in json.load(open(f))['features']:
        p=x['properties']
        try:v=float(p['capacity'] or 0)
        except:v=0
        if p['status']!='operating' or v<mn:continue
        o[p['name']]=[r4(p['Longitude']),r4(p['Latitude']),fx(p['name']),fx(p['all-countries']),v,fx(re.sub(r'\[(\d+)\.0+%\]',r'(\1%)',p['owner'] or '')).replace(' (100%)',''),p.get('start-year','')[:4],p.get('prod-type','')]
    return sorted(o.values(),key=lambda z:-z[4])
ir=pts('iron.geojson',1000);L['steel']=pts('steel.geojson',3000)
L['mine']=[m for m in L['mine'] if m[6]!='Iron']+[[i[0],i[1],i[2],i[3],0,'Mine','Iron','Iron ore',[['Iron ore',0,i[4]*1000]],i[5],0] for i in ir]
L['mine']=[m for m in L['mine'] if m[8] or m[9]]
for x in L['power']:
    if x[2].isupper():x[2]=tc(x[2])
FC={'United States of America':'United States','Russian Federation':'Russia','Korea, Republic of':'South Korea','Republic of Korea':'South Korea','Viet Nam':'Vietnam'}
for k in('mine','port','air','power'):
    for x in L[k]:x[3]=FC.get(x[3],x[3])
json.dump(L,open('L2.json','w'),ensure_ascii=False,separators=(',',':'));print({k:(len(v),len(json.dumps(v))//1024) for k,v in L.items()});print(L['refinery'][:3],L['lng'][:3],[p[:7] for p in L['pipe'][:3]],ir[:3],L['steel'][:2])
