import json,sys
sys.path.insert(0,'.')
from w import *
L=[('TSMC Arizona',-112.159,33.7745,15,'From desert to chips'),('Samsung Pyeongtaek',127.06,37.032,15,'From fields to memory chips'),('Dangote refinery',4.026,6.453,14,'From marsh to refinery'),('Beijing Daxing Airport',116.414,39.5013,14,'From farmland to airport'),('Plaquemines LNG',-89.892,29.601,15,'From pasture to gas port'),('Samsung Taylor',-97.456,30.535,15,'From farmland to chips'),('Oyu Tolgoi',106.855,43.02,14,'A copper pit opens in the Gobi'),('Escondida',-69.0719,-24.2708,14,'The largest copper mine digs'),('Simandou',-8.9,8.55,14,'Iron ore under the forest'),('Tuas',103.625,1.24,13,'A port rises from the sea'),('Yangshan',122.05,30.63,14,'Asia’s container island'),('Golden Pass LNG',-93.9194,29.7614,15,'A gas terminal changes direction')]
def clean(k):
    k=[(r,q) for r,q in k if q[2]<=2.5];k.sort(key=lambda a:a[1][0]);y={}
    for r,q in k:y[q[0][:4]]=[r,q[0]]
    return list(y.values())
with T(12) as e:X=list(e.map(site,[l[:4] for l in L]))
O=[];W=Image.new('RGB',(330*6,330*4))
for i,(l,x) in enumerate(zip(L,X)):
    v=clean(x[5]);O.append([l[0],l[1],l[2],l[3],l[4],v]);print(l[0],[a[1] for a in v])
    for j,p in enumerate((v[0],v[-1]) if v else ()):
        m=img(p[0],l[1],l[2],l[3],330);ImageDraw.Draw(m).text((6,6),l[0]+' '+p[1],fill='yellow');W.paste(m,(330*(i%3*2+j),330*(i//3)))
W.save('a.png');json.dump(O,open('cur.json','w'),ensure_ascii=False)
json.dump([[int(r),C[r]['metadataLayerUrl'].split('Metadata_')[1].split('/')[0]] for r in R],open('wb.json','w'))
