import csv,json,re,sqlite3,collections,struct,shapely.wkb
r=lambda v:round(float(v),4)
L={}
# ports: IMF PortWatch
P=[a['attributes'] for o in(0,1000,2000) for a in json.load(open(f'pw{o}.json'))['features']]
P=[p for p in P if p['vessel_count_total']>=300];P.sort(key=lambda p:-p['vessel_count_total'])
L['port']=[[r(p['lon']),r(p['lat']),p['portname'],p['countrynoaccents'],p['vessel_count_total'],[p['vessel_count_container'],p['vessel_count_dry_bulk'],p['vessel_count_general_cargo'],p['vessel_count_RoRo'],p['vessel_count_tanker']],p['share_country_maritime_import'],p['share_country_maritime_export'],[p[f'industry_top{i}'] for i in(1,2,3) if p[f'industry_top{i}']]] for p in P]
# airports: OurAirports, cargo from ACI by way of Wikipedia
t=open('cargo.txt').read();s=t[t.index('{|'):];s=s[:s.index('|}')];C={}
for l in s.splitlines():
    m=re.search(r'\|\|\s*([A-Z]{3})/[A-Z]{4}\s*\|\|.*?\|\|\s*([\d,]{6,})',l)
    if m:C[m[1]]=int(m[2].replace(',',''))
print('cargo',C)
cn={x['code']:x['name'] for x in []}
A=[a for a in csv.DictReader(open('airports.csv')) if a['type']=='large_airport' and a['iata_code'] and a['scheduled_service']=='yes']
import pycountry
def co(i):
    c=pycountry.countries.get(alpha_2=i);return getattr(c,'common_name',c.name) if c else i
A.sort(key=lambda a:-C.get(a['iata_code'],0))
L['air']=[[r(a['longitude_deg']),r(a['latitude_deg']),a['name'],co(a['iso_country']),C.get(a['iata_code'],0),a['iata_code'],a['municipality']] for a in A]
# power: WRI, 1.5 GW and larger
W=[x for x in csv.DictReader(open('wri/global_power_plant_database.csv')) if float(x['capacity_mw'])>=1500];W.sort(key=lambda x:-float(x['capacity_mw']))
L['power']=[[r(x['longitude']),r(x['latitude']),x['name'],x['country_long'],round(float(x['capacity_mw'])),x['primary_fuel'],x['owner'],x['commissioning_year'][:4]] for x in W]
# mines and smelters
NM={x['material_id']:x['material_name'] for x in csv.DictReader(open('mines/data/material_ids.csv'))}
prod=collections.defaultdict(lambda:collections.defaultdict(float))
fam=lambda k:'Coal' if k.startswith('F.') else k
for f in('commodities','coal','minerals'):
    seen=collections.defaultdict(set)
    for x in csv.DictReader(open(f'mines/data/{f}.csv')):
        if not x['value_tonnes'] or not x['year']:continue
        i=x['facility_id'];k=x['commodity'] or x['material'] if f=='commodities' else x['material']
        if f=='minerals' and k not in('O.Fe','Con.Fe','O.Al','O.bulk','O.Mn'):continue
        if f=='minerals' and k!='O.Fe' and k!='O.Al' :continue
        if i.endswith('.00'): prod[i.split('.')[0]][(k,int(x['year']),(x.get('type') or '') )]+=float(x['value_tonnes'])
own={}
for x in csv.DictReader(open('mines/data/ownership.csv')):
    i=x['facility_id'].split('.')[0]
    if x['owners'] and int(x['year'] or 0)>=own.get(i,(0,))[0]:own[i]=(int(x['year'] or 0),x['owners'],x['operators'])
c=sqlite3.connect('mines/data/facilities.gpkg');M=[]
def wkb(b):
    e=(b[3]>>1)&7;return shapely.wkb.loads(b[8+[0,32,48,48,64][e]:])
for i,n,ty,pc,cp,ct,g,st in c.execute("select facility_id,facility_name,facility_type,primary_commodity,commodities_products,country,geom,activity_status from facilities where facility_id like '%.00'"):
    if ty in('Region','Company') or not g or st in('inactive','care and maintenance') or not n:continue
    k=i.split('.')[0];q=prod.get(k,{});out=[]
    for mat in {a[0] for a in q}:
        y=max(a[1] for a in q if a[0]==mat);v=max(q[a] for a in q if a[0]==mat and a[1]==y);out.append([NM.get(mat,mat),y,round(v,3)])
    p=wkb(g).centroid
    if p.is_empty:continue
    out.sort(key=lambda o:-o[1]*1e12-o[2]);M.append([r(p.x),r(p.y),n,ct,0,ty,pc or '',cp or '',out[:5],(own.get(k) or (0,'',''))[1],(own.get(k) or (0,))[0]])
L['mine']=M;json.dump(L,open('L1.json','w'),ensure_ascii=False,separators=(',',':'))
print({k:len(v) for k,v in L.items()},len(open('L1.json').read()));print([m for m in M if m[2] in('Escondida','Grasberg','Carajás','Norilsk','Oyu Tolgoi')][:4]);print(collections.Counter((m[5],m[6]) for m in M).most_common(18));print(collections.Counter(o[0] for m in M for o in m[8]).most_common(25))
