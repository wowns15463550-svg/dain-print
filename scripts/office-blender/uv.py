# 가구를 한 장씩의 그림(아틀라스)으로 펼치기
from scene import *
import time
def act(o):
    for x in S.objects: x.select_set(False)
    o.select_set(True);bpy.context.view_layer.objects.active=o
OB={}
for i,k in enumerate("nesw"):
    a=FUR[i]
    for x in S.objects: x.select_set(False)
    w=SH[i]
    for o in (w,LV[i]): o.select_set(True)
    if "tint" not in w.data.color_attributes:
        w.data.color_attributes.new("tint","FLOAT_COLOR","CORNER")
    w.data.uv_layers.new(name="art");d=w.data.attributes.new("den","FLOAT","FACE");d.data.foreach_set("value",[.62]*len(w.data.polygons))
    a.select_set(True);bpy.context.view_layer.objects.active=a;bpy.ops.object.join();OB[k]=a
def unwrap(o,margin):
    act(o);me=o.data;t=time.time();me.uv_layers.active=me.uv_layers["bake"];bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="SELECT");bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=0,correct_aspect=False,scale_to_bounds=False);bpy.ops.object.mode_set(mode="OBJECT")
    n=len(me.loops);uv=np.empty(n*2,np.float32);L=me.uv_layers["bake"];L.data.foreach_get("uv",uv);uv=uv.reshape(-1,2)
    ls=np.empty(len(me.polygons),np.int32);lt=ls.copy();me.polygons.foreach_get("loop_start",ls);me.polygons.foreach_get("loop_total",lt);den=np.empty(len(ls),np.float32);me.attributes["den"].data.foreach_get("value",den)
    lv=np.empty(n,np.int32);me.loops.foreach_get("vertex_index",lv);co=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get("co",co);co=co.reshape(-1,3)
    # 같은 점 + 같은 자리면 이어진 조각
    fa=np.repeat(np.arange(len(ls)),lt);par=np.arange(len(ls))
    def find(i):
        while par[i]!=i: par[i]=par[par[i]];i=par[i]
        return i
    # 모서리(점 두 개 + 자리 두 개)가 같아야 이음
    seen={}
    for f,(s0,c) in enumerate(zip(ls,lt)):
        for j in range(c):
            p,q=s0+j,s0+(j+1)%c;kp=(lv[p],round(float(uv[p,0])*2e4),round(float(uv[p,1])*2e4));kq=(lv[q],round(float(uv[q,0])*2e4),round(float(uv[q,1])*2e4));e=(kp,kq) if kp<kq else (kq,kp)
            if e in seen: par[find(f)]=find(seen[e])
            else: seen[e]=f
    root=np.array([find(i) for i in range(len(ls))]);_,isl=np.unique(root,return_inverse=True);m=isl.max()+1;li=isl[fa]
    # 조각마다 실제 크기에 맞춤
    A3=np.empty(len(ls),np.float32);me.polygons.foreach_get("area",A3)
    nx=np.arange(n)+1;nx[ls+lt-1]=ls;cr=uv[:,0]*uv[nx,1]-uv[nx,0]*uv[:,1];A2=np.abs(np.bincount(fa,cr))/2
    k=np.sqrt(np.bincount(isl,A3*den**2)/np.maximum(np.bincount(isl,A2),1e-12));k=np.minimum(k,np.median(k)*6)
    uv=uv*k[li][:,None]
    lo=np.full((m,2),1e9);hi=-lo;np.minimum.at(lo,li,uv);np.maximum.at(hi,li,uv);uv=uv-lo[li];wh=hi-lo
    tall=wh[:,1]>wh[:,0];t2=tall[li];h_=wh[:,0].copy();uv=np.where(t2[:,None],np.stack([uv[:,1],h_[li]-uv[:,0]],1),uv);wh=np.where(tall[:,None],wh[:,::-1],wh)
    od=np.argsort(-wh[:,1])
    def pack(W,mg):
        pos=np.zeros((m,2));shelves=[];y=0
        for i in od:
            w,h=wh[i]+mg
            for sh in shelves:  # 줄마다 남은 자리 (낮은 조각은 위로 쌓음)
                if sh[0]+w<=W: pos[i]=(sh[0],sh[1]);sh[0]+=w;break
                hit=None
                for c in sh[3]:
                    if c[1]+h<=sh[2]+1e-9 and c[0]+w<=W: hit=c;break
                if hit: pos[i]=(hit[0],sh[1]+hit[1]);hit[0]+=w;break
            else:
                if w>W: return None
                shelves.append([w,y,h,[]]);pos[i]=(0,y);y+=h
            pass
        return y,pos
    lo_,hi_=math.sqrt((wh[:,0]*wh[:,1]).sum())*.9,math.sqrt((wh[:,0]*wh[:,1]).sum())*3
    for _ in range(9):
        W=(lo_+hi_)/2;r=pack(W,W*margin)
        if r and r[0]<=W: hi_=W;best=(W,r[1])
        else: lo_=W
    W,pos=best;uv=((uv+pos[li]+W*margin/2)/W).astype(np.float32);L.data.foreach_set("uv",uv.ravel());print("조각",m)
    # 실제 크기 1(=10cm)이 몇 픽셀인지
    A=np.empty(len(ls));me.polygons.foreach_get("area",A);ua=0;V=uv
    for s,c in zip(ls,lt):
        p=V[s:s+c];x,y=p[:,0],p[:,1];ua+=abs(np.dot(x,np.roll(y,-1))-np.dot(y,np.roll(x,-1)))/2
    print("uv",o.name,len(me.polygons),"채움 %.2f"%ua,"px/단위 %.1f"%(2048*math.sqrt(ua/ (A*den**2).sum())),"%.0fs"%(time.time()-t),flush=True)
for k in "nesw": unwrap(OB[k],.0019)
bpy.ops.wm.save_as_mainfile(filepath="/tmp/bl/room.blend")
