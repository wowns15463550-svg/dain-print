import sys,base64,subprocess,os
from playwright.sync_api import sync_playwright
mob=sys.argv[1]=='m';w,h=(960,750) if mob else (1600,900);out=f"/home/claude/vid/{sys.argv[1]}"
ff=subprocess.Popen(f"ffmpeg -v error -y -f image2pipe -framerate 30 -c:v mjpeg -i - -c:v libx264 -crf 17 -preset medium -pix_fmt yuv420p {out}.tmp.mp4".split(),stdin=subprocess.PIPE)
with sync_playwright() as p:
  b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]);pg=b.new_page(viewport={"width":w,"height":h})
  pg.goto(f"http://localhost:8799/index.html?w={w}&h={h}"+("&m" if mob else ""));pg.wait_for_function("window.ready||window.err",timeout=90000)
  for i in range(360):
    ff.stdin.write(base64.b64decode(pg.evaluate(f"shot({i/30},.95)").split(',')[1]))
    if i%30==0:print(sys.argv[1],i,flush=True)
ff.stdin.close()
if ff.wait()==0:os.rename(out+".tmp.mp4",out+".mp4");print("DONE",sys.argv[1],flush=True)
