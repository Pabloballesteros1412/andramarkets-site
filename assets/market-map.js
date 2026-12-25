/* Andra Markets: Market Map (market-map/; owner-approved mock, 25 Dec 2026: docs/proposals/market-map-2.html).
   The places, lines and sea routes that move markets, over satellite imagery. MapLibre draws everything on the
   graphics card (the mock redrew every point by hand on each frame, and dragged): points, icons, names and lines
   are layers of one WebGL map, and the page itself writes nothing while the map moves but the scale.
   data.js, beside the page, comes with it (window.MMDATA, tools/page_market_map.py). The lines (lines.js), the
   sea network of the route planner (net.js) and the ships (ships.js) come later, each when it is first needed. */
(function () {
"use strict";
var P = window.MMDATA, box = document.querySelector(".mm");
if (!P || !box || !window.maplibregl) return;
var $ = function (q) { return document.querySelector(q); }, still = matchMedia("(prefers-reduced-motion:reduce)").matches;
var L = P.places, REP = P.rep, N = P.n, D0 = Date.parse(P.d0), rad = Math.PI / 180;
function T(s) { return window.AndraI18n ? window.AndraI18n.t(s) : s; }
/* the files beside the page have one copy, the English one: from es/ and the rest they are found from data.js's own address */
var HERE = $('script[src*="data.js"]').src;
function at(u) { return new URL(u, HERE).href; }
function phone() { return innerWidth <= 760; }
/* a country's name in the page's language, from the browser itself; a name it does not know stays as it is */
var CN=null;function land(s){var l=document.documentElement.lang||'en';if(!s||l.slice(0,2)==='en'||!window.Intl||!Intl.DisplayNames)return s;
 if(!CN){CN={};try{var e=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'}),o=new Intl.DisplayNames([l],{type:'region'});for(var a=65;a<91;a++)for(var b=65;b<91;b++){var c=String.fromCharCode(a,b),n=e.of(c);if(n&&!CN[n])CN[n]=o.of(c)}
 [['The Netherlands','NL'],['DR Congo','CD'],['Democratic Republic of the Congo','CD'],['Republic of the Congo','CG'],['Republic of Congo','CG'],['Congo','CG'],['Myanmar','MM'],['Turkey','TR'],['Turkiye','TR'],['Czech Republic','CZ'],['Hong Kong SAR','HK'],['Hong Kong','HK'],['Macao SAR','MO'],['Macao','MO'],['Korea','KR'],['Taiwan Province of China','TW'],['Trinidad and Tobago','TT'],['Bosnia and Herzegovina','BA'],['Brunei Darussalam','BN'],["Cote d'Ivoire",'CI'],["Cote D'ivoire",'CI'],["Côte d'Ivoire",'CI'],['The Bahamas','BS'],['Cabo Verde','CV'],['Antigua and Barbuda','AG']].forEach(function(x){CN[x[0]]=o.of(x[1])})}catch(x){CN={}}}
 return String(s).split(', ').map(function(p){return CN[p]||p}).join(', ')}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function nf(v,d){return Number(v).toLocaleString('en-US',{maximumFractionDigits:d||0})}
function big(v){return v>=1e6?nf(v/1e6,2)+' million':nf(v,v<10?2:0)}
function ME(l){return Math.log(Math.tan(Math.PI/4+l*rad/2))/rad}
function avg(t,a,b){a=Math.max(0,a);var s=0,n=0;for(var i=a;i<=b&&i<t.length;i++)if(t[i]!=null){s+=t[i];n++}return n?s/n:null}
function f1(v){return v==null?'n/a':v<10?v.toFixed(1):String(Math.round(v))}
function pc(v){var r=Math.round(v*100);return r===0?'0%':(r<0?'\u2212':'+')+Math.abs(r)+'%'}
function sg(v){return v==null?'':'<span class="n '+(Math.round(v*100)<0?'down':Math.round(v*100)>0?'up':'')+'">'+pc(v)+'</span>'}
function km(a,b){var p=Math.sin((b[1]-a[1])*rad/2),q=Math.sin((b[0]-a[0])*rad/2);return 12742*Math.asin(Math.sqrt(p*p+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*q*q))}

/* ---- the layers ---- */
var K={
 strait:{n:'Straits and canals',o:'Strait',c:'#ffffff',g:'M2 5c2 0 2 2 4 2s2-2 4-2 2 2 4 2M2 10c2 0 2 2 4 2s2-2 4-2 2 2 4 2'},
 refinery:{n:'Refineries',o:'Refinery',c:'#ffb547',g:'M2 14V7l3 2V7l3 2V3h2l.6 11zM12.5 14V6h1.5v8z'},
 lng:{n:'LNG terminals',o:'LNG terminal',c:'#4fd8e8',g:'M8 1.5c2.5 3 4.5 5 4.5 8a4.5 4.5 0 0 1-9 0c0-3 2-5 4.5-8z'},
 mine:{n:'Mines and smelters',o:'Mine',c:'#ff9d7a',g:'M.8 6.8C3.5 1.6 12.5 1.6 15.2 6.8 12.5 5 10.5 4.5 9 4.5V15.5H7V4.5C5.5 4.5 3.5 5 .8 6.8z'},
 steel:{n:'Steel plants',o:'Steel plant',c:'#c3b1ff',g:'M2 4h12v2.5H9.500v4H14V13H2v-2.500h4.500v-4H2z'},
 port:{n:'Ports',o:'Port',c:'#86b6ff',g:'M7.2 5.7a2.2 2.2 0 1 1 1.6 0V7H11v1.5H8.8v4c1.7-.2 3-1.2 3.5-2.7l-1.3.3 2-2.6 1.5 3-1-.3C12.8 12.7 10.7 14.5 8 14.5S3.2 12.7 2.5 10.2l-1 .3 1.5-3 2 2.6-1.3-.3c.5 1.5 1.8 2.5 3.5 2.7v-4H5V7h2.2z'},
 air:{n:'Airports',o:'Airport',c:'#e6e9ea',g:'M8 1c.8 0 1.2 1 1.2 2.2v2.9l5.3 3.2v1.5L9.2 9.3v3l1.6 1.2v1.2L8 14l-2.8.7v-1.2l1.6-1.2v-3l-5.3 1.5V9.3l5.3-3.2V3.2C6.8 2 7.2 1 8 1z'},
 power:{n:'Power stations',o:'Power station',c:'#f4e36b',g:'M9.5 1L3 9h4l-1 6 7-8.5H8.8z'},
 coal:{n:'Coal mines',o:'Coal mine',c:'#c9b8a6',g:'M2 9l3-5 4-1 5 4-1 5-5 2-5-1z'},
 field:{n:'Oil and gas fields',o:'Field',c:'#ffd08a',g:'M8 1.5L12.5 14.5H10.8L9.9 11.5H6.1L5.2 14.5H3.5zM6.6 9.8H9.4L8 5z'},
 plat:{n:'Offshore platforms',o:'Offshore platform',c:'#ffc3a0',g:'M2 5h12v2.5H2zM4 8h1.7v6H4zM10.3 8H12v6h-1.7zM7 1.5h2V5H7z'},
 store:{n:'Oil terminals and storage',o:'Oil terminal',c:'#e8a04a',g:'M2 5c0-3 12-3 12 0v7c0 3-12 3-12 0zM4 6v1.5c2 1 6 1 8 0V6c-2 1-6 1-8 0z'},
 fab:{n:'Chip plants',o:'Chip plant',c:'#8ff0ff',g:'M4 4h8v8H4zM5.5 1h1.2v2.2H5.5zM9.3 1h1.2v2.2H9.3zM5.5 12.8h1.2V15H5.5zM9.3 12.8h1.2V15H9.3zM1 5.5h2.2v1.2H1zM1 9.3h2.2v1.2H1zM12.8 5.5H15v1.2h-2.2zM12.8 9.3H15v1.2h-2.2z'},
 exch:{n:'Exchanges',o:'Exchange',c:'#ffffff',g:'M2 9h2.5v5H2zM6.7 5.5h2.5V14H6.7zM11.5 2H14v12h-2.5z'},
 cbank:{n:'Central banks',o:'Central bank',c:'#d9dcff',g:'M8 1.5l6.5 3.7V6.5h-13V5.2zM3 7.5h1.8v4.5H3zM7.1 7.5h1.8v4.5H7.1zM11.2 7.5H13v4.5h-1.8zM1.5 12.8h13v1.7h-13z'},
 sea:{n:'Trade routes by sea',o:'Trade route',c:'#8fd0ff',line:1},pipe:{n:'Pipelines',o:'Pipeline',c:'#c9a4ff',line:1},rail:{n:'Freight railways',o:'Freight railway',c:'#f1ead8',line:1},river:{n:'Cargo rivers',o:'River',c:'#6fb7ff',line:1},ship:{n:'Ships, last positions',o:'Ship',c:'#9fe8c9',moving:1},lane:{n:'Ship traffic',c:'#96cdff',raster:1},name:{n:'Names and borders',c:'#fff',raster:1}};
var ON={strait:1,refinery:1,lng:1,mine:1,steel:0,port:1,air:1,power:0,coal:0,field:0,plat:0,store:0,fab:1,exch:1,cbank:0,sea:1,pipe:1,rail:1,river:0,ship:0,lane:1,name:1},MK='All';
var MAIN=['Hormuz','Bosporus','Bab el-Mandeb','Suez Canal','Good Hope','Gibraltar','Dover','Malacca','Taiwan','Panama Canal'];
var IT=[],PI=[];
function add(t,x,name,sub,imp,d){IT.push({i:IT.length,t:t,x:x[0],la:x[1],n:name,s:sub,r:imp,d:d,m:tag(t,d)})}
function has(s,w){return s.toLowerCase().indexOf(w)>=0}
function tag(t,d){var m={};if(t==='refinery')m.Oil=1;if(t==='lng')m[d[7]==='LNG'?'Gas':'Oil']=1;if(t==='strait'){m.Oil=1;if(/Bosporus/.test(d.name))m.Grain=1;if(/Hormuz|Suez|Bab|Panama/.test(d.name))m.Gas=1}
 if(t==='mine'){var s=[d[6],d[7],d[8].map(function(o){return o[0]}).join()].join();[['Copper','copper'],['Gold','gold'],['Silver','silver'],['Iron ore','iron'],['Iron ore','ferrous'],['Nickel','nickel'],['Zinc','zinc'],['Aluminium','alum'],['Aluminium','bauxite'],['Coal','coal'],['Coal','lignite'],['Lithium','lithium'],['Uranium','uran']].forEach(function(p){if(has(s,p[1]))m[p[0]]=1})}
 if(t==='steel')m['Iron ore']=1;if(t==='power'){if(d[5]==='Gas')m.Gas=1;if(d[5]==='Coal')m.Coal=1;if(d[5]==='Nuclear')m.Uranium=1;if(d[5]==='Oil')m.Oil=1}
 if(t==='coal')m.Coal=1;if(t==='store'||t==='plat')m.Oil=1;if(t==='plat')m.Gas=1;if(t==='field')m[/^gas/i.test(d[6])?'Gas':'Oil']=1;if(t==='port'&&d[5][4]>d[4]*.5)m.Oil=1;if(t==='exch'&&d[6])[['Copper','copper'],['Gold','gold'],['Oil','crude'],['Aluminium','alum'],['Zinc','zinc'],['Nickel','nickel'],['Iron ore','iron'],['Grain','grain'],['Grain','soy']].forEach(function(p){if(has(d[6],p[1]))m[p[0]]=1});
 return m}

P.cp.forEach(function(c){c.now=avg(c.t,N-7,N-1);c.ago=avg(c.t,N-1-365-27,N-1-365);c.ch=c.now!=null&&c.ago?c.now/c.ago-1:null;c.nm=c.name.replace(/ (Strait|Channel|Passage)$/,'').replace('Strait of ','').replace('Cape of ','');add('strait',[c.lon,c.lat],c.name,c.now==null?'':T(f1(c.now)+' ships a day'),MAIN.indexOf(c.nm)>=0?-1:.25,c)});
/* a point's second line: its country and its figure, each translated on its own */
function sb(a,b){return[a&&T(a),b&&T(b)].filter(Boolean).join(', ')}
function rk(t,f,sub,nm){(L[t]||[]).forEach(function(x,i,a){add(t,x,nm?nm(x):x[2],function(){return sb(x[3],sub&&sub(x))},f(x,i/a.length),x)})}
var MAXP={};L.mine.forEach(function(x){x[8].forEach(function(o){MAXP[o[0]]=Math.max(MAXP[o[0]]||0,o[2])})});
rk('refinery',function(x,q){return q*.9},function(x){return x[4]?nf(x[4])+' barrels a day':''});
rk('lng',function(x,q){return .04+q});
rk('mine',function(x){var b=0;x[8].forEach(function(o){b=Math.max(b,o[2]/MAXP[o[0]])});return .03+Math.pow(1-b,3)*.95},function(x){return(x[8][0]||[])[0]||x[6]||x[5]});
rk('steel',function(x,q){return .05+q},function(x){return big(x[4])+' tonnes a year'});
rk('port',function(x,q){return q},function(x){return nf(x[4])+' ships a year'});
rk('air',function(x,q){return x[4]?.02+q:.3+q*.7},null,function(x){return x[2]+' ('+x[5]+')'});
rk('power',function(x,q){return .05+q},function(x){return T(x[5])+', '+nf(x[4])+' MW'});
rk('coal',function(x,q){return .08+q},function(x){return nf(x[4],1)+' million tonnes a year'});
rk('field',function(x,q){return .08+q},function(x){return nf(x[4])+' km\u00b2'});
rk('plat',function(){return .55},function(x){return x[5]});
rk('store',function(x,q){return .1+q},function(x){return x[4]?nf(x[4]/1e6,1)+' million barrels':''});
rk('fab',function(){return .05});
rk('exch',function(x,q){return .02+q*.2},function(x){return x[4]?'$'+x[4]+' trillion':''});
rk('cbank',function(x,q){return .06+q*.2});
function way2(k){return /^en/.test(document.documentElement.lang||'en')?k:String(k).replace(' to ',' – ')}
function sub(i){if(i.t==='sea')return way2(typeof i.s==='function'?i.s():i.s);return land(typeof i.s==='function'?i.s():i.s)}
function KN(k){return['Tanker','Cargo','Passenger','Fishing','Tug','Other','Type not sent yet'][k]||'Ship'}
/* a line: its stretches unwrapped over the date line, its box and the point its card opens on */
function line(t,n,sub,d,k,m,G){var o={t:t,n:n,s:sub,d:d,k:k,m:m,g:[]},a=1e9,b=-1e9,c=1e9,e=-1e9;G.forEach(function(f){var q=[],lx=null;for(var i=0;i<f.length;i+=2){var y=f[i+1],x=f[i];if(lx!=null){while(x-lx>180)x-=360;while(x-lx<-180)x+=360}lx=x;q.push([x,y]);a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);e=Math.max(e,y)}if(q.length>1)o.g.push(q)});o.b=[a,c,b,e];o.w=t!=='pipe'||d[3]>=20||(!d[3]&&d[4]>=450);return o}
function put(o){o.i=PI.length;PI.push(o)}
function mk(x){var m={};if(x)m[x]=1;return m}
function cgo(c){var m={};[['Oil',/oil|crude/i],['Coal',/coal/i],['Iron ore',/iron|\bore\b/i],['Copper',/copper/i],['Grain',/grain|soy|corn/i],['Aluminium',/baux/i]].forEach(function(p){if(p[1].test(c))m[p[0]]=1});return m}

P.sea.forEach(function(p){put(line('sea',p.n,function(){return T(p.cargo)+', '+T(p.a+' to '+p.b)},p,p.a+' to '+p.b,mk(p.m),[p.g]))});
var CNT=Object.assign({},P.cnt);IT.concat(PI).forEach(function(i){CNT[i.t]=(CNT[i.t]||0)+1});

/* ---- what comes later: a script beside the page, once ---- */
var LATE={};
function late(f,cb){var s=LATE[f];if(s===1)return cb();if(s)return s.push(cb);s=LATE[f]=[cb];var e=document.createElement('script');e.src=at(P.late[f]);e.onload=function(){LATE[f]=1;s.forEach(function(c){c()})};e.onerror=function(){delete LATE[f]};document.head.appendChild(e)}
function lines(cb){late('lines',function(){if(!lines.on){lines.on=1;var A=window.MMLINES;
 A.pipe.forEach(function(p){put(line('pipe',p[0],function(){return sb(p[2],p[6])},p,p[6],mk(/gas/i.test(p[2])?'Gas':'Oil'),p[7]))});
 A.rail.forEach(function(p){put(line('rail',p[0],p[1],p,p[2],cgo(p[1]),[p[4]]))});A.river.forEach(function(p){put(line('river',p[0],p[2],p,p[2],cgo(p[1]),p[4]))});ALL=null;draw()}cb&&cb()})}
function fleet(cb){late('ships',function(){if(!fleet.on){fleet.on=1;var A=window.MMSHIPS;fleet.at=A.at;fleet.i=IT.length;A.v.forEach(function(v){add('ship',v,v[5]||'Name not sent yet',KN(v[4]),.6+(v[7]>200?0:.3),v)});ALL=null;
 map.getSource('ship').setData(FC(IT.slice(fleet.i).map(function(o){return pt(o,{k:o.d[4],a:o.d[2]||0})})))}cb&&cb()})}

/* the sea network: the shortest way by water, with any passage shut */
var NP,NE,NN,ADJ=[],TG=[];
function net(cb){late('net',function(){if(!NP){var NET=window.MMNET,i;NP=NET.p;NE=NET.e;NN=NP.length/2;for(i=0;i<NN;i++)ADJ.push([]);for(var k in NET.k)NET.k[k].forEach(function(e){TG[e]=k});for(i=0;i<NE.length;i+=2){var a=NE[i],b=NE[i+1],w=km([NP[a*2]/1000,NP[a*2+1]/1000],[NP[b*2]/1000,NP[b*2+1]/1000]);ADJ[a].push(b,w,i/2);ADJ[b].push(a,w,i/2)}}cb()})}
function nn(p){var m=1e9,h=0;for(var i=0;i<NN;i++){if(Math.abs(NP[i*2+1]/1000-p[1])>6)continue;var d=km(p,[NP[i*2]/1000,NP[i*2+1]/1000]);if(d<m&&ADJ[i].length){m=d;h=i}}return h}
function sea(p,q,shut){var a=nn(p),b=nn(q),D=new Float64Array(NN).fill(1e12),B=new Int32Array(NN).fill(-1),E=new Int32Array(NN),H=[[0,a]],sh=Object.assign({northwest:1},shut||{});D[a]=0;function up(x){H.push(x);var i=H.length-1;while(i){var j=(i-1)>>1;if(H[j][0]<=H[i][0])break;var t=H[i];H[i]=H[j];H[j]=t;i=j}}function pop(){var r=H[0],l=H.pop();if(H.length){H[0]=l;var i=0;for(;;){var j=2*i+1;if(j>=H.length)break;if(j+1<H.length&&H[j+1][0]<H[j][0])j++;if(H[i][0]<=H[j][0])break;var t=H[i];H[i]=H[j];H[j]=t;i=j}}return r}
 while(H.length){var u=pop(),n=u[1];if(n===b)break;if(u[0]>D[n])continue;var A=ADJ[n];for(var i=0;i<A.length;i+=3){if(TG[A[i+2]]&&sh[TG[A[i+2]]])continue;var d=u[0]+A[i+1];if(d<D[A[i]]){D[A[i]]=d;B[A[i]]=n;E[A[i]]=A[i+2];up([d,A[i]])}}}
 if(D[b]>1e11)return null;var o=[],k={},n=b;while(n!==a){o.push(n);if(TG[E[n]])k[TG[E[n]]]=1;n=B[n]}o.push(a);o.reverse();var f=[p[0],p[1]];o.forEach(function(i){f.push(NP[i*2]/1000,NP[i*2+1]/1000)});f.push(q[0],q[1]);return{km:D[b]+km(p,[f[2],f[3]])+km(q,[f[f.length-4],f[f.length-3]]),f:f,k:k}}
var PS={suez:'Suez Canal',panama:'Panama Canal',ormuz:'Hormuz',babalmandab:'Bab el-Mandeb',malacca:'Malacca',gibraltar:'Gibraltar',bosporus:'Bosporus',sunda:'Sunda'};

/* ---- the map ---- */
var TL=JSON.parse($('meta[name="hf-tiles"]').content),sel=null,hov=null,ME_ON=false,MP=[],WAY=null,ready=false,map;
var FC=function(f){return{type:'FeatureCollection',features:f}},NONE=FC([]);
function pt(o,p){return{type:'Feature',geometry:{type:'Point',coordinates:[o.x,o.la]},properties:Object.assign({i:o.i,t:o.t,r:o.r,m:'|'+Object.keys(o.m).join('|')+'|'},p)}}
var SC={Oil:'#ffb547',Gas:'#c9a4ff','Iron ore':'#ff9d7a',Aluminium:'#ff9d7a',Copper:'#ff9d7a',Coal:'#d8c7b4',Grain:'#f4e36b'};
function pcol(p){if(p.t==='rail'||p.t==='river')return K[p.t].c;if(p.t==='sea')return SC[p.d.m]||'#8fd0ff';return p.m.Gas?'#c9a4ff':'#ffb547'}
function lf(o){return{type:'Feature',geometry:{type:'MultiLineString',coordinates:o.g},properties:{i:o.i,t:o.t,c:pcol(o),w:o.w?1:0,m:'|'+Object.keys(o.m).join('|')+'|'}}}
var NB=[-180,-60,180,80],IMGBOX=[[-180,80],[180,80],[180,-60],[-180,-60]];
/* the mock's scale is pixels a degree; the map's is its zoom */
var Z=function(k){return Math.log2(k*360/512)};
var STYLE={version:8,sources:{
  world:{type:'image',url:at(P.img.world),coordinates:IMGBOX},
  sat:{type:'raster',tiles:[TL.sat],tileSize:256,maxzoom:TL.z},
  lane:{type:'image',url:at(P.img.lanes),coordinates:IMGBOX},
  line:{type:'geojson',data:NONE,tolerance:.5},pts:{type:'geojson',data:NONE,buffer:32},ship:{type:'geojson',data:NONE},
  way:{type:'geojson',data:NONE},pick:{type:'geojson',data:NONE},ms:{type:'geojson',data:NONE}},
 layers:[{id:'bg',type:'background',paint:{'background-color':'#05080c'}},
  {id:'world',type:'raster',source:'world',maxzoom:6,paint:{'raster-fade-duration':0,'raster-brightness-max':.72}},
  {id:'sat',type:'raster',source:'sat',paint:{'raster-fade-duration':180,'raster-brightness-max':['interpolate',['linear'],['zoom'],2,.72,5.4,1]}},
  {id:'lane',type:'raster',source:'lane',maxzoom:5,paint:{'raster-fade-duration':0,'raster-opacity':['interpolate',['linear'],['zoom'],3.2,.9,4.9,0]}}]};
if(TL.ref){STYLE.sources.ref={type:'raster',tiles:[TL.ref],tileSize:TL.rs||256,maxzoom:TL.z};STYLE.layers.push({id:'name',type:'raster',source:'ref',paint:{'raster-fade-duration':180,'raster-opacity':['interpolate',['linear'],['zoom'],2.4,.75,3.2,1]}})}
function lw(x){return['interpolate',['linear'],['zoom'],1,.9+x,5,1.6+x,7.5,3.2+x]}
var CAP={'line-cap':'round','line-join':'round'},COL=['get','c'];
function ll(id,src,paint,f,cap){STYLE.layers.push(Object.assign({id:id,type:'line',source:src,layout:cap||CAP,paint:paint},f?{filter:f}:{}))}
ll('ln-c','line',{'line-color':'#000','line-opacity':.45,'line-width':lw(2)});STYLE.layers[STYLE.layers.length-1].minzoom=3.2;
ll('ln','line',{'line-color':COL,'line-width':lw(0),'line-opacity':['interpolate',['linear'],['zoom'],2.2,.6,3,1]});
ll('rail-c','line',{'line-color':'#000','line-opacity':.55,'line-width':lw(2)});
ll('rail','line',{'line-color':COL,'line-width':lw(.6),'line-dasharray':[3,2]},null,{'line-join':'round'});
ll('sea-c','line',{'line-color':'#000','line-opacity':.4,'line-width':lw(2.4)});
ll('sea','line',{'line-color':COL,'line-width':lw(.7)});
ll('way-c','way',{'line-color':'#000','line-opacity':.62,'line-width':lw(5)});
ll('way-w','way',{'line-color':'#fff','line-width':lw(2.5)});
ll('way','way',{'line-color':COL,'line-width':lw(.4)});
var SIZE=['interpolate',['linear'],['zoom'],2.5,.74,5.5,.86,9,1],STEP=function(a,b){return['step',['zoom'],a,3,b,4,9]};
STYLE.layers.push(
 {id:'ship',type:'symbol',source:'ship',layout:{visibility:'none','icon-image':'ship','icon-rotate':['get','a'],'icon-rotation-alignment':'map','icon-allow-overlap':true,'icon-ignore-placement':true,'icon-size':['interpolate',['linear'],['zoom'],2,.42,5,.62,9,1]},paint:{'icon-color':['match',['get','k'],0,'#ffb547',1,'#7fd4ff',2,'#c9a4ff',3,'#ff9ed2',4,'#ffffff',5,'#b9c1c5','#8a9195'],'icon-halo-color':'rgba(0,0,0,.7)','icon-halo-width':1}},
 {id:'dot',type:'circle',source:'pts',paint:{'circle-color':['match',['get','t']].concat(Object.keys(K).reduce(function(a,k){return K[k].g?a.concat(k,K[k].c):a},[]),['#fff']),'circle-opacity':.85,'circle-radius':['interpolate',['linear'],['zoom'],2,1.4,6,2.3]}},
 {id:'label',type:'symbol',source:'pts',minzoom:4.2,layout:{'icon-image':['concat','n:',['get','i']],'icon-anchor':'left','icon-offset':[17,0],'icon-padding':3,'symbol-sort-key':['get','r']}},
 {id:'icon',type:'symbol',source:'pts',layout:{'icon-image':['get','t'],'icon-size':SIZE,'icon-padding':2,'symbol-sort-key':['get','r']}},
 {id:'strait-n',type:'symbol',source:'pts',layout:{'icon-image':['concat','n:',['get','i']],'icon-anchor':['case',['==',['get','l'],1],'right','left'],'icon-offset':['case',['==',['get','l'],1],['literal',[-17,0]],['literal',[17,0]]],'icon-padding':2,'symbol-sort-key':['get','r']}},
 {id:'strait',type:'symbol',source:'pts',layout:{'icon-image':'strait','icon-size':SIZE,'icon-padding':0,'icon-allow-overlap':true,'symbol-sort-key':['get','r']}},
 {id:'pick',type:'symbol',source:'pick',layout:{'icon-image':['concat',['get','t'],'-on'],'icon-size':['match',['get','s'],1,1.28,.9],'icon-allow-overlap':true,'icon-ignore-placement':true}},
 {id:'ms-c',type:'line',source:'ms',layout:CAP,paint:{'line-color':'#000','line-opacity':.55,'line-width':5}},{id:'ms-l',type:'line',source:'ms',layout:CAP,paint:{'line-color':'#fff','line-width':2.2}},
 {id:'ms-p',type:'circle',source:'ms',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':5,'circle-color':'#fff','circle-stroke-width':2,'circle-stroke-color':'#0a0d11'}});

var LATS=[-60,80];
function zmin(){return Math.max(Math.log2(box.clientHeight/((ME(LATS[1])-ME(LATS[0]))/360*512)),Math.log2(box.clientWidth/512))}
function home(){return phone()?{center:[58,18],zoom:Math.max(zmin(),Z(box.clientHeight/118))}:{center:[28,22],zoom:Math.max(zmin()+.07,Z(box.clientWidth/290))}}
/* a chosen route may need more than the world's height on a phone, where its card takes half the screen */
function room(){var f=phone()&&foc();map.transform.latRange=f?[-85,85]:LATS;map.setMinZoom(f?0:zmin())}
var start=home();
(function(){var h=location.hash.slice(1).split('/').map(decodeURIComponent);if(h.length===5&&+h[2]){start={center:[+h[0],Math.max(-60,Math.min(80,+h[1]))],zoom:+h[2]};if(MKS().indexOf(h[3])>=0)MK=h[3];Object.keys(ON).forEach(function(k){ON[k]=h[4].split('.').indexOf(k)>=0?1:0})}})();
try{map=new maplibregl.Map({container:'mm-map',style:STYLE,center:start.center,zoom:start.zoom,maxZoom:TL.z>12?17.6:TL.z+1.5,attributionControl:false,dragRotate:false,pitchWithRotate:false,touchPitch:false,fadeDuration:140,pixelRatio:Math.min(devicePixelRatio||1,2),maxTileCacheZoomLevels:8,clickTolerance:5})}
catch(e){box.classList.add('mm--no');return}
map.touchZoomRotate.disableRotation();map.keyboard.disableRotation();map.scrollZoom.setWheelZoomRate(1/320);room();
window.addEventListener('resize',function(){room()});
var cvs=map.getCanvas();cvs.setAttribute('aria-label',T('Satellite map of the places that move markets. Arrow keys move, plus and minus zoom.'));

/* the pictures: a disc with its sign for each kind, and each name as it is first needed, in Inter */
var RT=Math.min(3,Math.max(2,Math.ceil(devicePixelRatio||1)));
function pic(w,h,f){var c=document.createElement('canvas');c.width=Math.ceil(w*RT);c.height=Math.ceil(h*RT);var g=c.getContext('2d',{willReadFrequently:true});g.scale(RT,RT);f(g);return g.getImageData(0,0,c.width,c.height)}
function disc(t,on){var c=K[t].c;return pic(30,30,function(g){g.beginPath();g.arc(15,15,13,0,7);g.fillStyle=on?c:'rgba(8,11,15,.88)';g.fill();g.lineWidth=1.6;g.strokeStyle=on?'#fff':c;g.stroke();g.translate(15,15);if(t==='mine')g.rotate(42*rad);g.scale(.96,.96);g.translate(-8,-8);var p=new Path2D(K[t].g);if(t==='strait'){g.lineWidth=1.8;g.strokeStyle=on?'#0a0d11':c;g.stroke(p)}else{g.fillStyle=on?'#0a0d11':c;g.fill(p)}})}
var gm=document.createElement('canvas').getContext('2d');
function plate(o){var s=o.t==='strait',n=s?o.d.nm:o.n.length>30?o.n.slice(0,29)+'\u2026':o.n,e=s&&o.r<0&&!phone()&&o.d.ch!=null?' '+pc(o.d.ch):'',F='600 '+(phone()?11.5:12.5)+'px Inter,"Helvetica Neue",Arial,sans-serif';gm.font=F;var a=gm.measureText(n).width,w=a+gm.measureText(e).width;
 return pic(w+8,18,function(g){g.font=F;g.textBaseline='middle';g.lineJoin='round';g.lineWidth=3.2;g.strokeStyle='rgba(0,0,0,.8)';g.strokeText(n,4,9.5);if(e)g.strokeText(e,4+a,9.5);g.fillStyle='#fff';g.fillText(n,4,9.5);if(e){g.fillStyle=o.d.ch<0?'#ff7d82':'#3be592';g.fillText(e,4+a,9.5)}})}
map.on('styleimagemissing',function(e){if(map.hasImage(e.id))return;if(e.id.slice(0,2)==='n:'){var o=IT[+e.id.slice(2)];if(o)map.addImage(e.id,plate(o),{pixelRatio:RT})}});
Object.keys(K).forEach(function(k){if(K[k].g)K[k].pics=[disc(k),disc(k,1)]});
map.on('style.load',function(){Object.keys(K).forEach(function(k){if(K[k].pics){map.addImage(k,K[k].pics[0],{pixelRatio:RT});map.addImage(k+'-on',K[k].pics[1],{pixelRatio:RT})}});
 map.addImage('ship',pic(20,20,function(g){g.beginPath();g.moveTo(10,2);g.lineTo(14.500,17);g.lineTo(5.500,17);g.closePath();g.fillStyle='#fff';g.fill()}),{pixelRatio:RT,sdf:true});
 var go=function(){ready=true;map.getSource('pts').setData(FC(IT.filter(function(o){return o.t!=='ship'}).map(function(o){return pt(o,o.t==='strait'&&/Malacca|Gibraltar/.test(o.n)?{l:1}:null)})));draw();show()};
 if(document.fonts&&document.fonts.load)Promise.race([document.fonts.load('600 13px Inter'),new Promise(function(r){setTimeout(r,1500)})]).then(go,go);else go()});
map.once('idle',function(){lines()});setTimeout(function(){lines()},2500);

/* ---- what is on: only filters and switches, so nothing is drawn by the page ---- */
function foc(){return WAY||(sel&&(sel.t==='sea'||sel.t==='rail'||sel.t==='river'))}
function draw(){if(!ready)return;var f=[];PI.forEach(function(o){f.push(lf(o))});map.getSource('line').setData(FC(f))}
var last={};
function flt(id,f){var s=JSON.stringify(f);if(last[id]===s)return;last[id]=s;map.setFilter(id,f)}
function vis(id,on){if(!map.getLayer(id))return;var v=on?'visible':'none';if(last['v'+id]===v)return;last['v'+id]=v;map.setLayoutProperty(id,'visibility',v)}
function show(){if(!ready)return;var fo=!!foc(),all=MK==='All',mk1=all?null:['in','|'+MK+'|',['get','m']],on=Object.keys(K).filter(function(k){return ON[k]});
 var ty=fo?['port']:on.filter(function(k){return K[k].g&&k!=='strait'}),base=function(q){return['all',['in',['get','t'],['literal',q]]].concat(mk1&&!fo?[mk1]:[])};
 flt('icon',base(ty).concat([['<=',['get','r'],fo?.25:all?STEP(.16,.4):9]]));
 flt('dot',base(ty).concat([['<=',['get','r'],fo?0:all?STEP(.3,.6):9]]));
 flt('label',base(ty.concat(fo||ON.strait?['strait']:[])).concat([['>=',['get','r'],0],['<=',['get','r'],fo?.25:['step',['zoom'],.12,6,.4,7,9]]]));
 var st=fo||ON.strait,sf=['all',['==',['get','t'],'strait']].concat(mk1&&!fo?[mk1]:[]);
 flt('strait',sf.concat(all||fo?[['<=',['get','r'],STEP(.16,.4)]]:[]));flt('strait-n',sf.concat([['<',['get','r'],0]]));vis('strait',st);vis('strait-n',st);
 var lt=function(q){return['all',['in',['get','t'],['literal',q]]].concat(mk1?[mk1]:[])},wide=all?[['>=',['get','w'],['step',['zoom'],1,3,0]]]:[],pr=['pipe','river'].filter(function(k){return ON[k]});
 flt('ln',lt(pr).concat(wide));flt('ln-c',lt(pr));flt('rail',lt(['rail']));flt('rail-c',lt(['rail']));flt('sea',lt(['sea']));flt('sea-c',lt(['sea']));
 ['ln','ln-c'].forEach(function(k){vis(k,!fo&&pr.length)});['rail','rail-c'].forEach(function(k){vis(k,!fo&&ON.rail)});['sea','sea-c'].forEach(function(k){vis(k,!fo&&ON.sea)});
 vis('ship',!fo&&ON.ship&&all);vis('lane',ON.lane);vis('name',ON.name);if(ON.ship)fleet();
 var w=WAY||(sel&&sel.g?sel:null);map.getSource('way').setData(w?{type:'Feature',geometry:{type:'MultiLineString',coordinates:w.g},properties:{c:w===WAY?'#fff':pcol(w)}}:NONE);pick()}
function pick(){if(!ready)return;var a=[];if(hov&&hov!==sel&&!hov.g&&hov.t!=='ship')a.push(pt(hov,{s:0}));if(sel&&!sel.g&&sel.t!=='ship')a.push(pt(sel,{s:1}));map.getSource('pick').setData(FC(a))}

/* the scale and the place under the middle: at most ten times a second */
var sT=0;function scale(){if(sT)return;sT=setTimeout(function(){sT=0;var c=map.getCenter(),la=c.lat,x=((c.lng+540)%360+360)%360-180,mpp=40075017*Math.cos(la*rad)/(512*Math.pow(2,map.getZoom())),d=mpp*110,e=Math.pow(10,Math.floor(Math.log10(d))),s=[5,2,1].filter(function(q){return q*e<=d})[0]*e;$('#mm-sl').textContent=s>=1000?nf(s/1000)+' km':s+' m';$('#mm-sc').style.transform='scaleX('+(s/mpp/200)+')';if(!phone())$('#mm-ll').textContent=Math.abs(la).toFixed(3)+'\u00b0 '+(la<0?'S':'N')+'  '+Math.abs(x).toFixed(3)+'\u00b0 '+(x<0?'W':'E')},100)}
map.on('move',scale);scale();

/* ---- going somewhere ---- */
function ahead(c,z){if(still||z>18)return;var t=Math.min(TL.z,Math.max(0,Math.round(z+1))),n=1<<t,s=512*Math.pow(2,z)/n,cx=(c[0]+180)/360*n,cy=(180-ME(c[1]))/360*n,w=box.clientWidth/2/s,h=box.clientHeight/2/s,k=0;for(var x=Math.floor(cx-w);x<=cx+w;x++)for(var y=Math.max(0,Math.floor(cy-h));y<=Math.min(n-1,cy+h)&&k<48;y++){k++;var i=new Image();i.crossOrigin='anonymous';i.src=TL.sat.replace('{z}',t).replace('{x}',((x%n)+n)%n).replace('{y}',y)}}
function fly(c,z){z=Math.min(z,map.getMaxZoom());ahead(c,z);var wide=!phone()&&innerWidth>=900;map.flyTo({center:c,zoom:z,offset:[wide?-190:0,phone()?-box.clientHeight*.24:0],curve:1.35,speed:1.5,maxDuration:2600})}
function fitb(b,o){room();var p=phone(),H=box.clientHeight,c=map.cameraForBounds([[b[0],b[1]],[b[2],b[3]]],{padding:p?{left:24,right:24,top:130,bottom:H*.52+26}:o?{left:400,right:80,top:90,bottom:70}:{left:70,right:430,top:90,bottom:70},maxZoom:11});if(c)map.easeTo({center:c.center,zoom:c.zoom,duration:1100,easing:function(t){return 1-Math.pow(1-t,3)}})}
function fit(i){return Z(i.t==='strait'?14:i.t==='ship'?420:i.t==='air'||i.t==='port'?4200:i.t==='mine'||i.t==='steel'?4600:9500)}
function back(){if(phone()&&!foc()){var z=map.getZoom(),m=zmin();if(z<m)map.easeTo({center:[map.getCenter().lng,Math.max(-10,Math.min(40,map.getCenter().lat))],zoom:m+.01,duration:400});setTimeout(room,z<m?430:0)}}
/* ---- the card ---- */
var CV='<svg class="c" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4"/></svg>',MON='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function sv(t){var k=K[t];return'<svg class="i" viewBox="0 0 16 16" aria-hidden="true">'+(k.line?'<path d="M1 12L6 6l4 4 5-7" fill="none" stroke="'+k.c+'" stroke-width="2"/>':k.g?(t==='strait'?'<path d="'+k.g+'" fill="none" stroke="'+k.c+'" stroke-width="1.7"/>':'<path d="'+k.g+'" fill="'+k.c+'"'+(t==='mine'?' transform="rotate(42 8 8)"':'')+'/>'):t==='ship'?'<path d="M14 8L3 12V4z" fill="'+k.c+'"/>':t==='lane'?'<path d="M1 4c5 0 5 8 14 8M1 8c5 0 7 2 14 0" fill="none" stroke="'+k.c+'" stroke-width="1.5"/>':'<path d="M3 13L8 3l5 10M5 9.5h6" fill="none" stroke="#fff" stroke-width="1.5"/>')+'</svg>'}
function rows(a){return'<dl>'+a.filter(function(r){return r[1]!==''&&r[1]!=null&&r[1]!==0}).map(function(r){return'<div><dt>'+r[0]+'</dt><dd class="n">'+(r[2]?r[1]:esc(r[1]))+'</dd></div>'}).join('')+'</dl>'}
function big1(v,u){return'<p class="bg n"><span data-i18n-run>'+v+'</span><small data-i18n-run>'+u+'</small></p>'}
var PX={Oil:['Brent crude','$','a barrel'],Gas:['Natural gas','$','per MMBtu'],Copper:['Copper','$','a pound'],Gold:['Gold','$','an ounce'],Silver:['Silver','$','an ounce'],Grain:['Wheat','','cents a bushel']};
function price(m){var p=PX[m];if(!p||!P.px[p[0]])return'';var v=P.px[p[0]],b=v[N-1],a=v[N-1-30];if(!a||!b)return'';return[p[0],'<span data-i18n-run>'+p[1]+nf(b,b<100?2:0)+' '+p[2]+'</span><br>'+sg(b/a-1)+' <span data-i18n-run>in 30 days</span>',1]}
var DDM={Copper:'Copper',Gold:'Gold',Silver:'Silver'};
function body(i){var d=i.d,t=i.t;
 if(t==='refinery')return(d[4]?big1(nf(d[4]),'barrels a day'):'')+rows([['Operator',d[5]],['Status',d[6]],['Working since',d[7]],price('Oil')]);
 if(t==='lng')return(d[4]?big1(nf(d[4],1),d[8]||''):'')+rows([['Operator',d[5]],['Status',d[6]],['Kind',d[9]||''],price(d[7]==='LNG'?'Gas':'Oil')]);
 if(t==='pipe')return(d[3]?big1(nf(d[3]),d[8]||''):big1(nf(d[4]),'km'))+rows([['Carries',d[2]],['Owner',d[1]],['Working since',d[5]==='Operating'?d[9]:''],['Length mapped',nf(d[4])+' km'],['Status',d[5]],price(i.m.Gas?'Gas':'Oil')]);
 if(t==='mine'){var o=d[8][0],m=Object.keys(i.m).filter(function(k){return PX[k]})[0];return(o?big1(big(o[2]),'tonnes of '+o[0].toLowerCase().replace(' (unspecified)','')+(o[1]?', '+o[1]:' a year, capacity')):'')+rows(d[8].slice(1).map(function(o){return[o[0].replace(' (unspecified)','')+', '+o[1],big(o[2])+' t']}).concat([['Kind',d[5]],['Makes',d[7]||d[6]],['Owners'+(d[10]?', '+d[10]:''),d[9]],m?price(m):['','']]))}
 if(t==='steel')return big1(big(d[4]),'tonnes of steel a year')+rows([['Owner',d[5]],['Working since',d[6]],['Kind',d[7]]]);
 if(t==='port'){var a=['Container','Dry bulk','General cargo','Vehicles','Tanker'],s=d[5].reduce(function(x,y){return x+y},0)||1,col=['#8fb8ff','#e0b48a','#b9c1c5','#c9a4ff','#ffb547'];return big1(nf(d[4]),'ships a year')+'<div class="st">'+d[5].map(function(v,j){return'<i style="width:'+v/s*100+'%;background:'+col[j]+'"></i>'}).join('')+'</div>'+rows(a.map(function(n,j){return['<span style="color:'+col[j]+'">\u25cf</span> '+n,nf(d[5][j])]}).concat([['Share of the country\u2019s sea imports',d[6]?d[6]+'%':''],['Share of its sea exports',d[7]?d[7]+'%':''],['Main goods',d[8].join('; ')]]))}
 if(t==='air')return(d[4]?big1(big(d[4]),'tonnes of cargo in 2025'):'')+rows([['Code',d[5]],['City',d[6]],['World rank by cargo',d[4]?'#'+(L.air.indexOf(d)+1):'']]);
 if(t==='power')return big1(nf(d[4]),'megawatts')+rows([['Fuel',d[5]],['Owner',d[6]],['Working since',d[7]],price(d[5]==='Gas'?'Gas':d[5]==='Oil'?'Oil':'')||['','']]);
 if(t==='ship')return big1(d[3]!=null?d[3].toFixed(1):'0','knots')+rows([['Destination, as sent',d[6]],['Length',d[7]?d[7]+' m':''],['Course',d[2]!=null?Math.round(d[2])+'\u00b0':''],['Position from',fleet.at]]);
 if(t==='coal')return big1(nf(d[4],1),'million tonnes a year'+(d[8]?', '+d[8]:', capacity'))+rows([['Owner',d[5]],['Coal',d[6]],['Mine',d[7]]]);
 if(t==='field')return big1(nf(d[4]),'km\u00b2')+rows([['Holds',d[6]],['Operator',d[5]],['Where',d[7]],price(i.m.Gas?'Gas':'Oil')]);
 if(t==='plat')return rows([['Kind',d[6]],['Operator',d[5]],['Installed',d[7]],price('Oil')]);
 if(t==='store')return(d[4]?big1(nf(d[4]/1e6,1),'million barrels of storage'):'')+rows([['Operator',d[5]],['Kind',d[6]],['Tanks',d[7]],price('Oil')]);
 if(t==='fab')return rows([['Company',d[5]],['City',d[6]]]);
 if(t==='exch')return(d[4]?big1('$'+d[4],'trillion in listed companies'):'')+rows([['City',d[5]],['Trades',d[6]]]);
 if(t==='cbank')return rows([['Currency',d[5]],['City',d[6]]]);
 if(t==='rail'||t==='river')return big1(nf(d[3]),'km')+rows([['Carries',d[1]]]);
 if(t==='sea')return voyage(d);
 if(t==='strait')return strait(d);return''}
function voyage(d){var w=passed(d.g),z=d.km,kn=d.kn,alt=d.k.map(function(k){var a=d.alt[k];return'<tr><td>'+PS[k]+'</td><td class="n">'+(a!=null?'+'+nf(a)+' km':'No way round')+'</td><td class="n">'+(a!=null?'+'+days(a,kn).toFixed(1):'')+'</td></tr>'}).join('');
 return big1(nf(z),'km')+rows([['Cargo',d.cargo],['In nautical miles',nf(z/1.852)],['Days at sea',days(z,kn).toFixed(1)+' at '+kn+' knots'],d.m?price(d.m)||['','']:['','']])+(w.length?'<details open><summary><span data-i18n-run>Passes through</span>'+CV+'</summary><div>'+w.map(function(c){var i=IT.filter(function(x){return x.d===c})[0];return'<button class="rw" data-i="'+i.i+'">'+sv('strait')+'<b data-i18n-run>'+esc(c.name)+'</b><span class="n" data-i18n-run>'+(c.now==null?'':'<span data-i18n-run>'+f1(c.now)+' a day</span> '+sg(c.ch))+'</span></button>'}).join('')+'</div></details>':'')+(alt?'<details open><summary><span data-i18n-run>If it closes</span>'+CV+'</summary><div><table><thead><tr><th></th><th>Longer by</th><th>Days</th></tr></thead><tbody>'+alt+'</tbody></table></div></details>':'')}
function days(k,s){return k/(s*1.852*24)}
function passed(f){var o=[];P.cp.forEach(function(c){var m=1e9;for(var i=0;i<f.length;i+=2)if(Math.abs(f[i+1]-c.lat)<3){var d=km([f[i],f[i+1]],[c.lon,c.lat]);if(d<m)m=d;if(i&&Math.abs(f[i]-f[i-2])<8){d=km([(f[i]+f[i-2])/2,(f[i+1]+f[i-1])/2],[c.lon,c.lat]);if(d<m)m=d}}if(m<(c.nm==='Good Hope'?420:70))o.push(c)});return o}
var SRC={sea:'Usual way by sea, measured on the Eurostat maritime network. Ships a day: IMF PortWatch.',rail:'Natural Earth railways',river:'Natural Earth. The whole mapped river, not only where ships can sail.',coal:'Global Energy Monitor, August 2026',field:'OGIM, Environmental Defense Fund',plat:'OGIM, Environmental Defense Fund',store:'OGIM, Environmental Defense Fund',fab:'Placed by hand and checked on the satellite image',exch:'Value of listed companies: Wikipedia, September 2026',cbank:'Wikidata',refinery:'OGIM, Environmental Defense Fund. Capacity as recorded there.',lng:'Global Energy Monitor, October 2026',steel:'Global Energy Monitor, September 2026',pipe:'Global Energy Monitor, October 2026',mine:'Open database of mine production, Jasansky and others, 2022',port:'IMF PortWatch',air:'OurAirports; cargo from ACI',power:'World Resources Institute, 2021',ship:'aisstream',strait:'IMF PortWatch'};
function near(i){if(i.t==='ship'||i.g)return'';var a=[];IT.forEach(function(j){if(j!==i&&j.t!=='ship'&&Math.abs(j.la-i.la)<1.4){var d=km([i.x,i.la],[j.x,j.la]);if(d<=150)a.push([d,j])}});a.sort(function(x,y){return x[0]-y[0]});if(!a.length)return'';return'<details'+(i.t==='strait'?'':' open')+'><summary><span data-i18n-run>Within 150 km</span>'+CV+'</summary><div>'+a.slice(0,8).map(function(r){return row(r[1],nf(r[0])+' km')}).join('')+'</div></details>'}
function row(i,r){return'<button class="rw" data-i="'+(i.g?'p':'')+i.i+'">'+sv(i.t)+'<b translate="no">'+esc(i.t==='strait'||i.t==='sea'?T(i.n):i.n)+'<small>'+esc(sub(i))+'</small></b><span class="n" data-i18n-run>'+(r||'')+'</span></button>'}
function choose(i,stay){sel=i;var c=$('#mm-cd');box.classList.toggle('has',!!i);if(!i){show();back();c.classList.remove('on');return}dd(null);tip(null);c.innerHTML='<button class="x" aria-label="Close"><svg viewBox="0 0 14 14"><path d="M1 1l12 12M13 1L1 13"/></svg></button><div class="ty">'+sv(i.t)+'<span data-i18n-run>'+(i.t==='mine'?i.d[5]:i.t==='lng'?(i.d[9]||'Terminal'):i.t==='ship'?sub(i):K[i.t].o)+'</span></div><h2'+(i.t==='strait'||i.t==='sea'?'':' translate="no"')+'>'+esc(i.n)+'</h2>'+(i.t==='strait'||i.t==='ship'?'':'<p style="margin-top:4px" translate="no">'+esc(i.t==='sea'?way2(i.k):land(i.g?i.k:i.d[3]))+'</p>')+body(i)+(i.t==='port'?'<div class="ch" style="padding-top:12px"><button data-r="0">Route from here</button><button data-r="1">Route to here</button></div>':'')+near(i)+'<p class="s" style="margin-top:12px">'+(i.t==='refinery'&&i.d[8]?i.d[8]:i.t==='pipe'&&!i.d[8]?'OGIM, Environmental Defense Fund':i.t==='mine'&&i.d[6]==='Iron'?'Global Energy Monitor, September 2026':SRC[i.t])+'</p>';c.scrollTop=0;c.classList.add('on');if(i.t==='strait')wire(i.d);if(!stay){if(i.g)fitb(i.b);else fly([i.x,i.la],Math.max(fit(i),i.t==='strait'?0:Math.min(map.getZoom(),13.8)))}show()}
/* straits: the year, the prices, other times, reports */
function pxt(ns,from,l){return'<table><thead><tr><th></th><th>'+l+'</th><th>'+P.last+'</th><th>Change</th></tr></thead><tbody>'+ns.map(function(n){var v=P.px[n],a=v[from],b=v[N-1],u=function(x){return n==='Wheat'||n==='Corn'?Math.round(x)+'\u00a2':'$'+(x>1000?nf(x):x.toFixed(2))};return'<tr><td>'+n+'</td><td class="n">'+u(a)+'</td><td class="n">'+u(b)+'</td><td>'+sg(b/a-1)+'</td></tr>'}).join('')+'</tbody></table>'}
var ix=function(d){return Math.round((Date.parse(d)-D0)/864e5)},RED=['2026-190-shipping-still-at-war','2026-66-oil-gulf','2026-146-oil-at-95'],X1={
'Hormuz':{q:'Brent crude',m:'<p>Before the war, about 20.9 million barrels of oil a day: a fifth of what the world uses. Iran closed the strait after the strikes of 28 February 2026.</p><p class="s">Some ships switch off their signals: Kpler counted about 9 tankers a day in November.</p>',p:pxt(['Brent crude','WTI crude','Natural gas','Gold'],ix('2026-02-27'),'27 Feb'),o:'<table><thead><tr><th></th><th>Oil</th><th>Peak</th><th>US inflation</th></tr></thead><tbody><tr><td>1973, embargo</td><td>$4.31</td><td>$11.16</td><td>12.3%</td></tr><tr><td>1979, Iran</td><td>$14.85</td><td>$39.50</td><td>14.8%</td></tr><tr><td>1990, Kuwait</td><td>$18.64</td><td>$35.92</td><td>6.3%</td></tr><tr><td>2022, Ukraine</td><td>$83</td><td>$115</td><td>9.1%</td></tr></tbody></table><p>In 1991 supply came back and oil fell from $35.92 to about $20 in five months. After 1973 it never came back down.</p>',r:['2026-190-shipping-still-at-war','2026-146-oil-at-95','2026-83-oil-shocks-compared','2026-66-oil-gulf']},
'Bosporus':{q:'Wheat',m:'<p>Grain and oil leaving the Black Sea. In August, strikes on Russian and Ukrainian ports pushed Chicago wheat up about 16% in the month.</p>',p:pxt(['Wheat','Corn'],ix('2026-08-28'),'28 Aug'),r:['2026-188-food-and-farm']},
'Suez Canal':{q:'Brent crude',m:'<p>The short way between Asia and Europe. About 753,000 containers a week in early October, against 1.46 million in 2023.</p>',r:RED},'Bab el-Mandeb':{q:'Brent crude',m:'<p>Everything that reaches Suez from the south passes here first. When it is not safe, ships go round the Cape of Good Hope.</p>',r:RED}};
function sec(t,b,o){return b?'<details'+(o?' open':'')+'><summary><span data-i18n-run>'+t+'</span>'+CV+'</summary><div>'+b+'</div></details>':''}
function strait(c){var x=X1[c.nm]||{};if(c.now==null)return'<p>Data pending</p>'+sec('What it carries',x.m,1)+sec('Other times',x.o);return big1(f1(c.now),'ships a day')+'<p>'+(c.ago==null?'':'<span data-i18n-run>'+f1(c.ago)+' a year ago</span> '+sg(c.ch)+'. ')+'<span data-i18n-run>Tankers: '+f1(avg(c.tk,N-7,N-1))+' a day.</span></p>'+sec('The last year','<div class="yr n"><span class="d"></span><span class="w" data-i18n-run></span><span class="q" data-i18n-run></span></div><canvas id="mm-tc" role="slider" tabindex="0" aria-label="Date"></canvas>',1)+sec('What it carries',x.m)+sec('Prices since',x.p)+sec('Other times',x.o)+sec('Reports',x.r&&'<div class="re">'+x.r.filter(function(s){return REP[s]}).map(function(s){var r=REP[s];return'<a href="'+at('../research/pdf/'+s+'.pdf')+'" target="_blank" rel="noopener">'+r[0]+'<small>'+r[1]+'</small></a>'}).join('')+'</div>')}
function wire(c){var tc=$('#mm-tc');if(!tc)return;if(!c.s)c.s=c.t.map(function(_,i){return avg(c.t,i-6,i)||0});var R=Math.min(devicePixelRatio||1,2),day=N-1,q=(X1[c.nm]||{}).q,pr=P.px[q],td=0;function dt(i){return new Date(D0+Math.round(i)*864e5)}
 function dr(){var x=tc.getContext('2d'),w=tc.clientWidth,h=tc.clientHeight,b=h-20,mx=Math.max.apply(0,c.s),X=function(i){return 3+i/(N-1)*(w-6)};if(!w)return;tc.width=w*R;tc.height=h*R;x.setTransform(R,0,0,R,0,0);function ln(v,lo,hi,cl,lw){x.beginPath();v.forEach(function(p,i){var y=b-(p-lo)/(hi-lo)*(b-8);i?x.lineTo(X(i),y):x.moveTo(X(i),y)});x.strokeStyle=cl;x.lineWidth=lw;x.stroke()}if(pr)ln(pr,Math.min.apply(0,pr)*.9,Math.max.apply(0,pr),'#9cc0ff',1.3);ln(c.s,0,mx,'#f4f5f5',1.8);x.strokeStyle='rgba(255,255,255,.2)';x.lineWidth=1;x.beginPath();x.moveTo(0,b+.5);x.lineTo(w,b+.5);x.stroke();x.font='11px Inter,sans-serif';x.fillStyle='#949b9f';for(var i=0;i<N;i++){var d=dt(i);if(d.getUTCDate()===1&&d.getUTCMonth()%2===0&&X(i)<w-24)x.fillText(MON[d.getUTCMonth()],X(i),h-5)}x.strokeStyle='rgba(255,255,255,.6)';x.beginPath();x.moveTo(X(day),2);x.lineTo(X(day),b);x.stroke();x.fillStyle='#fff';x.beginPath();x.arc(X(day),b-c.s[day]/mx*(b-8),4,0,7);x.fill();var e=dt(day);$('.mm .yr .d').textContent=e.getUTCDate()+' '+MON[e.getUTCMonth()]+' '+e.getUTCFullYear();$('.mm .yr .w').textContent=f1(c.s[day])+' ships';$('.mm .yr .q').textContent=pr?q.replace(' crude','')+' '+(q==='Wheat'?Math.round(pr[day])+'\u00a2':'$'+pr[day].toFixed(2)):''}
 function mv(e){var b=tc.getBoundingClientRect();day=Math.max(0,Math.min(N-1,Math.round((e.clientX-b.left-3)/(b.width-6)*(N-1))));dr()}tc.onpointerdown=function(e){td=1;tc.setPointerCapture(e.pointerId);mv(e)};tc.onpointermove=function(e){if(td||e.pointerType==='mouse')mv(e)};tc.onpointerup=function(){td=0};tc.onkeydown=function(e){var s={ArrowRight:1,ArrowLeft:-1}[e.key];if(s){e.preventDefault();e.stopPropagation();day=Math.max(0,Math.min(N-1,day+s*(e.shiftKey?7:1)));dr()}};dr()}
/* ---- the bar and its dropdowns ---- */
function MKS(){return['All','Oil','Gas','Copper','Gold','Silver','Iron ore','Nickel','Zinc','Aluminium','Coal','Grain','Uranium']}
var open=null;
function bar(){document.querySelectorAll('.mm .bar>button').forEach(function(b){var k=b.dataset.d;if(k==='m')b.firstElementChild.textContent=MK==='All'?'Market':MK;if(k==='d')b.setAttribute('aria-pressed',ME_ON);else b.setAttribute('aria-expanded',open===k)})}
function val(i,m){if(m==='Coal')return i.t==='coal'?i.d[4]:0;if(i.t==='mine'){var w={Copper:/^copper/i,Gold:/^gold/i,Silver:/^silver/i,'Iron ore':/iron|ferrous/i,Nickel:/^nickel/i,Zinc:/^zinc/i,Aluminium:/alum|baux/i,Coal:/coal|lignite|anthr/i,Lithium:/lith/i,Uranium:/uran/i}[m],v=0;if(w)i.d[8].forEach(function(o){if(w.test(o[0])&&o[2]>v)v=o[2]});return v}return i.t==='refinery'||i.t==='lng'&&m==='Gas'&&/^Op/.test(i.d[6])?i.d[4]:0}
function mpan(){var h='<div class="ch">'+MKS().map(function(m){return'<button data-m="'+m+'" aria-pressed="'+(m===MK)+'">'+m+'</button>'}).join('')+'</div>';if(MK==='All')return h+'<p style="color:var(--ink2);margin:6px 0 2px">Choose a market to keep only what moves it.</p>';var p=price(MK),a=IT.filter(function(i){return i.m[MK]&&val(i,MK)}).map(function(i){return[val(i,MK),i]}).sort(function(x,y){return y[0]-x[0]}),r=a.filter(function(x){return x[1].t===(MK==='Oil'?'refinery':MK==='Gas'?'lng':MK==='Coal'?'coal':'mine')}).slice(0,10);return h+(p?'<p style="margin:8px 0 4px"><span data-i18n-run>'+p[0]+'</span> '+p[1].replace('<br>',' ')+'</p>':'')+(r.length?'<h2>Largest '+(r[0][1].t==='refinery'?'refineries, barrels a day':r[0][1].t==='lng'?'terminals, million tonnes a year':r[0][1].t==='coal'?'coal mines, million tonnes a year':'mines and smelters, tonnes a year')+'</h2>'+r.map(function(x){return row(x[1],x[0]>=1e6?nf(x[0]/1e6,1)+' M':nf(x[0],x[0]<100?1:0))}).join(''):'')+(function(){var q=PI.filter(function(i){return i.t==='sea'&&i.m[MK]});return q.length?'<h2>Trade routes</h2>'+q.map(function(i){return row(i,nf(i.d.km)+' km')}).join(''):''})()}
var GR=[['Places',['strait','port','air','refinery','lng','store','field','plat','mine','coal','steel','power','fab','exch','cbank']],['Routes',['sea','pipe','rail','river','lane','ship']],['Map',['name']]],SET={Energy:['strait','refinery','lng','store','field','plat','coal','power','pipe','sea','name'],Metals:['strait','mine','steel','port','sea','rail','name'],Trade:['strait','port','air','sea','rail','river','lane','name'],Finance:['strait','exch','cbank','fab','name'],Everything:Object.keys(K)};
function lpan(){return'<div class="ch">'+Object.keys(SET).map(function(k){return'<button data-s="'+k+'">'+k+'</button>'}).join('')+'</div>'+GR.map(function(q){return'<h2>'+q[0]+'</h2>'+q[1].map(function(k){return'<button class="rw" role="switch" aria-checked="'+!!ON[k]+'" data-l="'+k+'">'+sv(k)+'<b><span data-i18n-run>'+K[k].n+'</span>'+(CNT[k]?' <small class="n" style="display:inline;margin-left:4px">'+nf(CNT[k])+'</small>':'')+'</b><span class="sw"></span></button>'}).join('')}).join('')}
/* the planner: any port to any port, with any passage shut */
var WR={a:null,b:null,s:{},v:14},pk=null;
function rpan(){return'<div class="wf"><label>From<input id="mm-ra" autocomplete="off" placeholder="Port" value="'+esc(WR.a?WR.a.n:'')+'"></label><label>To<input id="mm-rb" autocomplete="off" placeholder="Port" value="'+esc(WR.b?WR.b.n:'')+'"></label></div><div id="mm-rs"></div><div id="mm-ro"></div><h2>Closed</h2><div class="ch">'+Object.keys(PS).map(function(k){return'<button data-x="'+k+'" aria-pressed="'+!!WR.s[k]+'">'+PS[k]+'</button>'}).join('')+'</div><h2>Speed</h2><div class="ch">'+[[12,'12 knots'],[14,'14 knots'],[18,'18 knots']].map(function(v){return'<button data-v="'+v[0]+'" aria-pressed="'+(WR.v===v[0])+'">'+v[1]+'</button>'}).join('')+'</div>'}
function way(go){var o=$('#mm-ro'),had=WAY;WAY=null;if(!WR.a||!WR.b){if(o)o.innerHTML='';if(had)show();return}
 net(function(){if(open!=='r')return;var p=[WR.a.x,WR.a.la],q=[WR.b.x,WR.b.la],z=sea(p,q,WR.s),f=sea(p,q),h;if(!z)h='<p style="margin:10px 0 4px">There is no way by sea with those passages closed.</p>';else{WAY=line('way','','',[],'',{},[z.f]);var x=z.km-f.km,w=passed(z.f);h=big1(days(z.km,WR.v).toFixed(1),'days at sea')+rows([['Distance',nf(z.km)+' km'],['In nautical miles',nf(z.km/1.852)],['Longer by',x>1?nf(x)+' km, '+days(x,WR.v).toFixed(1)+' days':''],['Passes through',w.map(function(c){return T(c.nm)}).join(', ')]])}
 o=$('#mm-ro');if(o)o.innerHTML=h;show();if(go&&WAY)fitb(WAY.b,1)})}
$('#mm-dd').addEventListener('input',function(e){var t=e.target;if(t.id!=='mm-ra'&&t.id!=='mm-rb')return;pk=t.id;var q=t.value.trim().toLowerCase(),l=q.length<2?[]:IT.filter(function(i){return i.t==='port'&&(i.n+' '+i.d[3]).toLowerCase().indexOf(q)>=0}).sort(function(a,b){return(a.n.toLowerCase().indexOf(q)===0?0:1)-(b.n.toLowerCase().indexOf(q)===0?0:1)||a.r-b.r}).slice(0,6);$('#mm-rs').innerHTML=l.map(function(i){return row(i).replace('data-i=','data-p=')}).join('')||(q.length>1?'<p style="margin:8px 0">No port by that name.</p>':'')});
$('#mm-dd').addEventListener('keydown',function(e){if((e.target.id==='mm-ra'||e.target.id==='mm-rb')&&e.key==='Enter'){var b=$('#mm-rs [data-p]');if(b)b.click()}});
function span(){return'<h2>Ships a day, against a year ago</h2>'+IT.filter(function(i){return i.t==='strait'&&i.r<0}).sort(function(a,b){return a.d.ch-b.d.ch}).map(function(i){return'<button class="rw" data-i="'+i.i+'">'+sv('strait')+'<b data-i18n-run>'+i.d.nm+'</b><span class="n">'+f1(i.d.now)+' &nbsp;'+sg(i.d.ch)+'</span></button>'}).join('')}
function dd(k,h){var was=open;open=k;var e=$('#mm-dd');bar();if(k!=='r'&&WAY){WAY=null;show();if(!sel)back()}if(!k){e.classList.remove('on');return}if(phone()&&sel)choose(null);if(k!==was||h||k!=='q')e.innerHTML=h||{m:mpan,l:lpan,s:span,r:rpan}[k]();e.scrollTop=0;e.classList.add('on');e.classList.toggle('rt',k==='r');if(k==='r'){net(function(){});way()}}
$('.mm .bar').addEventListener('click',function(e){var b=e.target.closest('[data-d]');if(!b)return;if(b.dataset.d==='d'){ME_ON=!ME_ON;if(!ME_ON)MP=[];dd(null);choose(null);meas();bar();return}dd(open===b.dataset.d?null:b.dataset.d)});
$('#mm-dd').onclick=$('#mm-cd').onclick=function(e){var b=e.target.closest('button');if(!b)return;var d=b.dataset;if(d.p){WR[pk==='mm-rb'?'b':'a']=IT[+d.p];$('#'+pk).value=IT[+d.p].n;$('#mm-rs').innerHTML='';if(pk==='mm-ra'&&!WR.b)$('#mm-rb').focus();way(1)}else if(d.x){WR.s[d.x]=WR.s[d.x]?0:1;b.setAttribute('aria-pressed',!!WR.s[d.x]);way(1)}else if(d.v){WR.v=+d.v;b.parentNode.querySelectorAll('button').forEach(function(q){q.setAttribute('aria-pressed',q===b)});way()}else if(d.r){WR[d.r==='1'?'b':'a']=sel;var both=WR.a&&WR.b;choose(null);dd('r');if(both)way(1);else $(d.r==='1'?'#mm-ra':'#mm-rb').focus()}else if(d.s){Object.keys(ON).forEach(function(k){ON[k]=SET[d.s].indexOf(k)>=0?1:0});var st=$('#mm-dd').scrollTop;dd('l');$('#mm-dd').scrollTop=st;show();hash()}else if(d.i){var i=d.i[0]==='p'?PI[+d.i.slice(1)]:IT[+d.i];$('#mm-q').value='';choose(i)}else if(d.l){ON[d.l]=ON[d.l]?0:1;b.setAttribute('aria-checked',!!ON[d.l]);show();hash()}else if(d.m){MK=d.m;var s=$('#mm-dd').scrollTop;dd('m');show();hash()}else if(b.className==='x')choose(null)};
var ALL=null;
function all(){if(!ALL)ALL=IT.concat(PI).map(function(i){var c=i.t==='strait'?'':i.t==='sea'?i.d.cargo+' '+i.k:i.d.filter(function(q){return typeof q==='string'}).join(' ');return[i,(i.n+' '+(i.t==='strait'||i.t==='sea'?T(i.n):'')+' '+c+' '+(c&&i.d[3]?land(String(i.d[3])):'')+' '+K[i.t].o+' '+T(K[i.t].o)).toLowerCase()]});return ALL}
function find(){var q=$('#mm-q').value.trim().toLowerCase();if(q.length<2){if(open==='q')dd(null);return}var w=q.split(/\s+/),a=all().filter(function(x){return w.every(function(t){return x[1].indexOf(t)>=0})}).map(function(x){var n=x[0].n.toLowerCase();return[x[0],(n.indexOf(q)===0?0:n.indexOf(q)>0?1:2)+(x[0].r||.5)*.9+(x[0].t==='ship'?1:0)]}).sort(function(a,b){return a[1]-b[1]});dd('q',a.length?a.slice(0,30).map(function(x){return row(x[0])}).join(''):'<p style="margin:10px 0 4px">Nothing here by that name.</p>')}
var qT;$('#mm-q').oninput=function(){clearTimeout(qT);qT=setTimeout(find,60)};$('#mm-q').onfocus=function(){setTimeout(all,0)};$('#mm-q').onkeydown=function(e){if(e.key==='Enter'){find();var b=$('#mm-dd [data-i]');if(b&&open==='q'){b.click();this.blur()}}if(e.key==='ArrowDown'){var f=$('#mm-dd [data-i]');if(f){e.preventDefault();f.focus()}}};
function gc(a,b){var v=function(p){return[Math.cos(p[1]*rad)*Math.cos(p[0]*rad),Math.cos(p[1]*rad)*Math.sin(p[0]*rad),Math.sin(p[1]*rad)]},A=v(a),B=v(b),w=km(a,b)/6371,o=[],lx=a[0];if(!w)return[a,a];for(var i=0;i<=64;i++){var s=Math.sin((1-i/64)*w)/Math.sin(w),t=Math.sin(i/64*w)/Math.sin(w),q=[0,1,2].map(function(j){return A[j]*s+B[j]*t}),x=Math.atan2(q[1],q[0])/rad;while(x-lx>180)x-=360;while(x-lx<-180)x+=360;lx=x;o.push([x,Math.atan2(q[2],Math.hypot(q[0],q[1]))/rad])}return o}
function meas(){cvs.style.cursor=ME_ON?'crosshair':'';var b=$('#mm-mb');b.classList.toggle('on',ME_ON);var d=0,f=MP.map(function(p){return{type:'Feature',geometry:{type:'Point',coordinates:p},properties:{}}});for(var i=1;i<MP.length;i++){d+=km(MP[i-1],MP[i]);f.push({type:'Feature',geometry:{type:'LineString',coordinates:gc(MP[i-1],MP[i])},properties:{}})}map.getSource('ms').setData(FC(f));$('#mm-mt').innerHTML=MP.length<2?(MP.length?'Click the next point':'Click two points or more'):'<b class="n">'+nf(d,d<10?2:0)+' km</b> &nbsp;<span class="n">'+nf(d/1.852,d<10?2:0)+' nautical miles</span>'}
$('#mm-mc').onclick=function(){MP=[];meas()};

/* ---- hands ---- */
function hit(p,r){if(!ready)return null;var q=[[p.x-r,p.y-r],[p.x+r,p.y+r]],has=function(a){return a.filter(function(l){return map.getLayer(l)&&last['v'+l]!=='none'})},f=map.queryRenderedFeatures(q,{layers:has(['strait','icon','ship','dot','strait-n','label'])}),m=1e9,h=null;
 f.forEach(function(x){var o=IT[x.properties.i];if(!o)return;var c=x.geometry.coordinates,s=map.project(c),W=512*Math.pow(2,map.getZoom()),dx=((s.x-p.x)%W+W*1.5)%W-W/2,d=Math.hypot(dx,s.y-p.y),l=x.layer.id;if(l==='dot')d+=4;else if(l==='label'||l==='strait-n')d=9;if(d<m){m=d;h=o}});
 if(h)return h;f=map.queryRenderedFeatures([[p.x-r-1,p.y-r-1],[p.x+r+1,p.y+r+1]],{layers:has(['sea','rail','ln'])});return f.length?PI[f[0].properties.i]:null}
function tip(h,p){var t=$('#mm-tip');if(!h||h===sel){t.style.opacity=0;return}t.innerHTML=esc(h.t==='strait'||h.t==='sea'?T(h.n):h.n)+'<small>'+esc(sub(h))+'</small>';t.style.opacity=1;var w=t.offsetWidth;t.style.transform='translate('+Math.min(innerWidth-w-8,p.x+16)+'px,'+Math.min(box.clientHeight-60,p.y+16)+'px)'}
var hq=null,mouse=matchMedia('(hover:hover) and (pointer:fine)').matches;
if(mouse){map.on('mousemove',function(e){var had=hq;hq=e;if(!had)requestAnimationFrame(function(){var e=hq;hq=null;if(!e||ME_ON||map.isMoving())return;var h=hit(e.point,3);if(h!==hov){hov=h;pick();cvs.style.cursor=h?'pointer':''}tip(h,e.originalEvent.clientX!=null?{x:e.originalEvent.clientX,y:e.originalEvent.clientY}:e.point)})});
 var off=function(){hq=null;tip(null);if(hov){hov=null;pick();cvs.style.cursor=ME_ON?'crosshair':''}};map.on('mouseout',off);map.on('movestart',off)}
map.on('click',function(e){if(ME_ON){MP.push([e.lngLat.lng,e.lngLat.lat]);meas();return}var h=hit(e.point,mouse?4:11);if(h)choose(h,h.t==='ship'||!h.g&&map.getZoom()>=fit(h)-1);else if(open)dd(null);else if(sel)choose(null)});
map.on('dblclick',function(e){if(ME_ON||hit(e.point,4))e.preventDefault()});
$('.mm .zm').onclick=function(e){var b=e.target.closest('[data-z]');if(!b)return;var z=+b.dataset.z;if(!z){choose(null);var h=home();map.flyTo({center:h.center,zoom:h.zoom,speed:1.8,maxDuration:1800})}else map.easeTo({zoom:map.getZoom()+z,duration:260})};
addEventListener('keydown',function(e){if(e.key==='Escape'){if(open)dd(null);else if(ME_ON){ME_ON=false;MP=[];meas();bar()}else if(sel)choose(null);return}if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();$('#mm-q').focus()}});
/* the address keeps the view, so a view can be shared */
var ht;function hash(){clearTimeout(ht);ht=setTimeout(function(){try{var c=map.getCenter();history.replaceState(history.state,'','#'+[(((c.lng+540)%360+360)%360-180).toFixed(4),c.lat.toFixed(4),map.getZoom().toFixed(2),MK,Object.keys(ON).filter(function(k){return ON[k]}).join('.')].map(encodeURIComponent).join('/'))}catch(e){}},500)}
map.on('moveend',hash);bar();
window.AndraMap={map:map,hit:hit};
})();
