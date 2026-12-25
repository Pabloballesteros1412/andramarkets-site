import numpy as np,json
from skimage.graph import route_through_array as R
D=np.load('img/dens.npy',mmap_mode='r');f=10
H,W=8500//f*f,18000;b=np.asarray(D[:H,:W]).reshape(H//f,f,W//f,f).mean((1,3))
r=np.argsort(np.argsort(b.ravel())).reshape(b.shape)/b.size;v=np.where(b>0,r,0)
cost=np.where(b>0,1/(.02+np.clip((v-.45)/.55,0,1)**2.2),400.)
px=50/f
ij=lambda p:(int((85-p[1])*px),int((p[0]+180)*px))
P={'Hormuz':[(48.9,29.6),(52,27),(56.6,26.5),(60,24),(66,17),(76,7.4)],'Bab el-Mandeb':[(80.5,5.7),(60,12.6),(52,12.6),(43.3,12.7),(38,21)],'Suez Canal':[(38,21),(34.2,27.2),(32.55,29.9),(32.35,31.4),(20,34.6),(11.3,37.6)],'Gibraltar':[(11.3,37.6),(0,36.8),(-5.6,35.95),(-9.7,37),(-10,43.4),(-5.8,48.6)],'Dover':[(-5.8,48.6),(-2,49.9),(1.5,51),(3.4,52.2),(7.6,54.2)],'Malacca':[(80.5,5.7),(95,6),(100.5,3),(103.6,1.2),(105.5,3)],'Taiwan':[(105.5,3),(113,15),(119.5,24.2),(122.6,30.5)],'Korea':[(122.6,30.5),(129,34.6),(132,37),(140.2,41.4),(150,44),(179,51.5)],'Good Hope':[(105.4,-6.6),(75,-18),(35,-33),(20,-35.5),(0,-22),(-17.8,14.5),(-10,37)],'Panama Canal':[(-5.8,48.6),(-30,42),(-67.9,18.4),(-79.9,9.5),(-79.5,8.6),(-81,7),(-105,18),(-119,33.4)],'Bosporus':[(31,46),(29.3,41.4),(28.9,40.8),(26,39.7),(24.6,37.6),(20,34.6)],'Luzon':[(113.8,21.8),(121,20.9),(140,27),(179,37)],'Oresund':[(7.6,54.2),(8,57.4),(10.8,57.9),(12.65,56),(14.6,55),(20,57.5),(25,59.8)]}
out=[]
for n,w in P.items():
    q=[]
    for a,c in zip(w,w[1:]): q+=R(cost,ij(a),ij(c),fully_connected=True,geometric=True)[0]
    q=np.array(q,float);p=np.stack([(q[:,1]+.5)/px-180,85-(q[:,0]+.5)/px],1)
    for _ in range(3): p[1:-1]=(p[:-2]+2*p[1:-1]+p[2:])/4
    p=p[::3 if len(p)>40 else 1];out.append([n,np.round(p,2).ravel().tolist()]);print(n,len(p))
json.dump(out,open('routes.json','w'),separators=(',',':'))
