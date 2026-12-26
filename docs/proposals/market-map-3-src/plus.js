/* ==== sketch 5: now, close a strait, owners, replay, countries, stories, follow, save ==== */
var Q=window.MMPLUS,X={co:null,ct:null,shut:{},rp:null,st:null,pt:null},FOL={},EVC='#ff9bd0';
/* -- whose each place is, and where -- */
var CO={},CT={},OWN={refinery:5,lng:5,mine:9,steel:5,coal:5,power:6,fab:5,field:5,store:5,plat:5};
Object.keys(Q.co).forEach(function(s){var c=Q.co[s];CO[s]={s:s,n:c[0],k:c[1],re:new RegExp(c[2],'i'),px:c[3],ch:c[4],page:c[5],i:[]}});
Object.keys(Q.ct).forEach(function(k){CT[k]=Object.assign({k:k,i:[]},Q.ct[k])});
IT.forEach(function(i){var f=OWN[i.t]!=null&&i.d[OWN[i.t]];i.o=[];if(f)for(var s in CO)if(CO[s].re.test(f)){CO[s].i.push(i);i.o.push(CO[s])}
 if(i.t!=='strait'&&i.t!=='ship')String(i.d[3]).split(', ').forEach(function(n){var c=CT[Q.iso[n]];if(c)c.i.push(i)})});
var ORD=['refinery','lng','field','plat','store','mine','coal','steel','power','fab','port','air','exch','cbank'];
function cnt(a){var n={};a.forEach(function(i){n[i.t]=(n[i.t]||0)+1});return ORD.filter(function(k){return n[k]}).map(function(k){return[n[k]===1?K[k].o:K[k].n,nf(n[k]),k]})}
function cap(a){var b=0,l=0,seen={};a.forEach(function(i){var q=i.t+i.x.toFixed(3)+i.la.toFixed(3);if(seen[q])return;seen[q]=1;if(i.t==='refinery')b+=i.d[4]||0;if(i.t==='lng'&&i.d[7]==='LNG'&&/^Op/.test(i.d[6]))l+=i.d[4]||0});return{b:b,l:l}}
function top(a,n){return a.slice().sort(function(x,y){return x.r-y.r}).slice(0,n)}
function box4(a){var b=[180,85,-180,-60];a.forEach(function(p){b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1])});if(b[2]-b[0]<1.5){b[0]-=1;b[2]+=1}if(b[3]-b[1]<1.5){b[1]-=1;b[3]+=1}return b}
function plural(n,k){return nf(n)+' '+(n===1?K[k].o:K[k].n).replace(/^[A-Z](?![A-Z])/,function(c){return c.toLowerCase()})}
/* -- now: what is close to each event -- */
var EV=Q.ev.map(function(e,i){e.i=i;e.r=e.k==='storm'?300:e.k==='volc'?100:e.m>=7?300:e.m>=6?200:100;e.near=IT.filter(function(j){return j.t!=='ship'&&Math.abs(j.la-e.p[1])<4&&km([j.x,j.la],e.p)<=e.r});e.what=e.k==='quake'?'Earthquake':e.k==='storm'?'Storm':'Volcano';return e}).sort(function(a,b){return b.near.length-a.near.length||b.t-a.t});
function ago(t){var h=Math.round((Q.at-t)/36e5);return h<1?'now':h<48?h+' h ago':Math.round(h/24)+' days ago'}
function esv(k){return'<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="'+EG[k]+'" fill="none" stroke="'+EVC+'" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'}
function erow(e){return'<button class="rw" data-ev="'+e.i+'">'+esv(e.k)+'<b>'+esc(e.n)+(e.w?', '+esc(e.w):'')+'<small>'+ago(e.t)+(e.near.length?', '+plural(e.near.length,'port').replace(/ports?$/,e.near.length===1?'place':'places')+' within '+e.r+' km':'')+'</small></b></button>'}
function npan(){var a=EV.filter(function(e){return e.near.length}),b=EV.filter(function(e){return!e.near.length}),f=Object.keys(FOL);
 return(a.length?'<h2>Close to something on the map</h2>'+a.map(erow).join(''):'<p style="margin:8px 0">Nothing on the map has an earthquake, a storm or an erupting volcano near it.</p>')+
 (b.length?'<details><summary><span>Elsewhere, '+b.length+'</span>'+CV+'</summary><div>'+b.map(erow).join('')+'</div></details>':'')+
 '<button class="rw" role="switch" aria-checked="'+!!X.heat+'" data-heat="1"><svg class="i" viewBox="0 0 16 16"><circle cx="8" cy="8" r="4" fill="#ff8a3c"/></svg><b>Heat seen from space<small>Fires and gas flares, last 24 hours</small></b><span class="sw"></span></button>'+
 (f.length?'<h2>You follow</h2>'+f.map(function(k){return row(IT[+k])}).join(''):'')+
 '<p class="s" style="margin-top:12px">USGS, magnitude 5 or more, last seven days. NASA EONET: storms and volcanoes. NASA FIRMS: heat.</p>'}
function evcard(e){var c=cap(e.near),h='<div class="ty">'+esv(e.k)+'<span>'+e.what+'</span></div><h2>'+esc(e.n)+'</h2>'+(e.w?'<p style="margin-top:4px">'+esc(e.w)+'</p>':'');
 h+=rows([['When',ago(e.t)],['Depth',e.z?e.z+' km':''],['Wind',e.m&&e.k==='storm'?e.m+' km/h':''],['Refining within '+e.r+' km',c.b?nf(c.b)+' barrels a day':''],['LNG within '+e.r+' km',c.l?nf(c.l,1)+' million tonnes a year':'']]);
 h+=e.near.length?sec('Within '+e.r+' km',e.near.map(function(j){return[km([j.x,j.la],e.p),j]}).sort(function(a,b){return a[0]-b[0]}).slice(0,12).map(function(r){return row(r[1],nf(r[0])+' km')}).join('')+(e.near.length>12?'<p class="s">And '+(e.near.length-12)+' more.</p>':''),1):'<p style="margin-top:10px">Nothing on the map within '+e.r+' km.</p>';
 return h+'<p class="s" style="margin-top:12px">'+(e.k==='quake'?'USGS':'NASA EONET')+'. Being near is not being hit: it says where to look.</p>'}
/* -- a sheet that is not a place: an event, a company, a country -- */
var CX='<button class="x" aria-label="Close"><svg viewBox="0 0 14 14"><path d="M1 1l12 12M13 1L1 13"/></svg></button>';
function sheet(kind,o,stay){clearTimeout(qT);$('#mm-q').value='';dd(null);tip(null);var was=kind!=='off'&&X.off;X.co=X.ct=X.ev=X.off=null;X[kind]=o;if(kind==='off')X.offk=o;sel={t:'x',x:0,la:0,n:o.n};var c=$('#mm-cd');box.classList.add('has');c.innerHTML=CX+(kind==='co'?cocard(o):kind==='ct'?ctcard(o):kind==='off'?offcard():evcard(o));if(was)c.insertAdjacentHTML('beforeend','');if(was){var bb=document.createElement('button');bb.className='bk';bb.dataset.bk='off';bb.textContent='\u2039 '+offn();c.insertBefore(bb,c.children[1])}c.scrollTop=0;c.classList.add('on');
 if(!stay){if(kind==='off'){var hm=home();room();map.easeTo({center:[wideC(),phone()?0:hm.center[1]],zoom:Math.min(hm.zoom,phone()?.35:hm.zoom),duration:900})}else if(kind==='co')fitb(box4(o.i.map(function(i){return[i.x,i.la]})));else if(kind==='ct')fitb(box4(big2(o)));else fly(e2(o),Math.max(Z(o.k==='storm'?22:60),zmin()))}show()}
function e2(o){return o.p}
function big2(o){var m=o.g[0],s=0;o.g.forEach(function(p){var b=box4(p[0]),a=(b[2]-b[0])*(b[3]-b[1]);if(a>s&&b[2]-b[0]<200){s=a;m=p}});return m[0]}
function cocard(o){var a=cap(o.i);return'<div class="ty"><span>Company</span></div><h2 translate="no">'+esc(o.n)+'</h2><p style="margin-top:4px" translate="no">'+esc(o.k)+'</p>'+
 (o.px?'<p class="bg n"><span>'+esc(o.px)+'</span><small class="'+(o.ch[0]==='+'?'up':/^[\u2212-]/.test(o.ch)?'down':'')+'">'+esc(o.ch)+'</small></p>':'')+
 rows(cnt(o.i).map(function(r){return[r[0],r[1]]}).concat([['Refining, whole plants',a.b?nf(a.b)+' barrels a day':'']]))+(o.page?'<a class="go" href="../companies/'+o.s+'/">Open its page</a>':'')+
 sec('Its places here',top(o.i,14).map(function(i){return row(i)}).join('')+(o.i.length>14?'<p class="s">And '+(o.i.length-14)+' more, on the map.</p>':''),1)+
 '<p class="s" style="margin-top:12px">Owner or operator as each source names it, whole or in part. A later sale may not show.'+(o.px?' Last close.':'')+'</p>'}
var TH=['','1st','2nd','3rd','4th','5th'];
function ctcard(o){var a=cap(o.i);return'<div class="ty"><span>Country</span></div><h2 translate="no">'+esc(land(o.n))+'</h2>'+'<div class="ch" style="padding-top:10px"><button data-off="'+o.k+'">Turn it off</button></div>'+big1('$'+(o.t>=1000?nf(o.t/1000,2)+' trillion':nf(o.t,o.t<10?1:0)+' billion'),'of goods sold abroad, 2024')+
 '<details open><summary><span>What it sells</span>'+CV+'</summary><div>'+rows(o.x.map(function(x){return[esc(x[0])+(x[2]?'<small>'+TH[x[2]]+' in the world, '+Math.round(x[3]*100)+'%</small>':''),'$'+(x[1]>=1?nf(x[1],x[1]<10?1:0)+' billion':nf(x[1]*1000)+' million')]}))+'</div></details>'+
 sec('To whom',rows(o.d.map(function(x){return[land(esc(x[0])),Math.round(x[1]*100)+'%']})),1)+
 (o.i.length?sec('On the map',rows(cnt(o.i).map(function(r){return[r[0],r[1]]}).concat([['Refining',a.b?nf(a.b)+' barrels a day':''],['LNG, in service',a.l?nf(a.l,1)+' million tonnes a year':'']])))+sec('Its largest places',top(o.i,10).map(function(i){return row(i)}).join('')):'')+
 '<p class="s" style="margin-top:12px">CEPII, BACI 2024, from UN Comtrade.</p>'}
/* -- close a strait: every trade route again, by water, without it -- */
var PSN={Hormuz:'ormuz','Suez Canal':'suez','Panama Canal':'panama','Bab el-Mandeb':'babalmandab',Malacca:'malacca',Gibraltar:'gibraltar',Bosporus:'bosporus',Sunda:'sunda'},SHK=null;
function shutn(){return Object.keys(X.shut).filter(function(k){return X.shut[k]})}
function shock(cb){var k=shutn();if(!k.length){SHK=null;cb&&cb();return}net(function(){var s={};k.forEach(function(q){s[q]=1});SHK=PI.filter(function(o){return o.t==='sea'}).map(function(o){var b=o.base||(o.base=sea(o.d.p,o.d.q));if(!k.some(function(q){return b.k[q]}))return null;var z=sea(o.d.p,o.d.q,s);return{o:o,x:z?z.km-b.km:null,g:z?line('sea','','',o.d,'',{},[z.f]).g:null}}).filter(Boolean).sort(function(a,b){return(a.x==null?-1:0)-(b.x==null?-1:0)||(b.x||0)/b.o.d.kn-(a.x||0)/a.o.d.kn});cb&&cb()})}
function shuthtml(){if(!SHK)return'';var no=SHK.filter(function(r){return r.x==null}).length,lo=SHK.length-no,n=PI.filter(function(o){return o.t==='sea'}).length;
 return SHK.length?'<p class="bg n"><span>'+SHK.length+'</span><small>of '+n+' trade routes change</small></p><p style="margin:0 0 6px">'+[lo?lo+(lo===1?' goes':' go')+' the long way':'',no?no+(no===1?' has':' have')+' no way out by sea':''].filter(Boolean).join(', ')+'.</p>'+SHK.map(function(r){return row(r.o,r.x==null?'No way':'+'+days(r.x,r.o.d.kn).toFixed(1)+' days')}).join(''):'<p style="margin:8px 0">None of the '+n+' trade routes here goes through it.</p>'}
function seatab(a){return'<div class="ch"><button data-sea="s" aria-pressed="'+(a==='s')+'">Straits</button><button data-sea="r" aria-pressed="'+(a==='r')+'">Route</button></div>'}
function xpan(){return seatab('s')+'<button class="cv" data-play="1">Play the last year</button><h2>Close a strait</h2><div class="ch">'+Object.keys(PS).map(function(k){return'<button data-sh="'+k+'" aria-pressed="'+!!X.shut[k]+'">'+PS[k]+'</button>'}).join('')+'</div><div id="mm-sh">'+shuthtml()+'</div>'}
function reshut(){shock(function(){var e=$('#mm-sh');if(e)e.innerHTML=shuthtml();document.querySelectorAll('[data-sh]').forEach(function(b){b.setAttribute('aria-pressed',!!X.shut[b.dataset.sh])});pill();$('#mm-dd').classList.toggle('rt',open==='s'&&!!shutn().length);show()})}
function pill(){var k=shutn(),p=$('#mm-pl');p.classList.toggle('on',!!k.length&&!X.rp&&!X.st);box.classList.toggle('pl-on',p.classList.contains('on'));p.innerHTML='<span>Closed: <b>'+k.map(function(q){return PS[q]}).join(', ')+'</b></span><button data-open="1">Open '+(k.length>1?'them':'it')+'</button>'}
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
 if(!X.st){choose(null);dd(null)}var q=ST[s],l=q.l||(q.l=q.f()),e=l[i],o=e[0];X.st=[s,i];X.pt=null;X.ct=null;WAY=null;box.classList.add('play');pill();
 var c=$('#mm-st');c.innerHTML='<div class="k">'+l.map(function(_,j){return'<i'+(j<=i?' class="on"':'')+'></i>'}).join('')+'</div><h2>'+esc(e[1])+'</h2><p>'+esc(e[2])+'</p><div class="b"><button data-st="x">Close</button>'+(i?'<button data-st="'+(i-1)+'">Back</button>':'')+(i<l.length-1?'<button data-st="'+(i+1)+'">Next</button>':'<button data-st="e">Another</button>')+'</div>';c.classList.add('on');
 var pad={left:60,right:60,top:140,bottom:phone()?230:230},go=function(b,z){var v=map.cameraForBounds([[b[0],b[1]],[b[2],b[3]]],{padding:pad,maxZoom:z||9});if(v)map.flyTo({center:v.center,zoom:v.zoom,speed:1.3,curve:1.4,maxDuration:3200})};
 if(o.ct){X.ct=o.ct;go(box4(big2(o.ct)),5)}else if(o.g){WAY={g:o.g,b:o.b,c:pcol(o)};room();go(o.b)}else{X.pt=o;var z=o.t==='strait'?6.4:Math.min(fit(o),TL.z-1,14);ahead([o.x,o.la],z);map.flyTo({center:[o.x,o.la],zoom:z,offset:[0,-70],speed:1.4,curve:1.4,maxDuration:3600})}show()}
/* -- explore: countries, companies, stories -- */
var TAB='Turn off';
function epan(){var h='<div class="ch">'+['Turn off','Then and now','Stories','Countries','Companies'].map(function(t){return'<button data-tab="'+t+'" aria-pressed="'+(t===TAB)+'">'+t+'</button>'}).join('')+'</div>';
 if(TAB==='Turn off')return h+offpan();if(TAB==='Then and now')return h+Q.tm.map(function(s,i){return'<button class="rw" data-tq="'+i+'"><b>'+esc(s.n)+'<small>'+s.s+'</small></b><span class="n">'+s.v[0][1].slice(0,4)+' to '+s.v[s.v.length-1][1].slice(0,4)+'</span></button>'}).join('');
 if(TAB==='Stories')return h+ST.map(function(s,i){return'<button class="rw" data-sy="'+i+'"><b>'+s.n+'<small>'+s.s+'</small></b></button>'}).join('');
 if(TAB==='Countries')return h+'<h2>Goods sold abroad, 2024</h2>'+Object.keys(CT).map(function(k){return CT[k]}).sort(function(a,b){return b.t-a.t}).map(ctrow).join('');
 return h+'<h2>Places on the map</h2>'+Object.keys(CO).map(function(k){return CO[k]}).filter(function(c){return c.i.length}).sort(function(a,b){return b.i.length-a.i.length}).map(corow).join('')}
function ctrow(c){return'<button class="rw" data-ct="'+c.k+'"><b translate="no">'+esc(land(c.n))+'</b><span class="n">$'+(c.t>=1000?nf(c.t/1000,1)+' tn':nf(c.t,c.t<10?1:0)+' bn')+'</span></button>'}
function corow(c){return'<button class="rw" data-co="'+c.s+'"><b translate="no">'+esc(c.n)+'<small>'+esc(c.k)+'</small></b><span class="n">'+c.i.length+'</span></button>'}
function xfind(q){var m=function(s){s=s.toLowerCase();return s.indexOf(q)===0||s.indexOf(' '+q)>=0},a=Object.keys(CT).map(function(k){return CT[k]}).filter(function(c){return m(c.n)||m(land(c.n))}).slice(0,3),b=Object.keys(CO).map(function(k){return CO[k]}).filter(function(c){return c.i.length&&(m(c.n)||c.k.toLowerCase()===q)}).slice(0,3);return a.map(ctrow).join('')+b.map(corow).join('')}
/* -- what the card of a place gains -- */
function choose(i,stay){var keep=i&&(X.co||X.ct||X.ev),k=X.co?'co':X.ct?'ct':'ev';if(!i){X.co=X.ct=X.ev=X.off=null;OFF={}}if(X.tm&&i)tmoff();if(X.st&&i)story(null);if(X.rp&&i)replay(false);choose0(i,stay);if(!i||i.g)return;var c=$('#mm-cd');
 if(keep){var b=document.createElement('button');b.className='bk';b.dataset.bk=k;b.textContent='\u2039 '+(k==='ct'?land(X.ct.n):X[k].n);c.insertBefore(b,c.children[1])}
 if(i.t==='ship')return;var h='';if(i.o&&i.o.length)h+=sec('Listed owner',i.o.map(corow2).join(''),1);
 h+='<div class="ch" style="padding-top:12px">'+(i.t==='strait'&&PSN[i.d.nm]?'<button data-sh="'+PSN[i.d.nm]+'" aria-pressed="'+!!X.shut[PSN[i.d.nm]]+'">Close it</button>':'')+(TMK[i.t]?'<button data-tm="'+i.i+'">Go back in time</button>':'')+(weigh(i)?'<button data-w="'+i.i+'" aria-pressed="false">Turn it off</button>':'')+'<button data-fo="'+i.i+'" aria-pressed="'+!!FOL[i.i]+'">'+(FOL[i.i]?'Following':'Follow')+'</button></div><p class="s" id="mm-fn"></p><div id="mm-w"></div>';
 var s=c.lastElementChild,d=document.createElement('div');d.innerHTML=h;c.insertBefore(d,c.querySelector('details')||s)}
function corow2(o){return'<button class="rw" data-co="'+o.s+'"><b translate="no">'+esc(o.n)+'<small>'+esc(o.k)+'</small></b><span class="n">'+(o.px?esc(o.px)+' <span class="'+(o.ch[0]==='+'?'up':/^[\u2212-]/.test(o.ch)?'down':'')+'">'+esc(o.ch)+'</span>':'')+'</span></button>'}
/* -- the picture: the map as it stands, signed -- */
function save(){map.once('render',function(){var W=cvs.width,H=cvs.height,c=document.createElement('canvas'),g=c.getContext('2d'),u=W/box.clientWidth;c.width=W;c.height=H;g.drawImage(cvs,0,0);var gr=g.createLinearGradient(0,H-90*u,0,H);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.85)');g.fillStyle=gr;g.fillRect(0,H-90*u,W,90*u);
  var im=[].filter.call(document.querySelectorAll('.site-header img'),function(e){return e.offsetParent&&e.naturalWidth})[0],x=22*u;if(im&&im.naturalWidth){var h=30*u,w=h*im.naturalWidth/im.naturalHeight;try{g.drawImage(im,x,H-46*u,w,h);x+=w+10*u}catch(e){}}
  g.fillStyle='#fff';g.textBaseline='middle';g.font='500 '+13*u+'px Inter,sans-serif';if('letterSpacing'in g)g.letterSpacing=2.6*u+'px';g.fillText('ANDRA MARKETS',x,H-30*u);if('letterSpacing'in g)g.letterSpacing='0px';g.textAlign='right';g.fillStyle='#d5d9db';g.font='400 '+11*u+'px Inter,sans-serif';var d=new Date();g.fillText($('.mm .ft .a').textContent+'. '+d.getUTCDate()+' '+MON[d.getUTCMonth()]+' '+d.getUTCFullYear(),W-22*u,H-30*u);
  c.toBlob(function(b){if(!b)return;var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='andra-market-map.png';a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},4000)},'image/png')});map.triggerRepaint()}
/* -- what is drawn: the base first, then what the mode asks for -- */
function show(){show0();if(!ready)return;var pf=open==='p'&&PF.length,ids=pf?pfi():null,play=!!(X.rp||X.tm||X.off),sh=SHK&&!play&&!foc()&&!X.co&&!X.ct;
 if(X.co)ids=X.co.i;else if(X.ct&&!X.st)ids=X.ct.i;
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
 if(X.heat&&!X.hs){X.hs=1;map.getSource('heat').setData(FC(Q.heat.p.map(function(p){return{type:'Feature',geometry:{type:'Point',coordinates:[p[0],p[1]]},properties:{w:p[2]}}})))}vis('heat',!!X.heat&&!play)}
/* -- hands -- */
function extra(d,b){if(more(d,b))return true;if(d.ev!=null){sheet('ev',EV.filter(function(e){return e.i===+d.ev})[0])}else if(d.co){sheet('co',CO[d.co])}else if(d.ct){sheet('ct',CT[d.ct])}else if(d.bk){if(d.bk==='off')OFF=X.offs||OFF;sheet(d.bk,d.bk==='off'?X.offk:X[d.bk])}
 else if(d.heat){X.heat=!X.heat;b.setAttribute('aria-checked',X.heat);show()}else if(d.tab){TAB=d.tab;var o=$('#mm-dd');o.innerHTML=epan();o.scrollTop=0}else if(d.sy)story(+d.sy,0)
 else if(d.sh){var was=X.shut[d.sh];X.shut[d.sh]=!was;if(open!=='s'){choose(null);if(!was){dd('s');var h=home();map.easeTo({center:h.center,zoom:h.zoom,duration:900})}}else if(!was&&map.getZoom()>home().zoom+.6){var h2=home();map.easeTo({center:h2.center,zoom:h2.zoom,duration:900})}reshut()}
 else if(d.play)replay(true);else if(d.fo){if(FOL[d.fo])delete FOL[d.fo];else FOL[d.fo]=1;var on=!!FOL[d.fo];b.setAttribute('aria-pressed',on);b.textContent=on?'Following':'Follow';$('#mm-fn').textContent=on?(IT[+d.fo].t==='strait'?'An email if its ships a day fall by a fifth in a week, or if a storm or an earthquake comes near.':'An email if a storm or an earthquake comes near.'):''}
 else return false;return true}
function inside(p){return inside1(p)||inside1([p[0]+360,p[1]])||inside1([p[0]-360,p[1]])}
function inside1(p){for(var k in CT){var g=CT[k].g;for(var i=0;i<g.length;i++){var r=g[i][0],c=false;for(var a=0,b=r.length-1;a<r.length;b=a++)if((r[a][1]>p[1])!==(r[b][1]>p[1])&&p[0]<(r[b][0]-r[a][0])*(p[1]-r[a][1])/(r[b][1]-r[a][1])+r[a][0])c=!c;if(c)return CT[k]}}return null}
$('#mm-pl').onclick=function(e){if(e.target.closest('[data-open]')){X.shut={};reshut()}};
$('#mm-st').onclick=function(e){var b=e.target.closest('[data-st]');if(!b)return;var v=b.dataset.st;if(v==='x')story(null);else if(v==='e'){story(null);TAB='Stories';dd('e')}else story(X.st[0],+v)};
$('#mm-rp').onclick=function(e){if(e.target.closest('.pl'))rpp(!RP.on);else if(e.target.closest('.x2'))replay(false)};
$('#mm-rr').max=N-1;$('#mm-rr').oninput=function(){rpp(false);RP.d=+this.value;RP.l=null;rpd()};
$('#mm-sv').onclick=save;$('#mm-ms').onclick=function(){tool('d')};
$('.mm .bar .bd').textContent=EV.filter(function(e){return e.near.length}).length||'';
