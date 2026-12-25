import json,re
src=open('genr.py').read();i=src.index("t=open('r.html')")
src=src[:i].replace("('Brent crude','WTI crude','Natural gas','Gold','Wheat','Corn')","('Brent crude','WTI crude','Natural gas','Gold','Silver','Copper','Wheat','Corn')")
src=re.sub(r"'NIGHT':[^,]+,'image/jpeg'\),|'LAND':[^,]+\.read\(\),","",src);exec(src)
L=json.load(open('geo/L2.json'));exec(open('extra.py').read());L['mine']=[m for m in L['mine'] if 'oal' not in (m[6] or '') and 'ignite' not in (m[6] or '')];L.update(M)
rf=L['refinery'];W='Capacity: Wikipedia list of refineries, December 2026'
def up(n,k,cap,src=W,op=None):
    m=[x for x in rf if x[2]==n and x[3]==k];assert m,(n,k);x=max(m,key=lambda q:q[4]);x[4]=cap;x[5]=op or x[5];x[8:]=[src]
rf[:]=[x for x in rf if not(x[2]=='Jamnagar refinery' and x[4]==0) and not x[2].startswith('Centro de Refinacion Parag') and x[2]!='Amuay refinery' and 'Cardon' not in x[2]]
for n,k,c in(('Jamnagar refinery','India',1400000),('Ulsan refinery','South Korea',840000),('Yosu refinery','South Korea',730000),('Onsan refinery','South Korea',669000),('Daesan refinery','South Korea',561000),('Mailiao refinery','Taiwan',540000),('Pulau Bukom refinery','Singapore',500000),('Mina Al-Ahmadi refinery','Kuwait',466000),('Mina Abdulla refinery','Kuwait',354000)):up(n,k,c)
up('Zhenhai refinery','China',540000,'Capacity: Industrial Info Resources, 2025')
for lo,la,n,k,c,o,sr in((-70.1745,11.8415,'Paraguana refining complex','Venezuela',955000,'PDVSA',W),(52.729,24.128,'Ruwais refinery','United Arab Emirates',817000,'ADNOC',W),(121.959,30.318,'Zhejiang Petrochemical refinery','China',800000,'Rongsheng (51%)','Capacity: Oil & Gas Journal, 2021'),(4.018,6.469,'Dangote refinery','Nigeria',650000,'Dangote Group',W),(48.326,28.711,'Al Zour refinery','Kuwait',615000,'Kuwait National Petroleum Company',W),(42.37,17.305,'Jazan refinery','Saudi Arabia',400000,'Saudi Aramco',W),(-93.168,18.437,'Dos Bocas refinery','Mexico',340000,'Pemex',W)):rf.append([lo,la,n,k,c,o,'','',sr])
rf.sort(key=lambda x:-x[4]);print([(x[2],x[4]) for x in rf[:12]])
fo=lambda s:re.sub(r' ?[\[(]100%[\])]$','',s);fo2=lambda s:fo(s.replace('[','(').replace(']',')'))
for k,ix in(('lng',5),('mine',9),('steel',5)):
    for x in L[k]:x[ix]=fo2(x[ix])
for p in L['pipe']:p[1]=fo2(p[1])
def op(f):
    a=f['capacity-by-status'] or []
    if isinstance(a,str):return 0
    return sum(float(x['capacity']) if re.fullmatch(r'[\d.]+',str(x['capacity'])) else 0 for x in a if x['status']=='operating' and x['method'] in('BOF','EAF','OHF','IF','Other/unspecified steel'))
cap={f['properties']['name']:op(f['properties']) for f in json.load(open('geo/steel.geojson'))['features']}
S=[]
for x in L['steel']:
    x[4]=cap.get(x[2],0)*1000
    if x[4]>=3e6:S.append(x)
L['steel']=sorted(S,key=lambda x:-x[4]);print('steel',len(S),[(x[2],x[4]) for x in L['steel'][:5]])
d=s;a=open('live/data.js').read();A=json.loads(a[a.index('{'):a.rindex('}')+1])['AIS']
import datetime as DT
v['SHIPS']=json.dumps({'at':DT.datetime.fromisoformat(A['sampled'].replace('Z','')).strftime('%-d %b %Y, %H:%M UTC'),'v':[x[:8] for x in A['v']]},ensure_ascii=False,separators=(',',':'))
v['NET']=open('geo/net.json').read()
v['LAYERS']=json.dumps(L,ensure_ascii=False,separators=(',',':'))
cl=json.load(open('geo/close.json'))
v['IMG']=json.dumps({'world':b('geo/world.jpg','image/jpeg'),'lanes':b('geo/lanes.jpg','image/jpeg'),'close':[[b(f'geo/sat/{n}.jpg','image/jpeg'),bb] for n,bb,_ in cl]})
v['BASE']='[-75.45612929,139.58661673]'
t=open('m.html').read()
for k,x in v.items():t=t.replace('@@'+k+'@@',x.replace('</','<\\/') if k in('LAYERS','SHIPS','DATA','REP') else x)
import sys;m=re.findall(r'@@\w+@@',t);assert not m,m
open(R+'docs/proposals/market-map-2.html','w').write(t);print(len(t)//1024,'KB')
