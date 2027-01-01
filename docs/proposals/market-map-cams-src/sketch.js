/* Market Map, Cameras: a sketch for the owner's approval, drawn over the real page (nothing here ships).
   It expects window.MMCAMS (the lists tools/cams_data.py keeps, by source) and window.AndraMap. */
(function(){
var map=AndraMap.map,C=window.MMCAMS,HUE='#e58cff',$=function(q){return document.querySelector(q)};
var SRC={
 yt:{n:'Live streams',o:'Live stream',by:'YouTube'},
 tfl:{n:'London',o:'Traffic camera',by:'Transport for London, Open Government Licence',img:function(r){return'https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/'+r+'.jpg'}},
 nyc:{n:'New York',o:'Traffic camera',by:'New York City Department of Transportation',img:function(r){return'https://webcams.nyctmc.org/api/cameras/'+r+'/image'}},
 ca:{n:'California',o:'Traffic camera',by:'Caltrans',img:function(r){var p=r.split('/');return'https://cwwp2.dot.ca.gov/data/d'+p[0]+'/cctv/image/'+p[1]+'/'+p[1]+'.jpg'}},
 wa:{n:'Washington State',o:'Traffic camera',by:'Washington State Department of Transportation',img:function(r){return'https://images.wsdot.wa.gov/'+r}},
 hk:{n:'Hong Kong',o:'Traffic camera',by:'Transport Department, Hong Kong',img:function(r){return'https://tdcctv.data.one.gov.hk/'+r+'.JPG'}},
 fi:{n:'Finland',o:'Road camera',by:'Fintraffic, CC BY 4.0',img:function(r){return'https://weathercam.digitraffic.fi/'+r.split('.')[0]+'.jpg'}},
 nz:{n:'New Zealand',o:'Traffic camera',by:'NZ Transport Agency',img:function(r){return'https://trafficnz.info/camera/'+r+'.jpg'}},
 sg:{n:'Singapore',o:'Traffic camera',by:'Land Transport Authority, Singapore'}};
var KIND={war:'Conflict',gov:'Government',city:'Cities',sea:'Ports and straits',air:'Airports and launch pads',rail:'Freight rail',fire:'Volcanoes'};
var G='M2 4.5h8.5v7H2zM11.5 7l3-2v6l-3-2z',all=[],f=[];
Object.keys(C).forEach(function(s){C[s].forEach(function(r){var i=all.length;all.push({s:s,r:r});f.push({type:'Feature',geometry:{type:'Point',coordinates:[r[0],r[1]]},properties:{i:i,live:s==='yt'?1:0}})})});
function pic(on){var c=document.createElement('canvas'),R=2;c.width=c.height=30*R;var g=c.getContext('2d');g.scale(R,R);g.beginPath();g.arc(15,15,13,0,7);g.fillStyle=on?HUE:'#0a0d11';g.fill();g.lineWidth=1.5;g.strokeStyle=on?'#0a0d11':HUE;g.stroke();g.translate(7,7);g.fillStyle=on?'#0a0d11':HUE;g.fill(new Path2D(G));return g.getImageData(0,0,30*R,30*R)}
map.addImage('cam',pic(0),{pixelRatio:2});map.addImage('cam-on',pic(1),{pixelRatio:2});
map.addSource('cams',{type:'geojson',data:{type:'FeatureCollection',features:f}});
map.addLayer({id:'cam-dot',type:'circle',source:'cams',filter:['==',['get','live'],0],maxzoom:11,paint:{'circle-radius':['interpolate',['linear'],['zoom'],1,1.4,6,2.4,11,4.5],'circle-color':HUE,'circle-opacity':.85,'circle-stroke-width':['interpolate',['linear'],['zoom'],5,0,8,1],'circle-stroke-color':'#0a0d11'}});
map.addLayer({id:'cam-icon',type:'symbol',source:'cams',filter:['any',['==',['get','live'],1],['>=',['zoom'],11]],layout:{'icon-image':['case',['==',['get','i'],-1],'cam-on','cam'],'icon-size':['interpolate',['linear'],['zoom'],1,.62,6,.8,12,1],'icon-allow-overlap':['step',['zoom'],false,13,true],'symbol-sort-key':['case',['==',['get','live'],1],0,1]}});
function sv(){return'<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="'+G+'" fill="'+HUE+'"/></svg>'}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
var css=document.createElement('style');css.textContent='.mm .cam{position:relative;margin:14px -20px 0;aspect-ratio:16/9;background:#000;overflow:hidden}.mm .cam iframe,.mm .cam img,.mm .cam video{position:absolute;inset:0;width:100%;height:100%;border:0;object-fit:cover}.mm .cam+.s{display:flex;justify-content:space-between;gap:12px}.mm .cam+.s a{color:var(--ink2);text-underline-offset:3px}.mm .lv{display:inline-flex;align-items:center;gap:6px;margin-left:auto;font-size:.75rem;color:var(--ink)}.mm .lv:before{content:"";width:7px;height:7px;border-radius:50%;background:'+HUE+'}';document.head.appendChild(css);
/* the bar's own button and its menu */
var b=document.createElement('button');b.type='button';b.setAttribute('aria-expanded','false');b.innerHTML='<span>Cameras</span><svg class="c" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4"/></svg>';$('.mm .bar').appendChild(b);
function menu(){var n=0,h='<h2>Show on the map</h2>';['yt'].concat(Object.keys(C).filter(function(s){return s!=='yt'})).forEach(function(s,j){if(j===1)h+='<h2>Traffic and road cameras, a picture every few minutes</h2>';n+=C[s].length;h+='<button class="rw" role="switch" aria-checked="true">'+sv()+'<b><span>'+SRC[s].n+'</span> <small class="n" style="display:inline;margin-left:4px">'+C[s].length.toLocaleString('en')+'</small></b><span class="sw"></span></button>'});
 h+='<h2>Live now, by what they watch</h2><div class="ch">'+Object.keys(KIND).map(function(k,j){return'<button aria-pressed="'+(j===0)+'">'+KIND[k]+'</button>'}).join('')+'</div>';
 C.yt.filter(function(r){return r[4]==='war'}).forEach(function(r){h+='<button class="rw" data-cam="'+all.findIndex(function(a){return a.r===r})+'">'+sv()+'<b>'+esc(r[2])+'<small>'+esc(r[5])+'</small></b><span></span></button>'});return h}
b.onclick=function(){var e=$('#mm-dd'),on=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',on);e.innerHTML=menu();e.classList.toggle('on',on);e.style.left=on?(b.getBoundingClientRect().left-200)+'px':''};
function card(i){var a=all[i],r=a.r,q=SRC[a.s],c=$('#mm-cd'),live=a.s==='yt',m;
 if(live)m='<iframe src="https://www.youtube-nocookie.com/embed/'+r[3]+'?autoplay=1&mute=1&playsinline=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" title="'+esc(r[2])+'"></iframe>';
 else if(a.s==='tfl')m='<video src="https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/'+r[3]+'.mp4" poster="'+q.img(r[3])+'" autoplay muted loop playsinline></video>';
 else m='<img src="'+q.img(r[3])+'" alt="">';
 c.innerHTML='<button class="x" aria-label="Close"><svg viewBox="0 0 14 14"><path d="M1 1l12 12M13 1L1 13"/></svg></button><div class="ty">'+sv()+'<span>'+(live?KIND[r[4]]+', live stream':q.o)+'</span>'+(live?'<span class="lv" style="margin-right:38px">Live</span>':'')+'</div><h2 translate="no">'+esc(r[2])+'</h2><p style="margin-top:4px">'+(live?'Streamed by '+esc(r[5]):q.n)+'</p><div class="cam">'+m+'</div><p class="s" style="margin-top:10px"><span>'+(live?'YouTube, '+esc(r[5]):q.by)+(live?'':'. A new picture every few minutes')+'</span><a href="#">Open at the source</a></p>';
 c.classList.add('on');document.querySelector('.mm').classList.add('has');map.setLayoutProperty('cam-icon','icon-image',['case',['==',['get','i'],i],'cam-on','cam']);map.setFilter('cam-icon',['any',['==',['get','live'],1],['>=',['zoom'],11],['==',['get','i'],i]])}
map.on('click','cam-icon',function(e){card(e.features[0].properties.i)});map.on('click','cam-dot',function(e){card(e.features[0].properties.i)});
$('#mm-cd').addEventListener('click',function(e){if(e.target.closest('.x')){$('#mm-cd').classList.remove('on')}});
window.CamSketch={card:card,all:all,find:function(s,t){return all.findIndex(function(a){return a.s===s&&a.r[2].indexOf(t)>=0})}};
})();
