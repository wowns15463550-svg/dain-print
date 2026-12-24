# 빛(그림자)과 색을 따로 구워서 합치기
import sys;sys.argv=sys.argv[:1]+sys.argv[1:]
exec(open("/tmp/bl/uv.py").read())
OUT=sys.argv[4] if len(sys.argv)>4 else "lo";SPP=int(sys.argv[1]);N=int(sys.argv[2]);ONLY=sys.argv[3] if len(sys.argv)>3 else "neswfc"
OB["f"]=SH[4];OB["c"]=SH[5]
for k in "fc":
    L=OB[k].data.uv_layers["bake"]
    for i,l in enumerate(OB[k].data.loops): v=OB[k].data.vertices[l.vertex_index].co;L.data[i].uv=(v.x/(2*R)+.5,v.y/(2*R)+.5)
S.cycles.use_denoising=False
def bake(o,typ,n,spp,**kw):
    im=bpy.data.images.new("t",n,n,float_buffer=True,alpha=True);im.generated_color=(0,0,0,0)
    for m in o.data.materials:
        nt=m.node_tree;t=nt.nodes.new("ShaderNodeTexImage");t.name="BT";t.image=im;nt.nodes.active=t
        for x in nt.nodes: x.select=x==t
    act(o);o.data.uv_layers.active=o.data.uv_layers["bake"];S.cycles.samples=spp;S.render.bake.margin=0
    bpy.ops.object.bake(type=typ,uv_layer="bake",use_clear=False,margin=0,**kw)
    a=np.empty(n*n*4,np.float32);im.pixels.foreach_get(a);a=a.reshape(n,n,4)[::-1].copy()
    for m in o.data.materials: m.node_tree.nodes.remove(m.node_tree.nodes["BT"])
    bpy.data.images.remove(im);return a
for k in ONLY:
    o=OB[k];n={"f":1536,"c":512}.get(k,N);t=time.time()
    if o.data.uv_layers.get("art") is None: pass
    L=bake(o,"DIFFUSE",n,SPP,pass_filter={"DIRECT","INDIRECT"});print(k,"light %.0fs"%(time.time()-t),flush=True)
    A=bake(o,"DIFFUSE",n,4,pass_filter={"COLOR"});E=bake(o,"EMIT",n,4)
    np.savez(f"/tmp/bl/{OUT}/bk_{k}.npz",L=L.astype(np.float16),A=A.astype(np.float16),E=E[...,:3].astype(np.float16));print(k,"done %.0fs"%(time.time()-t),flush=True)
# 모양 저장
np.savez(f"/tmp/bl/{OUT}/geo.npz",**{f"{k}_{a}":b for k in "nesw" for a,b in (lambda me:dict(v=np.array([v.co for v in me.vertices],np.float32),lv=np.array([l.vertex_index for l in me.loops]),uv=np.array([tuple(u.uv) for u in me.uv_layers["bake"].data],np.float32),ls=np.array([p.loop_start for p in me.polygons]),lt=np.array([p.loop_total for p in me.polygons])))(OB[k].data).items()})
