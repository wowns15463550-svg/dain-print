import bpy,math,sys,time
from mathutils import Matrix,Vector
W,H=1.48,2.10
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
def mat(name,img=None,col=None,rough=.45,crease=False,scale=None,bump=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;b=n["Principled BSDF"];b.inputs["Roughness"].default_value=rough
    if img:
        t=n.new("ShaderNodeTexImage");t.image=bpy.data.images.load(img);l.new(t.outputs[0],b.inputs["Base Color"])
        if bump:
            u=n.new("ShaderNodeBump");u.inputs["Strength"].default_value=bump;u.inputs["Distance"].default_value=.01;l.new(t.outputs[0],u.inputs["Height"]);l.new(u.outputs[0],b.inputs["Normal"])
    if col: b.inputs["Base Color"].default_value=(*col,1)
    if crease: # 책등에서 6mm 자리의 접힌 골
        uv=n.new("ShaderNodeTexCoord");sx=n.new("ShaderNodeSeparateXYZ");l.new(uv.outputs["UV"],sx.inputs[0])
        a=n.new("ShaderNodeMath");a.operation="SUBTRACT";a.inputs[1].default_value=.042;l.new(sx.outputs[0],a.inputs[0])
        c=n.new("ShaderNodeMath");c.operation="ABSOLUTE";l.new(a.outputs[0],c.inputs[0])
        r=n.new("ShaderNodeMapRange");r.interpolation_type="SMOOTHSTEP";r.inputs[2].default_value=.007;l.new(c.outputs[0],r.inputs[0])
        u=n.new("ShaderNodeBump");u.inputs["Strength"].default_value=.6;u.inputs["Distance"].default_value=.012;l.new(r.outputs[0],u.inputs["Height"]);l.new(u.outputs[0],b.inputs["Normal"])
    return m
def pages(t):
    m=mat("pages"+str(t),col=(.86,.84,.79),rough=.8);n=m.node_tree.nodes;l=m.node_tree.links;b=n["Principled BSDF"]
    c=n.new("ShaderNodeTexCoord");mp=n.new("ShaderNodeMapping");mp.inputs["Scale"].default_value=(.6,.6,260);l.new(c.outputs["Object"],mp.inputs[0])
    z=n.new("ShaderNodeTexNoise");z.inputs["Scale"].default_value=1;z.inputs["Detail"].default_value=3;l.new(mp.outputs[0],z.inputs[0])
    r=n.new("ShaderNodeValToRGB");r.color_ramp.elements[0].position=.35;r.color_ramp.elements[0].color=(.68,.65,.6,1);r.color_ramp.elements[1].position=.58;r.color_ramp.elements[1].color=(.9,.88,.83,1)
    l.new(z.outputs[0],r.inputs[0]);l.new(r.outputs[0],b.inputs["Base Color"])
    u=n.new("ShaderNodeBump");u.inputs["Strength"].default_value=.5;u.inputs["Distance"].default_value=.004;l.new(z.outputs[0],u.inputs["Height"]);l.new(u.outputs[0],b.inputs["Normal"]);return m
def quad(v,m,par):
    me=bpy.data.meshes.new("q");me.from_pydata(v,[],[(0,1,2,3)]);uv=me.uv_layers.new()
    for i,c in enumerate([(0,0),(1,0),(1,1),(0,1)]): uv.data[i].uv=c
    me.materials.append(m);o=bpy.data.objects.new("q",me);S.collection.objects.link(o);o.parent=par;return o
def box(x0,y0,z0,x1,y1,z1,m,par,bev=0):
    bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.scale=(x1-x0,y1-y0,z1-z0);o.location=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);o.data.materials.append(m)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.parent=par
    if bev: b=o.modifiers.new("b","BEVEL");b.width=bev;b.segments=3
    return o
def book(k,T,M,col):
    p=bpy.data.objects.new(k,None);S.collection.objects.link(p);c=.004
    ed=mat(k+"e",col=col,rough=.5);pg=pages(T)
    box(.004,0.001,c,W-.001,H-.001,T-c,pg,p)
    box(0,0,0,W,H,c,ed,p,.0012);box(0,0,T-c,W,H,T,ed,p,.0012);box(-.003,0,0,.003,H,T,ed,p,.0014)
    e=.0006
    quad([(0.001,0.001,T+e),(W-.001,0.001,T+e),(W-.001,H-.001,T+e),(0.001,H-.001,T+e)],mat(k+"f",k+"_f.png",rough=.42,crease=True),p)
    quad([(-.003-e,H-.001,.002),(-.003-e,.001,.002),(-.003-e,.001,T-.002),(-.003-e,H-.001,T-.002)],mat(k+"s",None,rough=.42),p)
    s=p.children[-1];nt=s.data.materials[0].node_tree;t=nt.nodes.new("ShaderNodeTexImage");t.image=bpy.data.images.load(k+"_sp.png");nt.links.new(t.outputs[0],nt.nodes["Principled BSDF"].inputs["Base Color"])
    p.matrix_world=M;return p

KIND=sys.argv[3]
R=Matrix.Rotation;Tm=Matrix.Translation
lin=lambda h:tuple(((int(h[i:i+2],16)/255)**2.2) for i in(1,3,5))
def area(loc,to,size,pw,col=(1,1,1)):
    l=bpy.data.lights.new("l","AREA");l.shape="RECTANGLE";l.size,l.size_y=size;l.energy=pw;l.color=col;o=bpy.data.objects.new("l",l);S.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat("-Z","Y").to_euler()
# 둥글게 이어지는 회색 배경
V=[];F=[]
pr=[(-14,0),(3.2,0)]+[(3.2+2.2*math.sin(t*math.pi/24),2.2-2.2*math.cos(t*math.pi/24)) for t in range(1,13)]+[(5.4,14)]
for y,z in pr: V+=[(-16,y,z),(16,y,z)]
for n in range(len(pr)-1): F.append([n*2,n*2+1,n*2+3,n*2+2])
me=bpy.data.meshes.new("bg");me.from_pydata(V,[],F);me.materials.append(mat("bg",col=(.62,.63,.645),rough=.75))
for p in me.polygons: p.use_smooth=True
S.collection.objects.link(bpy.data.objects.new("bg",me))
CAM=dict(work=((-.9,-9.6,4.3),(-.05,-.35,.78),63),perfect=((-.55,-9.4,5.3),(-.03,-.52,.66),66),spring=((-1.0,-6.1,6.6),(.4,-.52,.05),82))[KIND]
if KIND=="work":
    # 세워 둔 네 권 + 앞에 눕힌 두 권
    for n,(x,y,a,c) in enumerate([(-2.62,.98,-15,"#1E4BD2"),(-1.32,.68,-15,"#E4572E"),(-.02,.38,-15,"#0E8F78"),(1.28,.08,-15,"#3B2A78")]):
        T=[.17,.21,.15,.19][n];book(f"w{n+1}",T,Tm((x,y,.002))@R(math.radians(-a),4,"Z")@R(math.radians(90),4,"X"),lin(c))
    book("w1b",.17,Tm((-1.55,-2.3,.001))@R(math.radians(13),4,"Z"),lin("#1E4BD2"));book("w3b",.15,Tm((.42,-2.45,.001))@R(math.radians(-8),4,"Z"),lin("#0E8F78"))
elif KIND=="perfect":
    for n,(x,y,a,c) in enumerate([(-2.62,1.12,-13,"#1D5BFF"),(-1.34,.84,-13,"#FF7A45"),(-.06,.56,-13,"#12B5A6"),(1.22,.28,-13,"#6A45F0")]):
        book(f"k{n+1}",[.16,.2,.15,.18][n],Tm((x,y,.002))@R(math.radians(-a),4,"Z")@R(math.radians(90),4,"X"),lin(c))
    # 펼친 문제집: 가운데로 말려 들어가는 두 쪽
    par=bpy.data.objects.new("op",None);S.collection.objects.link(par);T=.105;pg=pages(T);PW=1.46;q=60
    prof=lambda u:.012+T*(1-math.exp(-u*PW/.05))*(.88+.34*math.exp(-((u-.24)/.24)**2)-.10*u)
    for sd,img in((-1,"in_l.png"),(1,"in_r.png")):
        V=[];F=[];uv=[]
        for i in range(q+1):
            u=(i/q)**1.5
            for y in(0,H): V.append((sd*(.002+u*PW),y,prof(u)))
        for i in range(q):
            f=[i*2,i*2+2,i*2+3,i*2+1];F.append(f if sd>0 else f[::-1])
        me=bpy.data.meshes.new("pg");me.from_pydata(V,[],F);U=me.uv_layers.new()
        for l in me.loops: i=l.vertex_index;u=(i//2/q)**1.5;U.data[l.index].uv=((u if sd>0 else 1-u),i%2)
        me.materials.append(mat("in"+img,img[:-4]+"d.png",rough=.8));me.polygons.foreach_set("use_smooth",[True]*len(F));o=bpy.data.objects.new("pg",me);S.collection.objects.link(o);o.parent=par
        # 종이 묶음 옆면
        for y,fl in((.001,0),(H-.001,1)):
            V=[];F=[]
            for i in range(q+1): u=(i/q)**1.5;V+=[(sd*(.002+u*PW),y,.006),(sd*(.002+u*PW),y,prof(u)-.0008)]
            for i in range(q): f=[i*2,i*2+2,i*2+3,i*2+1];F.append(f)
            me=bpy.data.meshes.new("sd");me.from_pydata(V,[],F);me.materials.append(pg);o=bpy.data.objects.new("sd",me);S.collection.objects.link(o);o.parent=par
        x=sd*(.002+PW-.0005);quad([(x,0,.006),(x,H,.006),(x,H,prof(1)-.0008),(x,0,prof(1)-.0008)],pg,par)
        box(min(0,sd*(PW+.004)),-.002,0,max(0,sd*(PW+.004)),H+.002,.006,mat("ce",col=lin("#1D5BFF"),rough=.5),par)
    par.matrix_world=Tm((.05,-2.62,.002))@R(math.radians(4),4,"Z")
else:
    PW,PH,T=2.10,2.97,.115;par=bpy.data.objects.new("sp",None);S.collection.objects.link(par);pg=pages(T)
    n=46;import random;random.seed(3)
    for i in range(n):
        z=.006+i*(T-.008)/n;box(.002+random.uniform(0,.004),.001+random.uniform(0,.004),z,PW-.002+random.uniform(-.003,.002),PH-.001,z+(T-.008)/n*.93,mat(f"p{i}",col=(.88,.875,.85),rough=.85),par)
    quad([(.0,.0,T),(PW,.0,T),(PW,PH,T),(0,PH,T)],mat("rep","rep_m.png",rough=.85),par)
    # 무광 반투명 필름
    fm=bpy.data.materials.new("film");fm.use_nodes=True;nt=fm.node_tree;b=nt.nodes["Principled BSDF"];b.inputs["Base Color"].default_value=(1,1,1,1);b.inputs["Transmission Weight"].default_value=1;b.inputs["Roughness"].default_value=.3;b.inputs["Specular IOR Level"].default_value=.15;b.inputs["IOR"].default_value=1.15
    tr=nt.nodes.new("ShaderNodeBsdfTransparent");tr.inputs[0].default_value=(.965,.97,.975,1);gl=nt.nodes.new("ShaderNodeBsdfGlossy");gl.inputs["Roughness"].default_value=.45;mx=nt.nodes.new("ShaderNodeMixShader");mx.inputs[0].default_value=.07;nt.links.new(tr.outputs[0],mx.inputs[1]);nt.links.new(gl.outputs[0],mx.inputs[2]);nt.links.new(mx.outputs[0],nt.nodes["Material Output"].inputs["Surface"])
    def film(z,lift):
        V=[];F=[];q=24
        for i in range(q+1):
            u=i/q;x=-.012+u*(PW+.024);V+=[(x,-.012,z+lift*max(0,u-.25)**2.2),(x,PH+.012,z+lift*max(0,u-.25)**2.2*.8)]
        for i in range(q): F.append([i*2,i*2+2,i*2+3,i*2+1])
        me=bpy.data.meshes.new("film");me.from_pydata(V,[],F);me.materials.append(fm);o=bpy.data.objects.new("film",me);o.visible_shadow=False;S.collection.objects.link(o);o.parent=par;m=o.modifiers.new("s","SOLIDIFY");m.thickness=.0035
        for p in me.polygons: p.use_smooth=True
    film(T+.006,.055);film(.001,0)
    # 검정 트윈링
    wm=mat("wire",col=(.012,.012,.013),rough=.28);r=.006;RD=.084;cx=.06-RD+.012;cz=T/2+.004
    def wire(pts):
        c=bpy.data.curves.new("w","CURVE");c.dimensions="3D";c.bevel_depth=r;c.bevel_resolution=4;s=c.splines.new("NURBS");s.points.add(len(pts)-1);s.use_endpoint_u=True;s.order_u=4
        for p,q in zip(s.points,pts): p.co=(*q,1)
        c.materials.append(wm);o=bpy.data.objects.new("w",c);S.collection.objects.link(o);o.parent=par
    N=34;ys=[PH-(.09+k*.084667) for k in range(N)]
    for y in ys:
        A=[math.radians(t) for t in range(-28,300,12)];f=lambda t,s:(cx+RD*math.cos(t),y+s*(.0125+.005*math.sin(max(0,min(math.pi,t)))),cz+RD*1.02*math.sin(t))
        wire([f(t,-1) for t in A]+[(f(A[-1],0)[0]+.012,y,f(A[-1],0)[2]-.001)]+[f(t,1) for t in A[::-1]])
    par.matrix_world=Tm((-.72,-1.62,.05))@R(math.radians(-13),4,"Z")
    par.location.z=.045
    # 밑의 한 권 (뒤에 겹쳐 놓음)
area((-5.5,1.0,6.2),(.2,0,0),(2.6,2.6),620 if KIND!='perfect' else 400,(1,.97,.93));area((5,-3,5),(0,0,.5),(5,5),150,(.9,.95,1))
if KIND=='perfect': area((-1.5,-9,3.2),(0,.6,1),(5,3),270)
w=bpy.data.worlds.new("w");S.world=w;w.use_nodes=True;w.node_tree.nodes["Background"].inputs[0].default_value=(.93,.95,1,1);w.node_tree.nodes["Background"].inputs[1].default_value=.36
cd=bpy.data.cameras.new("c");cam=bpy.data.objects.new("c",cd);S.collection.objects.link(cam);S.camera=cam;cam.location=CAM[0];tgt=Vector(CAM[1]);cam.rotation_euler=(tgt-cam.location).to_track_quat("-Z","Y").to_euler();cd.lens=CAM[2];cd.dof.use_dof=True;cd.dof.focus_distance=(tgt-cam.location).length-.4;cd.dof.aperture_fstop=1.6
S.view_settings.exposure=.38 if KIND=='work' else .2 if KIND=='perfect' else .1;S.render.engine="CYCLES";S.cycles.samples=int(sys.argv[2]);S.cycles.use_denoising=True;S.cycles.use_adaptive_sampling=True
if len(sys.argv)>4: cd.lens*=.8
k=float(sys.argv[1]);wh=(1100,1375) if len(sys.argv)>4 else (1200,1200) if KIND!="spring" else (1100,1375);S.render.resolution_x=int(wh[0]*k);S.render.resolution_y=int(wh[1]*k);S.view_settings.view_transform='Standard'
S.render.image_settings.file_format="PNG";S.render.filepath=f"/tmp/bl/{KIND}.png";t=time.time();bpy.ops.render.render(write_still=True);print("sec",round(time.time()-t))
