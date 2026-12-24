from kit import *
random.seed(7);U=random.uniform
WHITE="#ECEDEC";GREY="#BFC3C8";DARK="#24272C";STEEL="#8E949B";NAVY="#24304F";BLUE="#2450C8"
def drawers(g,x,y,z,w,h,d,n,col,handle=STEEL):
    g.box(col,x,y,z-.12,w,h,d-.24,.05)
    u=(h-.12)/n
    for i in range(n):
        g.box(col,x,y+.09+i*u,z+d/2-.02,w-.08,u-.07,.28,.07);g.box(handle,x,y+i*u+u-.42,z+d/2+.16,min(1.8,w*.42),.13,.16,.05)
def plant_pot(g,x,y,z,k,col="#E4E1DA"):
    g.lathe(col,x,y,z,[(1.15*k,0),(1.25*k,.1*k),(1.6*k,2.7*k),(1.66*k,2.9*k),(1.52*k,2.92*k),(1.45*k,2.6*k)],28);g.cyl("#3C2E24",x,y+2.35*k,z,1.46*k,.3*k)
def leaf(L,x,y,z,yaw,pitch,ln,wd,droop,col,fold=.28,wave=0):
    """잎 하나: 가운데가 접히고 끝이 처짐"""
    V=[];F=[];nv=7;xs=(-1,-.5,0,.5,1)
    for j in range(nv+1):
        v=j/nv;w=wd*math.sin(math.pi*min(1,v**.72*.985+.012))**.85;a=pitch-droop*v*v
        cy=sum(math.sin(pitch-droop*(t/nv/6)**2) for t in range(int(j*6)))*ln/nv/6;cz=sum(math.cos(pitch-droop*(t/nv/6)**2) for t in range(int(j*6)))*ln/nv/6
        for u in xs: V.append((u*w,cy+abs(u)*w*fold*math.cos(a)+wave*math.sin(v*9+u*2)*.03,cz-abs(u)*w*fold*math.sin(a)))
    for j in range(nv):
        for i in range(4): F.append([j*5+i,j*5+i+1,j*5+i+6,j*5+i+5])
    L.add(V,F,"leaf",col,T(x,y,z)@ry(yaw),1,True,cull=False)
GREEN=["#4C7A3F","#5D8B4A","#3E6A38","#6C9A55","#47743F"]
def palm(g,L,x,y,z,k,n=30,ln=2.6,wd=.62):
    plant_pot(g,x,y,z,k)
    for i in range(n):
        q=i*2.39996+U(-.2,.2);t=(i+.5)/n;pitch=1.35-1.05*t;h=(1.6+2.3*(1-t)+U(-.3,.3))*k;b=Vector((x+.35*k*math.sin(q),y+2.6*k,z+.35*k*math.cos(q)));e=b+Vector((math.sin(q)*math.cos(pitch),math.sin(pitch),math.cos(q)*math.cos(pitch)))*h
        L.tube("#5B7F45",[b,(b+e)/2+Vector((0,.12*k,0)),e],[.05*k,.045*k,.035*k],5,"leaf")
        leaf(L,*e,q,pitch-.25,ln*k*U(.85,1.15),wd*k,1.25,random.choice(GREEN))
def fig(g,L,x,y,z,k):
    """키 큰 고무나무"""
    plant_pot(g,x,y,z,k*1.15,"#4A4E55");top=y+2.7*k
    for s in range(3):
        a=s*2.1+.4;pts=[Vector((x+math.sin(a)*(.3+.95*t**1.5)*k+.1*math.sin(t*5+s),top+t*(9.5+s*1.6)*k,z+math.cos(a)*(.3+.95*t**1.5)*k)) for t in [i/8 for i in range(9)]]
        g.tube("#6A5642",[tuple(p) for p in pts],[.2*k*(1-.5*i/8) for i in range(9)],7)
        for i in range(24):
            t=.28+.72*i/23;p=pts[min(7,int(t*8))].lerp(pts[min(8,int(t*8)+1)],t*8%1);q=i*2.4+s;leaf(L,*p,q,U(.15,.75),2.7*k*U(.8,1.15),.82*k,U(.5,1.1),random.choice(GREEN[:3]+["#355E33"]),.2)
def chair(g,x,z,turn,col):
    g.at=T(x,0,z)@ry(turn)
    for i in range(5):
        a=i*2*math.pi/5+.3;M=ry(a);d=Vector((math.sin(a),0,math.cos(a)))
        g.tube(DARK,[tuple(d*.3+Vector((0,1.0,0))),tuple(d*1.6+Vector((0,.85,0))),tuple(d*2.95+Vector((0,.62,0)))],[.3,.24,.17],8)
        for s in(-1,1): g.cyl("#17191C",*(tuple(d*2.95+M@Vector((s*.2-.1,.32,0)))),.31,.2,seg=14,rot=M@rz(-math.pi/2))
    g.cyl(DARK,0,.75,0,.42,.7);g.cyl("#A9AEB4",0,1.3,0,.17,2.5);g.box(DARK,0,3.55,.1,1.9,.45,2.6,.15)
    # 방석: 가운데가 살짝 꺼지고 앞이 둥글게 내려감
    def seat(u,v):
        X=(u-.5)*5;Z=(.5-v)*4.9;e=max(abs(u-.5),abs(v-.5))*2;return (X*(1-.06*max(0,abs(v-.5)*2-.6)),4.55-.16*(1-e*e)-max(0,-Z-1.5)**2*.28+.0*X,Z)
    g.shell(col,seat,12,12,.62)
    g.shell(DARK,lambda u,v:((u-.5)*4.7,4.12-max(0,(v-.5)*4.6-1.6)**2*.22,(.5-v)*4.6),6,6,.22,"plain")
    # 등받이: 허리가 앞으로 나오고 양옆이 감싸는 그물망 + 테두리
    def back(u,v):
        X=(u-.5)*4.7*(1-.16*(v-.45)**2*2.4);y=5.35+v*5.9;return (X,y,2.55-.42*math.sin(v*math.pi*.95+.25)+v*1.0-.62*(abs(u-.5)*2)**2.2)
    g.shell(col,back,12,14,.12)
    rim=[(t,0) for t in np.linspace(.06,.94,8)]+[(1,t) for t in np.linspace(.05,.95,9)]+[(t,1) for t in np.linspace(.94,.06,8)]+[(0,t) for t in np.linspace(.95,.05,9)]
    g.tube(DARK,[back(*p) for p in rim],.15,7,closed=True)
    g.tube(DARK,[(0,3.75,1.2),(0,3.8,2.6),(0,4.6,3.35),(0,6.2,3.1),(0,7.6,3.1)],[.3,.34,.32,.26,.2],8);g.box(DARK,0,6.7,2.72,3.9,.55,.3,.12)
    for s in(-1,1):
        g.tube(DARK,[(s*1.2,3.85,.3),(s*2.75,3.95,.3),(s*2.95,4.6,.3),(s*2.95,6.4,.2)],.2,8);g.box("#2F3338",s*2.95,6.4,-.2,.85,.34,2.9,.16,seg=3)
    g.at=Matrix.Identity(4)
def monitor(g,x,y,z,name,turn):
    g.at=T(x,y,z)@ry(turn)
    g.box("#C4C8CD",0,0,-.15,2.5,.1,1.9,.05);g.tube("#C4C8CD",[(0,.08,-.7),(0,1.4,-.72),(0,2.9,-.42)],[.2,.18,.2],10)
    g.box("#1B1D21",0,1.45,0,6.3,3.72,.16,.06);g.box("#2A2D32",0,2.1,-.24,4.4,2.4,.36,.16);g.pic(name,0,3.36,.11,6.12,3.48,mat="screen",den=2.2);g.at=Matrix.Identity(4)
def papers(g,x,y,z,n,cols=("#F4F3EF","#EFEFED","#F6F5F0"),t=.05,w=2.1,d=2.97,j=.05):
    for i in range(n): g.box(random.choice(cols),x+U(-j,j),y+i*t,z+U(-j,j),w,t*.96,d,0,rot=ry(U(-j,j)),flat=None if i==n-1 else .06)
def mug(g,x,y,z,col):
    g.lathe(col,x,y,z,[(.36,0),(.4,.05),(.42,.95),(.4,1),(.36,.96),(.35,.3)],20);g.cyl("#2E1D14",x,y+.7,z,.35,.06,seg=16)
    g.tube(col,[(x+.4+.26*math.sin(a),y+.5+.28*math.cos(a),z) for a in np.linspace(.2,2.94,8)],.055,6)
def desk(g,L,x,first,seat):
    s=1 if first else -1
    g.box("#F1F0EC",x,7.12,4.1,15,.26,7.7,.06);g.box("#CDB48D",x,7.0,4.1,14.96,.13,7.66,.02)
    for a in(-1,1):
        for z in(.7,7.5): g.box("#D4D6D8",x+a*7.05,.08,z,.4,6.95,.4,.06);g.cyl("#33363B",x+a*7.05,0,z,.2,.1)
        g.box("#D4D6D8",x+a*7.05,6.55,4.1,.4,.42,6.5,.06)
    g.box("#DCDDDD",x,3.6,.62,13.6,3.3,.14,.03);drawers(g,x+s*4.6,.4,4.5,4,6.1,5.6,3,"#E7E8E7")
    for a in(-1,1):
        for b in(-1,1): g.cyl("#33363B",x+s*4.6+a*1.6,0,4.5+b*2.2,.2,.4)
    px=x-s*5.4;g.box("#1E2024",px,.25,3.6,2,4.3,4.3,.12);g.box("#33363B",px,.5,5.76,1.7,3.8,.06,.02)
    X=x-s*.9;monitor(g,X-3.2,7.38,2.5,"doc" if first else "list",.15);monitor(g,X+3.2,7.38,2.5,"list" if first else "doc",-.15)
    for m in(-3.2,3.2): g.tube("#26282C",[(X+m,8.9,1.8),(X+m*.9,8.1,1.2),(X+m*.6,7.45,.9),(X+m*.3,7.42,.5)],.05,5)
    g.box("#26292E",X,7.38,5.7,4.4,.12,1.5,.05)
    for r in range(4):
        for i in range(14): g.box("#3A3E45",X-1.98+i*.305,7.48,5.18+r*.34,.26,.09,.28,.02,seg=1)
    g.shell("#2B2E33",lambda u,v:(X+3.15+(u-.5)*.62*(1-.3*(v-.5)**2),7.48+.24*math.sin(math.pi*min(.97,max(.03,u)))**.6*math.sin(math.pi*(.12+v*.8)),5.75+(.5-v)*1.02),8,8,.05,"plain")
    g.box("#3B4048",X+3.1,7.375,5.7,2.3,.02,2.1,0)
    mug(g,X-3.4,7.38,5.3,BLUE if first else "#D9D2C5")
    e=x+s*5.7;papers(g,e,7.38,5.1,22);g.box("#2B4FB0",e+.1,7.38+22*.05,5.0,1.5,.16,2.1,.02,rot=ry(.25))
    g.lathe("#3A3E45",e-1.0*s,7.38,2.3,[(.42,0),(.45,1.15),(.41,1.15),(.4,.2)],16)
    for i,c in enumerate(["#D92B20","#1E4BD2","#26282C","#E9B93A"]): a=i*1.7;g.tube(c,[(e-s+.12*math.sin(a),7.5,2.3+.12*math.cos(a)),(e-s+.34*math.sin(a),9.1,2.3+.34*math.cos(a))],.055,6)
    if not first: palm(g,L,x+6.2,7.38,2.0,.33,16)
    g.at=T(X+(5.1 if first else -5.0),7.38,2.4)@ry(-.35 if first else .35);g.pic("cal",0,.85,.03,1.9,1.45,rx(-.28));g.box("#E7E8E7",0,0,-.25,2,.06,.9,.02);g.box("#E7E8E7",0,.05,-.18,1.95,1.5,.05,0,rot=rx(-.28));g.at=Matrix.Identity(4)
    chair(g,x-s*.5,10.4+(.5 if first else 0),(.38 if first else -.3),seat)
def binder(g,x,y,z,w,h,d,col,lean=0):
    M=T(x,y,z)@rz(lean);o=g.at;g.at=o@M;g.box(col,0,0,0,w,h,d,.05);g.box("#F7F7F5",0,h*.45,d/2+.005,w*.62,h*.36,.02);g.lathe("#8E949B",0,h*.17,d/2+.0,[(.13,0),(.13,.03),(.08,.03),(.08,.01)],12,rot=rx(math.pi/2));g.at=o
N,E_,S_,W_=[G(k,i) for i,k in enumerate("nesw")];Ln,Le,Ls,Lw=[G("leaf_"+k,i) for i,k in enumerate("nesw")]
# ── 북: 창 · 낮은 수납장 · 출력기
g=N;wx,wy,ww,wh=-9,15.6,24,13.2
fr="#2A2D31"
for a in(-1,1): g.box(fr,wx+a*(ww/2-.18),wy-wh/2,-.55,.36,wh,.9,.04)
for b in(0,1): g.box(fr,wx,wy-wh/2+b*(wh-.36),-.55,ww,.36,.9,.04)
for i in range(1,4): g.box(fr,wx-ww/2+i*ww/4,wy-wh/2,-.6,.26,wh,.5,.03)
g.box(fr,wx,wy+.8,-.6,ww,.24,.5,.03)
g.box("#EFEEEA",wx,wy-wh/2-.5,.45,ww+1.6,.42,2.4,.08)
g.box("#E9E8E3",wx,wy+wh/2-.1,.55,ww+.8,.95,.95,.12) # 롤블라인드
g.box("#EDEBE4",wx,wy+wh/2-3.6,.42,ww-.1,3.7,.04,0,mat="fabric");g.box("#D9D6CE",wx,wy+wh/2-3.75,.42,ww-.1,.24,.16,.05);g.tube("#D9D6CE",[(wx+ww/2+.1,wy+wh/2,.7),(wx+ww/2+.1,wy-3,.72)],.03,5)
for i in range(6):
    x=-19.83+i*4.33;g.box("#EEEEEB",x,.62,4.62,4.24,5.85,.2,.05);g.box("#33363B",x+(-1.75 if i%2 else 1.75),3.7,4.8,.12,2,.14,.04)
g.box("#E2E2DF",-9,.5,2.4,26,6,4.3,.03);g.box("#5A5E64",-9,0,2.2,25.4,.55,3.7);g.box("#fff",-9,6.55,2.5,26.3,.34,4.7,.05,mat="wood")
top=6.9;palm(g,Ln,-19.5,top,2.5,.6,24)
for i,(c,h) in enumerate([("#2450C8",3.1),("#EDEBE4",2.9),("#D9A62E",2.6),("#EDEBE4",3.05),("#24304F",2.8),("#A9B8CE",3.1),("#B5493C",2.5),("#EDEBE4",2.9),("#3F6B57",2.7)]): g.box(c,-14.9+i*.5,top,2.3,.46,h,2.1,.04)
g.box("#33363B",-15.3,top,2.3,.1,2.2,2.2,.02);g.box("#33363B",-10.2,top,2.3,.1,2.2,2.2,.02)
g.box("#B5493C",-8.2,top,2.6,2.2,.34,3,.04,rot=ry(.1));g.box("#EDEBE4",-8.15,top+.34,2.6,2,.26,2.8,.04,rot=ry(-.12));g.box("#24304F",-8.2,top+.6,2.6,1.8,.3,2.5,.04,rot=ry(.2))
papers(g,-4.2,top,2.6,26,j=.07);g.at=T(-.2,top,1.9)@rx(-.16);g.box("#2A2D31",0,0,0,3.1,4.1,.16,.04);g.pic("p1",0,2.05,.12,2.75,3.8);g.at=Matrix.Identity(4)
g.lathe("#E7E3DA",2.3,top,2.6,[(.6,0),(.8,.3),(.85,1.1),(.5,1.9),(.36,2.4),(.42,2.55),(.3,2.5)],24)
x,z=14,4.8;BODY="#D9DBDC";SH="#C2C6CA"
for i in(-6.3,-1,1.6,5.9):
    for j in(-2.4,2.4): g.cyl("#1C1E21",x+i,0,z+j,.3,.5)
g.box(BODY,x-3.6,.45,z,6.6,9.1,6.9,.18,seg=3);g.box(NAVY,x-3.6,9.52,z,6.7,1.8,7,.28,seg=3);g.box("#EDEEEE",x-3.6,11.34,z-.35,6.3,.62,6,.22,seg=3);g.box("#DFE1E2",x-3.6,11.3,z-.35,6.1,.14,5.8,.05)
g.box("#EDEEEE",x-5.2,11.9,z-.6,2.7,.75,4.7,.28,seg=3);g.box("#E3E5E6",x-2.9,12.15,z-.6,2.8,.1,3.2,.04,rot=rz(.2))
for i in range(5): g.box("#F6F6F4",x-2.95,12.28+i*.02,z-.6,2.7,.018,2.97,0,rot=rz(.2)@ry(U(-.02,.02)))
for i in range(4):
    y=.62+i*2.16;g.box("#EBECEC",x-3.6,y,z+3.42,6.36,2.08,.24,.08);g.box("#8A9097",x-3.6,y+1.28,z+3.5,2,.42,.14,.06);g.box("#3A3E45",x-3.6,y+1.34,z+3.56,1.8,.22,.1,.03);g.box("#3CA06A" if i else "#D9A62E",x-1,y+1.45,z+3.54,.3,.12,.03)
g.box(BODY,x+3.2,.45,z,6.6,8.4,6.5,.18,seg=3);g.box(SH,x+3.2,8.82,z,6.7,.66,6.6,.2,seg=3)
g.box("#EBECEC",x+3.2,.7,z+3.22,6.2,4.4,.24,.08);g.box("#EBECEC",x+3.2,5.2,z+3.22,6.2,3.4,.24,.08)
for y in(4.3,7.8): g.box("#8A9097",x+3.2,y,z+3.3,2,.4,.14,.06)
g.box(NAVY,x+.02,1,z+3.42,.12,8,.1,.02)
for i in range(7): g.box("#33363B",x+6.52,2+i*.32,z,.03,.13,3.6)
g.box("#CDD0D3",x+3.4,9.46,z-.1,4.9,.12,3.7,.05);papers(g,x+3.4,9.58,z-.1,8,w=4.2,d=2.97,t=.03);g.box("#2450C8",x+3.4,9.82,z-.1,4.2,.02,2.97,0,rot=ry(.05));g.box("#F6F6F4",x+2.6,9.842,z-.1,1.5,.012,2.1,0,rot=ry(.05))
g.tube("#4A4F56",[(x+.35,9.3,z+2.3),(x+.35,10.8,z+2.35),(x+.4,12,z+2.45)],.13,8);g.at=T(x+.4,12.2,z+2.6)@rx(-.4);g.box("#1B1D21",0,-1.1,0,3.3,2.2,.24,.1);g.pic("panel",0,0,.16,3,1.9,mat="screen");g.at=Matrix.Identity(4)
g.box("#2A2D31",16.6,13.6,.12,6.1,8.4,.22,.04);g.pic("p2",16.6,17.8,.27,5.7,8.0,den=1.8)
for (y,j,r) in((0,0,0),(3.06,.1,.09)):
    g.box("#B98E5E",22.8,y,3+j,3.6,3,4.2,.04,mat="card",rot=ry(r));g.box("#D8BE93",22.8,y+3,3+j,.62,.012,4.22,0,rot=ry(r));g.box("#D8BE93",22.8,y+2.2,3+j+2.105,.62,.8,.012,0,rot=ry(r))
g.at=T(22.8,3.06,3.1)@ry(.09);g.pic("label",-.4,1.1,2.115,1.6,.5);g.at=Matrix.Identity(4)
# ── 동: 책상 두 개 · 일정표
g=E_;desk(g,Le,-9.2,True,"#3A4048");desk(g,Le,8.6,False,"#2B50AE")
g.box("#B9BEC3",-.3,13.6,.14,17.5,9.3,.28,.08);g.pic("board",-.3,18.25,.32,16.9,8.72,den=1.9);g.box("#B9BEC3",-.3,13.42,.75,12,.14,1.0,.04)
for i,c in enumerate(["#1E4BD2","#D9524A","#23272F"]): g.cyl(c,-3+i*1.7,13.66,.8,.1,1.35,seg=10,rot=rz(math.pi/2))
g.box("#33363B",3.2,13.56,.8,1.4,.4,.55,.08)
g.lathe("#33363B",0,0,2.2,[(1.0,0),(1.2,.1),(1.35,2.9),(1.28,2.9),(1.1,.3)],24)
for i in range(5): g.lathe("#F1F0EC",U(-.5,.5),1.9+U(0,.5),2.2+U(-.5,.5),[(.1,-.4),(.42,-.15),(.45,.2),(.12,.45)],7)
# ── 남: 유리 칸막이 · 서류함
g=S_;x0,x1,hh=-17.6,18.6,21
for x in(x0,-8.6,.5,9.6,x1): g.box(fr,x,0,.35,.42,hh,.9,.04)
for y in(0,hh-.42): g.box(fr,(x0+x1)/2,y,.35,x1-x0,.42,.9,.04)
for i,(a,b) in enumerate(((x0,-8.6),(-8.6,.5),(.5,9.6),(9.6,x1))): g.box("#DDE6E8",(a+b)/2,.4,.3,b-a-.4,hh-.8,.12,0,mat="glass",den=.6)
for x in(-.15,1.15): g.tube("#C4C8CD",[(x,7.5,.75),(x,7.5,1.25),(x,13.5,1.25),(x,13.5,.75)],.13,8)
g.box("#EAF0F0",(x0+x1)/2,10.4,.42,x1-x0-.6,1.1,.02,0,mat="glass",den=.5)
drawers(g,-21.2,.3,3.2,5.2,12.4,6,4,"#C9CDD0","#5A5E64");palm(g,Ls,-21.2,12.7,3,.52,22)
for y in(2.2,5.3,8.4,11.5): g.box("#F6F6F4",-21.2,y,6.3,1.3,.5,.03)
g.lathe("#C62B22",21.4,.2,2.2,[(.55,0),(.7,.1),(.72,3.3),(.6,3.7),(.25,3.95),(.2,4.3)],22);g.cyl("#1C1E21",21.4,4.4,2.2,.22,.4);g.tube("#1C1E21",[(21.4,4.7,2.2),(22.1,4.5,2.4),(22.25,3,2.5),(22.1,1.6,2.6)],.09,6);g.box("#F6F6F4",21.4,1.4,2.9,.8,1.1,.05,.02);g.box("#8A9097",21.4,0,2.2,1.8,.2,1.8,.05)
# ── 서: 책장 두 칸 · 커피
g=W_
cols=["#EDEDEA","#EDEDEA","#24304F","#2450C8","#B4BDC9","#EDEDEA","#6B7890","#D9A62E","#EDEDEA"]
for u,x in((0,-9.6),(1,5)):
    g.box("#fff",x,.1,.12,14.2,19.4,.2,0,mat="wood")
    for a in(-1,1): g.box("#fff",x+a*7.1,0,1.9,.34,19.7,3.8,.03,mat="wood")
    for r in range(6): g.box("#fff",x,19.36 if r==5 else .4+r*3.8,1.9,13.86,.32,3.76,.03,mat="wood")
    g.box("#fff",x,0,1.7,13.9,.42,3.2,0,mat="wood")
    for r in range(5):
        y=.72+r*3.8;k=(r*2+u*3)%4
        if k==1:
            for i in range(3):
                X=x-4.55+i*4.55;c=["#E9E8E4","#A9B8CE","#D8C9AE"][(i+r)%3];g.box(c,X,y,1.95,4,2.5,3.1,.06,mat="card" if i==2 else "plain");g.box(c,X,y+2.3,1.95,4.16,.55,3.26,.06,mat="card" if i==2 else "plain");g.pic("label",X,y+1.25,3.515,1.7,.52);g.box("#8A9097",X,y+.45,3.52,.9,.26,.05,.02)
        elif k==3:
            for j in range(3): papers(g,x-4.5+j*4.5,y,2,[34,48,26][(j+r)%3],[("#F4F3EF","#EFEFED"),("#EFE6D2","#F2EAD9"),("#DCE5F2","#E4EBF5")][j],w=3.6,d=2.6,j=.05)
            if u: g.lathe("#B5493C",x+6,y,2.2,[(.4,0),(.55,.4),(.5,1.1),(.25,1.5),(.3,1.7)],18)
        else:
            X=x-6.5;i=0
            while X<x+(6.4 if r%2 else 4.4):
                w=random.choice([.62,.8,.8,.95]);c=cols[(i*(r+3)+u*5+(i*i)%3)%9]
                if random.random()<.06: X+=.5;continue
                binder(g,X+w/2,y,1.95+U(-.1,.1),w-.03,3.05,2.7,c);X+=w;i+=1
            if not r%2: binder(g,X+.85,y+.02,1.95,.78,3.05,2.7,"#2450C8",.24);g.box("#E7E3DA",x+6.1,y,2.2,.9,.9,.9,.1)
fig(g,Lw,-20.6,0,4.6,1.12)
g.cyl("#23262A",15.9,14.7,.05,2.2,.42,seg=40,rot=rx(math.pi/2));g.disc("clock",15.9,14.7,.48,2.03)
drawers(g,15.9,.3,2.9,7.2,6.7,4.8,3,"#E7E8E7");g.box("#fff",15.9,7.0,2.9,7.5,.3,5.1,.05,mat="wood")
t=7.3;g.box("#26292E",14.3,t,2.7,2.7,.4,3.3,.12);g.box("#26292E",14.3,t+.3,1.9,2.6,3,1.6,.2,seg=3);g.box("#1C1E21",14.3,t+2.2,3,2.6,1.15,2.2,.25,seg=3);g.cyl("#A9AEB4",14.3,t+1.85,3.4,.25,.4);g.box("#A9AEB4",14.3,t+.4,3.4,1.9,.06,1.6,.03);mug(g,14.3,t+.46,3.4,"#F1F0EC")
for i,c in enumerate(["#F1F0EC","#2450C8","#D9A62E"]): mug(g,16.7+i*1.1,t,3.1,c)
g.lathe("#C9CDD0",18.2,t,1.4,[(.6,0),(.65,.1),(.6,1.6),(.4,2),(.15,2.1),(.12,2.35)],22)
GROUPS=[N,E_,S_,W_];LEAF=[Ln,Le,Ls,Lw]
