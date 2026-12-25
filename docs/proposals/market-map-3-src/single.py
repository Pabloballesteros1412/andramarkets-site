import re,base64,mimetypes
from pathlib import Path
R=Path('.');h=(R/'market-map/index.html').read_text()
uri=lambda p:'data:%s;base64,%s'%({'.woff2':'font/woff2','.webp':'image/webp'}.get(p.suffix) or mimetypes.guess_type(p.name)[0],base64.b64encode(p.read_bytes()).decode())
def css(p):
    t=p.read_text()
    def u(m):
        a=m[1].strip('"\'').split('?')[0].split('#')[0]
        if a.startswith('data:') :return m[0]
        q=(p.parent/a).resolve()
        return f'url({uri(q)})' if q.exists() and q.stat().st_size<120000 else 'url("data:,")'
    return re.sub(r'url\(([^)]*)\)',u,t)
h=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>','',h);h=re.sub(r'<link rel="(?:preload|expect|icon|apple-touch-icon|canonical|alternate|manifest)"[^>]*>','',h);h=re.sub(r'<script type="speculationrules">.*?</script>','',h,flags=re.S)
h=re.sub(r'<link rel="stylesheet" href="\.\./([^"?]+)[^>]*>',lambda m:'<style>'+css(R/m[1])+'</style>',h)
js=lambda t:'<script>'+t.replace('</script','<\\/script')+'</script>'
names=re.findall(r'<script src="([^"?]+)\?[^>]*defer></script>',h);h=re.sub(r'<script src="[^"]+"[^>]*></script>','',h)
out=[]
for n in names:
    if n=='data.js':out.append(js((R/'market-map/data.js').read_text()))
    elif n.endswith('market-map.js'):
        t=(R/'assets/market-map.js').read_text()
        t=t.replace("""var HERE = $('script[src*="data.js"]').src;""","").replace("function at(u) { return new URL(u, HERE).href; }","function at(u){return u}")
        t=re.sub(r"function late\(f,cb\)\{",r"function late(f,cb){return setTimeout(cb,0);",t)
        out+= [js((R/f'market-map/{x}.js').read_text()) for x in('lines','net','ships')]
        out.append(js("MMDATA.img.world="+repr(uri(R/'assets/map-world.jpg'))+";MMDATA.img.lanes="+repr(uri(R/'assets/map-lanes.webp'))));out.append(js(t))
    elif 'maplibre' in n:out.append(js((R/n[3:]).read_text()))
h=h.replace('</body>','\n'.join(out)+'</body>')
h=re.sub(r'src="\.\./(assets/[^"?]+)[^"]*"',lambda m:'src="'+uri(R/m[1])+'"',h);h=re.sub(r'srcset="[^"]*"','',h);h=h.replace('href="../','href="https://andramarkets.com/') if 0 else h
(Path('/tmp/claude-0/s/200873879096/scratchpad')/'market-map-preview.html').write_text(h);print(len(h)//1024,'KB',names)
