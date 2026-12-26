"""The sketch: python3 build.py <maplibre-gl 5 dist folder> <out folder>. The built Market Map with the world worked in, as a page of
its own and as one file. On approval plus.js and plus.css move into assets/ and the figures come from the build."""
import re,sys,base64,mimetypes,json
from pathlib import Path
H=Path(__file__).parent;R=H.parents[2];ML=Path(sys.argv[1]);OUT=Path(sys.argv[2]);app=(R/'assets/market-map.js').read_text();h=(R/'market-map/index.html').read_text()
def r(a,b):
    global app
    assert app.count(a)==1,(app.count(a),a[:90]);app=app.replace(a,b)
def m(a,b):
    global h
    assert h.count(a)==1,(h.count(a),a[:90]);h=h.replace(a,b)
r("map.transform.latRange=f?[-85,85]:LATS;map.setMinZoom(f?0:zmin())}","LR=f?[-85,85]:LATS;map.setMinZoom(GLB?0:f?0:zmin())}\nvar LR=LATS;")
r("clickTolerance:5})}","clickTolerance:5,transformConstrain:function(c,z){z=Math.max(+z,map?map.getMinZoom():0);if(GLB)return{center:new maplibregl.LngLat(c.lng,Math.max(-80,Math.min(80,c.lat))),zoom:z};var hh=box.clientHeight/2/(512*Math.pow(2,z))*360,a=ME(LR[1])-hh,b=ME(LR[0])+hh,y=ME(c.lat);y=a<b?(a+b)/2:Math.max(b,Math.min(a,y));return{center:new maplibregl.LngLat(c.lng,Math.atan(Math.sinh(y*rad))/rad),zoom:z}}})}")
r("function home(){return phone()","function home(){return GLB?ghome():phone()")
r("else if(kind==='ct')fitb(box4(big2(o)));","else if(kind==='ct'&&X.wm){var wb=box4(big2(o)),wz=Math.min(4.2,Math.max(ghome().zoom,Math.log2(150/Math.max(4,wb[2]-wb[0],(wb[3]-wb[1])*1.3))+(phone()?.2:1.2)));setTimeout(function(){map.easeTo({center:WB[o.k]&&wb[2]-wb[0]<14?WB[o.k].p:[(wb[0]+wb[2])/2,(wb[1]+wb[3])/2],zoom:Math.max(wz,GLB?0:zmin()),offset:GLB?[0,0]:phone()?[0,-box.clientHeight*.14]:[-190,0],duration:1100})},0)}else if(kind==='ct')fitb(box4(big2(o)));")
r("function back(){if(phone()","function back(){if(!GLB&&phone()")
r("n:npan,e:epan,p:ppan}[k]","n:npan,e:epan,p:ppan,w:wpan}[k]")
r("if(k==='n'||was==='n'||k==='p'||was==='p')show()","if(k!=='q')X.wm=k==='w'?1:null;if(!X.wm&&X.cmp)choose(null);if(k==='w')$('#mm-wt').classList.remove('on');show()")
r("if(was==='n'||was==='p')show();return}","if(was==='n'||was==='p'||was==='w')show();return}")
r("k==='r'||k==='p'||","k==='r'||k==='p'||k==='w'||")
r("X.co=X.ct=X.ev=X.off=null;X[kind]=o;","X.co=X.ct=X.ev=X.off=X.cmp=null;X[kind]=o;box.classList.toggle('cw',kind==='cmp');$('#mm-cd').classList.toggle('wide',kind==='cmp');spin(false);")
r("kind==='off'?offcard():","kind==='off'?offcard():kind==='cmp'?cmpcard():")
r("X.co=X.ct=X.ev=X.off=null;OFF={}}","X.co=X.ct=X.ev=X.off=X.cmp=null;box.classList.remove('cw');$('#mm-cd').classList.remove('wide');OFF={}}")
r("Turn it off</button></div>'+big1('$'+(o.t","Turn it off</button>'+(WB[o.k]?'<button data-cadd=\"'+o.k+'\">Compare</button>':'')+'</div>'+wcty(o)+big1('$'+(o.t")
r("function extra(d,b){if(more(d,b))return true;","function extra(d,b){if(wextra(d,b)||more(d,b))return true;")
r("vis('heat',!!X.heat&&!play)}","vis('heat',!!X.heat&&!play&&!X.wm);wdraw()}")
r("if(X.off){offtap(e.lngLat);return}","if(X.off){offtap(e.lngLat);return}if(X.wm&&!hit(e.point,mouse?4:11)){if(onsky(e)){choose(null);return}var wq=inside([((e.lngLat.lng+540)%360+360)%360-180,e.lngLat.lat]);if(X.cmp&&wq){cadd(wq.k);return}if(wq)sheet('ct',wq,true);else choose(null);return}")
r("window.AndraMap={map:map,",(H/'plus.js').read_text()+"\nwindow.AndraMap={globe:globe,wm:function(k){WK_=k;X.wm=1;show()},map:map,")
r("var LATS=[-60,80];","""var GLB=false;['wm','wm-p','wm-a'].forEach(function(k){STYLE.sources[k]={type:'geojson',data:NONE}});
(function(){var A=STYLE.layers,at=function(id){return A.findIndex(function(l){return l.id===id})},no={visibility:'none'};
A.splice(at('lane'),0,{id:'wm',type:'fill',source:'wm',layout:no,paint:{'fill-color':['get','c'],'fill-opacity':['get','o']}},{id:'wm-l',type:'line',source:'wm',layout:{visibility:'none','line-join':'round'},paint:{'line-color':'#fff','line-opacity':.42,'line-width':.8}},{id:'wm-h',type:'line',source:'wm',filter:['==',['get','k'],'-'],layout:{visibility:'none','line-join':'round'},paint:{'line-color':'#fff','line-width':2}});
A.push({id:'wm-a',type:'line',source:'wm-a',layout:{visibility:'none','line-cap':'round'},paint:{'line-color':'#fff','line-opacity':['interpolate',['linear'],['get','w'],45,.25,95,.95],'line-width':['interpolate',['linear'],['get','w'],45,.8,95,2.2]}},{id:'wm-d',type:'circle',source:'wm-p',layout:no,paint:{'circle-radius':['case',['==',['get','o'],1],5,2.4],'circle-color':['case',['==',['get','o'],1],'rgba(0,0,0,0)','#fff'],'circle-stroke-color':'#fff','circle-stroke-width':['case',['==',['get','o'],1],1.8,0]}},{id:'wm-n',type:'symbol',source:'wm-p',filter:['!=',['get','n'],''],layout:{visibility:'none','icon-image':['get','n'],'icon-anchor':'bottom','icon-offset':[0,-7],'icon-padding':3,'symbol-sort-key':['get','r']}})})();
var LATS=[-60,80];""")
r("if(e.id.slice(0,2)==='m:')","if(e.id.slice(0,2)==='w:'){var wp=e.id.split(':'),wm_=WB[wp[1]],wv=wm_.f[wp[2]].v,wt=wf(wv,wp[2]);gm.font='600 12.5px Inter,Arial,sans-serif';var w1=gm.measureText(wm_.n).width,w2=gm.measureText(wt).width;map.addImage(e.id,pic(w1+w2+22,22,function(g){g.beginPath();g.roundRect(0,0,w1+w2+22,22,6);g.fillStyle='rgba(8,11,15,.86)';g.fill();g.font=gm.font;g.textBaseline='middle';g.fillStyle='#fff';g.fillText(wm_.n,8,11.5);g.fillStyle=WX[wp[2]][3]?(wv>0?'#2ddb86':wv<0?'#ff6b70':'#fff'):'#c9d1d6';g.fillText(wt,14+w1,11.5)}),{pixelRatio:RT});return}if(e.id.slice(0,2)==='m:')")
r("function hit(p,r){if(!ready)return null;","/* with the countries coloured, a place still answers; a line gives way to the country under it, and comparing takes countries only */\nfunction hit(p,r){if(X&&X.wm){if(!PLC||X.cmp)return null;var h=hit0(p,r);return h&&h.g?null:h}return hit0(p,r)}\nfunction hit0(p,r){if(!ready)return null;")
r("map.on('style.load',function(){","map.on('style.load',function(){map.setSky({'atmosphere-blend':['interpolate',['linear'],['zoom'],0,.9,4,.7,6,0]});")
C='<svg class="c" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4"/></svg>'
m('<button type="button" data-d="p"','<button type="button" data-d="w" aria-expanded="false"><span>World</span>'+C+'</button><button type="button" data-d="p"')
m('<button type="button" id="mm-ms"','<button type="button" id="mm-gb" aria-label="Globe" title="Globe" aria-pressed="false"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><ellipse cx="8" cy="8" rx="2.6" ry="6"/><path d="M2.6 5.500h10.800M2.600 10.500h10.800"/></svg></button><button type="button" id="mm-ms"')
m('<path d="M2 8h12M8 2c-4 4-4 8 0 12M8 2c4 4 4 8 0 12"/>','<path d="M8 5v6M5 8h6"/>')
m('<div class="pill gl" id="mm-pl">','<div class="wl gl" id="mm-wl"></div><div class="wt gl" id="mm-wt"></div><div class="pill gl" id="mm-pl">')
wd='window.MMWD='+(H/'world-data.json').read_text()+';'
h=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>','',h)
# a page of its own, beside the site's files
p=re.sub(r'\.\./assets/hf/vendor/maplibre-gl\.(js|css)\?v=\w+',r'ml.\1',h).replace('src="data.js','src="/market-map/data.js');p=re.sub(r'\.\./assets/market-map\.js\?v=\w+','app.js',p).replace('"../','"/').replace('</head>','<style>'+(H/'plus.css').read_text()+'</style><script>'+wd+'</script></head>')
OUT.mkdir(exist_ok=True);(OUT/'index.html').write_text(p);(OUT/'app.js').write_text(app)
for x in('js','css'):(OUT/f'ml.{x}').write_bytes((ML/f'maplibre-gl.{x}').read_bytes())
print(len(p)//1024,'KB')

# one file, for looking at anywhere: figures, scripts and the still world image inside; the closer imagery comes from the network
uri=lambda q:'data:%s;base64,%s'%({'.woff2':'font/woff2','.webp':'image/webp'}.get(q.suffix) or mimetypes.guess_type(q.name)[0],base64.b64encode(q.read_bytes()).decode())
def css(q):
    def u(k):
        a=k[1].strip('"\'').split('?')[0].split('#')[0]
        if a.startswith('data:'):return k[0]
        f=(q.parent/a).resolve();return f'url({uri(f)})' if f.exists() and f.stat().st_size<120000 else 'url("data:,")'
    return '<style>'+re.sub(r'url\(([^)]*)\)',u,q.read_text())+'</style>'
js=lambda t:'<script>'+t.replace('</script','<\\/script')+'</script>'
h=re.sub(r'<link rel="(?:preload|expect|icon|apple-touch-icon|canonical|alternate|manifest)"[^>]*>','',h);h=re.sub(r'<script type="speculationrules">.*?</script>','',h,flags=re.S)
h=re.sub(r'<link rel="stylesheet" href="\.\./([^"?]+)[^>]*>',lambda k:css(ML/'maplibre-gl.css' if 'maplibre' in k[1] else R/k[1]),h)
h=re.sub(r'<script src="[^"]+"[^>]*></script>','',h)
one=app.replace("""var HERE = $('script[src*="data.js"]').src;""","").replace("function at(u) { return new URL(u, HERE).href; }","function at(u){return u}")
one=re.sub(r"function late\(f,cb\)\{","function late(f,cb){return setTimeout(cb,0);",one)
D=R/'market-map';out=[js((D/f'{x}.js').read_text()) for x in('data','lines','net','ships','world','heat') if (D/f'{x}.js').exists()]
out+=[js('MMDATA.img.world='+json.dumps(uri(R/'assets/map-world.jpg'))+';MMDATA.img.lanes='+json.dumps(uri(R/'assets/map-lanes.webp'))+';'+wd),js((ML/'maplibre-gl.js').read_text()),js(one)]
h=h.replace('</head>','<style>'+(H/'plus.css').read_text()+'</style></head>').replace('</body>','\n'.join(out)+'</body>')
h=re.sub(r'src="\.\./(assets/[^"?]+)[^"]*"',lambda k:'src="'+uri(R/k[1])+'"',h);h=re.sub(r'srcset="[^"]*"','',h)
(OUT.parent/'market-map-4.html').write_text(h);print(len(h)//1024,'KB, one file')
