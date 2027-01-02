/* Andra Markets: Market Map (market-map/; owner-approved mock, 25 Dec 2026: docs/proposals/market-map-2.html).
   The places, lines and sea routes that move markets, over satellite imagery. MapLibre draws everything on the
   graphics card (the mock redrew every point by hand on each frame, and dragged): points, icons, names and lines
   are layers of one WebGL map, and the page itself writes nothing while the map moves but the scale.
   data.js, beside the page, comes with it (window.MMDATA, tools/page_market_map.py). The lines (lines.js), the
   sea network of the route planner (net.js), the ships (ships.js), the countries with their borders and trade
   (world.js), the heat seen from space (heat.js) and the cameras (cams.js, and Windy's in camw.js) come later, each when it is first needed. The photographs of
   the time machine come from Esri's archive, only when it is opened. */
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
var CN=null;function land(s){if(s==='Taiwan Province of China')s='Taiwan';var l=document.documentElement.lang||'en';if(!s||l.slice(0,2)==='en'||!window.Intl||!Intl.DisplayNames)return s;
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
/* -- cameras (owner-approved sketch, 1 Jan 2027: docs/proposals/market-map-cams-src/): public cameras and live streams, each played or
   fetched from its own source by the reader's browser; only where they are comes with the page (tools/cams_data.py) -- */
var CAMC='#e58cff',CG='M2 4.5h8.5v7H2zM11.5 7l3-2v6l-3-2z',CK={war:'Conflict',gov:'Government',city:'Cities',sea:'Ports and straits',air:'Airports and launch pads',rail:'Freight rail',fire:'Volcanoes'};
var CS={yt:{n:'Live streams',o:'Live stream'},
 windy:{n:'Windy webcams',o:'Webcam',by:'Windy.com',u:function(r){return'https://www.windy.com/webcams/'+r}},
 tfl:{n:'London',o:'Traffic camera',by:'Transport for London, Open Government Licence',im:function(r){return'https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/'+r+'.jpg'}},
 nyc:{n:'New York',o:'Traffic camera',by:'New York City Department of Transportation',im:function(r){return'https://webcams.nyctmc.org/api/cameras/'+r+'/image'}},
 ca:{n:'California',o:'Traffic camera',by:'Caltrans',im:function(r){var p=r.split('/');return'https://cwwp2.dot.ca.gov/data/d'+p[0]+'/cctv/image/'+p[1]+'/'+p[1]+'.jpg'}},
 wa:{n:'Washington State',o:'Traffic camera',by:'Washington State Department of Transportation',im:function(r){return'https://images.wsdot.wa.gov/'+r}},
 hk:{n:'Hong Kong',o:'Traffic camera',by:'Transport Department, Hong Kong',im:function(r){return'https://tdcctv.data.one.gov.hk/'+r+'.JPG'}},
 sg:{n:'Singapore',o:'Traffic camera',by:'Land Transport Authority, Singapore'},
 fi:{n:'Finland',o:'Road camera',by:'Fintraffic, CC BY 4.0',im:function(r){return'https://weathercam.digitraffic.fi/'+r+'.jpg'}},
 nz:{n:'New Zealand',o:'Traffic camera',by:'NZ Transport Agency',im:function(r){return'https://trafficnz.info/camera/'+r+'.jpg'}}};
var CAM={a:[],on:{},k:'war',ok:0,sel:-1,n:P.cam||{}};Object.keys(CS).forEach(function(k){if(CAM.n[k]&&k!=='windy')CAM.on[k]=1});/* Windy's, six times the rest together, wait to be asked for */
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

var EG={quake:'M1 8h3l1.500-4 2.500 9 2.500-11 1.500 6H15',storm:'M8 5.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM8 5.500C8 3 10 1.500 13 2M8 10.500C8 13 6 14.500 3 14',volc:'M1.500 14L6 6h4l4.500 8zM8 1.500v2M5.300 2.200l.8 1.600M10.700 2.200l-.8 1.600',shut:'M4 4l8 8M12 4l-8 8'};
['ctry','shk','ev','heat','rp','off'].forEach(function(k){STYLE.sources[k]={type:'geojson',data:NONE}});
(function(){var A=STYLE.layers,at=function(id){return A.findIndex(function(l){return l.id===id})},no={visibility:'none'};
A.splice(at('lane'),0,{id:'off',type:'fill',source:'off',paint:{'fill-color':['case',['==',['get','s'],-1],'#05070a','#ffb340'],'fill-opacity':['case',['==',['get','s'],-1],.86,['interpolate',['linear'],['get','s'],0,0,5,.14,25,.4,60,.66,100,.82]]}},{id:'off-l',type:'line',source:'off',filter:['==',['get','s'],-1],layout:CAP,paint:{'line-color':'#fff','line-width':1.5}});
A.splice(at('ln-c'),0,{id:'ctry',type:'fill',source:'ctry',paint:{'fill-color':'#fff','fill-opacity':.1}},{id:'ctry-c',type:'line',source:'ctry',layout:CAP,paint:{'line-color':'#000','line-opacity':.5,'line-width':4}},{id:'ctry-l',type:'line',source:'ctry',layout:CAP,paint:{'line-color':'#fff','line-width':1.3}});
A.splice(at('way-c'),0,{id:'shk-o',type:'line',source:'shk',filter:['==',['get','o'],1],layout:{'line-join':'round'},paint:{'line-color':COL,'line-width':lw(.9),'line-opacity':.95,'line-dasharray':[1.200,1.800]}},{id:'shk-c',type:'line',source:'shk',filter:['==',['get','o'],0],layout:CAP,paint:{'line-color':'#000','line-opacity':.6,'line-width':lw(4)}},{id:'shk-w',type:'line',source:'shk',filter:['==',['get','o'],0],layout:CAP,paint:{'line-color':COL,'line-width':lw(1.600)}});
A.splice(at('ship'),0,{id:'heat',type:'circle',source:'heat',layout:no,paint:{'circle-color':'#ff8a3c','circle-opacity':.75,'circle-radius':['interpolate',['linear'],['zoom'],2,['interpolate',['linear'],['get','w'],10,1,300,3.500],8,['interpolate',['linear'],['get','w'],10,4,300,12]]}});
A.splice(at('ms-c'),0,{id:'ev-l',type:'line',source:'ev',filter:['==',['geometry-type'],'LineString'],layout:CAP,paint:{'line-color':'#ff9bd0','line-width':1.800}},{id:'ev',type:'symbol',source:'ev',filter:['==',['geometry-type'],'Point'],layout:{'icon-image':['concat','e:',['get','k']],'icon-allow-overlap':true,'icon-ignore-placement':true}},
{id:'rp-a',type:'circle',source:'rp',layout:no,paint:{'circle-radius':['get','a'],'circle-color':'rgba(5,8,12,.45)','circle-stroke-color':'rgba(255,255,255,.75)','circle-stroke-width':1.400}},{id:'rp-b',type:'circle',source:'rp',layout:no,paint:{'circle-radius':['get','b'],'circle-color':'#fff','circle-opacity':.92}},
{id:'rp-n',type:'symbol',source:'rp',filter:['<',['get','r'],0],layout:{visibility:'none','icon-image':['concat','m:',['get','i']],'icon-anchor':'top','icon-offset':[0,14],'icon-allow-overlap':true}})})();
var LATS=[-60,80];
function zmin(){return Math.max(Math.log2(box.clientHeight/((ME(LATS[1])-ME(LATS[0]))/360*512)),Math.log2(box.clientWidth/512))}
function home(){return phone()?{center:[58,18],zoom:Math.max(zmin(),Z(box.clientHeight/118))}:{center:[28,22],zoom:Math.max(zmin()+.07,Z(box.clientWidth/290))}}
/* a chosen route may need more than the world's height on a phone, where its card takes half the screen */
function room(){var f=phone()&&(foc()||X&&(X.co||X.ct||X.st||X.off||open==='p'));map.transform.latRange=f?[-85,85]:LATS;map.setMinZoom(f?0:zmin())}
var start=home();
(function(){var h=location.hash.slice(1).split('/').map(decodeURIComponent);if(h.length===5&&+h[2]){start={center:[+h[0],Math.max(-60,Math.min(80,+h[1]))],zoom:+h[2]};if(MKS().indexOf(h[3])>=0)MK=h[3];if(h[4]!=='*')Object.keys(ON).forEach(function(k){ON[k]=h[4].split('.').indexOf(k)>=0?1:0})}})();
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
function plate(o,bare){var s=o.t==='strait',n=s?o.d.nm:o.n.length>30?o.n.slice(0,29)+'\u2026':o.n,e=!bare&&s&&o.r<0&&!phone()&&o.d.ch!=null?' '+pc(o.d.ch):'',F='600 '+(phone()?11.5:12.5)+'px Inter,"Helvetica Neue",Arial,sans-serif';gm.font=F;var a=gm.measureText(n).width,w=a+gm.measureText(e).width;
 return pic(w+8,18,function(g){g.font=F;g.textBaseline='middle';g.lineJoin='round';g.lineWidth=3.2;g.strokeStyle='rgba(0,0,0,.8)';g.strokeText(n,4,9.5);if(e)g.strokeText(e,4+a,9.5);g.fillStyle='#fff';g.fillText(n,4,9.5);if(e){g.fillStyle=o.d.ch<0?'#ff7d82':'#3be592';g.fillText(e,4+a,9.5)}})}
map.on('styleimagemissing',function(e){if(map.hasImage(e.id))return;if(e.id.slice(0,2)==='m:'){map.addImage(e.id,plate(IT[+e.id.slice(2)],1),{pixelRatio:RT});return}if(e.id.slice(0,2)==='n:'){var o=IT[+e.id.slice(2)];if(o)map.addImage(e.id,plate(o),{pixelRatio:RT})}});
Object.keys(K).forEach(function(k){if(K[k].g)K[k].pics=[disc(k),disc(k,1)]});
map.on('style.load',function(){Object.keys(K).forEach(function(k){if(K[k].pics){map.addImage(k,K[k].pics[0],{pixelRatio:RT});map.addImage(k+'-on',K[k].pics[1],{pixelRatio:RT})}});
 Object.keys(EG).forEach(function(k){var w=k==='shut';map.addImage('e:'+k,pic(32,32,function(g){g.beginPath();g.arc(16,16,14,0,7);g.fillStyle=w?'#fff':'#ff9bd0';g.fill();g.lineWidth=2;g.strokeStyle='#0a0d11';g.stroke();g.translate(8,8);g.lineWidth=w?2.600:1.900;g.lineCap=g.lineJoin='round';g.stroke(new Path2D(EG[k]))}),{pixelRatio:RT})});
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
function show0(){if(!ready)return;var fo=!!foc(),all=MK==='All',mk1=all?null:['in','|'+MK+'|',['get','m']],on=Object.keys(K).filter(function(k){return ON[k]});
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
function pick(){if(!ready)return;var a=[];if(X.pt)a.push(pt(X.pt,{s:1}));if(hov&&hov!==sel&&!hov.g&&hov.t!=='ship')a.push(pt(hov,{s:0}));if(sel&&!sel.g&&sel.t!=='ship'&&sel.t!=='x')a.push(pt(sel,{s:1}));map.getSource('pick').setData(FC(a))}

/* the scale and the place under the middle: at most ten times a second */
var sT=0;function scale(){if(sT)return;sT=setTimeout(function(){sT=0;var c=map.getCenter(),la=c.lat,x=((c.lng+540)%360+360)%360-180,mpp=40075017*Math.cos(la*rad)/(512*Math.pow(2,map.getZoom())),d=mpp*110,e=Math.pow(10,Math.floor(Math.log10(d))),s=[5,2,1].filter(function(q){return q*e<=d})[0]*e;$('#mm-sl').textContent=s>=1000?nf(s/1000)+' km':s+' m';$('#mm-sc').style.transform='scaleX('+(s/mpp/200)+')';if(!phone())$('#mm-ll').textContent=Math.abs(la).toFixed(3)+'\u00b0 '+(la<0?'S':'N')+'  '+Math.abs(x).toFixed(3)+'\u00b0 '+(x<0?'W':'E')},100)}
map.on('move',scale);scale();

/* ---- going somewhere ---- */
function ahead(c,z){if(still||z>18)return;var t=Math.min(TL.z,Math.max(0,Math.round(z+1))),n=1<<t,s=512*Math.pow(2,z)/n,cx=(c[0]+180)/360*n,cy=(180-ME(c[1]))/360*n,w=box.clientWidth/2/s,h=box.clientHeight/2/s,k=0;for(var x=Math.floor(cx-w);x<=cx+w;x++)for(var y=Math.max(0,Math.floor(cy-h));y<=Math.min(n-1,cy+h)&&k<48;y++){k++;var i=new Image();i.crossOrigin='anonymous';i.src=TL.sat.replace('{z}',t).replace('{x}',((x%n)+n)%n).replace('{y}',y)}}
function fly(c,z){z=Math.min(z,map.getMaxZoom());ahead(c,z);var wide=!phone()&&innerWidth>=900;map.flyTo({center:c,zoom:z,offset:[wide?-190:0,phone()?-box.clientHeight*.24:0],curve:1.35,speed:1.5,maxDuration:2600})}
function fitb(b,o){room();var p=phone(),H=box.clientHeight,c=map.cameraForBounds([[b[0],b[1]],[b[2],b[3]]],{padding:p?{left:24,right:24,top:130,bottom:H*.52+26}:o?{left:400,right:80,top:90,bottom:70}:{left:70,right:430,top:90,bottom:70},maxZoom:11});if(c)map.easeTo({center:c.center,zoom:c.zoom,duration:1100,easing:function(t){return 1-Math.pow(1-t,3)}})}
function fit(i){return Z(i.t==='strait'?14:i.t==='ship'?420:i.t==='air'||i.t==='port'?4200:i.t==='mine'||i.t==='steel'?4600:9500)}
function back(){if(phone()&&!foc()&&!(X.co||X.ct||X.st||X.off)){var z=map.getZoom(),m=zmin();if(z<m)map.easeTo({center:[map.getCenter().lng,Math.max(-10,Math.min(40,map.getCenter().lat))],zoom:m+.01,duration:400});setTimeout(room,z<m?430:0)}}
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
 if(t==='port'){var a=['Container','Dry bulk','General cargo','Vehicles','Tanker'],s=d[5].reduce(function(x,y){return x+y},0)||1,col=['#8fb8ff','#e0b48a','#b9c1c5','#c9a4ff','#ffb547'];return big1(nf(d[4]),'ships a year')+'<div class="st">'+d[5].map(function(v,j){return'<i style="width:'+v/s*100+'%;background:'+col[j]+'"></i>'}).join('')+'</div>'+rows(a.map(function(n,j){return['<span style="color:'+col[j]+'">\u25cf</span> '+n,nf(d[5][j])]}).concat([['Share of the country\u2019s sea imports',d[6]?d[6]+'%':''],['Share of its sea exports',d[7]?d[7]+'%':''],['Main goods',d[8].map(function(g){return'<span data-i18n-run>'+esc(g)+'</span>'}).join('; '),1]]))}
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
function choose0(i,stay){sel=i;var c=$('#mm-cd');box.classList.toggle('has',!!i);if(!i){show();back();c.classList.remove('on');return}dd(null);tip(null);c.innerHTML='<button class="x" aria-label="Close"><svg viewBox="0 0 14 14"><path d="M1 1l12 12M13 1L1 13"/></svg></button><div class="ty">'+sv(i.t)+'<span data-i18n-run>'+(i.t==='mine'?i.d[5]:i.t==='lng'?(i.d[9]||'Terminal'):i.t==='ship'?sub(i):K[i.t].o)+'</span></div><h2'+(i.t==='strait'||i.t==='sea'?'':' translate="no"')+'>'+esc(i.n)+'</h2>'+(i.t==='strait'||i.t==='ship'?'':'<p style="margin-top:4px" translate="no">'+esc(i.t==='sea'?way2(i.k):land(i.g?i.k:i.d[3]))+'</p>')+body(i)+(i.t==='port'?'<div class="ch" style="padding-top:12px"><button data-r="0">Route from here</button><button data-r="1">Route to here</button></div>':'')+near(i)+'<p class="s" style="margin-top:12px">'+(i.t==='refinery'&&i.d[8]?i.d[8]:i.t==='pipe'&&!i.d[8]?'OGIM, Environmental Defense Fund':i.t==='mine'&&i.d[6]==='Iron'?'Global Energy Monitor, September 2026':SRC[i.t])+'</p>';c.scrollTop=0;c.classList.add('on');if(i.t==='strait')wire(i.d);if(!stay){if(i.g)fitb(i.b);else fly([i.x,i.la],Math.max(fit(i),i.t==='strait'?0:Math.min(map.getZoom(),13.8)))}show()}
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
function bar(){document.querySelectorAll('.mm .bar>button,#mm-ms').forEach(function(b){var k=b.dataset.d;if(k==='m')b.firstElementChild.textContent=MK==='All'?'Market':MK;if(k==='d')b.setAttribute('aria-pressed',ME_ON);else b.setAttribute('aria-expanded',open===k||k==='s'&&open==='r')})}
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
function dd(k,h){var was=open;open=k;var e=$('#mm-dd');bar();if(k!=='r'&&WAY){WAY=null;show();if(!sel)back()}if(!k){e.classList.remove('on');if(was==='n'||was==='p')show();return}if(X.tm)tmoff();if(X.st)story(null);if(X.rp)replay(false);if(phone()&&sel)choose(null);if(k!==was||h||k!=='q')e.innerHTML=h||{m:mpan,l:lpan,s:function(){return xpan()+span()},r:function(){return seatab('r')+rpan()},n:npan,e:epan,p:ppan,c:cpan}[k]();e.scrollTop=0;e.classList.add('on');e.classList.toggle('rt',k==='r'||k==='p'||k==='s'&&!!shutn().length);if(k==='n'||was==='n'||k==='p'||was==='p')show();if(k==='r'){net(function(){});way()}}
function tool(k){if(k==='d'){ME_ON=!ME_ON;if(!ME_ON)MP=[];dd(null);choose(null);meas();bar();return}dd(open===k?null:k)}
$('.mm .bar').addEventListener('click',function(e){var b=e.target.closest('[data-d]');if(b)tool(b.dataset.d)});
$('#mm-dd').onclick=$('#mm-cd').onclick=function(e){var b=e.target.closest('button');if(!b)return;var d=b.dataset;if(extra(d,b))return;if(d.p){WR[pk==='mm-rb'?'b':'a']=IT[+d.p];$('#'+pk).value=IT[+d.p].n;$('#mm-rs').innerHTML='';if(pk==='mm-ra'&&!WR.b)$('#mm-rb').focus();way(1)}else if(d.x){WR.s[d.x]=WR.s[d.x]?0:1;b.setAttribute('aria-pressed',!!WR.s[d.x]);way(1)}else if(d.v){WR.v=+d.v;b.parentNode.querySelectorAll('button').forEach(function(q){q.setAttribute('aria-pressed',q===b)});way()}else if(d.r){WR[d.r==='1'?'b':'a']=sel;var both=WR.a&&WR.b;choose(null);dd('r');if(both)way(1);else $(d.r==='1'?'#mm-ra':'#mm-rb').focus()}else if(d.s){Object.keys(ON).forEach(function(k){ON[k]=SET[d.s].indexOf(k)>=0?1:0});var st=$('#mm-dd').scrollTop;dd('l');$('#mm-dd').scrollTop=st;show();hash()}else if(d.i){var i=d.i[0]==='p'?PI[+d.i.slice(1)]:IT[+d.i];$('#mm-q').value='';choose(i)}else if(d.l){ON[d.l]=ON[d.l]?0:1;b.setAttribute('aria-checked',!!ON[d.l]);show();hash()}else if(d.m){MK=d.m;var s=$('#mm-dd').scrollTop;dd('m');show();hash()}else if(b.className==='x')choose(null)};
var ALL=null;
function all(){if(!ALL)ALL=IT.concat(PI).map(function(i){var c=i.t==='strait'?'':i.t==='sea'?i.d.cargo+' '+i.k:i.d.filter(function(q){return typeof q==='string'}).join(' ');return[i,(i.n+' '+(i.t==='strait'||i.t==='sea'?T(i.n):'')+' '+c+' '+(c&&i.d[3]?land(String(i.d[3])):'')+' '+K[i.t].o+' '+T(K[i.t].o)).toLowerCase()]});return ALL}
function find(){var q=$('#mm-q').value.trim().toLowerCase();if(q.length<2){if(open==='q')dd(null);return}var w=q.split(/\s+/),a=all().filter(function(x){return w.every(function(t){return x[1].indexOf(t)>=0})}).map(function(x){var n=x[0].n.toLowerCase();return[x[0],(n.indexOf(q)===0?0:n.indexOf(q)>0?1:2)+(x[0].r||.5)*.9+(x[0].t==='ship'?1:0)]}).sort(function(a,b){return a[1]-b[1]});var xq=xfind(q);dd('q',a.length||xq?xq+a.slice(0,30).map(function(x){return row(x[0])}).join(''):'<p style="margin:10px 0 4px">Nothing here by that name.</p>')}
var qT;$('#mm-q').oninput=function(){clearTimeout(qT);qT=setTimeout(find,60)};$('#mm-q').onfocus=function(){setTimeout(all,0)};$('#mm-q').onkeydown=function(e){if(e.key==='Enter'){find();var b=$('#mm-dd .rw');if(b&&open==='q'){b.click();this.blur()}}if(e.key==='ArrowDown'){var f=$('#mm-dd [data-i]');if(f){e.preventDefault();f.focus()}}};
function gc(a,b){var v=function(p){return[Math.cos(p[1]*rad)*Math.cos(p[0]*rad),Math.cos(p[1]*rad)*Math.sin(p[0]*rad),Math.sin(p[1]*rad)]},A=v(a),B=v(b),w=km(a,b)/6371,o=[],lx=a[0];if(!w)return[a,a];for(var i=0;i<=64;i++){var s=Math.sin((1-i/64)*w)/Math.sin(w),t=Math.sin(i/64*w)/Math.sin(w),q=[0,1,2].map(function(j){return A[j]*s+B[j]*t}),x=Math.atan2(q[1],q[0])/rad;while(x-lx>180)x-=360;while(x-lx<-180)x+=360;lx=x;o.push([x,Math.atan2(q[2],Math.hypot(q[0],q[1]))/rad])}return o}
function meas(){cvs.style.cursor=ME_ON?'crosshair':'';var b=$('#mm-mb');b.classList.toggle('on',ME_ON);var d=0,f=MP.map(function(p){return{type:'Feature',geometry:{type:'Point',coordinates:p},properties:{}}});for(var i=1;i<MP.length;i++){d+=km(MP[i-1],MP[i]);f.push({type:'Feature',geometry:{type:'LineString',coordinates:gc(MP[i-1],MP[i])},properties:{}})}map.getSource('ms').setData(FC(f));$('#mm-mt').innerHTML=MP.length<2?(MP.length?'Click the next point':'Click two points or more'):'<b class="n">'+nf(d,d<10?2:0)+' km</b> &nbsp;<span class="n">'+nf(d/1.852,d<10?2:0)+' nautical miles</span>'}
$('#mm-mc').onclick=function(){MP=[];meas()};

/* ---- hands ---- */
function hit(p,r){if(!ready)return null;var q=[[p.x-r,p.y-r],[p.x+r,p.y+r]],has=function(a){return a.filter(function(l){return map.getLayer(l)&&last['v'+l]!=='none'})},f=map.queryRenderedFeatures(q,{layers:has(['strait','icon','ship','dot','strait-n','label'])}),m=1e9,h=null;
 f.forEach(function(x){var o=IT[x.properties.i];if(!o)return;var c=x.geometry.coordinates,s=map.project(c),W=512*Math.pow(2,map.getZoom()),dx=((s.x-p.x)%W+W*1.5)%W-W/2,d=Math.hypot(dx,s.y-p.y),l=x.layer.id;if(l==='dot')d+=4;else if(l==='label'||l==='strait-n')d=9;if(d<m){m=d;h=o}});
 if(h)return h;f=map.queryRenderedFeatures([[p.x-r-1,p.y-r-1],[p.x+r+1,p.y+r+1]],{layers:has(['sea','rail','ln'])});return f.length?PI[f[0].properties.i]:null}
function tip(h,p){var t=$('#mm-tip');if(!h||h===sel){t.style.opacity=0;return}t.innerHTML=esc(h.t==='strait'||h.t==='sea'?T(h.n):h.n)+'<small>'+esc(h.t==='cam'?T(h.s==='yt'?CK[h.r[4]]:CS[h.s].o):sub(h))+'</small>';t.style.opacity=1;var w=t.offsetWidth;t.style.transform='translate('+Math.min(innerWidth-w-8,p.x+16)+'px,'+Math.min(box.clientHeight-60,p.y+16)+'px)'}
var hq=null,mouse=matchMedia('(hover:hover) and (pointer:fine)').matches;
if(mouse){map.on('mousemove',function(e){var had=hq;hq=e;if(!had)requestAnimationFrame(function(){var e=hq;hq=null;if(!e||ME_ON||map.isMoving())return;var h=hit(e.point,3),cm=h?null:camhit(e.point,3);if(h!==hov||cm!==CAM.h){hov=h;CAM.h=cm;pick();cvs.style.cursor=h||cm?'pointer':''}tip(h||cm,e.originalEvent.clientX!=null?{x:e.originalEvent.clientX,y:e.originalEvent.clientY}:e.point)})});
 var off=function(){hq=null;tip(null);if(hov){hov=null;pick();cvs.style.cursor=ME_ON?'crosshair':''}};map.on('mouseout',off);map.on('movestart',off)}
map.on('click',function(e){if(ME_ON){MP.push([e.lngLat.lng,e.lngLat.lat]);meas();return}if(X.rp||X.tm)return;if(X.off){offtap(e.lngLat);return}var ef=map.queryRenderedFeatures([[e.point.x-10,e.point.y-10],[e.point.x+10,e.point.y+10]],{layers:['ev']})[0];if(ef&&ef.properties.e!=null){sheet('ev',EV.filter(function(v){return v.i===ef.properties.e})[0]);return}var h=hit(e.point,mouse?4:11),cm=h?null:camhit(e.point,mouse?5:12);if(cm){sheet('cam',cm,map.getZoom()>=11);return}if(h)choose(h,h.t==='ship'||!h.g&&map.getZoom()>=fit(h)-1);else if(open)dd(null);else if(sel)choose(null);else if(!X.rp&&!X.st&&!SHK&&map.getZoom()<5.4)world(function(){var ct=inside([((e.lngLat.lng+540)%360+360)%360-180,e.lngLat.lat]);if(ct&&!sel)sheet('ct',ct)})});
map.on('dblclick',function(e){if(ME_ON||hit(e.point,4))e.preventDefault()});
$('.mm .zm').onclick=function(e){var b=e.target.closest('[data-z]');if(!b)return;var z=+b.dataset.z;if(!z){choose(null);var h=home();map.flyTo({center:h.center,zoom:h.zoom,speed:1.8,maxDuration:1800})}else map.easeTo({zoom:map.getZoom()+z,duration:260})};
addEventListener('keydown',function(e){if(e.key==='Escape'){if($('#mm-cd').classList.contains('big')){cambig(false);return}if(X.st){story(null);return}if(X.rp){replay(false);return}if(X.tm){tmoff();return}if(open)dd(null);else if(ME_ON){ME_ON=false;MP=[];meas();bar()}else if(sel)choose(null);return}if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();$('#mm-q').focus()}});
/* the address keeps the view, so a view can be shared */
var ht;function hash(){clearTimeout(ht);ht=setTimeout(function(){try{var c=map.getCenter();history.replaceState(history.state,'','#'+[(((c.lng+540)%360+360)%360-180).toFixed(4),c.lat.toFixed(4),map.getZoom().toFixed(2),MK,Object.keys(ON).filter(function(k){return ON[k]}).join('.')].map(encodeURIComponent).join('/'))}catch(e){}},500)}
map.on('moveend',hash);bar();
/* ---- now, closing a strait, owners, the last year, countries, stories, following a place, the picture ---- */
var Q=P,X={co:null,ct:null,shut:{},rp:null,st:null,pt:null},FOL={},EVC='#ff9bd0';
/* -- whose each place is, and where -- */
var CO={},CT={},WORLD=false,OWN={refinery:5,lng:5,mine:9,steel:5,coal:5,power:6,fab:5,field:5,store:5,plat:5};
Object.keys(Q.co).forEach(function(s){var c=Q.co[s];CO[s]={s:s,n:c[0],k:c[1],re:new RegExp(c[2],'i'),px:c[3],ch:c[4],page:c[5],i:[]}});
Object.keys(Q.ct).forEach(function(k){CT[k]={k:k,n:Q.ct[k][0],t:Q.ct[k][1],i:[]}});
IT.forEach(function(i){var f=OWN[i.t]!=null&&i.d[OWN[i.t]];i.o=[];if(f)for(var s in CO)if(CO[s].re.test(f)){CO[s].i.push(i);i.o.push(CO[s])}
 if(i.t!=='strait'&&i.t!=='ship')String(i.d[3]).split(', ').forEach(function(n){var c=CT[Q.iso[n]];if(c)c.i.push(i)})});
/* what each country sells, to whom, and its outline: half of the figures, so they come when first needed */
function world(cb){if(WORLD)return cb&&cb();late('world',function(){if(!WORLD){WORLD=true;var w=window.MMWORLD;Object.keys(w.ct).forEach(function(k){if(CT[k])Object.assign(CT[k],w.ct[k])});Q.dep=w.dep}cb&&cb()})}
var ORD=['refinery','lng','field','plat','store','mine','coal','steel','power','fab','port','air','exch','cbank'];
function cnt(a){var n={};a.forEach(function(i){n[i.t]=(n[i.t]||0)+1});return ORD.filter(function(k){return n[k]}).map(function(k){return[n[k]===1?K[k].o:K[k].n,nf(n[k]),k]})}
function cap(a){var b=0,l=0,seen={};a.forEach(function(i){var q=i.t+i.x.toFixed(3)+i.la.toFixed(3);if(seen[q])return;seen[q]=1;if(i.t==='refinery')b+=i.d[4]||0;if(i.t==='lng'&&i.d[7]==='LNG'&&/^Op/.test(i.d[6]))l+=i.d[4]||0});return{b:b,l:l}}
function top(a,n){return a.slice().sort(function(x,y){return x.r-y.r}).slice(0,n)}
function box4(a){var b=[180,85,-180,-60];a.forEach(function(p){b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1])});if(b[2]-b[0]<1.5){b[0]-=1;b[2]+=1}if(b[3]-b[1]<1.5){b[1]-=1;b[3]+=1}return b}
function plural(n,k){return nf(n)+' '+(n===1?K[k].o:K[k].n).replace(/^[A-Z](?![A-Z])/,function(c){return c.toLowerCase()})}
/* -- now: what is close to each event -- */
var EV=Q.ev.map(function(e,i){e.i=i;e.r=e.k==='storm'?300:e.k==='volc'?100:e.m>=7?300:e.m>=6?200:100;e.near=IT.filter(function(j){return j.t!=='ship'&&Math.abs(j.la-e.p[1])<4&&km([j.x,j.la],e.p)<=e.r});e.what=e.k==='quake'?'Earthquake':e.k==='storm'?'Storm':'Volcano';return e}).sort(function(a,b){return b.near.length-a.near.length||b.t-a.t});
function ago(t){var h=Math.round((Date.now()-t)/36e5);return h<1?'now':h<48?h+' h ago':Math.round(h/24)+' days ago'}
function esv(k){return'<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="'+EG[k]+'" fill="none" stroke="'+EVC+'" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'}
function erow(e){return'<button class="rw" data-ev="'+e.i+'">'+esv(e.k)+'<b><span translate="no">'+esc(e.n)+(e.w?', '+esc(e.w):'')+'</span><small><span data-i18n-run>'+ago(e.t)+'</span>'+(e.near.length?', <span data-i18n-run>'+plural(e.near.length,'port').replace(/ports?$/,e.near.length===1?'place':'places')+' within '+e.r+' km</span>':'')+'</small></b></button>'}
function npan(){var a=EV.filter(function(e){return e.near.length}),b=EV.filter(function(e){return!e.near.length}),f=Object.keys(FOL);
 return(a.length?'<h2>Close to something on the map</h2>'+a.map(erow).join(''):'<p style="margin:8px 0">Nothing on the map has an earthquake, a storm or an erupting volcano near it.</p>')+
 (b.length?'<details><summary><span>Elsewhere, '+b.length+'</span>'+CV+'</summary><div>'+b.map(erow).join('')+'</div></details>':'')+
 (P.late.heat?'<button class="rw" role="switch" aria-checked="'+!!X.heat+'" data-heat="1"><svg class="i" viewBox="0 0 16 16"><circle cx="8" cy="8" r="4" fill="#ff8a3c"/></svg><b><span data-i18n-run>Heat seen from space</span><small data-i18n-run>Fires and gas flares, last 24 hours</small></b><span class="sw"></span></button>':'')+
 (f.length?'<h2>You follow</h2>'+f.map(function(k){return row(IT[+k])}).join(''):'')+
 '<p class="s" style="margin-top:12px">USGS, magnitude 5 or more, last seven days. NASA EONET: storms and volcanoes. NASA FIRMS: heat.</p>'}
function evcard(e){var c=cap(e.near),h='<div class="ty">'+esv(e.k)+'<span data-i18n-run>'+e.what+'</span></div><h2 translate="no">'+esc(e.n)+'</h2>'+(e.w?'<p style="margin-top:4px" translate="no">'+esc(e.w)+'</p>':'');
 h+=rows([['When',ago(e.t)],['Depth',e.z?e.z+' km':''],['Wind',e.m&&e.k==='storm'?e.m+' km/h':''],['Refining within '+e.r+' km',c.b?nf(c.b)+' barrels a day':''],['LNG within '+e.r+' km',c.l?nf(c.l,1)+' million tonnes a year':'']]);
 h+=e.near.length?sec('Within '+e.r+' km',e.near.map(function(j){return[km([j.x,j.la],e.p),j]}).sort(function(a,b){return a[0]-b[0]}).slice(0,12).map(function(r){return row(r[1],nf(r[0])+' km')}).join('')+(e.near.length>12?'<p class="s">And '+(e.near.length-12)+' more.</p>':''),1):'<p style="margin-top:10px">Nothing on the map within '+e.r+' km.</p>';
 return h+'<p class="s" style="margin-top:12px">'+(e.k==='quake'?'USGS':'NASA EONET')+'. <span data-i18n-run>Being near is not being hit: it says where to look.</span></p>'}
/* -- a sheet that is not a place: an event, a company, a country -- */
var CX='<button class="x" aria-label="Close"><svg viewBox="0 0 14 14"><path d="M1 1l12 12M13 1L1 13"/></svg></button>';
function sheet(kind,o,stay){if(!WORLD&&(kind==='ct'||kind==='off')){world(function(){sheet(kind,o,stay)});return}clearTimeout(qT);$('#mm-q').value='';dd(null);tip(null);var was=kind!=='off'&&X.off;camstop();X.co=X.ct=X.ev=X.off=X.cam=null;X[kind]=o;if(kind==='off')X.offk=o;sel={t:'x',x:0,la:0,n:o.n};var c=$('#mm-cd');box.classList.add('has');c.innerHTML=CX+(kind==='co'?cocard(o):kind==='ct'?ctcard(o):kind==='off'?offcard():kind==='cam'?camcard(o):evcard(o));if(kind==='cam')camrun(o);if(was)c.insertAdjacentHTML('beforeend','');if(was){var bb=document.createElement('button');bb.className='bk';bb.dataset.bk='off';bb.setAttribute('translate','no');bb.textContent='\u2039 '+offn();c.insertBefore(bb,c.children[1])}c.scrollTop=0;c.classList.add('on');
 if(!stay){if(kind==='off'){var hm=home();room();map.easeTo({center:[wideC(),phone()?0:hm.center[1]],zoom:Math.min(hm.zoom,phone()?.35:hm.zoom),duration:900})}else if(kind==='co')fitb(box4(o.i.map(function(i){return[i.x,i.la]})));else if(kind==='ct')fitb(box4(big2(o)));else if(kind==='cam')fly([o.x,o.la],Math.max(map.getZoom(),o.s==='yt'?11:13));else fly(e2(o),Math.max(Z(o.k==='storm'?22:60),zmin()))}show()}
function e2(o){return o.p}
function big2(o){var m=o.g[0],s=0;o.g.forEach(function(p){var b=box4(p[0]),a=(b[2]-b[0])*(b[3]-b[1]);if(a>s&&b[2]-b[0]<200){s=a;m=p}});return m[0]}
function cocard(o){var a=cap(o.i);return'<div class="ty"><span>Company</span></div><h2 translate="no">'+esc(o.n)+'</h2><p style="margin-top:4px" translate="no">'+esc(o.k)+'</p>'+
 (o.px?'<p class="bg n" translate="no"><span>'+esc(o.px)+'</span><small class="'+(o.ch[0]==='+'?'up':/^[\u2212-]/.test(o.ch)?'down':'')+'">'+esc(o.ch)+'</small></p>':'')+
 rows(cnt(o.i).map(function(r){return[r[0],r[1]]}).concat([['Refining, whole plants',a.b?nf(a.b)+' barrels a day':'']]))+(o.page?'<a class="go" href="../companies/'+o.s+'/">Open its page</a>':'')+
 sec('Its places here',top(o.i,14).map(function(i){return row(i)}).join('')+(o.i.length>14?'<p class="s">And '+(o.i.length-14)+' more, on the map.</p>':''),1)+
 '<p class="s" style="margin-top:12px">Owner or operator as each source names it, whole or in part. A later sale may not show.'+(o.px?' Last close.':'')+'</p>'}
var TH=['','1st','2nd','3rd','4th','5th'];
function ctcard(o){var a=cap(o.i);return'<div class="ty"><span>Country</span></div><h2 translate="no">'+esc(land(o.n))+'</h2>'+'<div class="ch" style="padding-top:10px"><button data-off="'+o.k+'">Turn it off</button></div>'+big1('$'+(o.t>=1000?nf(o.t/1000,2)+' trillion':nf(o.t,o.t<10?1:0)+' billion'),'of goods sold abroad, 2024')+
 '<details open><summary><span>What it sells</span>'+CV+'</summary><div>'+rows(o.x.map(function(x){return['<span data-i18n-run>'+esc(x[0])+'</span>'+(x[2]?'<small data-i18n-run>'+TH[x[2]]+' in the world, '+Math.round(x[3]*100)+'%</small>':''),'$'+(x[1]>=1?nf(x[1],x[1]<10?1:0)+' billion':nf(x[1]*1000)+' million')]}))+'</div></details>'+
 sec('To whom',rows(o.d.map(function(x){return[land(esc(x[0])),Math.round(x[1]*100)+'%']})),1)+
 (o.i.length?sec('On the map',rows(cnt(o.i).map(function(r){return[r[0],r[1]]}).concat([['Refining',a.b?nf(a.b)+' barrels a day':''],['LNG, in service',a.l?nf(a.l,1)+' million tonnes a year':'']])))+sec('Its largest places',top(o.i,10).map(function(i){return row(i)}).join('')):'')+
 '<p class="s" style="margin-top:12px">CEPII, BACI 2024, from UN Comtrade.</p>'}
/* -- close a strait: every trade route again, by water, without it -- */
var PSN={Hormuz:'ormuz','Suez Canal':'suez','Panama Canal':'panama','Bab el-Mandeb':'babalmandab',Malacca:'malacca',Gibraltar:'gibraltar',Bosporus:'bosporus',Sunda:'sunda'},SHK=null;
function shutn(){return Object.keys(X.shut).filter(function(k){return X.shut[k]})}
function shock(cb){var k=shutn();if(!k.length){SHK=null;cb&&cb();return}net(function(){var s={};k.forEach(function(q){s[q]=1});SHK=PI.filter(function(o){return o.t==='sea'}).map(function(o){var b=o.base||(o.base=sea(o.d.p,o.d.q));if(!k.some(function(q){return b.k[q]}))return null;var z=sea(o.d.p,o.d.q,s);return{o:o,x:z?z.km-b.km:null,g:z?line('sea','','',o.d,'',{},[z.f]).g:null}}).filter(Boolean).sort(function(a,b){return(a.x==null?-1:0)-(b.x==null?-1:0)||(b.x||0)/b.o.d.kn-(a.x||0)/a.o.d.kn});cb&&cb()})}
function shuthtml(){if(!SHK)return'';var no=SHK.filter(function(r){return r.x==null}).length,lo=SHK.length-no,n=PI.filter(function(o){return o.t==='sea'}).length;
 return SHK.length?'<p class="bg n"><span>'+SHK.length+'</span><small data-i18n-run>of '+n+' trade routes change</small></p><p style="margin:0 0 6px">'+[lo?'<span data-i18n-run>'+lo+(lo===1?' goes':' go')+' the long way</span>':'',no?'<span data-i18n-run>'+no+(no===1?' has':' have')+' no way out by sea</span>':''].filter(Boolean).join(', ')+'.</p>'+SHK.map(function(r){return row(r.o,r.x==null?'No way':'+'+days(r.x,r.o.d.kn).toFixed(1)+' days')}).join(''):'<p style="margin:8px 0">None of the '+n+' trade routes here goes through it.</p>'}
function seatab(a){return'<div class="ch"><button data-sea="s" aria-pressed="'+(a==='s')+'">Straits</button><button data-sea="r" aria-pressed="'+(a==='r')+'">Route</button></div>'}
function xpan(){return seatab('s')+'<button class="cv" data-play="1">Play the last year</button><h2>Close a strait</h2><div class="ch">'+Object.keys(PS).map(function(k){return'<button data-sh="'+k+'" aria-pressed="'+!!X.shut[k]+'">'+PS[k]+'</button>'}).join('')+'</div><div id="mm-sh">'+shuthtml()+'</div>'}
function reshut(){shock(function(){var e=$('#mm-sh');if(e)e.innerHTML=shuthtml();document.querySelectorAll('[data-sh]').forEach(function(b){b.setAttribute('aria-pressed',!!X.shut[b.dataset.sh])});pill();$('#mm-dd').classList.toggle('rt',open==='s'&&!!shutn().length);show()})}
function pill(){var k=shutn(),p=$('#mm-pl');p.classList.toggle('on',!!k.length&&!X.rp&&!X.st);box.classList.toggle('pl-on',p.classList.contains('on'));p.innerHTML='<span><span data-i18n-run>Closed:</span> <b>'+k.map(function(q){return'<span data-i18n-run>'+PS[q]+'</span>'}).join(', ')+'</b></span><button data-open="1">Open '+(k.length>1?'them':'it')+'</button>'}
/* -- replay: the straits, day by day -- */
var RP={d:6,on:false,t:0};
P.cp.forEach(function(c){if(!c.s)c.s=c.t.map(function(_,i){return avg(c.t,i-6,i)||0});c.b0=avg(c.t,0,55)});
var RI=IT.filter(function(i){return i.t==='strait'&&i.d.b0});
function rpd(){var j=Math.round(RP.d),e=new Date(D0+j*864e5);map.getSource('rp').setData(FC(RI.map(function(i){return{type:'Feature',geometry:{type:'Point',coordinates:[i.x,i.la]},properties:{i:i.i,r:i.r,a:Math.sqrt(i.d.b0)*1.55,b:Math.sqrt(i.d.s[j])*1.55}}})));
 $('#mm-rd').textContent=e.getUTCDate()+' '+MON[e.getUTCMonth()]+' '+e.getUTCFullYear();var v=P.px['Brent crude'];$('#mm-rb2').textContent=v&&v[j]?'Brent $'+v[j].toFixed(2):'';if(!RP.dr)$('#mm-rr').value=j;var h=IT.filter(function(i){return i.t==='strait'&&/Hormuz/.test(i.n)})[0];$('#mm-rh').textContent='Hormuz '+f1(h.d.s[j])+(phone()?'':' ships a day')}
function rpl(t){if(!RP.on)return;if(RP.t)RP.d=Math.min(N-1,RP.d+(t-RP.t)/1000*18);RP.t=t;if(Math.round(RP.d)!==RP.l){RP.l=Math.round(RP.d);rpd()}if(RP.d>=N-1){rpp(false);return}requestAnimationFrame(rpl)}
function rpp(on){RP.on=on;RP.t=0;$('#mm-rp .pl').innerHTML=on?'<svg viewBox="0 0 14 14"><path d="M2 1h3.500v12H2zM8.500 1H12v12H8.500z"/></svg>':'<svg viewBox="0 0 14 14"><path d="M3 1l10 6-10 6z"/></svg>';$('#mm-rp .pl').setAttribute('aria-label',on?'Pause':'Play');if(on){if(RP.d>=N-1)RP.d=6;requestAnimationFrame(rpl)}}
function replay(on){choose(null);dd(null);X.rp=on?1:null;box.classList.toggle('play',!!(on||X.st));$('#mm-rp').classList.toggle('on',!!on);pill();if(on){RP.d=6;rpd();var h=home();map.easeTo({center:phone()?[52,18]:h.center,zoom:h.zoom,duration:900});rpp(!still)}else rpp(false);show()}
/* -- stories: the figures are the map's own -- */
function by(t,re){return IT.concat(PI).filter(function(i){return i.t===t&&re.test(i.n)})[0]}
var ST=[
 {n:'A barrel\u2019s journey',s:'From the Gulf to China',f:function(){var a=by('sea',/^Gulf crude to China/),h=by('strait',/Hormuz/),m=by('strait',/Malacca/),r=by('refinery',/Ningbo|Zhenhai/)||by('refinery',/Jamnagar/),p=by('port',/Ras Tanura/)||by('refinery',/Ras Tanura/);return[
  [p,'Ras Tanura','Crude leaves the Gulf from Saudi terminals like this one.'],
  [h,'The only door','Every ship out of the Gulf passes Hormuz. A year ago '+f1(h.d.ago)+' a day did. Now, '+f1(h.d.now)+'.'],
  [a,nf(a.d.km)+' km','From Ras Tanura to '+a.d.b+' a tanker sails '+days(a.d.km,a.d.kn).toFixed(1)+' days at '+a.d.kn+' knots.'],
  [m,'Malacca',f1(m.d.now)+' ships a day squeeze through. If it closes, this voyage is '+nf(a.d.alt.malacca)+' km longer.'],
  [r,r.n,'Here it becomes fuel'+(r.d[4]?': the plant can take '+nf(r.d[4])+' barrels a day.':'.')]]}},
 {n:'Where copper comes from',s:'From the Atacama to Shanghai',f:function(){var a=by('mine',/^Escondida/),r=by('sea',/^Chilean copper/),o=a.d[8].filter(function(x){return/copper/i.test(x[0])})[0],e=by('exch',/Shanghai F/)||by('exch',/Shanghai/),x=CT.CL;return[
  [a,'Escondida',big(o[2])+' tonnes of copper in '+o[1]+', from one mine in the desert.'],
  [{ct:x},'Chile','Copper ore is '+Math.round(x.x[0][1]/x.t*100)+'% of what the country sells abroad. '+Math.round(x.d[0][1]*100)+'% of everything it sells goes to '+x.d[0][0]+'.'],
  [r,nf(r.d.km)+' km','From '+r.d.a+' to '+r.d.b+' in '+days(r.d.km,r.d.kn).toFixed(1)+' days.'],
  [e,e.n,'And here part of its price is made every day.']]}},
 {n:'Where a chip is born',s:'From Veldhoven to Taiwan',f:function(){var a=by('fab',/ASML/),t=by('fab',/TSMC Hsinchu/),w=by('strait',/^Taiwan/),h=by('air',/Taoyuan|Taiwan/)||by('air',/Hong Kong/),x=CT.TW,c=x.x.filter(function(q){return q[0]==='Chips'})[0];return[
  [a,'Veldhoven','ASML builds here the machines that print the finest chips.'],
  [t,'Hsinchu','TSMC\u2019s home. Chips are '+Math.round(c[1]/x.t*100)+'% of what Taiwan sells abroad.'],
  [w,'The strait beside it',f1(w.d.now)+' ships a day pass between Taiwan and China.'],
  [h,h.n,'Chips fly. '+(h.d[4]?big(h.d[4])+' tonnes of cargo went through this airport in 2025.':'')]]}},
 {n:'The grain of the Black Sea',s:'From Odesa to Alexandria',f:function(){var a=by('sea',/^Ukrainian grain/),b=by('strait',/Bosporus/),o=by('port',/Odes/),e=by('port',/Alexandria/),x=CT.UA,g=x.x.filter(function(q){return/Corn|Wheat|Sunflower/.test(q[0])});return[
  [o,'Odesa',nf(o.d[4])+' ships a year called at this port.'],
  [{ct:x},'Ukraine',g.map(function(q,j){return j?q[0].toLowerCase():q[0]}).join(', ').replace(/, ([^,]*)$/,' and $1')+' are among the six things it sells most.'],
  [b,'The Bosporus',f1(b.d.now)+' ships a day, '+pc(b.d.ch)+' against a year ago. There is no other way out.'],
  [a,nf(a.d.km)+' km','A bulk ship needs '+days(a.d.km,a.d.kn).toFixed(1)+' days to '+a.d.b+'.'],
  [e,'Alexandria','Where the grain comes ashore.']]}}];
function story(s,i){if(s==null){X.st=null;X.pt=null;WAY=null;X.ct=null;$('#mm-st').classList.remove('on');box.classList.toggle('play',!!X.rp);pill();show();back();return}
 if(!WORLD){world(function(){story(s,i)});return}if(!X.st){choose(null);dd(null)}var q=ST[s],l=q.l||(q.l=q.f()),e=l[i],o=e[0];X.st=[s,i];X.pt=null;X.ct=null;WAY=null;box.classList.add('play');pill();
 var c=$('#mm-st');c.innerHTML='<div class="k">'+l.map(function(_,j){return'<i'+(j<=i?' class="on"':'')+'></i>'}).join('')+'</div><h2>'+esc(e[1])+'</h2><p>'+esc(e[2])+'</p><div class="b"><button data-st="x">Close</button>'+(i?'<button data-st="'+(i-1)+'">Back</button>':'')+(i<l.length-1?'<button data-st="'+(i+1)+'">Next</button>':'<button data-st="e">Another</button>')+'</div>';c.classList.add('on');
 var pad={left:60,right:60,top:140,bottom:phone()?230:230},go=function(b,z){var v=map.cameraForBounds([[b[0],b[1]],[b[2],b[3]]],{padding:pad,maxZoom:z||9});if(v)map.flyTo({center:v.center,zoom:v.zoom,speed:1.3,curve:1.4,maxDuration:3200})};
 if(o.ct){X.ct=o.ct;go(box4(big2(o.ct)),5)}else if(o.g){WAY={g:o.g,b:o.b,c:pcol(o)};room();go(o.b)}else{X.pt=o;var z=o.t==='strait'?6.4:Math.min(fit(o),TL.z-1,14);ahead([o.x,o.la],z);map.flyTo({center:[o.x,o.la],zoom:z,offset:[0,-70],speed:1.4,curve:1.4,maxDuration:3600})}show()}
/* -- explore: countries, companies, stories -- */
var TAB='Turn off';
function epan(){if(!WORLD&&TAB==='Turn off')world(function(){if(open==='e'&&TAB==='Turn off')$('#mm-dd').innerHTML=epan()});var h='<div class="ch">'+['Turn off','Then and now','Stories','Countries','Companies'].map(function(t){return'<button data-tab="'+t+'" aria-pressed="'+(t===TAB)+'">'+t+'</button>'}).join('')+'</div>';
 if(TAB==='Turn off')return h+(WORLD?offpan():'');if(TAB==='Then and now')return h+Q.tm.map(function(s,i){return'<button class="rw" data-tq="'+i+'"><b><span data-i18n-run>'+esc(s.n)+'</span><small data-i18n-run>'+s.s+'</small></b><span class="n" data-i18n-run>'+s.v[0][1].slice(0,4)+' to '+s.v[s.v.length-1][1].slice(0,4)+'</span></button>'}).join('');
 if(TAB==='Stories')return h+ST.map(function(s,i){return'<button class="rw" data-sy="'+i+'"><b><span data-i18n-run>'+s.n+'</span><small data-i18n-run>'+s.s+'</small></b></button>'}).join('');
 if(TAB==='Countries')return h+'<h2>Goods sold abroad, 2024</h2>'+Object.keys(CT).map(function(k){return CT[k]}).sort(function(a,b){return b.t-a.t}).map(ctrow).join('');
 return h+'<h2>Places on the map</h2>'+Object.keys(CO).map(function(k){return CO[k]}).filter(function(c){return c.i.length}).sort(function(a,b){return b.i.length-a.i.length}).map(corow).join('')}
function ctrow(c){return'<button class="rw" data-ct="'+c.k+'"><b translate="no">'+esc(land(c.n))+'</b><span class="n">$'+(c.t>=1000?nf(c.t/1000,1)+' tn':nf(c.t,c.t<10?1:0)+' bn')+'</span></button>'}
function corow(c){return'<button class="rw" data-co="'+c.s+'"><b translate="no">'+esc(c.n)+'<small>'+esc(c.k)+'</small></b><span class="n" translate="no">'+c.i.length+'</span></button>'}
function xfind(q){var m=function(s){s=s.toLowerCase();return s.indexOf(q)===0||s.indexOf(' '+q)>=0},a=Object.keys(CT).map(function(k){return CT[k]}).filter(function(c){return m(c.n)||m(land(c.n))}).slice(0,3),b=Object.keys(CO).map(function(k){return CO[k]}).filter(function(c){return c.i.length&&(m(c.n)||c.k.toLowerCase()===q)}).slice(0,3);return a.map(ctrow).join('')+b.map(corow).join('')}
/* -- what the card of a place gains -- */
function choose(i,stay){var keep=i&&(X.co||X.ct||X.ev||X.cam),k=X.co?'co':X.ct?'ct':X.ev?'ev':'cam';camstop();if(!i){X.co=X.ct=X.ev=X.off=X.cam=null;OFF={}}if(X.tm&&i)tmoff();if(X.st&&i)story(null);if(X.rp&&i)replay(false);choose0(i,stay);if(!i||i.g)return;var c=$('#mm-cd');
 if(keep){var b=document.createElement('button');b.className='bk';b.dataset.bk=k;b.setAttribute('translate','no');b.textContent='\u2039 '+(k==='ct'?land(X.ct.n):X[k].n);c.insertBefore(b,c.children[1])}
 if(i.t==='ship')return;var h='';if(i.o&&i.o.length)h+=sec('Listed owner',i.o.map(corow2).join(''),1);
 h+='<div class="ch" style="padding-top:12px">'+(i.t==='strait'&&PSN[i.d.nm]?'<button data-sh="'+PSN[i.d.nm]+'" aria-pressed="'+!!X.shut[PSN[i.d.nm]]+'">Close it</button>':'')+(TMK[i.t]?'<button data-tm="'+i.i+'">Go back in time</button>':'')+(weigh(i)?'<button data-w="'+i.i+'" aria-pressed="false">Turn it off</button>':'')+'<button data-fo="'+i.i+'"'+(ALERTS?'':' disabled')+' aria-pressed="'+!!FOL[i.i]+'">'+(FOL[i.i]?'Following':'Follow')+'</button></div><p class="s" id="mm-fn">'+(ALERTS?'':'Email alerts, coming soon.')+'</p><div id="mm-w"></div>';
 var s=c.lastElementChild,d=document.createElement('div');d.innerHTML=h;c.insertBefore(d,c.querySelector('details')||s)}
function corow2(o){return'<button class="rw" data-co="'+o.s+'"><b translate="no">'+esc(o.n)+'<small>'+esc(o.k)+'</small></b><span class="n" translate="no">'+(o.px?esc(o.px)+' <span class="'+(o.ch[0]==='+'?'up':/^[\u2212-]/.test(o.ch)?'down':'')+'">'+esc(o.ch)+'</span>':'')+'</span></button>'}
/* -- the picture: the map as it stands, signed -- */
function save(){map.once('render',function(){var W=cvs.width,H=cvs.height,c=document.createElement('canvas'),g=c.getContext('2d'),u=W/box.clientWidth;c.width=W;c.height=H;g.drawImage(cvs,0,0);var gr=g.createLinearGradient(0,H-90*u,0,H);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.85)');g.fillStyle=gr;g.fillRect(0,H-90*u,W,90*u);
  var im=[].filter.call(document.querySelectorAll('.site-header img'),function(e){return e.offsetParent&&e.naturalWidth})[0],x=22*u;if(im&&im.naturalWidth){var h=30*u,w=h*im.naturalWidth/im.naturalHeight;try{g.drawImage(im,x,H-46*u,w,h);x+=w+10*u}catch(e){}}
  g.fillStyle='#fff';g.textBaseline='middle';g.font='500 '+13*u+'px Inter,sans-serif';if('letterSpacing'in g)g.letterSpacing=2.6*u+'px';g.fillText('ANDRA MARKETS',x,H-30*u);if('letterSpacing'in g)g.letterSpacing='0px';g.textAlign='right';g.fillStyle='#d5d9db';g.font='400 '+11*u+'px Inter,sans-serif';var d=new Date();g.fillText($('.mm .ft .a').textContent+'. '+d.getUTCDate()+' '+MON[d.getUTCMonth()]+' '+d.getUTCFullYear(),W-22*u,H-30*u);
  c.toBlob(function(b){if(!b)return;var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='andra-market-map.png';a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},4000)},'image/png')});map.triggerRepaint()}
/* -- what is drawn: the base first, then what the mode asks for -- */
function show(){show0();if(!ready)return;var pf=open==='p'&&PF.length,ids=pf?pfi():null,play=!!(X.rp||X.tm||X.off),sh=SHK&&!play&&!foc()&&!X.co&&!X.ct;
 if(X.co)ids=X.co.i;else if(X.ct&&!X.st)ids=X.ct.i;camshow(!play&&!X.co&&!X.ct&&!X.st);
 if(ids){var l=['in',['get','i'],['literal',ids.map(function(i){return i.i})]];flt('icon',l);flt('dot',l);flt('label',['all',l,['>=',['zoom'],4]].slice(0,2));['ln','ln-c','rail','rail-c','sea','sea-c','strait','strait-n','ship'].forEach(function(k){vis(k,false)});vis('lane',false)}
 if(play){['ln','ln-c','rail','rail-c','sea','sea-c','strait','strait-n','icon','dot','label','ship'].forEach(function(k){vis(k,false)})}else['icon','dot','label'].forEach(function(k){vis(k,true)});
 ['rp-a','rp-b','rp-n'].forEach(function(k){vis(k,!!X.rp)});offdraw();if(play)vis('lane',false);if(X.tm)vis('name',false);else if(X.tn){vis('name',ON.name!==0)}X.tn=!!X.tm;
 if(X.st&&X.st&&!WAY){['ln','ln-c','rail','rail-c','sea','sea-c'].forEach(function(k){vis(k,false)})}
 if(WAY&&WAY.c)map.getSource('way').setData({type:'Feature',geometry:{type:'MultiLineString',coordinates:WAY.g},properties:{c:WAY.c}});
 if(sh){var no=['!',['in',['get','i'],['literal',SHK.map(function(r){return r.o.i})]]],b=['all',['==',['get','t'],'sea'],no];flt('sea',b);flt('sea-c',b)}
 var sf=[];if(sh)SHK.forEach(function(r){sf.push({type:'Feature',geometry:{type:'MultiLineString',coordinates:r.o.g},properties:{o:1,c:pcol(r.o)}});if(r.g)sf.push({type:'Feature',geometry:{type:'MultiLineString',coordinates:r.g},properties:{o:0,c:pcol(r.o)}})});
 if(sh||X.sf){X.sf=sh;map.getSource('shk').setData(FC(sf))}
 var cl=!play?shutn().map(function(k){return IT.filter(function(i){return i.t==='strait'&&PSN[i.d.nm]===k})[0]}).filter(Boolean).map(function(i){return{type:'Feature',geometry:{type:'Point',coordinates:[i.x,i.la]},properties:{k:'shut'}}}):[];if(X.off)cl=Object.keys(OFF).map(function(k){var b=box4(big2(CT[k]));return{type:'Feature',geometry:{type:'Point',coordinates:OC[k]||[(b[0]+b[2])/2,(b[1]+b[3])/2]},properties:{k:'shut'}}});if(X.w)cl.push({type:'Feature',geometry:{type:'Point',coordinates:[X.w.x,X.w.la]},properties:{k:'shut'}});
 var ev=X.heat||open==='n'||X.ev?EV.filter(function(e){return X.ev?e===X.ev:e.near.length||open==='n'}).map(function(e){return{type:'Feature',geometry:{type:'Point',coordinates:e.p},properties:{k:e.k,e:e.i}}}):[];
 if(X.ev){var e=X.ev,ring=[];for(var a=0;a<=72;a++){var t=a*5*rad;ring.push([e.p[0]+e.r/111.2/Math.cos(e.p[1]*rad)*Math.cos(t),e.p[1]+e.r/111.2*Math.sin(t)])}ev.push({type:'Feature',geometry:{type:'LineString',coordinates:ring},properties:{}});if(e.tr)ev.push({type:'Feature',geometry:{type:'LineString',coordinates:e.tr},properties:{tr:1}})}
 var sg2=JSON.stringify([cl.length,shutn(),X.off?Object.keys(OFF):0,X.w?X.w.i:0,ev.length,X.ev&&X.ev.i]);if(X.es!==sg2){X.es=sg2;map.getSource('ev').setData(FC(ev.concat(cl)))}
 if(X.cs!==X.ct){X.cs=X.ct;map.getSource('ctry').setData(X.ct?{type:'Feature',geometry:{type:'MultiPolygon',coordinates:X.ct.g},properties:{}}:NONE)}
 if(X.heat&&!X.hs)late('heat',function(){if(X.hs)return;X.hs=1;map.getSource('heat').setData(FC(window.MMHEAT.map(function(p){return{type:'Feature',geometry:{type:'Point',coordinates:[p[0],p[1]]},properties:{w:p[2]}}})))});vis('heat',!!X.heat&&!play)}
/* -- hands -- */
function extra(d,b){if(more(d,b))return true;if(d.ev!=null){sheet('ev',EV.filter(function(e){return e.i===+d.ev})[0])}else if(d.co){sheet('co',CO[d.co])}else if(d.ct){sheet('ct',CT[d.ct])}else if(d.bk){if(d.bk==='off')OFF=X.offs||OFF;sheet(d.bk,d.bk==='off'?X.offk:X[d.bk])}
 else if(d.heat){X.heat=!X.heat;b.setAttribute('aria-checked',X.heat);show()}else if(d.tab){TAB=d.tab;var o=$('#mm-dd');o.innerHTML=epan();o.scrollTop=0}else if(d.sy)story(+d.sy,0)
 else if(d.sh){var was=X.shut[d.sh];X.shut[d.sh]=!was;if(open!=='s'){choose(null);if(!was){dd('s');var h=home();map.easeTo({center:h.center,zoom:h.zoom,duration:900})}}else if(!was&&map.getZoom()>home().zoom+.6){var h2=home();map.easeTo({center:h2.center,zoom:h2.zoom,duration:900})}reshut()}
 else if(d.play)replay(true);else if(d.fo)follow(IT[+d.fo],b)
 else if(d.cs){CAM.on[d.cs]=CAM.on[d.cs]?0:1;b.setAttribute('aria-checked',!!CAM.on[d.cs]);if(d.cs==='windy'&&CAM.on.windy)camw();show()}else if(d.ck){CAM.k=d.ck;var cs=$('#mm-dd').scrollTop;dd('c');$('#mm-dd').scrollTop=cs}else if(d.cam)sheet('cam',CAM.a[+d.cam])
 else if(d.cx)cambig(!$('#mm-cd').classList.contains('big'))
 else if(d.cv){var ci=$('#mm-cd .cam img');if(ci&&X.cam){X.cam.v=+d.cv;ci.src=camsrc(X.cam);b.parentNode.querySelectorAll('button').forEach(function(q){q.setAttribute('aria-pressed',q===b)})}}
 else return false;return true}
/* -- following a place: kept in the reader's account (docs/market-map.sql), which gets an email when something happens there -- */
var LG=window.AndraLeague,signed=!!(LG&&LG.ready&&LG.signed()),FKEY={};
/* Follow stays off, with a line saying so, until the alerts are set up (README, Market Map alerts). Then: true. */
var ALERTS=false;
function fkey(i){return i.t+':'+i.x.toFixed(3)+','+i.la.toFixed(3)}
function fsay(h){var e=$('#mm-fn');if(e)e.innerHTML=h}
function follow(i,b){if(!signed){fsay('<a href="../account/">Sign in</a> to follow a place and get an email when something happens there.');return}
 var on=!FOL[i.i];b.disabled=true;LG.rpc('map_follow',{place:fkey(i),name:i.t==='strait'?i.d.nm:i.n,lon:i.x,lat:i.la,follow:on,lang:(document.documentElement.lang||'en').slice(0,2)}).then(function(j){b.disabled=false;if(!j||!j.ok){fsay(j&&j.error==='full'?'You already follow 20 places, the most there is room for.':j&&j.error==='offline'?'No connection. Try again.':'Following is not open yet.');return}
  if(on)FOL[i.i]=1;else delete FOL[i.i];b.setAttribute('aria-pressed',on);b.textContent=on?'Following':'Follow';fsay(on?(i.t==='strait'?'An email if its ships a day fall by a fifth in a week, or if a storm, an earthquake or an active volcano is near.':'An email if a storm, an earthquake or an active volcano is near.'):'')})}
if(ALERTS&&signed)LG.rpc('map_follows',{}).then(function(j){if(!j||!Array.isArray(j.places))return;IT.forEach(function(i){FKEY[fkey(i)]=i.i});j.places.forEach(function(k){if(FKEY[k]!=null)FOL[FKEY[k]]=1})});
/* the link at the foot of an alert: #stop=<reader>.<proof> */
(function(){var m=/^#stop=([0-9a-f-]{36}\.[0-9a-f]{64})$/.exec(location.hash);if(!m||!LG)return;var p=$('#mm-pl');p.classList.add('on');p.innerHTML='<span>Stop every email about the places you follow?</span><button type="button" data-stop="1">Stop them</button>';p.addEventListener('click',function(e){if(!e.target.closest('[data-stop]'))return;LG.open('map-alerts',{action:'stop',key:m[1]}).then(function(j){p.innerHTML='<span>'+(j&&j.ok?'Done. You will get no more emails.':'That did not work. Try again later.')+'</span>'})})})();
function inside(p){return inside1(p)||inside1([p[0]+360,p[1]])||inside1([p[0]-360,p[1]])}
function inside1(p){for(var k in CT){var g=CT[k].g;for(var i=0;i<g.length;i++){var r=g[i][0],c=false;for(var a=0,b=r.length-1;a<r.length;b=a++)if((r[a][1]>p[1])!==(r[b][1]>p[1])&&p[0]<(r[b][0]-r[a][0])*(p[1]-r[a][1])/(r[b][1]-r[a][1])+r[a][0])c=!c;if(c)return CT[k]}}return null}
$('#mm-pl').onclick=function(e){if(e.target.closest('[data-open]')){X.shut={};reshut()}};
$('#mm-st').onclick=function(e){var b=e.target.closest('[data-st]');if(!b)return;var v=b.dataset.st;if(v==='x')story(null);else if(v==='e'){story(null);TAB='Stories';dd('e')}else story(X.st[0],+v)};
$('#mm-rp').onclick=function(e){if(e.target.closest('.pl'))rpp(!RP.on);else if(e.target.closest('.x2'))replay(false)};
$('#mm-rr').max=N-1;$('#mm-rr').oninput=function(){rpp(false);RP.d=+this.value;RP.l=null;rpd()};
$('#mm-sv').onclick=save;$('#mm-ms').onclick=function(){tool('d')};
$('.mm .bar .bd').textContent=EV.filter(function(e){return e.near.length}).length||'';
/* ---- turning a country or a place off, the portfolio, the time machine ---- */
/* -- turn off: who is left without it. Shares of 2024 trade by value -- */
var OFF={},GD=null,PF=[],OC={US:[-98,39],RU:[95,62],CA:[-106,58],FR:[2.5,46.5],NO:[9,61.5],CL:[-70,-27],NZ:[172,-42]};try{PF=JSON.parse(localStorage.getItem('andra-map-pf')||'[]').filter(function(s){return CO[s]})}catch(e){}
/* where to look so that the country turned off is not behind the card */
function wideC(){var k=offs()[0],b=OC[k]||null,l;if(b)l=b[0];else{b=box4(big2(CT[k]));l=(b[0]+b[2])/2}return phone()?(l>70?48:l<-50?-20:20):Math.min(l+130,Math.max(58,l-22))}
function offs(){return Object.keys(OFF)}
function offn(){return offs().map(function(k){return land(CT[k].n)}).join(', ')}
function goods(){var a=Q.dep.map(function(g,i){var s=0;g[2].forEach(function(x){if(OFF[x[0]])s+=x[1]});return{i:i,n:g[0],s:s,v:s*g[1]}}).sort(function(a,b){return b.v-a.v}),m=a.filter(function(g){return g.s>=8});if(m.length<3)m=a.filter(function(g){return g.s>=2});return(m.length?m:a).slice(0,9)}
function offcalc(){var l=goods();if(!l.length||!l[0].s)return{l:[],g:null,b:[],r:[]};var g=l.filter(function(x){return x.n===GD})[0]||l[0],d=Q.dep[g.i];
 return{l:l,g:g,b:d[3].filter(function(b){return!OFF[b[0]]&&CT[b[0]]}).map(function(b){var s=0;b[2].forEach(function(x){if(OFF[x[0]])s+=x[1]});return{k:b[0],w:b[1],s:Math.min(100,s)}}).filter(function(b){return b.s>0}),r:d[2].filter(function(x){return!OFF[x[0]]&&CT[x[0]]}).slice(0,6)}}
function brw(k,s,r){return'<button class="rw br" data-ct="'+k+'"><b translate="no">'+esc(land(CT[k].n))+'<i style="width:'+Math.max(1,s)+'%"></i></b><span class="n">'+r+'</span></button>'}
function offcard(){var o=X.off||X.offk,z=offcalc(),k=offs(),big=z.b.filter(function(b){return b.w>=1}).sort(function(a,b){return b.s-a.s}).slice(0,8),pl=[];k.forEach(function(c){pl=pl.concat(CT[c].i)});
 var cs=Object.keys(CO).map(function(s){var n=CO[s].i.filter(function(i){return pl.indexOf(i)>=0}).length;return[CO[s],n]}).filter(function(x){return x[1]}).sort(function(a,b){return b[1]-a[1]}),mine=cs.filter(function(x){return PF.indexOf(x[0].s)>=0}),cr=function(x){return corow(x[0]).replace(/>\d+<\/span><\/button>/,'>'+x[1]+'</span></button>')},a=cap(pl),w=cap(IT);
 var h='<div class="ty"><span>Turned off</span></div><h2 translate="no">'+esc(offn())+'</h2>';
 if(!z.g)return h+'<p style="margin-top:12px">None of the goods followed here is sold from there.</p>';
 h+='<div class="ch gd">'+z.l.map(function(g){return'<button data-gd="'+esc(g.n)+'" aria-pressed="'+(g===z.g)+'">'+esc(g.n)+'</button>'}).join('')+'</div>'+big1(pct(z.g.s),'of the world\u2019s exports, gone')+
 (big.length?'<h2 class="q">Who buys it there</h2>'+big.map(function(b){return brw(b.k,b.s,pct(b.s))}).join(''):'')+
 (z.r.length?'<h2 class="q">Who else sells it</h2>'+z.r.map(function(r){return brw(r[0],r[1],pct(r[1]))}).join(''):'')+
 (mine.length?sec('In your portfolio',mine.map(cr).join(''),1):'')+
 (cs.length?sec('Listed companies with places there',cs.slice(0,10).map(cr).join('')+(cs.length>10?'<p class="s">And '+(cs.length-10)+' more.</p>':'')):'')+
 (pl.length?sec('On the map',rows(cnt(pl).map(function(r){return[r[0],r[1]]}).concat([['Refining',a.b?nf(a.b)+' barrels a day, '+pct(a.b/w.b*100)+' of the map':'']]))):'');
 return h+'<p class="s" style="margin-top:12px">Tap another country to turn it off too. The share is of what each buyer imports, by value; what it makes at home is not counted, and goods sent on through a third country count as that country\u2019s. CEPII, BACI 2024.</p>'}
function pct(v){return(v<1?v.toFixed(1):Math.round(v))+'%'}
function offdraw(){if(!ready)return;var on=!!X.off,q=on?offs().join()+'|'+GD:'';if(X.od===q)return;X.od=q;if(!on){map.getSource('off').setData(NONE);return}var z=offcalc(),f=z.b.map(function(b){return[b.k,b.s]}).concat(offs().map(function(k){return[k,-1]}));map.getSource('off').setData(FC(f.map(function(x){return{type:'Feature',geometry:{type:'MultiPolygon',coordinates:CT[x[0]].g},properties:{s:x[1],k:x[0]}}})))}
function offset2(stay){if(!offs().length){choose(null);return}X.offs=Object.assign({},OFF);var t=stay&&$('#mm-cd').scrollTop;sheet('off',{n:offn()},stay);X.offs=Object.assign({},OFF);if(t)$('#mm-cd').scrollTop=t}
function offtap(l){var c=inside([((l.lng+540)%360+360)%360-180,l.lat]);if(!c)return;if(OFF[c.k])delete OFF[c.k];else OFF[c.k]=1;offset2(true)}
var EX=[['TW','Chips'],['CN','Lithium batteries'],['CN','Metal magnets'],['SA','Crude oil'],['RU','Wheat'],['CA','Potash'],['CD','Cobalt'],['ZA','Platinum and palladium'],['QA','Helium and rare gases'],['CL','Lithium carbonate']];
function offpan(){return EX.map(function(x){var d=Q.dep.filter(function(g){return g[0]===x[1]})[0],s=d[2].filter(function(y){return y[0]===x[0]})[0][1];return'<button class="rw" data-off="'+x[0]+'" data-g="'+x[1]+'"><b><span translate="no">'+esc(land(CT[x[0]].n))+'</span><small data-i18n-run>'+x[1]+'</small></b><span class="n">'+pct(s)+'</span></button>'}).join('')+'<p class="s" style="margin-top:12px">Share of the world\u2019s exports, 2024. Or tap any country and turn it off from its card.</p>'}
/* -- one place off: its weight among the map's own, and the nearest that do the same -- */
var WK={refinery:['refining','barrels a day'],steel:['steelmaking','tonnes a year'],power:['power','MW'],port:['port calls','ships a year'],lng:['LNG','million tonnes a year']},WS={};
function same(i){return IT.filter(function(j){return j.t===i.t&&(i.t!=='lng'||j.d[9]===i.d[9]&&/^Op/.test(j.d[6]))&&j.d[4]>0})}
function weigh(i){return i.t==='mine'?!!(i.d[8]&&i.d[8].length):!!(WK[i.t]&&i.d[4]>0&&(i.t!=='lng'||/^Op/.test(i.d[6])))}
function wcard(i){var h='',l,seen={},sum=function(a,f){var s=0,q={};a.forEach(function(j){var k=j.x.toFixed(3)+j.la.toFixed(3);if(q[k])return;q[k]=1;s+=f(j)});return s};
 if(i.t==='mine'){l=IT.filter(function(j){return j.t==='mine'&&j.d[8]&&j.d[8].length});h=rows(i.d[8].slice(0,4).map(function(m){var f=function(j){var q=j.d[8].filter(function(x){return x[0]===m[0]})[0];return q?q[2]:0};return[m[0],pct(m[2]/sum(l,f)*100)+' of the mines here with a figure']}));l=l.filter(function(j){return j.d[8].some(function(x){return x[0]===i.d[8][0][0]})})}
 else{l=same(i);var f=function(j){return j.d[4]},c=l.filter(function(j){return j.d[3]===i.d[3]});h=rows([['Of the '+WK[i.t][0]+' on the map',pct(i.d[4]/sum(l,f)*100)],['Of its own country\u2019s',pct(i.d[4]/sum(c,f)*100)]])}
 return h+'<h2 class="q">Nearest that do the same</h2>'+l.filter(function(j){return Math.abs(j.x-i.x)+Math.abs(j.la-i.la)>.02}).map(function(j){return[km([j.x,j.la],[i.x,i.la]),j]}).sort(function(a,b){return a[0]-b[0]}).slice(0,5).map(function(r){return row(r[1],nf(r[0])+' km')}).join('')}
/* -- your portfolio: kept on this device -- */
function pfi(){var s={},o=[];PF.forEach(function(k){CO[k].i.forEach(function(i){if(!s[i.i]){s[i.i]=1;o.push(i)}})});return o}
function pfs(){try{localStorage.setItem('andra-map-pf',JSON.stringify(PF))}catch(e){}}
function ppan(){return'<label class="pf-q"><input id="mm-pq" autocomplete="off" placeholder="Add a company" aria-label="Add a company"></label><div id="mm-pr"></div><div id="mm-pp">'+pbody()+'</div>'}
function psug(){return'<div class="ch">'+['xom','shel-l','rio-l','fcx','tte-pa','2222-sr','nem','glen-l'].filter(function(s){return CO[s]&&CO[s].i.length&&PF.indexOf(s)<0}).map(function(s){return'<button translate="no" data-pa="'+s+'">+ '+esc(CO[s].n)+'</button>'}).join('')+'</div>'}
function pbody(){if(!PF.length)return'<h2>Add what you own</h2>'+psug()+'<p class="s" style="margin-top:12px">Companies with mines, plants, fields or refineries on this map. Kept on this device.</p>';
 var a=pfi(),by={},ev=EV.map(function(e){return[e,e.near.filter(function(i){return a.indexOf(i)>=0}).length]}).filter(function(x){return x[1]});a.forEach(function(i){String(i.d[3]).split(', ').forEach(function(n){var k=Q.iso[n];if(CT[k])by[k]=(by[k]||0)+1})});var c=Object.keys(by).sort(function(x,y){return by[y]-by[x]});
 return'<div class="ch">'+PF.map(function(s){return'<button data-px="'+s+'" aria-pressed="true" translate="no">'+esc(CO[s].n)+' \u00d7</button>'}).join('')+'</div>'+(PF.length<3?psug():'')+big1(nf(a.length),(a.length===1?'place':'places')+' in '+c.length+(c.length===1?' country':' countries'))+
 '<h2>Near them now</h2>'+(ev.length?ev.map(function(x){return erow(x[0])}).join(''):'<p style="margin:4px 0 8px">No earthquake, storm or volcano near any of them.</p>')+
 '<h2>Where they are</h2>'+c.slice(0,8).map(function(k){return brw(k,by[k]/a.length*100,nf(by[k]))}).join('')+(c.length>8?'<p class="s">And '+(c.length-8)+' more.</p>':'')+sec('What they own here',rows(cnt(a).map(function(r){return[r[0],r[1]]})),1)}
function pre(){var e=$('#mm-pp');if(e)e.innerHTML=pbody();pfs();show();if(PF.length){var a=pfi(),b=box4(a.map(function(i){return[i.x,i.la]}));fitb(b,phone()?0:1)}}
$('#mm-dd').addEventListener('input',function(e){if(e.target.id!=='mm-pq')return;var q=e.target.value.trim().toLowerCase();$('#mm-pr').innerHTML=q?Object.keys(CO).map(function(s){return CO[s]}).filter(function(c){return c.i.length&&PF.indexOf(c.s)<0&&(c.n+' '+c.k).toLowerCase().indexOf(q)>=0}).slice(0,6).map(function(c){return corow(c).replace('data-co=','data-pa=')}).join('')||'<p style="margin:8px 0">No places here for that name.</p>':''});
$('#mm-dd').addEventListener('keydown',function(e){if(e.target.id==='mm-pq'&&e.key==='Enter'){var b=$('#mm-pr [data-pa]');if(b)b.click()}});
/* -- the time machine: Esri Wayback. Each picture carries the day its photograph was taken -- */
var TMK={refinery:1,lng:1,mine:1,steel:1,coal:1,power:1,fab:1,port:1,air:1,store:1},WBI={},TM={k:0,t:0};Q.wb.forEach(function(w,i){WBI[w[0]]=i});
var WBU='https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/';
function js(u,ms){var c=new AbortController(),t=setTimeout(function(){c.abort()},ms||6000);return fetch(u,{signal:c.signal}).then(function(r){return r.ok?r.json():null}).catch(function(){return null}).then(function(d){clearTimeout(t);return d})}
function tmfind(o){var z=Math.round(o.z)+1,n=1<<z,x=Math.floor((o.x+180)/360*n),y=Math.floor((180-ME(o.la))/360*n),got={},L=Q.wb.length,S=10,w=[];
 var walk=function(i,lo){if(i<lo)return Promise.resolve();return js(WBU+'MapServer/tilemap/'+Q.wb[i][0]+'/'+z+'/'+y+'/'+x).then(function(d){if(!d||!d.data||d.data[0]!==1)return;var r=(d.select||[Q.wb[i][0]])[0],j=WBI[r];if(j==null)return;got[j]=1;return walk(Math.min(j,i)-1,lo)})};
 for(var a=0;a<S;a++)w.push(walk(Math.floor(L*(a+1)/S)-1,Math.floor(L*a/S)));
 return Promise.all(w).then(function(){var yr={};Object.keys(got).map(Number).sort(function(a,b){return a-b}).forEach(function(j){yr[Q.wb[j][1].slice(0,4)]=j});return Promise.all(Object.keys(yr).map(function(y){var w=Q.wb[yr[y]],e=.01;return js('https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_'+w[1]+'/MapServer/identify?f=json&geometryType=esriGeometryPoint&sr=4326&tolerance=1&returnGeometry=false&imageDisplay=400,400,96&layers=all:'+(23-z)+'&geometry='+o.x+','+o.la+'&mapExtent='+[o.x-e,o.la-e,o.x+e,o.la+e].join(),4500).then(function(d){var f=d&&d.results&&d.results[0]&&d.results[0].attributes,s=f&&String(f.SRC_DATE);return s&&/^\d{8}$/.test(s)&&+f.SRC_RES<=2.5?[w[0],s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)]:null})}))}).then(function(a){var by={};a.filter(Boolean).sort(function(p,q){return p[1]<q[1]?-1:1}).forEach(function(v){by[v[1].slice(0,4)]=v});return Object.keys(by).sort().map(function(k){return by[k]})})}
/* the photographs of the archive are always Esri's, whatever lies under the map */
function credit(on){var e=$('.mm .ft .a');if(!credit.h)credit.h=e.textContent;e.textContent=on?'Imagery: Esri, Vantor, Earthstar Geographics':credit.h}
function tmopen(o){choose(null);dd(null);if(X.rp)replay(false);if(X.st)story(null);tmclean();var t=++TM.t;X.tm=o;TM.v=null;TM.k=0;box.classList.add('play');$('#mm-tm').classList.add('on','wait');credit(true);$('#mm-tn').textContent=o.n;$('#mm-td').textContent='Looking for photographs';$('#mm-ta').textContent=$('#mm-tz').textContent='';tmp(false);
 map.setMinZoom(0);map.flyTo({center:[o.x,o.la],zoom:o.z,offset:[0,phone()?-30:-20],speed:1.7,curve:1.4,maxDuration:3000});show();
 (o.v?Promise.resolve(o.v):tmfind(o)).then(function(v){if(TM.t!==t)return;$('#mm-tm').classList.remove('wait');if(v.length<2){$('#mm-td').textContent=v.length?'Only one photograph, '+tmd(v[0][1]):'No earlier photographs';$('#mm-tm').classList.add('one');return}
  $('#mm-tm').classList.remove('one');TM.v=v;v.forEach(function(x,j){map.addSource('tm'+j,{type:'raster',tiles:[WBU+'WMTS/1.0.0/default028mm/MapServer/tile/'+x[0]+'/{z}/{y}/{x}'],tileSize:256,maxzoom:Math.min(o.z+2,18)});map.addLayer({id:'tm'+j,type:'raster',source:'tm'+j,minzoom:9,layout:{visibility:j<2?'visible':'none'},paint:{'raster-opacity':0,'raster-opacity-transition':{duration:still?0:650},'raster-fade-duration':0}},'lane')});
  $('#mm-tr').max=v.length-1;$('#mm-ta').textContent=v[0][1].slice(0,4);$('#mm-tz').textContent=v[v.length-1][1].slice(0,4);tmset(0);if(!still)map.once('moveend',function(){if(TM.t===t)tmp(true)});if(!still&&!map.isMoving())tmp(true)})}
function tmd(s){return+s.slice(8)+' '+MON[+s.slice(5,7)-1]+' '+s.slice(0,4)}
/* the next picture stands ready below the one on show: the older one stays opaque beneath while the newer fades in */
function tmset(k){TM.k=k;TM.v.forEach(function(x,j){var id='tm'+j;if(Math.abs(j-k)<=2)map.setLayoutProperty(id,'visibility','visible');map.setPaintProperty(id,'raster-opacity',j<=k?1:0)});$('#mm-tr').value=k;$('#mm-td').textContent=tmd(TM.v[k][1])}
function tmp(on){TM.on=on;clearTimeout(TM.h);$('#mm-tm .pl').innerHTML=on?'<svg viewBox="0 0 14 14"><path d="M2 1h3.5v12H2zM8.5 1H12v12H8.500z"/></svg>':'<svg viewBox="0 0 14 14"><path d="M3 1l10 6-10 6z"/></svg>';$('#mm-tm .pl').setAttribute('aria-label',on?'Pause':'Play');if(!on||!TM.v)return;if(TM.k>=TM.v.length-1)tmset(0);var w=Date.now(),go=function(){if(!TM.on||!X.tm)return;var n=TM.k+1,s='tm'+n;if(n>=TM.v.length){tmp(false);return}map.setLayoutProperty(s,'visibility','visible');if((!map.isSourceLoaded(s)||Date.now()-w<1500)&&Date.now()-w<6000){TM.h=setTimeout(go,120);return}tmset(n);w=Date.now();TM.h=setTimeout(go,120)};TM.h=setTimeout(go,900)}
function tmclean(){clearTimeout(TM.h);TM.on=false;if(TM.v)TM.v.forEach(function(x,j){if(map.getLayer('tm'+j))map.removeLayer('tm'+j);if(map.getSource('tm'+j))map.removeSource('tm'+j)});TM.v=null}
function tmoff(){if(!X.tm)return;TM.t++;credit(false);tmclean();X.tm=null;$('#mm-tm').classList.remove('on','wait','one');box.classList.toggle('play',!!(X.rp||X.st));show();back()}
$('#mm-tm').onclick=function(e){if(e.target.closest('.pl')){if(TM.v)tmp(!TM.on)}else if(e.target.closest('.x2'))tmoff()};
$('#mm-tr').oninput=function(){if(!TM.v)return;tmp(false);tmset(+this.value)};
/* -- the buttons of the three -- */
function more(d,b){if(d.off){OFF={};OFF[d.off]=1;GD=d.g||null;offset2()}else if(d.gd){GD=d.gd;offset2(true)}
 else if(d.w){var i=IT[+d.w],on=!X.w;X.w=on?i:null;b.setAttribute('aria-pressed',on);b.textContent=on?'Turn it on':'Turn it off';$('#mm-w').innerHTML=on?wcard(i):'';show()}
 else if(d.pa){if(PF.indexOf(d.pa)<0)PF.push(d.pa);$('#mm-pq').value='';$('#mm-pr').innerHTML='';pre()}else if(d.px){PF=PF.filter(function(s){return s!==d.px});pre()}
 else if(d.tm){var p=IT[+d.tm];tmopen({n:p.n,x:p.x,la:p.la,z:p.t==='air'||p.t==='port'||p.t==='mine'?13.4:14.4,p:p})}else if(d.tq)tmopen(Q.tm[+d.tq]);else if(d.sea)dd(d.sea);else return false;return true}

/* -- cameras: the lists come when the menu is first opened; the map draws them as one more layer -- */
function camsv(){return'<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="'+CG+'" fill="'+CAMC+'"/></svg>'}
function campic(on){return pic(30,30,function(g){g.beginPath();g.arc(15,15,13,0,7);g.fillStyle=on?CAMC:'#0a0d11';g.fill();g.lineWidth=1.500;g.strokeStyle=on?'#0a0d11':CAMC;g.stroke();g.translate(7,7);g.fillStyle=on?'#0a0d11':CAMC;g.fill(new Path2D(CG))})}
function camadd(src,rows){rows.forEach(function(r){CAM.a.push({t:'cam',i:CAM.a.length,s:src,r:r,x:r[0],la:r[1],n:r[2],v:0})})}
function camdata(){map.getSource('cams').setData(FC(CAM.a.map(function(c){return{type:'Feature',geometry:{type:'Point',coordinates:[c.x,c.la]},properties:{i:c.i,s:c.s,l:c.s==='yt'?1:0}}})))}
function camload(cb){late('cams',function(){if(!CAM.ok){var d=window.MMCAMS;['yt'].concat(Object.keys(d).filter(function(k){return k!=='yt'})).forEach(function(k){if(CS[k])camadd(k,d[k])});
  map.addImage('cam',campic(0),{pixelRatio:RT});map.addImage('cam-on',campic(1),{pixelRatio:RT});map.addSource('cams',{type:'geojson',data:FC([])});
  map.addLayer({id:'cam-dot',type:'circle',source:'cams',paint:{'circle-radius':['interpolate',['linear'],['zoom'],1,1.400,6,2.400,11,4.500],'circle-color':CAMC,'circle-opacity':.85,'circle-stroke-width':['interpolate',['linear'],['zoom'],5,0,8,1],'circle-stroke-color':'#0a0d11'}});
  map.addLayer({id:'cam-icon',type:'symbol',source:'cams',layout:{'icon-image':'cam','icon-size':['interpolate',['linear'],['zoom'],1,.62,6,.8,12,1],'icon-allow-overlap':['step',['zoom'],false,13,true],'symbol-sort-key':['case',['==',['get','l'],1],0,1]}});
  camdata();CAM.ok=1;if(CAM.on.windy)camw()}cb()})}
function camw(){if(CAM.w||!P.late.camw)return;CAM.w=1;late('camw',function(){camadd('windy',window.MMCAMW);camdata();show();if(open==='c'){var st=$('#mm-dd').scrollTop;dd('c');$('#mm-dd').scrollTop=st}})}
/* the streams show from afar, the rest as points until the map is near; the chosen one is always an icon */
function camshow(on){if(!CAM.ok)return;on=on&&CAM.show;vis('cam-dot',on);vis('cam-icon',on);if(!on)return;var ks=Object.keys(CAM.on).filter(function(k){return CAM.on[k]}),key=ks.join()+'|'+CAM.sel;if(CAM.f===key)return;CAM.f=key;
 var src=['in',['get','s'],['literal',ks]],me=['==',['get','i'],CAM.sel];map.setFilter('cam-dot',['all',src,['==',['get','l'],0],['<',['zoom'],11],['!',me]]);map.setFilter('cam-icon',['any',me,['all',src,['any',['==',['get','l'],1],['>=',['zoom'],11]]]]);map.setLayoutProperty('cam-icon','icon-image',['case',me,'cam-on','cam'])}
function camhit(p,r){if(!CAM.ok||!CAM.show||last['vcam-icon']==='none')return null;var f=map.queryRenderedFeatures([[p.x-r,p.y-r],[p.x+r,p.y+r]],{layers:['cam-icon','cam-dot']})[0];return f?CAM.a[f.properties.i]:null}
function cpan(){if(!CAM.ok){camload(function(){CAM.show=1;if(open==='c')dd('c');show()});return'<p style="margin:10px 0 4px">Loading the cameras</p>'}
 CAM.show=1;var row=function(k){var n=k==='windy'?CAM.n.windy:CAM.a.filter(function(c){return c.s===k}).length;return n?'<button class="rw" role="switch" aria-checked="'+!!CAM.on[k]+'" data-cs="'+k+'">'+camsv()+'<b><span data-i18n-run>'+CS[k].n+'</span> <small class="n" style="display:inline;margin-left:4px">'+nf(n)+'</small></b><span class="sw"></span></button>':''};
 var h='<h2>Show on the map</h2>'+row('yt')+row('windy')+'<h2>Traffic and road cameras, a picture every few minutes</h2>'+Object.keys(CS).filter(function(k){return k!=='yt'&&k!=='windy'}).map(row).join('');
 var ks=Object.keys(CK).filter(function(k){return CAM.a.some(function(c){return c.s==='yt'&&c.r[4]===k})});if(ks.indexOf(CAM.k)<0)CAM.k=ks[0];
 if(ks.length)h+='<h2>Live now, by what they watch</h2><div class="ch">'+ks.map(function(k){return'<button data-ck="'+k+'" aria-pressed="'+(k===CAM.k)+'">'+CK[k]+'</button>'}).join('')+'</div>'+CAM.a.filter(function(c){return c.s==='yt'&&c.r[4]===CAM.k}).map(function(c){return'<button class="rw" data-cam="'+c.i+'">'+camsv()+'<b translate="no">'+esc(c.n)+'<small>'+esc(c.r[5])+'</small></b><span></span></button>'}).join('');
 return h+'<p class="s" style="margin-top:12px">Each camera is played from its own source. Nothing is recorded or kept here.</p>'}
function camsrc(o){var r=o.s==='fi'?o.r[3].split('.')[o.v||0]:o.r[3];return CS[o.s].im(r)+(o.s==='nyc'||o.s==='ca'||o.s==='wa'||o.s==='hk'||o.s==='nz'?'?t='+Math.floor(Date.now()/6e4):'')}
function camcard(o){var q=CS[o.s],r=o.r,live=o.s==='yt',m,u,by=q.by,fr='allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="'+esc(o.n)+'"';
 if(live){m='<iframe src="https://www.youtube-nocookie.com/embed/'+r[3]+'?autoplay=1&mute=1&playsinline=1&rel=0" '+fr+'></iframe>';u='https://www.youtube.com/watch?v='+r[3];by='YouTube, '+esc(r[5])}
 else if(o.s==='windy'){m='<iframe src="https://webcams.windy.com/webcams/public/embed/player/'+r[3]+'/'+(r[4]?'live':'day')+'" '+fr+'></iframe>';u=q.u(r[3])}
 else if(o.s==='tfl'){u=q.im(r[3]);m='<video src="'+u.replace(/jpg$/,'mp4')+'" poster="'+u+'" autoplay muted loop playsinline></video>'}
 else if(o.s==='sg'){m='<img alt="" hidden>';u='https://onemotoring.lta.gov.sg/content/onemotoring/home/driving/traffic_information/traffic-cameras.html'}
 else{u=camsrc(o);m='<img src="'+u+'" alt="" referrerpolicy="no-referrer">'}
 var vs=o.s==='fi'?r[3].split('.'):[];
 return'<button class="cx" data-cx=\"1\" aria-label="Enlarge" aria-pressed="false"><svg viewBox="0 0 16 16"><path class="a" d="M9.5 2H14v4.5M14 2L9.2 6.8M6.5 14H2V9.5M2 14l4.8-4.8"/><path class="b" d="M13.5 6.8H9.2V2.5M9.2 6.8L14 2M2.5 9.2h4.3v4.3M6.8 9.2L2 14"/></svg></button><div class="ty">'+camsv()+'<span data-i18n-run>'+(live?CK[r[4]]:q.o)+'</span>'+(live||o.s==='windy'&&r[4]?'<span class="lv" data-i18n-run>Live</span>':'')+'</div><h2 translate="no">'+esc(o.n)+'</h2><p style="margin-top:4px"'+(live?' translate="no"':' data-i18n-run')+'>'+(live?esc(r[5]):q.n)+'</p><div class="cam">'+m+'<p class="s" hidden>No picture from the source just now.</p></div>'
 +(vs.length>1?'<div class="ch">'+vs.map(function(v,j){return'<button data-cv="'+j+'" aria-pressed="'+(j===(o.v||0))+'">View '+(j+1)+'</button>'}).join('')+'</div>':'')
 +'<p class="s cr"><span'+(live?' translate="no"':'')+'>'+by+'</span><a href="'+esc(u)+'" target="_blank" rel="noopener">Open at the source</a></p>'+near(o)}
/* a picture is asked again every minute while its card is open; Singapore's changes address, so its list is asked first */
function camrun(o){CAM.sel=o.i;CAM.f=null;var c=$('#mm-cd'),im=c.querySelector('.cam img'),no=c.querySelector('.cam .s');if(!im)return;im.onerror=function(){im.hidden=true;no.hidden=false};im.onload=function(){im.hidden=false;no.hidden=true};
 var go=function(){if(X.cam!==o)return;if(o.s==='sg')js('https://api.data.gov.sg/v1/transport/traffic-images').then(function(d){var f=d&&d.items&&d.items[0]&&d.items[0].cameras.filter(function(q){return q.camera_id===o.r[3]})[0];if(X.cam!==o)return;if(f&&/^https:\/\/images\.data\.gov\.sg\//.test(f.image))im.src=f.image;else im.onerror()});else im.src=camsrc(o)};
 if(o.s==='sg')go();CAM.t=setInterval(go,6e4)}
/* Enlarge: the camera takes the whole map of its window, or of its pane in Split screen, under one line with its name */
function cambig(on){var c=$('#mm-cd'),b=c.querySelector('.cx');c.classList.toggle('big',!!on);if(b){b.setAttribute('aria-pressed',!!on);b.setAttribute('aria-label',on?'Back to the map':'Enlarge')}}
function camstop(){clearInterval(CAM.t);$('#mm-cd').classList.remove('big');if(CAM.sel<0)return;CAM.sel=-1;CAM.f=null;var m=$('#mm-cd .cam');if(m)m.innerHTML=''}

window.AndraMap={map:map,hit:hit,X:X,EV:EV,CO:CO,CT:CT,off:function(){return offcalc()},shk:function(){return SHK},ST:ST};
})();
