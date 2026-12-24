import sys,gzip,struct,numpy as np,cv2
from PIL import Image
import pyoidn
D,OUT,EX=sys.argv[1],sys.argv[2],float(sys.argv[3])
def tone(x):
    t=.5;y=np.where(x<t,x,t+(1-t)*(1-np.exp(-(x-t)/(1-t))));return np.where(y<=.0031308,y*12.92,1.055*np.power(np.maximum(y,1e-9),1/2.4)-.055)
def fill(a,m,n):
    """빈 자리를 이웃 색으로 n번 번지게"""
    m=m.astype(np.float32);a=a*m[...,None]
    for _ in range(n):
        s=cv2.blur(a,(3,3));w=cv2.blur(m,(3,3));new=(m==0)&(w>0);a[new]=s[new]/w[new][:,None];m[new]=1
    return a
for k in "neswfc":
    z=np.load(f"{D}/bk_{k}.npz");L=z["L"].astype(np.float32);A=z["A"].astype(np.float32);E=z["E"].astype(np.float32);m=L[...,3]>.5;ma=A[...,3]>.5
    l=np.ascontiguousarray(fill(L[...,:3].copy(),m,8));l=pyoidn.denoise(l,hdr=True);L=fill(np.array(l),m,8);a=fill(A[...,:3].copy(),ma,8)
    c=L*a*EX+fill(E.copy(),ma,8)*1.0;c*=np.array([1.02,1.0,.975],np.float32);c=tone(c)
    im=Image.fromarray((c*255+.5).clip(0,255).astype(np.uint8));im.save(f"{OUT}/pv-of-{k}.webp",quality=84,method=6)
    if k in "neswf": im.resize((im.width//2,)*2,Image.LANCZOS).save(f"{OUT}/pv-of-{k}-m.webp",quality=84,method=6)
    print(k,im.size)
g=np.load(f"{D}/geo.npz");buf=b""
for k in "nesw":
    v,lv,uv,ls,lt=[g[f"{k}_{x}"] for x in("v","lv","uv","ls","lt")]
    U=(uv*65535+.5).clip(0,65535).astype(np.int64);key=np.stack([lv,U[:,0],U[:,1]],1);q,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel()
    T=[]
    for s,c in zip(ls,lt):
        for j in range(1,c-1): T+= [inv[s],inv[s+j],inv[s+j+1]]
    T=np.array(T,np.uint32)
    # 쓰는 차례대로 번호를 다시 매겨 잘 줄어들게
    o,first=np.unique(T,return_index=True);r=np.argsort(first);mp=np.empty(len(q),np.int64);mp[o[r]]=np.arange(len(o));T=mp[T].astype(np.uint32);q=q[o[r]]
    P=v[q[:,0]];P=np.stack([P[:,0],P[:,2],-P[:,1]],1);P=(P/27*32767).round().astype(np.int16)
    def dl(a): d=np.diff(a.astype(np.int64),axis=0,prepend=np.zeros((1,)+a.shape[1:],np.int64));return d
    buf+=struct.pack("<II",len(q),len(T))+(dl(P)&65535).astype(np.uint16).T.tobytes()+(dl(q[:,1:])&65535).astype(np.uint16).T.tobytes()
    d=dl(T);d=np.where(d>=0,d*2,-d*2-1).astype(np.uint32);buf+=np.stack([d&65535,d>>16],0).astype(np.uint16).tobytes();print(k,len(q),len(T)//3)
open(f"{OUT}/pv-of.bin","wb").write(gzip.compress(buf,9))
