import html,re,json,collections
S='/tmp/claude-0/s/200873879096/scratchpad/'
t=open(S+'dl/orbit/cix.html').read()
names={m[0]:(m[1],m[2]) for m in re.findall(r'\["([a-z0-9-]+)","((?:[^"\\]|\\.)*)","([^"]*)",\d',t)}
px={m[0]:(m[1],m[2]) for m in re.findall(r'href="([a-z0-9-]+)/">.{0,300}?data-label="Close">([^<]*)</td>.{0,60}?data-label="Day">(?:<span[^>]*>)?([^<]*)',t,re.S)}
print(len(names),len(px))
# owner as the sources write it -> the site's company page. Only the owner itself or a unit that carries its name; a sold or merged unit is left out.
T='''xom|exxon ?mobil|imperial oil
cvx|\\bchevron
shel-l|\\bshell\\b(?! petroleum development)
bp-l|\\bbp\\b
tte-pa|total ?energies|^total s
eni-mi|\\beni\\b
eqnr-ol|equinor
rep-mc|repsol
cop|conoco ?phillips
psx|phillips 66
mpc|marathon petroleum
vlo|valero
omv-vi|\\bomv\\b
601857-ss|china national petroleum|petrochina|\\bcnpc\\b
600028-ss|sinopec|china petrochemical|china petroleum & chem
2222-sr|saudi aramco
reliance-ns|reliance ind
petr4-sa|petrobras|petr[oó]leo brasileiro
lng|cheniere|sabine pass liq|corpus christi liq
vg|venture global
wds-ax|woodside
su|\\bsuncor
cnq|canadian natural
oxy|occidental|anadarko
apa|\\bapache\\b
bhp-ax|\\bbhp\\b
rio-l|rio tinto
vale3-sa|\\bvale s
glen-l|glencore
aal-l|anglo american(?! platinum)
anto-l|antofagasta (plc|minerals)
fcx|freeport-?mcmoran
nem|newmont|newcrest
b|barrick
aem|agnico
kgc|kinross
au|anglogold
gfi-jo|gold fields
scco|southern copper|southern peru
teck|\\bteck\\b
fm-to|first quantum
s32-ax|south32
fmg-ax|fortescue|\\bfmg\\b
mt-as|arcelormittal(?! nippon)
nue|nucor
stld|steel dynamics
clf|cleveland-cliffs
5401-t|nippon steel
5411-t|\\bjfe steel
005490-ks|\\bposco
tatasteel-ns|tata steel
jswsteel-ns|jsw steel
600019-ss|baoshan iron|baosteel
2002-tw|china steel corp
tka-de|thyssenkrupp steel
ssab-b-st|\\bssab
601899-ss|zijin
601088-ss|china shenhua
601600-ss|aluminium corporation of china|chalco
btu|peabody
cnr|core natural|consol pa
coalindia-ns|coalfields ltd
rwe-de|\\brwe\\b
aa|\\balcoa
kgh-wa|\\bkghm
bol-st|boliden
fres-l|fresnillo
lun-to|lundin mining
hbm|hudbay
paas|pan american silver|yamana
bvn|buenaventura
ssw-jo|sibanye
vedl-ns|vedanta
gmexicob-mx|grupo m[eé]xico
ccj|cameco
duk|duke energy
so|georgia power|alabama power
nee|florida power & light
d|virginia electric|dominion
ceg|exelon nuclear|constellation
etr|entergy
nrg|\\bnrg\\b
enel-mi|\\benel\\b(?!  ?russia|. russia)
9503-t|^kansai|kansai electric
2330-tw|\\btsmc
005930-ks|samsung electronics
000660-ks|sk hynix
intc|^intel$
mu|\\bmicron
gfs|globalfoundries
asml-as|\\basml
285a-t|kioxia
sndk|sandisk
6758-t|\\bsony
7203-t|\\btoyota\\b
9531-t|tokyo gas
9532-t|osaka gas
036460-ks|korea gas
epd|enterprise (products|crude)
kmi|kinder morgan
wmb|\\bwilliams\\b|transcontinental gas
et|energy transfer
enb|enbridge|texas eastern
trp|tc energy|transcanada
oke|\\boneok
tln|\\btalen
wti|w & t offshore|w&t offshore
talo|\\btalos'''
idx={'refinery':5,'lng':5,'mine':9,'steel':5,'coal':5,'power':6,'fab':5,'field':5,'store':5,'plat':5}
P=json.load(open('/home/user/andramarkets-site/data/market-map/places.json'))
out={};miss=[];NP={'2222-sr':('Saudi Aramco','2222.SR'),'petr4-sa':('Petrobras','PETR4.SA'),'lng':('Cheniere Energy','LNG'),'vg':('Venture Global','VG'),'wds-ax':('Woodside Energy','WDS.AX'),'su':('Suncor Energy','SU'),'bhp-ax':('BHP','BHP.AX'),'vale3-sa':('Vale','VALE3.SA'),'b':('Barrick','B'),'aem':('Agnico Eagle','AEM'),'kgc':('Kinross Gold','KGC'),'au':('AngloGold Ashanti','AU'),'scco':('Southern Copper','SCCO'),'teck':('Teck Resources','TECK'),'fm-to':('First Quantum Minerals','FM.TO'),'s32-ax':('South32','S32.AX'),'fmg-ax':('Fortescue','FMG.AX'),'600019-ss':('Baoshan Iron & Steel','600019.SS'),'lun-to':('Lundin Mining','LUN.TO'),'hbm':('Hudbay Minerals','HBM'),'paas':('Pan American Silver','PAAS'),'bvn':('Buenaventura','BVN'),'ssw-jo':('Sibanye-Stillwater','SSW.JO'),'vedl-ns':('Vedanta','VEDL.NS'),'gfs':('GlobalFoundries','GFS'),'036460-ks':('Korea Gas','036460.KS'),'wti':('W&T Offshore','WTI')}
for l in T.split('\n'):
    s,r=l.split('|',1)
    n=collections.Counter();R=re.compile(r,re.I)
    for k,i in idx.items():
        for x in P[k]:
            if x[i] and R.search(str(x[i])):n[k]+=1
    if s not in names:
        miss.append((s,sum(n.values())))
        if s in NP and n:out[s]=[NP[s][0],NP[s][1],r,'','',0]
        continue
    if n:out[s]=[names[s][0],names[s][1],r,*[html.unescape(v) for v in px[s]],1];pass
print('no page',miss)
json.dump(out,open(S+'x/co.json','w'),ensure_ascii=False,indent=0)
print(len(out))
