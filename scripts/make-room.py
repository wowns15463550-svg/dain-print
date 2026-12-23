# 책 미리보기의 3D 방 사진 만들기 (한 번만 돌리면 됨, 배포 때는 안 씀)
# 원본(힉스필드 gpt_image_2_5, 16:9 4k, 똑바로 찍은 벽 네 면): scripts/fetch-assets.mjs에 잠깐 넣어 pv-wall-{n,e,s,w}.webp로 받은 뒤 돌림
#   n hf_20261223_144407_1ac39400-fe8b-43b1-9cf9-1dcc24c7d9d0 / e hf_20261223_144453_cb2f1d72-6afb-47ab-8a9e-1587192bc5db
#   s hf_20261223_144452_2a1a8484-f75c-4ca4-8f78-9e83b42f99c5 / w hf_20261223_144453_b7d2edcd-dd26-4ad5-af7b-59bbcd0ca143
#   바닥 hf_20261223_144424_9c613d84-b3ac-432c-95c9-147c70c7a2c6 (1536px)
# ① 가구 오려내기: pip install rembg, isnet-general-use 모델 → cut/ 폴더
# ② 벽에서 가구 지우기 + 가구 모음(pv-room-items.webp) → 나온 표(atlas.json)를 src/book/room.ts의 A에 넣음
CUT = r"""
import cv2,numpy as np
A='/home/claude/dain-print/public/assets/pv-wall-'
R=lambda k:cv2.imread(A+k+'.webp')
S={'books':('n',996,1330,2024,1519),'pot':('n',2100,1300,2446,1522),'paper':('n',2470,1424,2736,1522),'fig':('n',2990,520,3740,2084),
 'stack1':('s',2728,1218,3094,1326),'stack2':('s',3120,1228,3466,1326),'desklamp':('s',3404,948,3712,1322),
 'lamp':('e',3400,780,3712,2016),'sofa':('w',890,1156,2952,2010),'table':('w',3026,1306,3500,1996),'olive':('w',160,396,890,1980)}
try:
    from rembg import new_session,remove
    ses=new_session('isnet-general-use')
except Exception as e: ses=None;print('no rembg',str(e)[:100])
for n,(k,x0,y0,x1,y1) in S.items():
    im=R(k);c=im[y0:y1,x0:x1]
    if ses is not None:
        P=60;y00,x00=max(0,y0-P),max(0,x0-P);big=im[y00:y1+P,x00:x1+P]
        m=np.asarray(remove(cv2.cvtColor(big,cv2.COLOR_BGR2RGB),session=ses,only_mask=True))
        a=m[y0-y00:y0-y00+c.shape[0],x0-x00:x0-x00+c.shape[1]]
    cv2.imwrite(f'cut/{n}.png',np.dstack([c,a]))
# 자홍 바탕에 확인
H=520;row=[]
for n in S:
    i=cv2.imread(f'cut/{n}.png',-1).astype(float);a=i[...,3:]/255
    o=(i[...,:3]*a+np.array([200,60,200])*(1-a)).astype(np.uint8);f=min(H/o.shape[0],460/o.shape[1]);row.append(cv2.resize(o,None,fx=f,fy=f,interpolation=cv2.INTER_AREA))
c=np.zeros((3*530,4*470,3),np.uint8)
for i,o in enumerate(row): y,x=(i//4)*530,(i%4)*470;c[y:y+o.shape[0],x:x+o.shape[1]]=o
cv2.imwrite('cut.png',c)
"""
PACK = r"""
import cv2,numpy as np,json
from PIL import Image
exec(open('cut.py').read().split('try:')[0])
U=76.0; FL={'n':2004,'e':1956,'s':1943,'w':1886}; Hh=1880
rng=np.random.default_rng(1)
rect={'n':[(748,1496,3074,2064)],'e':[(790,268,2896,1980)],'s':[(2676,1290,3766,2020)],'w':[]}
W={k:R(k).astype(np.float32) for k in 'nesw'}
ref=np.array([W[k][300:1700,20:120].mean((0,1)) for k in 'nesw']+[W[k][300:1700,-120:-20].mean((0,1)) for k in 'nesw']); goal=ref.mean(0)*1.035
spr={}
solid={'books','paper','stack1','stack2','sofa'}
for n,(k,x0,y0,x1,y1) in S.items():
    i=cv2.imread(f'cut/{n}.png',-1);a=i[...,3].copy()
    if n in solid:
        m=(a>90).astype(np.uint8);m=cv2.morphologyEx(cv2.copyMakeBorder(m,60,60,60,60,cv2.BORDER_CONSTANT),cv2.MORPH_CLOSE,np.ones((41,41),np.uint8) if n!='sofa' else np.ones((15,15),np.uint8))[60:-60,60:-60]
        cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);f=np.zeros_like(m);cv2.drawContours(f,[c for c in cs if cv2.contourArea(c)>2000],-1,1,-1)
        if n=='books': f=np.maximum(f,0)
        f=cv2.erode(f,np.ones((3,3),np.uint8));a=np.clip(cv2.GaussianBlur(f.astype(np.float32),(0,0),1.1)*255,0,255).astype(np.uint8)
    elif n=='pot':
        cv2.fillPoly(a,[np.array([(118,112),(242,112),(238,196),(222,216),(136,216),(122,196)])],255)
        a=np.clip((a.astype(float)-50)*1.5,0,255).astype(np.uint8)
    elif n=='lamp': a[:,290:]=0;a=np.clip((a.astype(float)-40)*1.4,0,255).astype(np.uint8)
    else: a=np.clip((a.astype(float)-40)*1.35,0,255).astype(np.uint8)
    ys,xs=np.where(a>60);bx=(xs.min(),ys.min(),xs.max()+1,ys.max()+1)
    spr[n]=(np.dstack([i[...,:3],a])[bx[1]:bx[3],bx[0]:bx[2]],k,x0+bx[0],y0+bx[1])
# 벽: 가구 지우기
for k in 'nesw':
    w=W[k].copy();m=np.zeros(w.shape[:2],np.uint8)
    for n,(kk,x0,y0,x1,y1) in S.items():
        if kk==k: m[y0:y1,x0:x1]=np.maximum(m[y0:y1,x0:x1],(cv2.imread(f'cut/{n}.png',-1)[...,3]>12).astype(np.uint8))
    m=cv2.dilate(m,np.ones((57,57),np.uint8))
    for x0,y0,x1,y1 in rect[k]: m[max(0,y0-26):,x0-60:min(3840,x1+60)]=1
    m[:,:12]=0;m[:,-12:]=0
    if k=='s': m[1240:,3700:3826]=1
    if k=='w': m[560:1010,898:1000]=0
    out=w.copy();sm=cv2.blur(w,(25,1))
    for y in range(w.shape[0]):
        r=m[y];d=np.flatnonzero(np.diff(np.concatenate([[0],r,[0]])))
        for a0,b0 in zip(d[::2],d[1::2]):
            L=sm[y,max(0,a0-14)] ;Rr=sm[y,min(3839,b0+13)];t=np.linspace(0,1,b0-a0)[:,None];out[y,a0:b0]=L*(1-t)+Rr*t
    sk=FL[k]-75
    # 지운 자리는 위아래로도 부드럽게
    base=out[:sk].copy();mm=m[:sk].astype(np.float32)
    lo=lambda a:cv2.resize(a,None,fx=.1,fy=.1,interpolation=cv2.INTER_AREA)
    ww=lo(mm)[...,None];num=cv2.GaussianBlur(lo(base)*ww,(0,0),14);den=cv2.GaussianBlur(ww,(0,0),14)
    num=num if num.ndim==3 else num[...,None];den=den[...,None] if den.ndim==2 else den
    big=cv2.resize(num/np.maximum(den,1e-3),(3840,sk),interpolation=cv2.INTER_CUBIC)
    bl=out.copy();bl[:sk]=big
    f=cv2.GaussianBlur(cv2.dilate(m,np.ones((9,9),np.uint8)).astype(np.float32),(0,0),4)[...,None]; f[sk:]=0
    out=out*(1-f)+(bl+cv2.GaussianBlur(rng.normal(0,2.2,w.shape[:2]).astype(np.float32),(0,0),.8)[...,None])*f
    g=goal/((w[300:1700,20:120].mean((0,1))+w[300:1700,-120:-20].mean((0,1)))/2)
    # 좌우 밝기 차이도 고르게
    l,r=w[300:1700,20:120].mean((0,1)),w[300:1700,-120:-20].mean((0,1));t=np.linspace(0,1,3840)[None,:,None];g=goal/(l*(1-t)+r*t)
    G=lambda a,gg:np.clip(a*gg,0,255)
    c=G(out,g)[FL[k]-Hh:FL[k]].astype(np.uint8)
    cv2.imwrite(f'wall_{k}.png',c)
    c=cv2.resize(c,(2688,int(Hh*.7)),interpolation=cv2.INTER_AREA);Image.fromarray(c[...,::-1]).save(f'/home/claude/dain-print/public/assets/pv-room-{k}.webp',quality=80,method=6)
    W[k]=np.clip(w*goal/((l+r)/2),0,255).astype(np.uint8)
    for n in spr:
        if spr[n][1]==k: spr[n]=(np.dstack([np.clip(spr[n][0][...,:3]*(goal/((l+r)/2)),0,255).astype(np.uint8),spr[n][0][...,3]]),*spr[n][1:])
op=lambda k,x0,y0,x1,y1:(np.dstack([W[k][y0:y1,x0:x1],np.full((y1-y0,x1-x0),255,np.uint8)]),k,x0,y0)
cab=op('n',750,1530,3073,2060);h=cab[0].shape;cab[0][2002-1530:, 44:h[1]-46,3]=0
spr['cab']=cab;spr['shelf']=op('e',792,274,2895,1976);spr['file']=op('s',2725,1335,3760,2014);spr['oak']=op('n',790,1560,1110,1960)
# 아틀라스
f=.72;P=6;items=sorted(((n,cv2.resize(v[0],None,fx=f,fy=f,interpolation=cv2.INTER_AREA)) for n,v in spr.items()),key=lambda t:-t[1].shape[0])
AW=2560;x=y=rowh=P;pos={}
for n,i in items:
    hh,ww=i.shape[:2]
    if x+ww+P>AW: x=P;y+=rowh+P;rowh=0
    pos[n]=(x,y,ww,hh);x+=ww+P;rowh=max(rowh,hh)
AH=y+rowh+P;at=np.zeros((AH,AW,4),np.uint8)
for n,i in items:
    X,Y,ww,hh=pos[n];b=cv2.copyMakeBorder(i,3,3,3,3,cv2.BORDER_REPLICATE);at[Y-3:Y+hh+3,X-3:X+ww+3]=b
Image.fromarray(cv2.cvtColor(at,cv2.COLOR_BGRA2RGBA)).save('/home/claude/dain-print/public/assets/pv-room-items.webp',quality=82,alpha_quality=90,method=6,exact=False)
J={n:[round(v,5) for v in (pos[n][0]/AW,pos[n][1]/AH,pos[n][2]/AW,pos[n][3]/AH)]+[round((spr[n][2]+spr[n][0].shape[1]/2)/U-3840/2/U,3),round(spr[n][0].shape[1]/U,3),round(spr[n][0].shape[0]/U,3)] for n in spr}
print(AW,AH,3840/U,Hh/U);print(json.dumps(J))
json.dump(J,open('atlas.json','w'))
"""
if __name__ == "__main__":
    import os
    os.makedirs("cut", exist_ok=True)
    open("cut.py", "w").write(CUT.strip()); open("pack.py", "w").write(PACK.strip())
    exec(CUT); exec(PACK)
