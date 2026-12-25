import numpy as np,rasterio,warnings;warnings.filterwarnings('ignore')
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
d=rasterio.open('GTIFF_DIR:2:img/dens.tif').read(1).astype(np.float32);d[(d>2e9)|(d<0)]=0
np.save('img/dens.npy',d);e=np.asarray(Image.open('img/big.jpg').convert('RGB'));np.save('img/big.npy',e)
nz=d[d>0];print(d.shape,(d>0).mean(),np.percentile(nz,[10,50,75,90,97,99,99.8]))
