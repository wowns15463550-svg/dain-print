import sys,base64,time
from playwright.sync_api import sync_playwright
ts=[float(x) for x in sys.argv[2].split(',')];mob=sys.argv[1]=='m'
w,h=(960,750) if mob else (1600,900)
with sync_playwright() as p:
  b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]);pg=b.new_page(viewport={"width":w,"height":h})
  pg.on("console",lambda m:print("C",m.text[:400]) if m.type in("error","warning") else None)
  pg.goto(f"http://localhost:8799/index.html?w={w}&h={h}"+("&m" if mob else ""));pg.wait_for_function("window.ready||window.err",timeout=60000)
  e=pg.evaluate("window.err");print(e) if e else None
  for t in ts:
    s=time.time();d=pg.evaluate(f"shot({t})");open(f"/tmp/v_{sys.argv[1]}_{t}.jpg","wb").write(base64.b64decode(d.split(',')[1]));print(t,round(time.time()-s,2))
  b.close()
from PIL import Image
n=len(ts);c=3;W=700;H=W*h//w;o=Image.new('RGB',(W*c,H*((n+c-1)//c)))
for i,t in enumerate(ts):o.paste(Image.open(f"/tmp/v_{sys.argv[1]}_{t}.jpg").resize((W,H)),(i%c*W,i//c*H))
o.save(f"/tmp/sheet_{sys.argv[1]}.png")
