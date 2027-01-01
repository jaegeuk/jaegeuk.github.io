# Glass, ice, fruit, leaves, light and camera for drinks.py
import bpy, bmesh, math, random, sys
from mathutils import Vector, Euler, noise
import numpy as np
C=bpy.context; D=bpy.data
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=C.scene; s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'
    c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.sample_clamp_indirect=6; c.blur_glossy=0.6
    c.max_bounces=16; c.transmission_bounces=14; c.transparent_max_bounces=14; c.glossy_bounces=6; c.diffuse_bounces=3
    s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Punchy'; s.view_settings.exposure=.55
    return s
def link(o): C.scene.collection.objects.link(o); return o
def hexc(h,a=1):
    h=h.lstrip('#'); v=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in v)+(a,)
def mat(name,**k):
    m=D.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; b=n.get('Principled BSDF')
    for a,v in k.items():
        key={'color':'Base Color','rough':'Roughness','trans':'Transmission Weight','ior':'IOR','metal':'Metallic','sss':'Subsurface Weight','sssr':'Subsurface Radius','ssss':'Subsurface Scale','coat':'Coat Weight','spec':'Specular IOR Level','emit':'Emission Color','emits':'Emission Strength','alpha':'Alpha','sheen':'Sheen Weight'}[a]
        b.inputs[key].default_value=hexc(v) if isinstance(v,str) else v
    return m
def nd(m,t,**k):
    n=m.node_tree.nodes.new(t)
    for a,v in k.items(): setattr(n,a,v)
    return n
def ln(m,a,b): m.node_tree.links.new(a,b)
def bsdf(m): return m.node_tree.nodes['Principled BSDF']
def bump(m,scale=20,strength=.3,dist=.05,detail=4,kind='ShaderNodeTexNoise'):
    t=nd(m,kind); t.inputs['Scale'].default_value=scale
    if 'Detail' in t.inputs: t.inputs['Detail'].default_value=detail
    co=nd(m,'ShaderNodeTexCoord'); ln(m,co.outputs['Object'],t.inputs['Vector'])
    b=nd(m,'ShaderNodeBump'); b.inputs['Strength'].default_value=strength; b.inputs['Distance'].default_value=dist
    ln(m,t.outputs[0] if kind=='ShaderNodeTexVoronoi' else t.outputs['Factor' if 'Factor' in t.outputs else 0],b.inputs['Height']); ln(m,b.outputs[0],bsdf(m).inputs['Normal'])
    return t
def zramp(m,stops,z0,z1,inp='Base Color'):
    co=nd(m,'ShaderNodeTexCoord'); sp=nd(m,'ShaderNodeSeparateXYZ'); mr=nd(m,'ShaderNodeMapRange'); r=nd(m,'ShaderNodeValToRGB')
    nz=nd(m,'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=.35
    ad=nd(m,'ShaderNodeMath',operation='MULTIPLY_ADD'); ad.inputs[1].default_value=(z1-z0)*.22; 
    ln(m,co.outputs['Object'],sp.inputs[0]); ln(m,co.outputs['Object'],nz.inputs['Vector'])
    ln(m,nz.outputs[0],ad.inputs[0]); ln(m,sp.outputs['Z'],ad.inputs[2]); ln(m,ad.outputs[0],mr.inputs['Value'])
    off=(z1-z0)*.11
    mr.inputs['From Min'].default_value=z0+off; mr.inputs['From Max'].default_value=z1+off
    e=r.color_ramp.elements
    while len(e)<len(stops): e.new(.5)
    for x,(p,c) in zip(e,stops): x.position=p; x.color=hexc(c)
    ln(m,mr.outputs[0],r.inputs[0]); ln(m,r.outputs[0],bsdf(m).inputs[inp]); return r
def lathe(name,prof,m,seg=128,smooth=True):
    vs=[];fs=[];rings=[]
    for r,z in prof:
        if r<1e-5: rings.append([len(vs)]); vs.append((0,0,z))
        else:
            i=len(vs); rings.append(list(range(i,i+seg)))
            vs+=[(r*math.cos(2*math.pi*k/seg),r*math.sin(2*math.pi*k/seg),z) for k in range(seg)]
    for a,b in zip(rings,rings[1:]):
        for k in range(seg):
            j=(k+1)%seg
            if len(a)==1 and len(b)==1: continue
            if len(a)==1: fs.append((a[0],b[j],b[k]))
            elif len(b)==1: fs.append((a[k],a[j],b[0]))
            else: fs.append((a[k],a[j],b[j],b[k]))
    me=D.meshes.new(name); me.from_pydata(vs,[],fs); me.materials.append(m)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    if smooth: me.shade_smooth()
    return link(D.objects.new(name,me))
def smoothp(p,n=6):
    """Catmull-Rom through the profile points"""
    o=[]; q=[p[0]]+p+[p[-1]]
    for i in range(1,len(q)-2):
        for k in range(n):
            t=k/n; r=[]
            for d in (0,1):
                a,b,c,e=q[i-1][d],q[i][d],q[i+1][d],q[i+2][d]
                r.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-e)*t*t+(-a+3*b-3*c+e)*t**3))
            o.append((max(r[0],0),r[1]))
    o.append(p[-1]); return o
GLASS=None
def glass():
    global GLASS
    GLASS=mat('glass',color='#ffffff',rough=0,trans=1,ior=1.47); return GLASS
def tumbler(r0,r1,h,wall=.22,base=.9):
    """straight glass: returns inner radius function"""
    n=24; out=[(0,0),(r0-.35,0),(r0-.1,.06),(r0,.3)]+[(r0+(r1-r0)*k/n,.3+(h-.3)*k/n) for k in range(1,n+1)]
    inn=[(r1-wall*.5,h+.1),(r1-wall,h)]+[(r0+(r1-r0)*k/n-wall,base+.4+(h-base-.4)*k/n) for k in range(n-1,-1,-1)]+[(r0-wall-.25,base+.08),(r0-wall-.7,base),(0,base)]
    lathe('tumbler',out+inn,GLASS or glass())
    return lambda z: (r0+(r1-r0)*max(0,(z-.3)/(h-.3)))-wall
def liquid(rin,z0,z1,m,over=.025,meniscus=.12):
    n=24; p=[(0,z0-.02),(rin(z0)-.72,z0-.02),(rin(z0)-.25,z0+.08)]+[(rin(z0+.4+(z1-z0-.4)*k/n)+over,z0+.4+(z1-z0-.4)*k/n) for k in range(n+1)]
    R=rin(z1); p[-1]=(R+over,z1+meniscus); p+=[(R-.1,z1+.035),(R-.3,z1),(0,z1)]
    return lathe('liquid',p,m)
def drink(stops,z0,z1,rough=0,ior=1.34):
    m=mat('drink',rough=rough,trans=1,ior=ior); zramp(m,stops,z0,z1); return m
ICE=None
def icemat():
    global ICE
    if ICE: return ICE
    m=mat('ice',color='#f6fbff',rough=.04,trans=1,ior=1.24); t=bump(m,.9,.35,.25,3)
    ICE=m; return m
COREM=None
def ice(loc,s=2.3,rot=None,seed=0,core=True):
    global COREM
    rnd=random.Random(seed); me=D.meshes.new('ice'); bm=bmesh.new(); bmesh.ops.create_cube(bm,size=s)
    for v in bm.verts: v.co+=Vector([rnd.uniform(-.07,.07)*s for _ in range(3)])
    bmesh.ops.bevel(bm,geom=bm.edges[:]+bm.verts[:],offset=s*.13,segments=4,profile=.6,affect='EDGES'); 
    bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if e.calc_length()>s*.3],cuts=5,use_grid_fill=True)
    for v in bm.verts:
        n=noise.noise(v.co*(1.6/s)+Vector((seed*3.1,0,0))); v.co+=v.co.normalized()*n*s*.05
    bm.to_mesh(me); bm.free(); me.materials.append(icemat()); me.shade_smooth()
    o=link(D.objects.new('ice',me)); o.location=loc; o.rotation_euler=rot or [rnd.uniform(0,6.28) for _ in range(3)]
    if core:
        if not COREM:
            COREM=mat('core',color='#ffffff',rough=.5,trans=.0,alpha=.16)
            co=nd(COREM,'ShaderNodeTexCoord'); nz=nd(COREM,'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=5; nz.inputs['Detail'].default_value=6; r=nd(COREM,'ShaderNodeValToRGB')
            r.color_ramp.elements[0].position=.5; r.color_ramp.elements[0].color=(0,0,0,1); r.color_ramp.elements[1].position=.72; r.color_ramp.elements[1].color=(.5,.5,.5,1)
            ln(COREM,co.outputs['Object'],nz.inputs['Vector']); ln(COREM,nz.outputs[0],r.inputs[0]); ln(COREM,r.outputs[0],bsdf(COREM).inputs['Alpha'])
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4,radius=s*.3); k=C.object; k.data.materials.append(COREM); k.data.shade_smooth(); k.parent=o; k.scale=(1,.8,1.1)
        for v in k.data.vertices: v.co*=1+.5*noise.noise(v.co*2.2/s*2+Vector((seed,5,1)))
    return o
def bubbles(rin,z0,z1,n,seed=1,rmin=.03,rmax=.1):
    rnd=random.Random(seed); m=mat('bub',color='#ffffff',rough=0,trans=1,ior=.78)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1); b=C.object; b.data.materials.append(m); b.data.shade_smooth(); me=b.data; D.objects.remove(b)
    for i in range(n):
        z=rnd.uniform(z0,z1); edge=rnd.random()<.55; R=rin(z); r=R-.1 if edge else R*math.sqrt(rnd.random())*.9; a=rnd.uniform(0,6.28)
        o=link(D.objects.new('b',me)); s=rnd.uniform(rmin,rmax); o.scale=(s,)*3; o.location=(r*math.cos(a),r*math.sin(a),z)
def image(arr,name):
    h,w=arr.shape[:2]; im=D.images.new(name,w,h,alpha=True); a=np.ones((h,w,4),np.float32); a[...,:arr.shape[2]]=arr; im.pixels.foreach_set(np.flipud(a).ravel()); im.pack(); return im
def citrus(loc,rot,R=2.6,kind='lime',t=.42):
    """a wheel: face texture painted from the anatomy of a citrus slice"""
    P={'lime':('#b9cf5a','#d9e6a0','#eef3d2','#3f7d1c','#93b53a'),'lemon':('#f2cf45','#f9e48c','#fdf6d8','#f0b90f','#e9b92c'),'orange':('#f08a1c','#f9b04e','#fde9c4','#ea6a08','#e06f0a')}[kind]
    n=768; y,x=np.mgrid[0:n,0:n]; x=(x-n/2)/(n/2); y=(y-n/2)/(n/2); r=np.hypot(x,y); a=np.arctan2(y,x)
    rng=np.random.default_rng(5); seg=10; w=2*np.pi/seg; k=np.floor((a+np.pi)/w); f=((a+np.pi)/w)-k-.5
    lin=lambda h: np.array(hexc(h)[:3])
    pulp,pulp2,pith,rind,_=map(lin,P)
    edge=np.minimum((.5-np.abs(f))*w*np.maximum(r,.05)/.028,1e9); ines=np.minimum(edge,np.minimum((.80-r)/.03,(r-.07)/.03)); ins=np.clip(ines,0,1)[...,None]
    # juice sacs: long streaks pointing at the centre
    u=(a*40/ (2*np.pi)*3.2); s=np.zeros_like(r)
    for q in range(3):
        g=rng.random((64,400)); iu=((a+np.pi)/(2*np.pi)*399*(1+.0*q)+q*37+r*18*(q-1))%399; iv=(r*(9+q*5)+g[(k.astype(int)*7+q)%64,0]*9)%63
        u0=np.floor(iu).astype(int); v0=np.floor(iv).astype(int); fu=iu-u0; fv=iv-v0; fu=fu*fu*(3-2*fu); fv=fv*fv*(3-2*fv)
        s+=((g[v0,u0]*(1-fu)+g[v0,u0+1]*fu)*(1-fv)+(g[v0+1,u0]*(1-fu)+g[v0+1,u0+1]*fu)*fv)/3
    s=np.clip((s-.3)/.4,0,1)[...,None]; col=(pulp*(1-s)+pulp2*s)*ins+pith*(1-ins)
    rr=np.clip((r-.93)/.03,0,1)[...,None]; col=col*(1-rr)+rind*rr
    im=image(col,'cit'+kind); im.colorspace_settings.name='Non-Color'
    m=mat('face'+kind,rough=.22,sss=.35,ssss=.4,coat=.6); bsdf(m).inputs['Subsurface Radius'].default_value=(1,.8,.3)
    tx=nd(m,'ShaderNodeTexImage'); tx.image=im; ln(m,tx.outputs[0],bsdf(m).inputs['Base Color'])
    hb=nd(m,'ShaderNodeBump'); hb.inputs['Strength'].default_value=.35; hb.inputs['Distance'].default_value=.08; ln(m,tx.outputs[0],hb.inputs['Height']); ln(m,hb.outputs[0],bsdf(m).inputs['Normal'])
    bsdf(m).inputs['Transmission Weight'].default_value=.12
    sk=mat('rind'+kind,color=P[3],rough=.32,sss=.15,ssss=.2); bump(sk,7,.25,.05,2)
    N=96; rings=[(0,t/2),(.5,t/2),(.94,t/2),(.985,t/2-.05),(1,t/2-.13),(1,-t/2+.13),(.985,-t/2+.05),(.94,-t/2),(.5,-t/2),(0,-t/2)]
    o=lathe('wheel',[(q*R,z) for q,z in rings],m,N); me=o.data; me.materials.append(sk)
    uv=me.uv_layers.new(name='uv')
    for p in me.polygons:
        rad=max(math.hypot(*me.vertices[v].co[:2]) for v in p.vertices); zz=[me.vertices[v].co.z for v in p.vertices]
        if min(math.hypot(*me.vertices[v].co[:2]) for v in p.vertices)>.95*R: p.material_index=1
        for li in p.loop_indices:
            co=me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv=(co.x/R*.5+.5,co.y/R*.5+.5)
    o.location=loc; o.rotation_euler=rot; return o
def leaf(loc,rot,L=3,W=1.5,bend=.5,seed=0,m=None):
    nx,ny=30,18; vs=[];fs=[]; rnd=random.Random(seed); tw=rnd.uniform(-.3,.3)
    for i in range(nx+1):
        u=i/nx; wid=W*.5*(math.sin(math.pi*u**.8)**.75)*(1+.05*math.sin(u*46)); 
        for j in range(ny+1):
            v=j/ny*2-1; x=u*L; y=v*wid
            ribs=.07*abs(math.sin((u*9-abs(v)*1.7)*math.pi))*(1-abs(v)*.5)
            z=-bend*L*u*u*.55+abs(v)*wid*.35+ribs-.07*math.exp(-(v*9)**2)+.05*math.sin(u*9+v*4+seed)
            yy=y*math.cos(tw*u)-0; vs.append((x,yy,z+y*math.sin(tw*u)))
    for i in range(nx):
        for j in range(ny): a=i*(ny+1)+j; fs.append((a,a+1,a+ny+2,a+ny+1))
    me=D.meshes.new('leaf'); me.from_pydata(vs,[],fs); me.materials.append(m or mint()); me.shade_smooth(); o=link(D.objects.new('leaf',me)); o.location=loc; o.rotation_euler=rot
    q=o.modifiers.new('s','SOLIDIFY'); q.thickness=.035; return o
MINT=None
def mint():
    global MINT
    if MINT: return MINT
    m=mat('mint',rough=.38,sss=.25,ssss=.15,coat=.15); nz=nd(m,'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=1.6; r=nd(m,'ShaderNodeValToRGB'); co=nd(m,'ShaderNodeTexCoord')
    r.color_ramp.elements[0].color=hexc('#1f6a22'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].color=hexc('#62ac3c'); r.color_ramp.elements[1].position=.7
    ln(m,co.outputs['Object'],nz.inputs['Vector']); ln(m,nz.outputs[0],r.inputs[0]); ln(m,r.outputs[0],bsdf(m).inputs['Base Color']); bump(m,9,.3,.05); MINT=m; return m
def mintsprig(loc,n=16,s=1,seed=3):
    """pairs of leaves, each pair turned a quarter, smaller and steeper towards the tip"""
    rnd=random.Random(seed); x,y,z=loc
    tube([(x,y,z-2.5),(x+.05,y,z),(x+.15,y,z+2.4*s)],.12,mint())
    for i in range(n):
        lvl=i//4; a=(i%4)*math.pi/2+lvl*.8+rnd.uniform(-.2,.2); L=(3.0-lvl*.45)*s; pitch=(-.25-.34*lvl)+rnd.uniform(-.12,.12)
        leaf((x+.04*lvl,y,z+lvl*.62*s),(rnd.uniform(-.25,.25),pitch,a),L,L*.78,.38-.06*lvl,seed+i)
def sphere(loc,r,m,scale=(1,1,1),sub=5,jit=0,seed=0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=r,location=loc); o=C.object; o.scale=scale; o.data.materials.append(m); o.data.shade_smooth()
    if jit:
        for v in o.data.vertices: v.co*=1+jit*noise.noise(v.co/r*1.5+Vector((seed,0,0)))
    return o
def tube(pts,r,m,res=12):
    c=D.curves.new('tube','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=6; c.resolution_u=res; s=c.splines.new('NURBS'); s.points.add(len(pts)-1); s.use_endpoint_u=True; s.order_u=min(4,len(pts))
    for p,q in zip(s.points,pts): p.co=(*q[:3],1); p.radius=q[3] if len(q)>3 else 1
    c.use_fill_caps=True; c.materials.append(m); return link(D.objects.new('tube',c))
def cherry(loc,r=1.05,stem=None):
    m=mat('cherry',color='#8f0512',rough=.08,sss=.25,ssss=.5,coat=1); bsdf(m).inputs['Subsurface Radius'].default_value=(1,.1,.05)
    vs=[]; o=sphere(loc,r,m,(1,1,.94))
    for v in o.data.vertices:
        d=math.hypot(v.co.x,v.co.y)/r
        if v.co.z>0 and d<.55: v.co.z-=.3*r*(1-d/.55)**2
    if stem:
        x,y,z=loc; tube([(x,y,z+r*.6,1.5),(x+stem[0]*.3,y+stem[1]*.3,z+r+stem[2]*.45),(x+stem[0],y+stem[1],z+r+stem[2],1.4)],.07,mat('stem',color='#5d6b25',rough=.5))
def scene(s,target=(0,0,6.5),dist=62,height=17,lens=100,card=(9,10,5),cardE=900,top='#6b4a34',fstop=.9,key=1,back=1,warm=True,look=None):
    w=D.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=hexc('#2a2018'); w.node_tree.nodes['Background'].inputs[1].default_value=.7
    # counter: dark oiled wood
    bpy.ops.mesh.primitive_plane_add(size=400,location=(0,0,0)); t=C.object
    m=mat('wood',rough=.42,coat=.06); co=nd(m,'ShaderNodeTexCoord'); mp=nd(m,'ShaderNodeMapping'); mp.inputs['Scale'].default_value=(.03,.42,.3); nz=nd(m,'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=1.6; nz.inputs['Detail'].default_value=10; nz.inputs['Distortion'].default_value=1.2; r=nd(m,'ShaderNodeValToRGB')
    r.color_ramp.elements[0].color=hexc('#3a2417'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].color=hexc('#8f5f3c'); r.color_ramp.elements[1].position=.74
    ln(m,co.outputs['Object'],mp.inputs[0]); ln(m,mp.outputs[0],nz.inputs['Vector']); ln(m,nz.outputs[0],r.inputs[0]); ln(m,r.outputs[0],bsdf(m).inputs['Base Color'])
    b=nd(m,'ShaderNodeBump'); b.inputs['Strength'].default_value=.12; b.inputs['Distance'].default_value=.05; ln(m,nz.outputs[0],b.inputs['Height']); ln(m,b.outputs[0],bsdf(m).inputs['Normal']); t.data.materials.append(m)
    # back wall, far out of focus
    bpy.ops.mesh.primitive_plane_add(size=500,location=(0,95,60),rotation=(math.pi/2,0,0)); wl=C.object; wm=mat('wall',color=top,rough=.8); wl.data.materials.append(wm)
    rnd=random.Random(11); cols=['#ffb45a','#ff9a3c','#ffd9a0','#ff7a4a','#ffc27a']
    for i in range(30):
        e=mat('bk',color='#000000',emit=rnd.choice(cols),emits=rnd.uniform(1.6,5)); sphere((rnd.uniform(-42,42),rnd.uniform(66,92),rnd.uniform(4,52)),rnd.uniform(.3,.75),e,sub=2)
    def area(loc,size,energy,color,aim,sy=None):
        l=D.lights.new('a','AREA'); l.energy=energy; l.color=hexc(color)[:3]; l.size=size
        if sy: l.shape='RECTANGLE'; l.size_y=sy
        o=link(D.objects.new('a',l)); o.location=loc; o.rotation_euler=(Vector(aim)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
    tx,ty,tz=target
    area((-30,-14,34),16,30000*key,'#fff1e0',(0,0,tz),30)            # window-like key from the left
    area((32,10,20),7,13000*key,'#ffdcb8',(0,0,tz),34)                # rim, right
    area((-16,30,16),12,15000*back,'#ffe2c0',(0,0,tz-1),26)            # through the drink from behind
    area((6,-40,40),26,6500*key,'#eaf0ff',(0,0,tz))                     # soft fill
    # the bartender's trick: a card of light hidden behind the glass, seen only through the drink
    a0=math.atan2(height,dist); cy=5.6; k=area((0,cy,card[2]-cy*math.tan(a0)),card[0],cardE,'#fff0da',(0,-dist,card[2]+height),card[1]); k.visible_camera=False; k.visible_diffuse=False; k.visible_glossy=False
    cam=D.cameras.new('c'); cam.lens=lens; co=link(D.objects.new('c',cam)); co.location=(0,-dist,tz+height); co.rotation_euler=(Vector(target)-co.location).to_track_quat('-Z','Y').to_euler(); s.camera=co
    cam.dof.use_dof=True; cam.dof.focus_distance=(Vector((0,-3,tz))-co.location).length; cam.dof.aperture_fstop=fstop*.0+.055*fstop*1; cam.sensor_width=36
def render(s,path,w=600,h=800,spp=96):
    s.render.resolution_x=w; s.render.resolution_y=h; s.cycles.samples=spp; s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=.02
    s.render.image_settings.file_format='PNG'; s.render.filepath=path; bpy.ops.render.render(write_still=True)

def opaque(stops,z0,z1,swirl=.22,rough=.25,nscale=.35):
    m=mat('milk',rough=rough,sss=.5,ssss=.8,coat=.3); r=zramp(m,stops,z0,z1)
    bsdf(m).inputs['Subsurface Radius'].default_value=(1,.8,.6)
    for n in m.node_tree.nodes:
        if n.type=='MATH': n.inputs[1].default_value=(z1-z0)*swirl*2
        if n.type=='MAP_RANGE': n.inputs['From Min'].default_value=z0+(z1-z0)*swirl; n.inputs['From Max'].default_value=z1+(z1-z0)*swirl
        if n.type=='TEX_NOISE': n.inputs['Scale'].default_value=nscale; n.inputs['Detail'].default_value=5; n.inputs['Distortion'].default_value=1.2
    return m
def cloudy(stops,z0,z1,tr=.55,rough=.35):
    m=mat('cloudy',rough=rough,trans=tr,ior=1.33,sss=.6,ssss=.9); zramp(m,stops,z0,z1); return m
def cubes(rin,z0,z1,s,seed,n=2,top=None):
    """stack ice without much overlap"""
    rnd=random.Random(seed); z=z0+s*.55; k=0
    while z<z1:
        a=rnd.uniform(0,6.28); R=rin(z)-s*.66
        for q in range(n if R>s*.35 else 1):
            r=max(0,min(R,s*.62)); ice((r*math.cos(a+q*6.283/n),r*math.sin(a+q*6.283/n),z+q*.35),s*rnd.uniform(.88,1.05),None,seed*10+k); k+=1
        z+=s*.9
def onrim(R,h,ang,kind,rad=2.3,lean=.15):
    """a slit wheel sitting on the rim"""
    x,y=R*math.cos(ang),R*math.sin(ang); return citrus((x,y,h+rad*.35),(math.pi/2+lean,0,ang+math.pi/2+.75),rad,kind)
def cupglass(s,top,bot,leafkind,seed):
    prof=[(0,1.0),(1.6,1.0),(2.6,1.35),(3.7,2.5),(4.35,4.1),(4.7,5.9),(4.85,7.6)]
    out=smoothp(prof,8); inn=[(4.75,7.72),(4.66,7.6)]+[(max(0,r-.2),z+.22) for r,z in reversed(out[:-4])]; inn[-1]=(0,1.3)
    lathe('cup',out+inn,GLASS or glass())
    def rin(z):
        for (a,b),(c,d) in zip(out,out[1:]):
            if b<=z<=d and d>b: return a+(c-a)*(z-b)/(d-b)-.2
        return 4.6
    z1=6.2; zz=[1.24+(z1-1.24)*k/30 for k in range(31)]; p=[(0,1.24),(1.5,1.24)]+[(rin(z+.05)+.02,z) for z in zz[3:]]; R=p[-1][0]; p[-1]=(R,z1+.12); p+=[(R-.1,z1+.03),(R-.3,z1),(0,z1)]
    lathe('tea',p,drink([(0,bot),(1,top)],1.2,z1))
    tube([(4.55,0,6.6,1.1),(6.4,0,7.3),(7.6,0,5.9),(6.9,0,3.9),(5.2,0,3.2),(4.0,0,3.1,1.2)],.36,GLASS)
    por=mat('porcelain',color='#f4efe6',rough=.12,coat=.8,sss=.1,ssss=.3)
    sp=[(0,.35),(2.2,.35),(2.4,.0),(2.9,.0),(3.1,.3),(5.2,.75),(7.4,1.45),(7.55,1.55),(7.4,1.65),(5.2,1.02),(2.6,.72),(0,.7)]
    lathe('saucer',smoothp(sp,5),por)
    rnd=random.Random(seed); K={'green':('#5c7a33','#8ba34f'),'white':('#a9ad86','#dadbc4'),'oolong':('#3f4f2c','#6d6a3c'),'black':('#2a1710','#5d3420'),'dark':('#24150f','#47301f')}[leafkind]; ms=[mat('l',color=c,rough=.6) for c in K]+[mat('l3',color=K[0],rough=.5)]
    for i in range(150 if leafkind!='oolong' else 70):
        a=rnd.uniform(0,6.28); r=2.6*math.sqrt(rnd.random()); x=-4.5+r*math.cos(a)*1.35; y=-8.6+r*math.sin(a)*.75; z=.14+max(0,(1.0-r/2.8))*rnd.random()*.9; b=rnd.uniform(0,6.28); m=ms[i%3]
        if leafkind=='oolong': sphere((x,y,z+.1),rnd.uniform(.24,.38),m,(1,.8,.75),3,.9,i)
        else:
            L={'green':.75,'white':1.1,'black':.6,'dark':.6}[leafkind]*rnd.uniform(.7,1.2); w={'white':.13}.get(leafkind,.07); c,d=math.cos(b),math.sin(b); e=rnd.uniform(-.25,.25)
            tube([(x-c*L,y-d*L,z,.3),(x+d*e,y-c*e,z+rnd.uniform(0,.2),1.3),(x+c*L,y+d*L,z+rnd.uniform(-.05,.25),.3)],w,m,4)
    if leafkind=='dark':
        for q,(x,y,a,sx) in enumerate([(-3.6,-8.6,.4,2.2),(-6.3,-7.5,-.5,1.6)]):
            bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,.65)); o=C.object; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.subdivide(number_cuts=24); bpy.ops.object.mode_set(mode='OBJECT'); o.scale=(sx*1.5,sx,1.0); o.rotation_euler=(0,0,a)
            for v in o.data.vertices: n=noise.noise(v.co*5+Vector((q,0,0)))*.16+noise.noise(v.co*16)*.07; v.co+=v.co.normalized()*n
            mm=mat('cake',color='#33201a',rough=.75); bump(mm,9,.9,.12,8); o.data.materials.append(mm)
    scene(s,(0.5,-1,4.2),62,23,101,card=(8.6,4.6,3.9),cardE=330)
