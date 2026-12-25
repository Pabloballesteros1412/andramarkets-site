import pyogrio.raw as r,shapely,json,heapq,math
from collections import defaultdict
from scipy.spatial import cKDTree
m,_,g,f=r.read('rail.zip');G=defaultdict(dict);key=lambda p:(round(p[0],2),round(p[1],2))
def km(a,b):
    p=math.pi/180;return 12742*math.asin(math.sqrt(math.sin((b[1]-a[1])*p/2)**2+math.cos(a[1]*p)*math.cos(b[1]*p)*math.sin((b[0]-a[0])*p/2)**2))
for x in g:
    s=shapely.from_wkb(x)
    if s is None:continue
    for l in getattr(s,'geoms',[s]):
        c=[key(q) for q in l.coords]
        for a,b in zip(c,c[1:]):
            if a!=b:d=km(a,b);G[a][b]=d;G[b][a]=d
n=list(G);T=cKDTree(n)
for a in n:            # small gaps at borders and stations are bridged, at a cost
    for j in T.query_ball_point(a,.12):
        b=n[j]
        if b!=a and b not in G[a]:d=km(a,b)*4+1;G[a][b]=d;G[b][a]=d
def path(a,b):
    a=n[T.query(a)[1]];b=n[T.query(b)[1]];D={a:0};B={};h=[(0,a)]
    while h:
        d,u=heapq.heappop(h)
        if u==b:break
        if d>D[u]:continue
        for v,w in G[u].items():
            if d+w<D.get(v,1e18):D[v]=d+w;B[v]=u;heapq.heappush(h,(d+w,v))
    if b not in D:return None
    o=[b]
    while o[-1]!=a:o.append(B[o[-1]])
    return o[::-1]
S=[('China to Europe, by Kazakhstan','Containers','China, Kazakhstan, Russia, Belarus, Poland, Germany',[(108.94,34.35),(103.8,36.06),(87.6,43.8),(82.57,45.17),(73.1,49.8),(71.43,51.13),(61.4,55.16),(49.1,55.8),(37.6,55.75),(27.56,53.9),(23.65,52.1),(21.0,52.23),(13.4,52.5),(6.76,51.43)]),
('Trans-Siberian railway','Containers, coal, timber','Russia',[(131.88,43.12),(135.07,48.48),(113.5,52.03),(104.3,52.28),(82.9,55.03),(73.37,54.99),(60.6,56.84),(49.1,55.8),(37.65,55.77)]),
('China to Russia, by Mongolia','Containers','China, Mongolia, Russia',[(116.4,39.9),(111.97,43.65),(106.9,47.92),(107.6,51.83)]),
('Middle Corridor, east of the Caspian','Containers, oil products','China, Kazakhstan',[(87.6,43.8),(82.57,45.17),(76.95,43.24),(68.25,43.3),(59.6,46.8),(51.2,43.65)]),
('Middle Corridor, west of the Caspian','Containers, oil products','Azerbaijan, Georgia, Turkey',[(49.87,40.38),(44.8,41.7),(43.1,40.6),(39.75,39.75),(32.85,39.93),(29.0,41.0)]),
('Los Angeles to Chicago','Containers','United States',[(-118.2,33.8),(-117.0,34.9),(-106.65,34.8),(-101.8,35.2),(-94.6,39.1),(-87.65,41.85)]),
('Vancouver to Montreal','Grain, potash, containers','Canada',[(-123.1,49.28),(-114.07,51.05),(-104.6,50.45),(-97.14,49.9),(-89.25,48.4),(-79.4,43.65),(-73.57,45.5)]),
('Wyoming coal to St. Louis','Coal','United States',[(-105.6,42.88),(-102.71,42.69),(-96.0,41.2),(-94.6,39.1),(-90.2,38.63)]),
('Mexico City to Laredo and Kansas City','Cars, parts, grain','Mexico, United States',[(-99.13,19.43),(-100.98,22.15),(-100.3,25.67),(-99.5,27.5),(-98.5,29.42),(-97.3,32.75),(-94.6,39.1)]),
('Lobito Corridor','Copper, cobalt','Angola, DR Congo',[(13.54,-12.36),(15.74,-12.78),(20.0,-11.8),(25.47,-10.7)]),
('Carajás iron ore railway','Iron ore','Brazil',[(-50.1,-6.0),(-47.4,-5.5),(-44.3,-2.6)]),
('Mount Newman iron ore railway','Iron ore','Australia',[(119.73,-23.36),(118.6,-20.35)]),
('Sishen to Saldanha iron ore line','Iron ore','South Africa',[(23.0,-27.7),(18.0,-33.0)]),
('Ermelo to Richards Bay coal line','Coal','South Africa',[(29.98,-26.52),(32.05,-28.78)]),
('Mumbai to Delhi','Containers','India',[(72.88,19.0),(72.83,21.2),(75.0,23.3),(77.2,28.65)]),
('Daqin coal line','Coal','China',[(113.3,40.08),(116.4,40.1),(119.6,39.93)])]
O=[]
for nm,c,k,w in S:
    p=[];bad=0
    for a,b in zip(w,w[1:]):
        q=path(a,b)
        if not q:bad=1;print('NO',nm,a,b);break
        p+=q[1:] if p else q
    if bad:continue
    L=sum(km(a,b) for a,b in zip(p,p[1:]));gc=sum(km(a,b) for a,b in zip(w,w[1:]));gap=max(km(a,b) for a,b in zip(p,p[1:]));off=max(km(q,n[T.query(q)[1]]) for q in w);print([(q,n[T.query(q)[1]]) for q in w if km(q,n[T.query(q)[1]])>30])
    s=shapely.LineString(p).simplify(.01);O.append([nm,c,k,round(L),[round(v,2) for q in s.coords for v in q]]);print(nm,round(L),'ratio %.2f gap %.0f off %.0f pts %d'%(L/gc,gap,off,len(s.coords)))
json.dump(O,open('rail.json','w'),ensure_ascii=False)
