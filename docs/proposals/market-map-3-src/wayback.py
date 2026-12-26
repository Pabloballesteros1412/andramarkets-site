import json,math,io,urllib.request as U,urllib.parse as P,sys,time
from concurrent.futures import ThreadPoolExecutor as T
from PIL import Image,ImageDraw
S='/tmp/claude-0/s/200873879096/scratchpad/';C=json.load(open(S+'dl/wb/c.json'));R=sorted(C,key=lambda r:C[r]['itemTitle'])
def g(u,j=1):
    for i in range(3):
        try:
            b=U.urlopen(U.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=15).read();return json.loads(b) if j else b
        except Exception as e:er=e;time.sleep(.5)
    return None
def t(lon,lat,z):
    n=2**z;s=math.log(math.tan(math.pi/4+math.radians(lat)/2));return (lon+180)/360*n,(1-s/math.pi)/2*n
def vers(lon,lat,z=15):
    x,y=map(int,t(lon,lat,z));out=[];i=len(R)-1
    while i>=0:
        d=g(f'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tilemap/{R[i]}/{z}/{y}/{x}')
        if not d or not d.get('data') or d['data'][0]!=1: break
        r=str((d.get('select') or [R[i]])[0]);out.append(r)
        if r not in R:break
        i=R.index(r)-1
    return out
def date(r,lon,lat,z=15):
    q=P.urlencode({'f':'json','where':'1=1','outFields':'SRC_DATE2,NICE_DESC,SRC_RES','geometry':json.dumps({'spatialReference':{'wkid':4326},'x':lon,'y':lat}),'returnGeometry':'false','geometryType':'esriGeometryPoint','spatialRel':'esriSpatialRelIntersects'})
    d=g(C[r]['metadataLayerUrl']+f'/{23-z}/query?'+q)
    try:a=d['features'][0]['attributes'];return time.strftime('%Y-%m-%d',time.gmtime(a['SRC_DATE2']/1000)),a['NICE_DESC'],a['SRC_RES']
    except Exception:return None
def img(r,lon,lat,z=15,px=300):
    x,y=t(lon,lat,z);o=Image.new('RGB',(px,px));x0=x*256-px/2;y0=y*256-px/2
    for a in range(int(x0//256),int((x0+px)//256)+1):
        for b in range(int(y0//256),int((y0+px)//256)+1):
            d=g(C[r]['itemURL'].format(level=z,row=b,col=a),0)
            if d:
                try:o.paste(Image.open(io.BytesIO(d)).convert('RGB'),(int(a*256-x0),int(b*256-y0)))
                except Exception:pass
    return o
def site(a):
    n,lon,lat=a[:3];z=a[3] if len(a)>3 else 15
    v=vers(lon,lat,z)[::-1]
    with T(8) as e:d=list(e.map(lambda r:date(r,lon,lat,z),v))
    # one per photograph
    k=[];
    for r,q in zip(v,d):
        if q and (not k or k[-1][1][0]!=q[0]):k.append((r,q))
    return n,lon,lat,z,len(v),k
if __name__=='__main__':
    L=[('TSMC Arizona',-112.159,33.7745,14),('Dangote',4.018,6.469,13),('Samsung Taylor',-97.456,30.535,14),('Daxing',116.414,39.5013,13),('Plaquemines',-89.8864,29.6004,14),('Oyu Tolgoi',106.8665,43.0254,14),('Kumamoto',130.842,32.887,14),('Cobre Panama',-80.6541,8.844,13),('Yamal',72.0725,71.2733,13),('Pyeongtaek',127.06,37.032,14),('Escondida',-69.0719,-24.2708,13),('Hambantota',81.0947,6.1287,14)]
    t0=time.time()
    with T(12) as e:X=list(e.map(site,L))
    json.dump(X,open(S+'tm/sites.json','w'))
    W=Image.new('RGB',(300*4,300*len(X)))
    for i,(n,lon,lat,z,nv,k) in enumerate(X):
        print(n,nv,len(k),[(q[0],q[2]) for r,q in k])
        if not k:continue
        p=[k[0],k[len(k)//3],k[2*len(k)//3],k[-1]]
        with T(4) as e:I=list(e.map(lambda r:img(r[0],lon,lat,z),p))
        for j,m in enumerate(I):ImageDraw.Draw(m).text((6,6),n+' '+p[j][1][0],fill='yellow');W.paste(m,(300*j,300*i))
    W.save(S+'tm/a.png');print(round(time.time()-t0))
