"""The sketch as one file: python3 build.py <single-page preview of the built page> <plus-data.js> <out.html>.
The page's own script and stylesheet with plus.js and plus.css worked in; on approval both move into assets/."""
import re,sys
from pathlib import Path
H=Path(__file__).parent;R=H.parents[2]
base,data,out=map(Path,sys.argv[1:4]);h=base.read_text();src=(R/'assets/market-map.js').read_text();plus=(H/'plus.js').read_text()+(H/'plus2.js').read_text()
i=h.index('/* Andra Markets: Market Map (market-map/;');j=h.index('</script>',i);app=h[i:j]
def r(a,b,n=1):
    global app
    assert app.count(a)==n,(app.count(a),a);app=app.replace(a,b)
r('function show(){','function show0(){');r('function choose(i,stay){','function choose0(i,stay){')
r("function pick(){if(!ready)return;var a=[];","function pick(){if(!ready)return;var a=[];if(X.pt)a.push(pt(X.pt,{s:1}));")
r("sel&&!sel.g&&sel.t!=='ship')a","sel&&!sel.g&&sel.t!=='ship'&&sel.t!=='x')a")
r("{m:mpan,l:lpan,s:span,r:rpan}","{m:mpan,l:lpan,s:function(){return xpan()+span()},r:function(){return seatab('r')+rpan()},n:npan,e:epan,p:ppan}")
r("e.classList.toggle('rt',k==='r')","e.classList.toggle('rt',k==='r'||k==='p'||k==='s'&&!!shutn().length);if(k==='n'||was==='n'||k==='p'||was==='p')show()")
r("if(!k){e.classList.remove('on');return}","if(!k){e.classList.remove('on');if(was==='n'||was==='p')show();return}if(X.tm)tmoff();if(X.st)story(null);if(X.rp)replay(false);")
r("$('.mm .bar').addEventListener('click',function(e){var b=e.target.closest('[data-d]');if(!b)return;if(b.dataset.d==='d'){","function tool(k){if(k==='d'){")
r("meas();bar();return}dd(open===b.dataset.d?null:b.dataset.d)});","meas();bar();return}dd(open===k?null:k)}\n$('.mm .bar').addEventListener('click',function(e){var b=e.target.closest('[data-d]');if(b)tool(b.dataset.d)});")
r("b.setAttribute('aria-expanded',open===k)","b.setAttribute('aria-expanded',open===k||k==='s'&&open==='r')")
r("document.querySelectorAll('.mm .bar>button')","document.querySelectorAll('.mm .bar>button,#mm-ms')")
r("if(!b)return;var d=b.dataset;if(d.p)","if(!b)return;var d=b.dataset;if(extra(d,b))return;if(d.p)")
r("dd('q',a.length?a.slice(0,30).map(function(x){return row(x[0])}).join('')","var xq=xfind(q);dd('q',a.length||xq?xq+a.slice(0,30).map(function(x){return row(x[0])}).join('')")
r("var b=$('#mm-dd [data-i]');if(b&&open==='q')","var b=$('#mm-dd .rw');if(b&&open==='q')")
r("else if(sel)choose(null)});\nmap.on('dblclick'","else if(sel)choose(null);else if(!X.rp&&!X.st&&!SHK&&map.getZoom()<5.4){var ct=inside([((e.lngLat.lng+540)%360+360)%360-180,e.lngLat.lat]);if(ct)sheet('ct',ct)}});\nmap.on('dblclick'")
r("if(ME_ON){MP.push([e.lngLat.lng,e.lngLat.lat]);meas();return}var h=hit(","if(ME_ON){MP.push([e.lngLat.lng,e.lngLat.lat]);meas();return}if(X.rp||X.tm)return;if(X.off){offtap(e.lngLat);return}var ef=map.queryRenderedFeatures([[e.point.x-10,e.point.y-10],[e.point.x+10,e.point.y+10]],{layers:['ev']})[0];if(ef&&ef.properties.e!=null){sheet('ev',EV.filter(function(v){return v.i===ef.properties.e})[0]);return}var h=hit(")
r("if(e.key==='Escape'){","if(e.key==='Escape'){if(X.st){story(null);return}if(X.rp){replay(false);return}if(X.tm){tmoff();return}")
r("window.AndraMap={map:map,hit:hit};",plus+"\nwindow.AndraMap={map:map,hit:hit,X:X,EV:EV,CO:CO,CT:CT,off:function(){return offcalc()},shk:function(){return SHK},ST:ST};")
r("var f=phone()&&foc();","var f=phone()&&(foc()||X&&(X.co||X.ct||X.st||X.off||open==='p'));")
r("if(phone()&&!foc())","if(phone()&&!foc()&&!(X.co||X.ct||X.st||X.off))")
# the layers, before the map is made; the disc of each event with the icons
r("var LATS=[-60,80];","""var EG={quake:'M1 8h3l1.500-4 2.500 9 2.500-11 1.500 6H15',storm:'M8 5.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM8 5.500C8 3 10 1.500 13 2M8 10.500C8 13 6 14.500 3 14',volc:'M1.500 14L6 6h4l4.500 8zM8 1.500v2M5.300 2.200l.8 1.600M10.700 2.200l-.8 1.600',shut:'M4 4l8 8M12 4l-8 8'};
['ctry','shk','ev','heat','rp','off'].forEach(function(k){STYLE.sources[k]={type:'geojson',data:NONE}});
(function(){var A=STYLE.layers,at=function(id){return A.findIndex(function(l){return l.id===id})},no={visibility:'none'};
A.splice(at('lane'),0,{id:'off',type:'fill',source:'off',paint:{'fill-color':['case',['==',['get','s'],-1],'#05070a','#ffb340'],'fill-opacity':['case',['==',['get','s'],-1],.86,['interpolate',['linear'],['get','s'],0,0,5,.14,25,.4,60,.66,100,.82]]}},{id:'off-l',type:'line',source:'off',filter:['==',['get','s'],-1],layout:CAP,paint:{'line-color':'#fff','line-width':1.5}});
A.splice(at('ln-c'),0,{id:'ctry',type:'fill',source:'ctry',paint:{'fill-color':'#fff','fill-opacity':.1}},{id:'ctry-c',type:'line',source:'ctry',layout:CAP,paint:{'line-color':'#000','line-opacity':.5,'line-width':4}},{id:'ctry-l',type:'line',source:'ctry',layout:CAP,paint:{'line-color':'#fff','line-width':1.3}});
A.splice(at('way-c'),0,{id:'shk-o',type:'line',source:'shk',filter:['==',['get','o'],1],layout:{'line-join':'round'},paint:{'line-color':COL,'line-width':lw(.9),'line-opacity':.95,'line-dasharray':[1.200,1.800]}},{id:'shk-c',type:'line',source:'shk',filter:['==',['get','o'],0],layout:CAP,paint:{'line-color':'#000','line-opacity':.6,'line-width':lw(4)}},{id:'shk-w',type:'line',source:'shk',filter:['==',['get','o'],0],layout:CAP,paint:{'line-color':COL,'line-width':lw(1.600)}});
A.splice(at('ship'),0,{id:'heat',type:'circle',source:'heat',layout:no,paint:{'circle-color':'#ff8a3c','circle-opacity':.75,'circle-radius':['interpolate',['linear'],['zoom'],2,['interpolate',['linear'],['get','w'],10,1,300,3.500],8,['interpolate',['linear'],['get','w'],10,4,300,12]]}});
A.splice(at('ms-c'),0,{id:'ev-l',type:'line',source:'ev',filter:['==',['geometry-type'],'LineString'],layout:CAP,paint:{'line-color':'#ff9bd0','line-width':1.800}},{id:'ev',type:'symbol',source:'ev',filter:['==',['geometry-type'],'Point'],layout:{'icon-image':['concat','e:',['get','k']],'icon-allow-overlap':true,'icon-ignore-placement':true}},
{id:'rp-a',type:'circle',source:'rp',layout:no,paint:{'circle-radius':['get','a'],'circle-color':'rgba(5,8,12,.45)','circle-stroke-color':'rgba(255,255,255,.75)','circle-stroke-width':1.400}},{id:'rp-b',type:'circle',source:'rp',layout:no,paint:{'circle-radius':['get','b'],'circle-color':'#fff','circle-opacity':.92}},
{id:'rp-n',type:'symbol',source:'rp',filter:['<',['get','r'],0],layout:{visibility:'none','icon-image':['concat','m:',['get','i']],'icon-anchor':'top','icon-offset':[0,14],'icon-allow-overlap':true}})})();
var LATS=[-60,80];""")
r("function plate(o){var s=o.t==='strait',","function plate(o,bare){var s=o.t==='strait',")
r("e=s&&o.r<0&&","e=!bare&&s&&o.r<0&&")
r("if(e.id.slice(0,2)==='n:')","if(e.id.slice(0,2)==='m:'){map.addImage(e.id,plate(IT[+e.id.slice(2)],1),{pixelRatio:RT});return}if(e.id.slice(0,2)==='n:')")
r("map.addImage('ship',pic(","Object.keys(EG).forEach(function(k){var w=k==='shut';map.addImage('e:'+k,pic(32,32,function(g){g.beginPath();g.arc(16,16,14,0,7);g.fillStyle=w?'#fff':'#ff9bd0';g.fill();g.lineWidth=2;g.strokeStyle='#0a0d11';g.stroke();g.translate(8,8);g.lineWidth=w?2.600:1.900;g.lineCap=g.lineJoin='round';g.stroke(new Path2D(EG[k]))}),{pixelRatio:RT})});\n map.addImage('ship',pic(")
h=h[:i]+app+h[j:]
def m(a,b):
    global h
    assert h.count(a)==1,(h.count(a),a[:80]);h=h.replace(a,b)
C='<svg class="c" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4"/></svg>'
m('<button type="button" data-d="m"','<button type="button" data-d="n" aria-expanded="false"><span>Now</span><span class="bd n"></span></button><button type="button" data-d="m"')
m('<button type="button" data-d="s" aria-expanded="false"><span>Straits</span>','<button type="button" data-d="s" aria-expanded="false"><span>Sea</span>')
m('<button type="button" data-d="r" aria-expanded="false"><span>Route</span>'+C+'</button>','')
m('</span></button><button type="button" data-d="m"','</span></button><button type="button" data-d="p" aria-expanded="false"><span>Portfolio</span>'+C+'</button><button type="button" data-d="m"')
m('<button type="button" data-d="d" aria-pressed="false">Measure</button>','<button type="button" data-d="e" aria-expanded="false"><span>Explore</span>'+C+'</button>')
m('<path d="M2 8h12M8 2c-4 4-4 8 0 12M8 2c4 4 4 8 0 12"/></svg></button></div>','<path d="M2 8h12M8 2c-4 4-4 8 0 12M8 2c4 4 4 8 0 12"/></svg></button><button type="button" id="mm-ms" data-d="d" aria-label="Measure" title="Measure" aria-pressed="false"><svg viewBox="0 0 16 16"><path d="M1.500 11L11 1.500 14.500 5 5 14.500zM4 8.500l1.500 1.500M6.500 6l1.500 1.500M9 3.500L10.500 5"/></svg></button><button type="button" id="mm-sv" aria-label="Save as an image" title="Save as an image"><svg viewBox="0 0 16 16"><path d="M8 2v8M4.500 7L8 10.500 11.500 7M2.500 13.500h11"/></svg></button></div>')
m('<div class="ms-b gl" id="mm-mb">','<div class="rp tm gl" id="mm-tm"><button type="button" class="pl" aria-label="Play"></button><div class="t"><p class="n"><span id="mm-tn"></span><span id="mm-td"></span></p><input type="range" id="mm-tr" min="0" value="0" aria-label="Photograph"><p class="y n"><span id="mm-ta"></span><span id="mm-tz"></span></p></div><button type="button" class="x2" aria-label="Close"><svg viewBox="0 0 14 14"><path d="M1 1l12 12M13 1L1 13"/></svg></button></div><div class="pill gl" id="mm-pl"></div><div class="st-c gl" id="mm-st" aria-live="polite"></div><div class="rp gl" id="mm-rp"><button type="button" class="pl" aria-label="Play"></button><div class="t"><p class="n"><span id="mm-rd"></span><span id="mm-rh"></span><span id="mm-rb2"></span></p><input type="range" id="mm-rr" min="6" value="6" aria-label="Day"></div><button type="button" class="x2" aria-label="Close"><svg viewBox="0 0 14 14"><path d="M1 1l12 12M13 1L1 13"/></svg></button></div><div class="ms-b gl" id="mm-mb">')
h=h.replace('</head>','<style>'+(H/'plus.css').read_text()+'</style></head>',1)
k=h.rindex('<script>',0,h.index('/* Andra Markets: Market Map (market-map/;'));h=h[:k]+'<script>'+data.read_text()+data.with_name('plus2-data.js').read_text()+'</script>\n'+h[k:]
out.write_text(h);print(len(h)//1024,'KB')
