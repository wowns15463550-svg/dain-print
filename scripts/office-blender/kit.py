import bpy,bmesh,math,random,json
import numpy as np
from mathutils import Matrix,Vector
R=25.26;H=24.74
UV=json.load(open("/tmp/bl/art.json"))
def lin(h):
    if len(h)==4: h="#"+"".join(c*2 for c in h[1:])
    return tuple((v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v in(int(h[i:i+2],16)/255 for i in(1,3,5)))
_c={}
class G:
    """벽 하나의 가구 모음. 자리: x 옆, y 위, z 벽에서 방 안쪽"""
    def __init__(s,name,turn):
        s.n=name;s.v=[];s.f=[];s.m=[];s.col=[];s.den=[];s.sm=[];s.uv=[]
        s.wall=Matrix.Rotation(-turn*math.pi/2,4,"Z")@Matrix(((1,0,0,0),(0,0,-1,R),(0,1,0,0),(0,0,0,1)))  # (x,y,z) -> 블렌더(x,-z+R,y)
        s.at=Matrix.Identity(4)
    def add(s,V,F,mat,col,M=None,den=1,sm=False,uvs=None,cull=True):
        L=s.at@(M or Matrix.Identity(4));W=s.wall@L;b=len(s.v);P=[L@Vector(v) for v in V]
        s.v+=[tuple(W@Vector(v)) for v in V];c=lin(col) if isinstance(col,str) else col
        for i,f in enumerate(F):
            if cull and len(f)>2:
                n=(P[f[1]]-P[f[0]]).cross(P[f[2]]-P[f[0]])
                if n.length>1e-9:
                    n.normalize();ys=max(P[j].y for j in f);zs=max(P[j].z for j in f)
                    if (n.y<-.9 and ys<.06) or (n.z<-.9 and zs<.12): continue
            s.f.append([b+j for j in f]);s.m.append(mat);s.col.append(c);s.den.append(den[i] if isinstance(den,list) else den);s.sm.append(sm[i] if isinstance(sm,list) else sm);s.uv.append(uvs[i] if uvs else None)
    def box(s,col,x,y,z,w,h,d,r=0,mat="plain",rot=None,den=1,seg=2,flat=None):
        k=(round(w,4),round(h,4),round(d,4),r,seg)
        if k not in _c:
            bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=(w,h,d),verts=bm.verts)
            if r: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(r,.49*min(w,h,d)),segments=seg,profile=.5,affect="EDGES")
            bm.normal_update();bm.verts.index_update();_c[k]=([tuple(v.co) for v in bm.verts],[[v.index for v in f.verts] for f in bm.faces]);bm.free()
        V,F=_c[k];M=Matrix.Translation((x,y+h/2,z))
        if rot: M=M@rot
        if flat: den=[flat if abs((Vector(V[f[1]])-Vector(V[f[0]])).cross(Vector(V[f[2]])-Vector(V[f[0]])).normalized().y)>.9 else den for f in F]
        s.add(V,F,mat,col,M,den)
    def lathe(s,col,x,y,z,prof,seg=20,mat="plain",rot=None,den=1):
        V=[];F=[];n=len(prof)
        for r,h in prof:
            for i in range(seg): a=i*2*math.pi/seg;V.append((r*math.sin(a),h,r*math.cos(a)))
        for j in range(n-1):
            for i in range(seg): k=(i+1)%seg;F.append([j*seg+i,j*seg+k,(j+1)*seg+k,(j+1)*seg+i])
        sm=[True]*len(F)
        if prof[-1][0]>.01: F.append([(n-1)*seg+i for i in range(seg)]);sm.append(False)
        if prof[0][0]>.01: F.append([i for i in range(seg)][::-1]);sm.append(False)
        M=Matrix.Translation((x,y,z));s.add(V,F,mat,col,M@rot if rot else M,den,sm)
    def cyl(s,col,x,y,z,r,h,r2=None,seg=18,rot=None,mat="plain",den=1):
        r2=r if r2 is None else r2;e=min(.06,h*.2,r*.3);s.lathe(col,x,y,z,[(r-e,0),(r,e),(r2,h-e),(r2-e,h)],seg,mat,rot,den)
    def tube(s,col,pts,r,seg=8,mat="plain",closed=False):
        P=[Vector(p) for p in pts];V=[];F=[];n=len(P);N=None
        for i,p in enumerate(P):
            t=((P[(i+1)%n] if closed or i<n-1 else p)-(P[i-1] if closed or i>0 else p)).normalized()
            if N is None: N=t.orthogonal().normalized()
            N=(N-t*N.dot(t)).normalized();B=t.cross(N);rr=r[i] if isinstance(r,(list,tuple)) else r
            for k in range(seg): a=k*2*math.pi/seg;V.append(tuple(p+N*math.cos(a)*rr+B*math.sin(a)*rr))
        for i in range(n if closed else n-1):
            for k in range(seg): q=(k+1)%seg;j=(i+1)%n;F.append([i*seg+k,i*seg+q,j*seg+q,j*seg+k])
        if not closed: F.append(list(range(seg))[::-1]);F.append([(n-1)*seg+k for k in range(seg)])
        s.add(V,F,mat,col,None,1,True,cull=False)
    def pic(s,name,x,y,z,w,h,rot=None,den=2.4,mat="art"):
        u0,v0,u1,v1=UV[name];M=Matrix.Translation((x,y,z))
        s.add([(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[[0,1,2,3]],mat,"#ffffff",M@rot if rot else M,den,False,[[(u0,v0),(u1,v0),(u1,v1),(u0,v1)]],cull=False)
    def disc(s,name,x,y,z,r,den=2):
        u0,v0,u1,v1=UV[name];n=40;A=[i*2*math.pi/n for i in range(n)]
        s.add([(r*math.cos(a),r*math.sin(a),0) for a in A],[list(range(n))],"art","#ffffff",Matrix.Translation((x,y,z)),den,False,[[((u0+u1)/2+(u1-u0)/2*.98*math.cos(a),(v0+v1)/2+(v1-v0)/2*.98*math.sin(a)) for a in A]],cull=False)
    def shell(s,col,fn,nu,nv,th,mat="fabric",den=1):
        """fn(u,v)->(점) 두께가 있는 휜 판"""
        P=[[Vector(fn(i/nu,j/nv)) for j in range(nv+1)] for i in range(nu+1)];V=[];F=[];q=lambda i,j,k:(i*(nv+1)+j)*2+k
        for i in range(nu+1):
            for j in range(nv+1):
                a=P[min(i+1,nu)][j]-P[max(i-1,0)][j];b=P[i][min(j+1,nv)]-P[i][max(j-1,0)];n=a.cross(b).normalized();V+=[tuple(P[i][j]+n*th/2),tuple(P[i][j]-n*th/2)]
        for i in range(nu):
            for j in range(nv): F+= [[q(i,j,0),q(i+1,j,0),q(i+1,j+1,0),q(i,j+1,0)],[q(i,j,1),q(i,j+1,1),q(i+1,j+1,1),q(i+1,j,1)]]
        for i in range(nu): F+=[[q(i,0,0),q(i,0,1),q(i+1,0,1),q(i+1,0,0)],[q(i,nv,0),q(i+1,nv,0),q(i+1,nv,1),q(i,nv,1)]]
        for j in range(nv): F+=[[q(0,j,0),q(0,j+1,0),q(0,j+1,1),q(0,j,1)],[q(nu,j,0),q(nu,j,1),q(nu,j+1,1),q(nu,j+1,0)]]
        s.add(V,F,mat,col,None,den,True,cull=False)
    def mesh(s,mats):
        me=bpy.data.meshes.new(s.n);me.from_pydata(s.v,[],s.f);names=sorted(set(s.m))
        for k in names: me.materials.append(mats[k])
        me.polygons.foreach_set("material_index",[names.index(k) for k in s.m]);me.polygons.foreach_set("use_smooth",s.sm)
        ca=me.color_attributes.new("tint","FLOAT_COLOR","CORNER");u1=me.uv_layers.new(name="art");me.uv_layers.new(name="bake");da=me.attributes.new("den","FLOAT","FACE")
        C=[];U=[]
        for f,c,u in zip(s.f,s.col,s.uv):
            C+=list((*c,1))*len(f);U+=[x for p in (u or [(0,0)]*len(f)) for x in p]
        ca.data.foreach_set("color",C);u1.data.foreach_set("uv",U);da.data.foreach_set("value",s.den)
        me.update();o=bpy.data.objects.new(s.n,me);bpy.context.scene.collection.objects.link(o);return o
def rx(a): return Matrix.Rotation(a,4,"X")
def ry(a): return Matrix.Rotation(a,4,"Y")
def rz(a): return Matrix.Rotation(a,4,"Z")
T=lambda x,y,z:Matrix.Translation((x,y,z))
