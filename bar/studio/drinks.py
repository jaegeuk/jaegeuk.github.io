# Oh Bar drink pictures, rendered with Blender as a Python module (pip install bpy).
# python3 drinks.py mojito 48 1.1   ->  /tmp/mojito.png  (samples, size x 600x800)
import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lib import *
def old_fashioned(s):
    rin=tumbler(4.1,4.5,9.4,.24,1.0); z1=5.9
    liquid(rin,1.0,z1,drink([(0,'#d2741c'),(.55,'#e8962f'),(1,'#f6bd60')],1.0,z1))
    ice((.25,.45,4.3),4.9,(.08,.05,.55),4,core=False)
    # orange peel: a twisted strip with its white inner side
    sk=mat('peel',color='#ef7a0a',rough=.34,sss=.2,ssss=.3,coat=.2); bump(sk,6,.5,.06,1,'ShaderNodeTexVoronoi'); wh=mat('pith',color='#fbe6c2',rough=.6,sss=.3,ssss=.4)
    n=60; vs=[];fs=[]
    for i in range(n+1):
        u=i/n; c=Vector((-2.6+6.6*u,-1.5-.9*math.sin(u*math.pi*1.5),7.2+3.9*u**1.5+.5*math.sin(u*6.2))); tw=1.25-1.0*u; w=1.05*(math.sin(math.pi*(.03+.94*u))**.35)
        d=Vector((math.cos(tw)*.35,math.cos(tw)*-.55,math.sin(tw))).normalized()
        for k in range(7): vs.append(c+d*w*(k/3-1)+Vector((0,-.18*(1-(k/3-1)**2),0)))
    for i in range(n):
        for k in range(6): a=i*7+k; fs.append((a,a+1,a+8,a+7))
    me=D.meshes.new('peel'); me.from_pydata(vs,[],fs); me.materials.append(wh); me.materials.append(sk); me.shade_smooth(); o=link(D.objects.new('peel',me)); q=o.modifiers.new('s','SOLIDIFY'); q.thickness=.24; q.material_offset=1; q.offset=-1
    scene(s,(0.1,0,5.4),60,19,128,card=(8,4.9,3.45),cardE=420)

def high(stops,ztop=11.6,mk=drink,h=14.2):
    rin=tumbler(3.15,3.75,h,.2,.75); liquid(rin,.75,ztop,mk(stops,.75,ztop)); return rin
HI=dict(target=(0.2,0,8.0),dist=62,height=15,lens=104,card=(6.4,10.6,6.2),cardE=620)
def mojito(s):
    rin=high([(0,'#dfe9a8'),(.5,'#eef3cf'),(1,'#f8faea')])
    cubes(rin,3.2,12.6,2.5,3)
    citrus((.3,-2.75,4.2),(math.pi/2-.05,.3,.1),2.0,'lime',.35); citrus((-1.4,-2.2,8.4),(math.pi/2-.05,.8,-.5),1.9,'lime',.35)
    for i,(x,y,z,a,b) in enumerate([(-1.5,-2.5,2.2,.4,-.4),(1.2,-2.7,7.0,1.2,.5),(-.3,-2.8,6.4,2.2,-.3),(1.7,-2.2,2.3,2.8,.3),(-1.9,-2.1,6.0,-.6,1.1),(.9,-2.6,10.1,.2,.6)]): leaf((x,y,z),(math.pi/2+b*.3,b,a*.3),1.9,1.15,.25,i)
    bubbles(rin,1.6,11.4,110,4); mintsprig((-1.2,-.7,12.3),16,1.12,5); onrim(3.6,14.2,-.35,'lime',2.25); scene(s,**HI)
def ocean_breeze(s):
    rin=high([(0,'#1a7fd6'),(.45,'#46c3dd'),(.8,'#a9e6de'),(1,'#eaf6d2')])
    cubes(rin,3.0,12.6,2.5,8); bubbles(rin,1.6,11.3,30,2); onrim(3.6,14.2,-.3,'lemon',2.35)
    b=mat('blue',color='#26315e',rough=.42,sss=.1,ssss=.2,sheen=.5); bump(b,2.5,.3,.05,4); pk=mat('pick',color='#c89a5e',rough=.5); z=14.75
    tube([(-4.9,-1.9,z),(-1,-1.5,z),(2.3,-1.1,z)],.09,pk)
    for i,x in enumerate((-2.9,-1.35,.2)):
        o=sphere((x,-1.68+x*.04,z),.86,b,(1,1,.9),5)
        for v in o.data.vertices:
            d=math.hypot(v.co.x,v.co.z)/.86
            if v.co.y<0 and d<.34: v.co.y+=.22*(1-d/.34)+.05*math.cos(5*math.atan2(v.co.z,v.co.x))*(d/.34)
        o.rotation_euler=(.3,.2*i,.35*(i-1))
    scene(s,**HI)
def shirley_temple(s):
    rin=high([(0,'#c00a24'),(.35,'#e2322f'),(.7,'#f58a4e'),(1,'#fbd28c')])
    cubes(rin,3.0,12.4,2.5,12); bubbles(rin,1.6,11.4,130,6); onrim(3.6,14.2,-.25,'lime',2.2)
    cherry((-1.5,-1.5,12.9),1.12,(1.5,.2,3.4)); cherry((.7,-1.7,12.7),1.1,(-.7,.4,3.6)); scene(s,**HI)
def golden_spring(s):
    rin=high([(0,'#f2a70c'),(.6,'#f8c238'),(1,'#fbdb74')],12.2,cloudy)
    cubes(rin,10.6,13.2,2.5,21)
    # pineapple wedge
    n=512; rng=np.random.default_rng(2); y,x=np.mgrid[0:n,0:n]/n; f=np.zeros((n,n))
    for k,(a,b) in enumerate([(9,2),(26,5),(60,9)]):
        g=rng.random((70,70)); iu=x*a%69; iv=y*b%69; u0=iu.astype(int);v0=iv.astype(int); fu=iu-u0; fv=iv-v0; f+=((g[v0,u0]*(1-fu)+g[v0,u0+1]*fu)*(1-fv)+(g[v0+1,u0]*(1-fu)+g[v0+1,u0+1]*fu)*fv)/3
    A,B=np.array(hexc('#f7ae00')[:3]),np.array(hexc('#ffdb45')[:3]); im=image(A+(B-A)*np.clip((f-.25)/.5,0,1)[...,None],'pine'); im.colorspace_settings.name='Non-Color'
    fl=mat('flesh',rough=.2,sss=.3,ssss=.5,coat=.7); bsdf(fl).inputs['Subsurface Radius'].default_value=(1,.7,.1); tx=nd(fl,'ShaderNodeTexImage'); tx.image=im; ln(fl,tx.outputs[0],bsdf(fl).inputs['Base Color']); hb=nd(fl,'ShaderNodeBump'); hb.inputs['Strength'].default_value=.35; hb.inputs['Distance'].default_value=.06; ln(fl,tx.outputs[0],hb.inputs['Height']); ln(fl,hb.outputs[0],bsdf(fl).inputs['Normal'])
    sk=mat('pskin',rough=.6); vo=bump(sk,1.15,1,.9,2,'ShaderNodeTexVoronoi'); rr=nd(sk,'ShaderNodeValToRGB'); rr.color_ramp.elements[0].color=hexc('#b98a24'); rr.color_ramp.elements[1].color=hexc('#3f4a17'); rr.color_ramp.elements[1].position=.62; ln(sk,vo.outputs[0],rr.inputs[0]); ln(sk,rr.outputs[0],bsdf(sk).inputs['Base Color'])
    def wedge(loc,rot,R=5.4,t=1.5,a=.5):
        N=40; vs=[];fs=[];mi=[]
        for sgn in (-1,1):
            vs.append((0.9*1,0,sgn*t/2))
            for k in range(N+1): th=-a+2*a*k/N; vs.append((R*math.cos(th),R*math.sin(th),sgn*t/2))
            for k in range(N+1): th=-a+2*a*k/N; vs.append(((R-.42)*math.cos(th),(R-.42)*math.sin(th),sgn*t/2))
        h=2*(N+1)+1
        for q in (0,h):
            for k in range(N): fs.append((q,q+N+2+k,q+N+3+k)); mi.append(0); fs.append((q+N+2+k,q+1+k,q+2+k,q+N+3+k)); mi.append(1)
        for k in range(N): fs.append((1+k,2+k,h+2+k,h+1+k)); mi.append(1)
        for k in (0,N): fs.append((0,N+2+k,h+N+2+k,h)); mi.append(0); fs.append((N+2+k,1+k,h+1+k,h+N+2+k)); mi.append(1)
        me=D.meshes.new('w'); me.from_pydata(vs,[],fs); me.materials.append(fl); me.materials.append(sk); uv=me.uv_layers.new(name='uv')
        for p,mm in zip(me.polygons,mi):
            p.material_index=mm
            for li in p.loop_indices: c=me.vertices[me.loops[li].vertex_index].co; r=math.hypot(c.x,c.y); uv.data[li].uv=((math.atan2(c.y,c.x)/a*.5+.5)*.9+c.z*.05,r/R*.35+c.z*.1)
        bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
        o=link(D.objects.new('w',me)); o.location=loc; o.rotation_euler=rot; b=o.modifiers.new('b','BEVEL'); b.width=.09; b.segments=3; return o
    wedge((2.2,-1.6,12.3),(math.pi/2+.08,-1.15,.35),5.3,1.3,.5)
    wedge((-9.6,-5.6,.85),(0.06,0,.35),5.0,1.6,.48); wedge((-7.9,-8.6,.8),(0,.0,-.25),4.4,1.5,.45)
    scene(s,(-.3,-1,8.0),64,15,93,card=(6.4,11,6.4),cardE=620)
def strawberry(loc,rot,sz=1,seed=0):
    prof=smoothp([(0,-1.9),(.55,-1.7),(1.15,-.9),(1.5,.1),(1.45,.85),(.9,1.25),(0,1.15)],8); m=mat('straw',rough=.2,sss=.35,ssss=.5,coat=.7); zramp(m,[(0,'#a80812'),(.88,'#c20e18'),(1,'#e2705c')],-2.2,1.75); bsdf(m).inputs['Subsurface Radius'].default_value=(1,.15,.08)
    o=lathe('straw',[(r*sz,z*sz) for r,z in prof],m,96); sd=mat('seed',color='#e9c15a',rough=.4)
    me0=None
    for i in range(110):
        t=(i+.5)/110; z=-1.65+2.6*t; a=i*2.39996
        r=next((p[0]+(q[0]-p[0])*(z-p[1])/(q[1]-p[1]) for p,q in zip(prof,prof[1:]) if p[1]<=z<=q[1] and q[1]>p[1]),0)
        if r<.2: continue
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8,ring_count=6,radius=.055*sz,location=(r*math.cos(a)*sz*.995,r*math.sin(a)*sz*.995,z*sz)); q=C.object; q.scale=(.7,.7,1.5); q.data.materials.append(sd); q.parent=o
    for v in o.data.vertices: pass
    gm=mat('sep',color='#3f8a2a',rough=.5,sss=.1,ssss=.1)
    for i in range(8): l=leaf((0,0,1.18*sz),(0,.15+.25*(i%2),i*.785),1.5*sz,.6*sz,.1,i,gm); l.parent=o
    tb=tube([(0,0,1.1*sz),(.1,.05,1.7*sz),(.35,.1,2.1*sz)],.1*sz,gm); tb.parent=o
    o.location=loc; o.rotation_euler=rot; return o
def berry_merry(s):
    rin=high([(0,'#d11f2c'),(.55,'#ec4740'),(1,'#f98a6c')],12.0,cloudy); cubes(rin,10.2,13.0,2.5,31)
    strawberry((3.3,-1.3,14.6),(.25,.35,.3),1.05); strawberry((-6.3,-5.6,1.45),(1.35,.3,-.7),1.05); strawberry((-3.6,-8.0,1.3),(1.5,0,.9),.95); scene(s,(-.4,-1,8.2),64,15,95,card=(6.4,11,6.4),cardE=620)
def matcha_cream_latte(s):
    rin=tumbler(3.3,4.1,13.2,.2,1.0)
    liquid(rin,1.0,9.6,opaque([(0,'#fbf3e4'),(.40,'#f3dfc4'),(.56,'#a8673a'),(.72,'#4a210f'),(1,'#3a170a')],1.0,9.6,.2,.2,.3))
    gr=mat('foam',color='#a9bd62',rough=.55,sss=.6,ssss=.7); bump(gr,5,.25,.06,6)
    p=[(0,9.58)]+[(rin(9.58+z)+.025,9.58+z) for z in (0,.4,.9,1.5,2.1)]+[(rin(11.9)-.15,12.0),(2.6,12.15),(1.2,12.1),(0,12.12)]; lathe('foam',p,gr)
    pw=mat('powder',color='#4f7a1e',rough=.9); rnd=random.Random(4); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1); me=C.object.data; me.materials.append(pw); D.objects.remove(C.object)
    for i in range(1500):
        r=abs(rnd.gauss(0,1.25)); a=rnd.uniform(0,6.28); 
        if r>3.4: continue
        o=link(D.objects.new('p',me)); q=rnd.uniform(.02,.06); o.scale=(q,)*3; o.location=(r*math.cos(a),r*math.sin(a),12.13+rnd.uniform(0,.05))
    scene(s,(0,0,7.1),62,20,108,card=(6.6,9,5),cardE=160)
def osmanthus(s):
    rin=tumbler(3.3,4.1,13.6,.2,1.0)
    liquid(rin,1.0,11.4,opaque([(0,'#f6e3c6'),(.3,'#e9c390'),(.65,'#cf9150'),(1,'#c07f3e')],1.0,11.4,.24,.2,.28)); cubes(rin,9.6,12.4,2.7,41)
    fm=[mat('os',color=c,rough=.5,sss=.4,ssss=.2) for c in ('#f2a01e','#ffc44d')]; rnd=random.Random(3)
    def flower(loc,sz,rot):
        e=link(D.objects.new('e',None)); e.location=loc; e.rotation_euler=rot
        for k in range(4):
            a=k*math.pi/2; o=sphere((math.cos(a)*.3*sz,math.sin(a)*.3*sz,.03),.27*sz,fm[rnd.randrange(2)],(1,.8,.28),3); o.rotation_euler=(0,-.3,a); o.parent=e
    for i in range(9): a=rnd.uniform(0,6.28); r=3*math.sqrt(rnd.random()); flower((r*math.cos(a),r*math.sin(a),12.9+rnd.uniform(0,.3) if r<2 else 11.5),.9,(rnd.uniform(-.4,.4),rnd.uniform(-.4,.4),a))
    for i in range(26): flower((-4.6+rnd.gauss(0,1.35),-7.8+rnd.gauss(0,.9),.12),.95,(rnd.uniform(-.5,.5),rnd.uniform(-.5,.5),rnd.uniform(0,6)))
    scene(s,(-.3,-.6,7.2),62,19,104,card=(6.6,9,5),cardE=160)
def cocoa(s):
    cer=mat('cer',color='#b4432c',rough=.28,coat=.5); bump(cer,1.2,.08,.1,3); 
    out=[(0,0),(3.5,0),(3.9,.12),(4.05,.5),(4.15,4),(4.2,8.2),(4.15,8.5),(3.98,8.55),(3.82,8.4),(3.78,7),(3.7,1),(3.2,.6),(0,.6)]; lathe('mug',out,cer)
    tube([(4.05,0,7.0,1.15),(6.3,0,7.5),(7.5,0,5.6),(7.0,0,3.1),(5.3,0,1.9),(4.0,0,2.0,1.15)],.48,cer)
    co=mat('choc',rough=.3,sss=.2,ssss=.3,coat=.3); nz=nd(co,'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=.8; nz.inputs['Distortion'].default_value=2; r=nd(co,'ShaderNodeValToRGB'); r.color_ramp.elements[0].color=hexc('#5a2c16'); r.color_ramp.elements[0].position=.4; r.color_ramp.elements[1].color=hexc('#a5683f'); r.color_ramp.elements[1].position=.72; tc=nd(co,'ShaderNodeTexCoord'); ln(co,tc.outputs['Object'],nz.inputs['Vector']); ln(co,nz.outputs[0],r.inputs[0]); ln(co,r.outputs[0],bsdf(co).inputs['Base Color'])
    lathe('cocoa',[(0,7),(3.79,7),(3.8,7.72),(3.65,7.62),(0,7.6)],co)
    mm=mat('marsh',color='#fff8ee',rough=.7,sss=.8,ssss=.9); bump(mm,9,.12,.05,5)
    for i,(x,y,z,a,b) in enumerate([(-1.5,-.9,7.95,.25,.1),(.9,-1.5,7.95,-.2,.15),(-.2,1.0,8.0,.1,-.2),(2.0,.7,7.9,.3,.5),(-.2,-.5,9.25,.35,.3)]):
        o=lathe('mm',smoothp([(0,-.75),(.8,-.75),(1.02,-.55),(1.05,0),(1.02,.55),(.8,.75),(0,.75)],6),mm,64); o.location=(x,y,z); o.rotation_euler=(a,b,i)
    ch=mat('dark',color='#3a1a0d',rough=.3,coat=.3)
    for i,(x,y,a,z,t) in enumerate([(-5.6,-6.2,.4,.5,0),(-7.6,-5.0,1.1,.5,0),(-6.4,-5.4,-.3,1.45,.15),(6.0,-6.4,-.5,.5,0)]):
        bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z)); o=C.object; o.scale=(2.1,1.8,.95); o.rotation_euler=(t,0,a); b=o.modifiers.new('b','BEVEL'); b.width=.12; b.segments=4; o.data.materials.append(ch)
    scene(s,(.3,-1,4.6),62,24,98,cardE=0)
DR={'old-fashioned':old_fashioned,'mojito':mojito,'ocean-breeze':ocean_breeze,'shirley-temple':shirley_temple,'golden-spring':golden_spring,'berry-merry':berry_merry,'matcha-cream-latte':matcha_cream_latte,'osmanthus-oolong-milk-tea':osmanthus,'hot-cocoa':cocoa,
 'green-tea':lambda s:cupglass(s,'#f3f0a6','#dfe07a','green',1),'white-tea':lambda s:cupglass(s,'#fbf1cf','#f4e0a4','white',2),'oolong-tea':lambda s:cupglass(s,'#f8cf78','#eeae4a','oolong',3),'black-tea':lambda s:cupglass(s,'#d9641c','#b03a0c','black',4),'dark-tea':lambda s:cupglass(s,'#4e1a08','#220702','dark',5)}
if __name__=='__main__':
    a=sys.argv[1:]; n=a[0]; spp=int(a[1]) if len(a)>1 else 48; f=float(a[2]) if len(a)>2 else .5
    import time; t=time.time(); s=reset(); glass(); DR[n](s); render(s,f'/tmp/{n}.png',int(600*f),int(800*f),spp); print(n,round(time.time()-t),'s')
