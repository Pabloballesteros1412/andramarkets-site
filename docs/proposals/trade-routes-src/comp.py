import numpy as np,sys,os
from PIL import Image
from scipy.ndimage import map_coordinates,gaussian_filter
from concurrent.futures import ProcessPoolExecutor
D=np.load('img/dens.npy',mmap_mode='r');E=np.load('img/big.npy',mmap_mode='r')
M=lambda la:np.degrees(np.log(np.tan(np.pi/4+np.radians(la)/2)));I=lambda y:np.degrees(2*np.arctan(np.exp(np.radians(y)))-np.pi/2)
def render(name,l0,l1,y0,y1,w,q):
    s=(l1-l0)/w;h=int((y1-y0)/s)
    k=max(1,int(s*60/1.6)) # block mean factor for downsampling
    lon=l0+(np.arange(w)+.5)*s;lat=I(y1-(np.arange(h)+.5)*s)
    def samp(A,px,x0,yt):
        c=((lon-x0)*px)-.5;r=((yt-lat)*px)-.5
        a0,a1=max(0,int(r.min())-3),min(A.shape[0],int(r.max())+4);b0,b1=max(0,int(c.min())-3),min(A.shape[1],int(c.max())+4)
        B=np.asarray(A[a0:a1,b0:b1],dtype=np.float32);f=max(1,int(px*s))
        if f>1:
            H,W=B.shape[0]//f*f,B.shape[1]//f*f;B=B[:H,:W].reshape(H//f,f,W//f,f,*B.shape[2:]).mean((1,3))
        rr=(r-a0+.5)/f-.5;cc=(c-b0+.5)/f-.5;R,C=np.meshgrid(rr,cc,indexing='ij')
        if B.ndim==3:return np.stack([map_coordinates(B[...,i],[R,C],order=1,mode='nearest') for i in range(3)],-1)
        return map_coordinates(B,[R,C],order=1,mode='nearest')
    e=samp(E,60,-180,90)/255;de=samp(D,50.002,-180.0153,85.0026)
    L=e@np.array([.3,.55,.15],np.float32)
    sea=np.clip((e[...,2]-np.maximum(e[...,0],e[...,1]))*7-.25,0,1);sea=gaussian_filter(sea,.6)
    # night grade: cool, deep seas with their relief; land a dark slate with its own colour just showing
    g=L[...,None]*.72+e*.28
    g=np.clip(g,0,1);land=(g/(g+.42))**1.9*np.array([.36,.375,.40])+np.array([.006,.008,.012])
    dep=np.clip((L-.05)/.3,0,1);oc=np.array([.006,.013,.026])+dep[...,None]**.9*np.array([.035,.10,.17])
    o=land*(1-sea[...,None])+oc*sea[...,None]
    v=np.interp(de,KX,KY)
    core=v**1.5;gl=gaussian_filter(core,max(1.2,.35/s*.35))
    o=o+core[...,None]*np.array([.62,.80,1.0])*.95+gl[...,None]*np.array([.10,.25,.52])*.55
    o=1-np.exp(-o*1.25)
    Image.fromarray((np.clip(o,0,1)*255).astype(np.uint8)).save(f'img/{name}.jpg',quality=q,optimize=True,progressive=True)
    return name,(w,h),os.path.getsize(f'img/{name}.jpg')//1024
_k=D[::5,::5].ravel()
def block(f):
    H,W=D.shape[0]//f*f,D.shape[1]//f*f;return np.asarray(D[:H,:W]).reshape(H//f,f,W//f,f).mean((1,3))
_b=block(4);_b=np.sort(_b[_b>.5]);KX=np.concatenate([[0],_b[np.linspace(0,len(_b)-1,400).astype(int)]]);KX=np.maximum.accumulate(KX+np.arange(401)*1e-6)
_t=np.linspace(0,1,400);KY=np.concatenate([[0],.05*_t+.40*_t**3.2+.27*_t**10+.32*_t**55])
if __name__=='__main__':
    J=[('world',-180,180,float(M(-58)),float(M(77)),4320,80)]
    if len(sys.argv)>1:
        for n,la,lo in [('hormuz',26.3,56.9),('bosporus',41.2,29.1),('bab',12.8,43.3),('suez',30.6,32.4),('goodhope',-34.9,20.9),('gibraltar',35.9,-5.8),('dover',51,1.5),('malacca',1.5,102.7),('taiwan',24.7,119.8),('panama',9.1,-79.8)]:
            y=float(M(la));J.append((n,lo-20,lo+20,y-13,y+13,1500,74))
    with ProcessPoolExecutor(4) as p:
        for r in p.map(render,*zip(*J)):print(r)
