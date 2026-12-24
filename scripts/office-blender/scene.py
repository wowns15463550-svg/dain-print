from office import *
import sys
A="/home/claude/dain-print/public/assets/"
from PIL import Image
for a,b in(("pv-top-wood","wood"),("pv-shop-wall","brick"),("pv-shop-floor","floor"),("pv-room-n","out")): Image.open(A+a+".webp").convert("RGB").save(f"/tmp/bl/{b}.png")
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
def node(m,t,**k):
    n=m.node_tree.nodes.new("ShaderNode"+t)
    for a,b in k.items(): setattr(n,a,b)
    return n
def new(name,rough=.5):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes["Principled BSDF"];b.inputs["Roughness"].default_value=rough;return m,b,m.node_tree.links
def tinted(name,rough,scale=0,amt=0):
    m,b,l=new(name,rough);a=node(m,"VertexColor",layer_name="tint")
    if scale:
        c=node(m,"TexCoord");z=node(m,"TexNoise");z.inputs["Scale"].default_value=scale;z.inputs["Detail"].default_value=4;l.new(c.outputs["Object"],z.inputs[0]);r=node(m,"MapRange");r.inputs[3].default_value=1-amt;r.inputs[4].default_value=1+amt*.6;l.new(z.outputs[0],r.inputs[0])
        x=node(m,"VectorMath",operation="SCALE");l.new(a.outputs[0],x.inputs[0]);l.new(r.outputs[0],x.inputs["Scale"]);l.new(x.outputs[0],b.inputs["Base Color"])
    else: l.new(a.outputs[0],b.inputs["Base Color"])
    return m
def image(name,file,uv=None,scale=1,rough=.5,emit=0,mul=None):
    m,b,l=new(name,rough);t=node(m,"TexImage");t.image=bpy.data.images.load(file)
    if uv: u=node(m,"UVMap",uv_map=uv);l.new(u.outputs[0],t.inputs[0])
    else:
        t.projection="BOX";t.projection_blend=.1;c=node(m,"TexCoord");p=node(m,"Mapping");p.inputs["Scale"].default_value=(scale if isinstance(scale,tuple) else (scale,)*3);l.new(c.outputs["Object"],p.inputs[0]);l.new(p.outputs[0],t.inputs[0])
    o=t.outputs[0]
    if mul: x=node(m,"VectorMath",operation="MULTIPLY");x.inputs[1].default_value=mul;l.new(o,x.inputs[0]);o=x.outputs[0]
    if emit: b.inputs["Base Color"].default_value=(.02,.02,.02,1);l.new(o,b.inputs["Emission Color"]);b.inputs["Emission Strength"].default_value=emit
    else: l.new(o,b.inputs["Base Color"])
    return m
MATS=dict(plain=tinted("plain",.45),fabric=tinted("fabric",.9,9,.22),leaf=tinted("leaf",.5,1.2,.25),card=tinted("card",.8,5,.1),wood=image("wood","/tmp/bl/wood.png",scale=.06,mul=(.86,.8,.72)),art=image("art","/tmp/bl/art.png","art"),screen=image("screen","/tmp/bl/art.png","art",emit=.85))
gm,gb,gl=new("glass",.6);gb.inputs["Base Color"].default_value=(.66,.72,.72,1);gb.inputs["Emission Color"].default_value=(.8,.9,.95,1);gb.inputs["Emission Strength"].default_value=.2;MATS["glass"]=gm
# 바깥 껍데기: 벽(창 구멍) · 바닥 · 천장
def shell(name,V,F,mat):
    me=bpy.data.meshes.new(name);me.from_pydata(V,[],F);me.uv_layers.new(name="bake");me.materials.append(mat);o=bpy.data.objects.new(name,me);S.collection.objects.link(o);return o
def grid(rects,M):
    V=[];F=[]
    for x0,y0,x1,y1 in rects: b=len(V);V+=[tuple(M@Vector(p)) for p in((x0,y0,0),(x1,y0,0),(x1,y1,0),(x0,y1,0))];F.append([b,b+1,b+2,b+3])
    return V,F
brick=image("brick","/tmp/bl/brick.png",scale=.02,mul=(.93,.93,.93));SH=[]
wx,wy,ww,wh=-9,15.6,24,13.2;a,b,c,d=wx-ww/2,wy-wh/2,wx+ww/2,wy+wh/2
for g in GROUPS:
    if g.n=="n":
        V,F=grid([(-R,0,a,H),(c,0,R,H),(a,0,c,b),(a,d,c,H)],g.wall)
        k=len(V);D=-1.1  # 창틀 깊이
        for p,q in(((a,b),(c,b)),((c,b),(c,d)),((c,d),(a,d)),((a,d),(a,b))):
            i=len(V);V+=[tuple(g.wall@Vector(t)) for t in((*p,0),(*p,D),(*q,D),(*q,0))];F.append([i,i+1,i+2,i+3])
    else: V,F=grid([(-R,0,R,H)],g.wall)
    SH.append(shell("wall_"+g.n,V,F,brick))
white,wb,_=new("white",.8);wb.inputs["Base Color"].default_value=(.8,.8,.79,1)
floorm=image("floorm","/tmp/bl/floor.png",scale=1/23,rough=.35,mul=(.8,.8,.8))
SH.append(shell("floor",[(-R,-R,0),(R,-R,0),(R,R,0),(-R,R,0)],[[0,1,2,3]],floorm));SH.append(shell("ceil",[(-R,-R,H),(-R,R,H),(R,R,H),(R,-R,H)],[[0,1,2,3]],white))
# 걸레받이 · 천장 등
for g in GROUPS:
    w=g
    if g.n!="s": g.box("#D9D9D6",0,0,.06,2*R,.8,.12,0,den=.3)
FUR=[g.mesh(MATS) for g in GROUPS];LV=[g.mesh(MATS) for g in LEAF]
def prox(x,y,z,w,d,h,col=(.35,.36,.38,1)): # 가운데 책상(그림자용)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=bpy.context.object;o.scale=(w,d,h);m,b,_=new("px");b.inputs["Base Color"].default_value=col;o.data.materials.append(m);return o
FY=7.4;PX=[prox(0,0,FY-.25,20,13,.5,(.1,.3,.25,1))]+[prox(x*8.8,y*5.4,3.5,.5,.5,7) for x in(-1,1) for y in(-1,1)]+[prox(x*8.8,0,.6,.4,10.6,.4) for x in(-1,1)]
LED=[]
for x in(-9,9):
    for y in(-11,0,11):
        bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,H-.3));o=bpy.context.object;o.scale=(13,1.3,.5);m,b,_=new("led");b.inputs["Emission Color"].default_value=(1,.97,.92,1);b.inputs["Emission Strength"].default_value=2.6;o.data.materials.append(m);LED.append(o)
# 하늘빛(창) · 해
l=bpy.data.lights.new("sky","AREA");l.shape="RECTANGLE";l.size,l.size_y=ww-.4,wh-.4;l.energy=7000;l.color=(.86,.93,1);o=bpy.data.objects.new("sky",l);S.collection.objects.link(o);o.location=(wx,R+1.6,wy-1.2);o.rotation_euler=(math.radians(-78),0,0)
l.spread=math.radians(165)
su=bpy.data.lights.new("sun","SUN");su.energy=4.5;su.angle=math.radians(1.2);su.color=(1,.93,.82);so=bpy.data.objects.new("sun",su);S.collection.objects.link(so);so.rotation_euler=Vector((.42,-.62,-.85)).to_track_quat("-Z","Y").to_euler()
o.visible_shadow=False
w=bpy.data.worlds.new("w");S.world=w;w.use_nodes=True;w.node_tree.nodes["Background"].inputs[1].default_value=0
S.render.engine="CYCLES";S.cycles.use_denoising=True;S.cycles.max_bounces=8;S.cycles.diffuse_bounces=6;S.cycles.sample_clamp_indirect=8;S.view_settings.view_transform="Standard"
def tone(x,e=1.0):
    x=np.maximum(x*e,0);t=.55;y=np.where(x<t,x,t+(1-t)*(1-np.exp(-(x-t)/(1-t))));return np.where(y<=.0031308,y*12.92,1.055*np.power(np.maximum(y,1e-9),1/2.4)-.055)
if __name__=="__main__":
    print("tris",sum(len(p.vertices)-2 for o in FUR+LV for p in o.data.polygons))
    from PIL import Image
    cd=bpy.data.cameras.new("c");cam=bpy.data.objects.new("c",cd);S.collection.objects.link(cam);S.camera=cam;cd.lens=24;cd.clip_end=200
    S.render.resolution_x,S.render.resolution_y=640,480;S.cycles.samples=20;S.render.image_settings.file_format="OPEN_EXR"
    for i,(p,t) in enumerate((((3,-19,16),(-2,25,9)),((-19,-6,15),(25,3,9)),((4,18,15),(-3,-25,9)),((19,5,14),(-25,-1,9)))):
        cam.location=p;cam.rotation_euler=(Vector(t)-Vector(p)).to_track_quat("-Z","Y").to_euler();S.render.filepath=f"/tmp/bl/v{i}.exr";bpy.ops.render.render(write_still=True)
        im=bpy.data.images.load(f"/tmp/bl/v{i}.exr");a=np.empty(640*480*4,np.float32);im.pixels.foreach_get(a);a=a.reshape(480,640,4)[::-1,:,:3];print(i,np.percentile(a.mean(2),[5,50,95]))
        Image.fromarray((tone(a,float(sys.argv[1]) if len(sys.argv)>1 else 1)*255).clip(0,255).astype(np.uint8)).save(f"/tmp/bl/v{i}.png")
