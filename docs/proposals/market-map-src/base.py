import sys;sys.path.insert(0,'/tmp/claude-0/s/200873879096/scratchpad')
import os;os.chdir('..')
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates,gaussian_filter
import comp
D,E=comp.D,comp.E;M,I=comp.M,comp.I;w=4096;l0,l1=-180,180;y0,y1=float(M(-60)),float(M(80));s=360/w;h=int((y1-y0)/s)
lon=l0+(np.arange(w)+.5)*s;lat=I(y1-(np.arange(h)+.5)*s)
def sm(A,px,x0,yt,f):
    H,W=A.shape[0]//f*f,A.shape[1]//f*f;B=np.asarray(A[:H,:W],dtype=np.float32).reshape(H//f,f,W//f,f,*A.shape[2:]).mean((1,3))
    R,C=np.meshgrid((yt-lat)*px/f-.5,(lon-x0)*px/f-.5,indexing='ij')
    return np.stack([map_coordinates(B[...,i],[R,C],order=1,mode='nearest') for i in range(3)],-1) if B.ndim==3 else map_coordinates(B,[R,C],order=1,mode='nearest')
Image.fromarray(sm(E,60,-180,90,5).clip(0,255).astype(np.uint8)).save('geo/world.jpg',quality=78,optimize=True,progressive=True)
v=np.interp(sm(D,50.002,-180.0153,85.0026,4),comp.KX,comp.KY)**1.3
Image.fromarray((np.clip(v[...,None]*np.array([150,205,255])*1.1,0,255)).astype(np.uint8)).save('geo/lanes.jpg',quality=62,optimize=True)
print(w,h,y0,y1,os.path.getsize('geo/world.jpg')//1024,os.path.getsize('geo/lanes.jpg')//1024)
