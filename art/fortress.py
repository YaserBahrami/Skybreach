"""Build the Skybreach citadel kit and crew rigs in a fresh Blender file.
blender --background --factory-startup --python art/fortress.py [-- --proof --icons]
All dimensions are in tiles. Blender uses +Z for up, -Y for front.
"""
import bpy
import os
import sys
import random
import math
from math import cos, sin, pi, tau
from mathutils import Vector, Matrix
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'art'))
from pack_gltf import pack_gltf

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.view_settings.view_transform = 'Standard'
rng = random.Random(772)
assets = {}
white, cream, mortar, shade = 'FFF4D5', 'F1DEBA', '88664E', 'AD8B69'
stone = ['E0C7A2', 'F9EAC4', 'DAB995', 'F1DEBA', 'F0CFA9', 'EAD1AB']
gold, glint, brass, ochre = 'FFBA3D','FFDF6E','D77B27','A7541B'
oak, bark, coal = 'AD572B','5B2A23','341F29'
navy, dark, steel, silver, ice = '203051','12182D','556689','8BA1BD','D9F0FF'
red, scarlet, pink = 'AE2323','F13C26','FF8560'
leaf, pine, lime = '67AC2C','296439','ACD938'
# A leading * means a multiplier for the player color.
team, blue, ink = '*FFFFFF', '*ABBBE8','*6181B9'


def rgb(c):
    def lin(x):
        return x / 12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4
    return tuple(lin(x / 255) for x in bytes.fromhex(c.lstrip('*'))) + (1.,)


def material(name, tint):
    m = bpy.data.materials.new(name)
    if not m.node_tree:
        m.use_nodes = True
    m.use_backface_culling = True
    m.diffuse_color = rgb(tint)
    nt = m.node_tree
    shader = nt.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = rgb(tint)
    shader.inputs['Roughness'].default_value = .76
    color = nt.nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Gouache'
    color.location = (-530,310)
    mul = nt.nodes.new('ShaderNodeMixRGB')
    mul.blend_type = 'MULTIPLY'
    mul.location = (-300,310)
    mul.inputs[0].default_value = 1
    mul.inputs[1].default_value = rgb(tint)
    nt.links.new(color.outputs[0],mul.inputs[2])
    # The GLB stores the tint as baseColorFactor. Reconnect the matching
    # multiply node when preparing the editable Blender board.
    mul.name = 'Team Multiply'
    return m


mats = [material('Porcelain','FFFFFF'),material('Team','387BFA')]


class Part:
    """Batch disconnected, independently editable shapes into one colored mesh."""
    def __init__(self, name, parent=None, pivot=(0,0,0)):
        global part
        part = self
        self.pivot = Vector(pivot)
        self.points = []
        self.polygons = []
        self.colors = []
        self.obj = bpy.data.objects.new(name, bpy.data.meshes.new(name))
        scene.collection.objects.link(self.obj)
        if parent:
            self.obj.parent = parent.obj
            self.obj.location = self.pivot - parent.pivot
        else:
            assets[name] = self.obj

    def add(self, vertices, faces, colors):
        i = len(self.points)
        self.points.extend(Vector(p) - self.pivot for p in vertices)
        self.polygons.extend(tuple(v+i for v in f) for f in faces)
        self.colors.extend([colors]*len(faces) if isinstance(colors,str) else colors)

    def build(self):
        mesh = self.obj.data
        mesh.from_pydata(self.points,[],self.polygons)
        mesh.update()
        cols = mesh.color_attributes.new(name='Gouache',type='BYTE_COLOR',domain='CORNER')
        ids = sorted(set(c.startswith('*') for c in self.colors))
        for t in ids:
            mesh.materials.append(mats[int(t)])
        for f,c in zip(mesh.polygons,self.colors,strict=True):
            f.material_index = ids.index(c.startswith('*'))
            color = rgb(c)
            for k in f.loop_indices:
                cols.data[k].color = color
        return self


def prism(outline, levels, c, at=(0,0,0), rot=None, bands=None):
    # CCW rings. Levels are (z, radius) or (z, half-width, half-depth).
    verts, faces, colors = [], [], []
    n = len(outline)
    for i,level in enumerate(levels):
        z,sx,sy = level[0],level[1],level[-1]
        for x,y in outline:
            p = Vector((x*sx,y*sy,z))
            verts.append((rot@p if rot else p) + Vector(at))
        if i > 0:
            a = (i-1)*n
            band = bands[i-1] if bands else c
            for j in range(n):
                b,d = a+j,a+(j+1)%n
                faces.append([b,d,d+n,b+n])
                colors.append(band[j] if isinstance(band,list) else band)
    faces.extend([list(reversed(range(n))),list(range(len(verts)-n,len(verts)))])
    colors.extend([c,c])
    part.add(verts,faces,colors)


def rz(a): return Matrix.Rotation(a,3,'Z')
def ry(a): return Matrix.Rotation(a,3,'Y')
def rx(a): return Matrix.Rotation(a,3,'X')
front,right = rx(pi/2),ry(pi/2)
square = [(-1,-1),(1,-1),(1,1),(-1,1)]


def box(p,dim,c,b=0,rot=None):
    x,y,z = [d/2 for d in dim]
    if b:
        b = min(b,min(x,y,z)*.93)
        u,v = 1-b/x,1-b/y
        shape = [(-u,-1),(u,-1),(1,-v),(1,v),(u,1),(-u,1),(-1,v),(-1,-v)]
        prism(shape,[(-z,x-b,y-b),(-z+b,x,y),(z-b,x,y),(z,x-b,y-b)],c,p,rot)
    else:
        prism(square,[(-z,x,y),(z,x,y)],c,p,rot)


def circle(n,a=0):
    return [(cos(a+i*tau/n),sin(a+i*tau/n)) for i in range(n)]


def lathe(p, profile, c, n=10, rot=None, bands=None, a=0):
    prism(circle(n,a),profile,c,p,rot,bands)


def cyl(p,r,h,c,n=10,rot=None):
    lathe(p,[(-h/2,r),(h/2,r)],c,n,rot)


def orb(p,dim,c,n=8,rows=4,rot=None):
    x,y,z = dim
    profile = [(z*sin(a),x*cos(a),y*cos(a)) for a in
               [-pi/2 + (j+.2)*pi/(rows+.4) for j in range(rows+1)]]
    lathe(p,profile,c,n,rot)


def line(a,b,r,c,n=7,end=None):
    m,t = Vector(a), Vector(b)
    lathe(m,[(0,r),((t-m).length,r if end is None else end)],c,n,(t-m).to_track_quat('Z','Y').to_matrix())


def plaque(p,outline,c,depth=.02,rot=front):
    area = sum(x*b-y*a for (x,y),(a,b) in zip(outline,outline[1:]+outline[:1]))
    prism(outline if area>0 else outline[::-1],[(-depth/2,1),(depth/2,1)],c,p,rot)


def gem(p,w,h,c,shine,depth=.035,rot=front):
    x,y,z = p
    pass_face = [(0,h),(-w,0),(0,-h),(w,0)]
    pts = [rot @ Vector((u,v,0)) + Vector(p) for u,v in pass_face] + [rot @ Vector((0,0,depth)) + Vector(p)]
    part.add(pts,[(0,1,4),(1,2,4),(2,3,4),(3,0,4),(3,2,1,0)],[shine,c,c,shine,c])


def star(p,size,c=gold,depth=.014):
    shape = [(0,1),(-.24,.27),(-.84,0),(-.24,-.27),(0,-1),(.24,-.27),(.84,0),(.24,.27)]
    plaque(p,[(x*size,y*size) for x,y in shape],c,depth)


def crest(p,size):
    x,y,z = p
    for side in [-1,1]:
        for i in range(2):
            w = 1.38-i*.29
            shape = [(.28,-.03-i*.32),(.53,.32-i*.32),(w,.55-i*.43),(w-.21,.15-i*.43)]
            plaque((x,y,z),[(a*side*size,b*size) for a,b in shape],glint if not i else gold,.012)
    star((x,y-.008,z),size,glint)
    gem((x,y-.018,z),size*.23,size*.51,brass,gold,depth=.012)


def arch(p,w,h,c,depth=.03):
    r = w*.5
    outline = [(-r,0),(r,0)] + [(r*cos(i*pi/8),h-r+r*sin(i*pi/8)) for i in range(9)]
    plaque(p,outline,c,depth)


def window(y):
    arch((0,y,-.30),.43,.65,shade,.045)
    arch((0,y-.015,-.30),.33,.59,mortar,.045)
    arch((0,y-.026,-.30),.23,.52,dark,.045)
    arch((0,y-.033,-.30),.14,.42,'E7812E',.042)
    box((0,y-.057,-.153),(.1,.31*.02,.265),glint)
    box((0,y-.066,-.074),(.18,.02,.044),bark)
    box((0,y-.048,-.32),(.52,.16,.091),cream,.016)
    box((0,y-.042,.302),(.15,.102,.158),white,.013)


def ivy(x,y,z,n=5):
    for i in range(n):
        u,v,w = x+sin(i*1.8)*.05,y-i*.006,z-i*.095
        size = .108*(1-i*.49/n)
        gem((u,v,w),size,size*1.27,pine,leaf,.041,front@rz(-.54 if i%2 else .48))
        if i%2==0:
            gem((u+.105,v-.008,w-.015),size*.74,size,leaf,lime,.031,front@rz(.60))


def wall(name):
    p = Part(name)
    box((0,0,0),(.95,1.2,.95),mortar)
    for i,widths in enumerate([[.682,.318],[.33,.67],[.60,.40]]):
        x = -.5
        for w in widths:
            box((x+w/2,0,(i-1)/3),(w-.003,1.24+rng.random()*.018,.332),rng.choice(stone),.022)
            x += w
    if name=='WallWindow': window(-.625)
    if name=='WallMoss':
        ivy(-.414,-.644,.37)
        ivy(-.255,-.65,.384,3)
        ivy(.29,-.64,-.226,3)
        ivy(.419,-.645,-.217,2)
    p.build()


def tower():
    p = Part('Turret')
    n = 12
    for j in range(3):
        z = (j-1)/3
        r = .644 if j == 0 else .626
        lathe((0,0,z),[(-.165,r-.024),(-.137,r),(.146,r),(.165,r-.02)],cream,n,
              bands=[shade,[rng.choice(stone) for _ in range(n)],white],a=pi/n+j*.129)
    window(-.614)
    lathe((0,0,-.365),[(-.044,.650),(.034,.65)],blue,n,a=pi/n)
    lathe((0,0,-.31),[(-.025,.66),(.017,.657)],gold,n,a=pi/n)
    for side in [-1,1]:
        rot = rz(side*.89)
        lathe(rot@Vector((0,-.60,.002)),[(0,.134,.248),(.052,.134,.248)],mortar,7,rot@front)
        lathe(rot@Vector((0,-.61,.002)),[(0,.081,.196),(.053,.08,.197)],dark,7,rot@front)
    p.build()


def parapet():
    p = Part('Parapet')
    prism(square,[(0,.475,.612),(.063,.497,.69),(.141,.497,.69),(.168,.49,.662)],white,bands=[shade,cream,white])
    for x in [-.315,.315]:
        for y in [-.532,.532]:
            box((x,y,.238),(.36,.276,.223),cream,.026)
            box((x,y,.325),(.393,.301,.074),white,.017)
    p.build()


def roof():
    p = Part('Roof')
    n = 14
    lathe((0,0,0),[(0,.612),(.092,.754),(.211,.746),(.249,.827),(.295,.819)],gold,n,
          bands=[ochre,blue,brass,glint])
    for i in range(8):
        a = tau*i/8
        gem((.733*sin(a),-.733*cos(a),.146),.054,.072,gold,glint,.065,rz(a)@front)
    for i,(z,w,h,r) in enumerate([(.289,.825,.283,.560),(.523,.659,.321,.397),(.778,.492,.335,.265),(1.07,.342,.347,.145),(1.35,.207,.315,.048)]):
        tones = [rng.choice([team,'*DDE6FF','*B9CFFF',team,team]) for j in range(n)]
        lathe((0,0,z),[(0,w*.974),(.026,w),(.065,w*.99),(h,r)],blue,n,
              bands=[ink,blue,tones],a=pi/n*(i%2))
    lathe((0,0,1.57),[(0,.133),(.10,.099),(.17,.06),(.23,.077)],gold,10,bands=[brass,glint,gold])
    cyl((0,0,1.974),.029,.54,brass)
    orb((0,0,2.27),(.077,.077,.084),gold)
    p.build()
    flag = Part('Pennant',p,(0,0,2.018))
    # Tail notch and scalloped wave. Outward normals on both sides for GLTF.
    for a,b,c in [(0,.12,glint),(.12,.90,team),(.90,1,glint)]:
        sections = 9
        def pt(i,v,side):
            t = i/sections
            x = .025+t*.97 - max(0,1-abs(v-.5)*2)*t**6*.29
            return x,.125*sin(7*x)+side,2.225+.069*sin(6.8*x+.3)-.395*v
        if c==team:
            rows = [a,.5,b]
        else: rows = [a,b]
        for u,v in zip(rows,rows[1:]):
            for i in range(sections):
                for q in [-1,1]:
                    ring = [pt(i,u,q*.007),pt(i,v,q*.007),pt(i+1,v,q*.007),pt(i+1,u,q*.007)]
                    part.add(ring,[[0,1,2,3][::-q]],c)
    for k in [-1,1]:
        star((.305,k*.038+.111,2.073),.145,glint,.012)
    flag.build()


def banner():
    p = Part('Banner')
    line((-.46,-.704,.478),(.46,-.704,.478),.037,brass)
    for s in [-1,1]:
        orb((s*.46,-.704,.478),(.066,.066,.066),gold,7,3)
    for y,w,h,c in [(-.666,.397,1.197,glint),(-.705,.351,1.117,team)]:
        plaque((0,y,.49),[(-w,0),(w,0),(w,-h+.251),(0,-h),(-w,-h+.251)],c,.033)
    crest((0,-.734,-.031),.234)
    p.build()


def gate():
    p = Part('Gate')
    box((0,0,0),(.991,1.22,.99),stone[0],.024)
    arch((0,-.610,-.49),.897,.927,mortar,.053)
    arch((0,-.646,-.49),.697,.836,coal,.045)
    for i in range(6):
        x = (i-2.5)*.101
        h = .455+math.sqrt(.308**2-x*x)
        box((x,-.677,-.49+h/2),(.097,.064,h),[oak,'8B4023'][i%2],.009)
    for s in [-1,1]:
        for z in [-.407,-.17,.012]:
            box((s*.415,-.68,z),(.174,.18,.20),cream,.015)
        for z in [-.374,-.063]:
            box((s*.215,-.714,z),(.246,.039,.069),steel,.011)
        cyl((s*.079,-.757,-.201),.046,.052,gold,8,front)
    for i in range(7):
        a = (i-3)*pi/7
        box((sin(a)*.411,-.675,.038+cos(a)*.37),(.176,.192,.174),white if i==3 else cream,.012,ry(a))
    p.build()


def wood():
    p = Part('Wood')
    for i in range(5):
        c = [oak,'D2813D','B85F32','B35422','C77338'][i]
        box((0,0,(i-2)*.196),(.985,1.197,.20),c,.018)
    for s in [-1,1]:
        for y in [-.61,.61]:
            box((s*.404,y,0),(.16,.104,.985),bark,.015)
            box((0,y,.403*s),(.949,.113,.165),'E0964B',.013)
            for x in [-.393,.393]:
                cyl((x,y*1.11,s*.385),.052,.06,steel,6,front)
        box((0,-.632-s*.019,0),(.122,.085,1.046),'D58B46' if s==1 else oak,.012,ry(s*.79))
        box((s*.466,0,0),(.084,.134,1.341),'E0964B',.014,rx(s*.925))
    box((0,-.714,0),(.176,.039,.176),brass,.012,ry(.785))
    cyl((0,-.749,0),.059,.059,glint,6,front)
    p.build()


def armor():
    p = Part('Armor')
    box((0,0,0),(.96,1.17,.965),navy,.072)
    box((0,0,0),(.861,1.224,.858),steel,.064)
    for s in [-1,1]:
        box((0,0,s*.403),(.989,1.268,.178),silver,.031)
        box((s*.411,0,0),(.165,1.245,.946),silver,.028)
        for k in [-1,1]:
            cyl((s*.396,-.657,k*.4),.054,.06,gold,6,front)
            cyl((s*.48,k*.512,.39),.052,.076,gold,6,right)
    for y,w,h,c in [(-.644,.335,.386,navy),(-.674,.313,.361,gold),(-.706,.261,.301,ink)]:
        plaque((0,y,0),[(-w,.86*h),(0,h),(w,.86*h),(.83*w,-.44*h),(0,-h),(-w*.83,-.44*h)],c,.037)
    crest((0,-.739,0),.177)
    p.build()


def powder():
    p = Part('Powder')
    for s in [-1,1]:
        box((0,0,s*.42),(.986,1.22,.126),bark,.018)
        box((s*.414,.12,0),(.156,.15,.924),brass,.018)
    colors = [red,scarlet,'C92921','E84025']*3
    for y in [-.286,.282]:
        for x in [-.242,.242]:
            lathe((x,y,0),[(-.392,.205),(-.061,.249),(.081,.249),(.39,.206)],red,12,bands=[colors]*3)
            for z in [-.267,.26]:
                lathe((x,y,z),[(-.057,.245),(.041,.245),(.06,.232)],navy,10,bands=[steel,ice])
    for z in [-.437,.43]:
        box((0,-.597,z),(.979,.111,.119),'E1964E',.014)
    for y,w,c in [(-.57,.268,coal),(-.621,.237,glint)]:
        box((0,y,0),(w*2,.062,w*2),c,.014,ry(pi/4))
    plaque((0,-.67,-.014),[(-.148,.015),(.008,.211),(-.012,.063),(.146,.076),(-.062,-.193),(-.026,.014)],red)
    p.build()


def crown():
    p = Part('Crown')
    box((0,0,0),(.959,1.189,.964),navy,.024)
    for s in [-1,1]:
        box((0,0,s*.43),(.991,1.254,.137),gold,.016)
        box((s*.416,0,0),(.146,1.199,.886),brass,.021)
        for k in [-1,1]:
            gem((s*.397,-.66,k*.364),.091,.111,brass,glint,.077)
        gem((s*.496,0,0),.351,.26,gold,glint,.079,ry(s*pi/2)@rz(pi/2))
    for y,r,c in [(-.628,.442,ochre),(-.686,.405,glint),(-.701,.369,brass),(-.714,.319,'62292D')]:
        cyl((0,y,0),r,.091,c,14,front)
    for i in range(8):
        a = i*pi/4
        box((sin(a)*.375,-.747,cos(a)*.375),(.052,.064,.123),gold,.012,ry(a))
    for s in [-1,1]:
        box((0,-.77,0),(.13,.033,.786),brass,.012,ry(s*pi/4))
        box((0,-.793,0),(.055,.027,.703),gold,.008,ry(s*pi/4))
    star((0,-.823,0),.472,ochre,.035)
    star((0,-.849,0),.436,gold,.031)
    star((0,-.871,0),.333,'FFFB98',.019)
    gem((0,-.891,0),.109,.211,'FFF9A8','FFFFFF',.057)
    p.build()


def cannon():
    p = Part('Cannon')
    box((-.024,0,-.238),(.991,.524,.17),bark,.027)
    for s in [-1,1]:
        plaque((-.061,s*.242,-.077),[(-.416,-.129),(-.219,.175),(.124,.195),(.356,-.147)],oak,.146)
        box((-.064,s*.266,-.182),(.877,.161,.109),brass,.014)
        for x in [-.304,.177]:
            rot = rx(-s*pi/2)
            c = (x,s*.348,-.178)
            lathe(c,[(-.073,.169),(-.062,.202),(.061,.202),(.072,.17)],oak,12,rot,[navy,steel,navy])
            for i in range(3):
                box((x,s*.423,-.178),(.315,.021,.049),'E59846',.005,ry(i*pi/3))
            cyl((x,s*.449,-.178),.08,.059,brass,8,rot)
            cyl((x,s*.477,-.178),.049,.042,glint,6,rot)
        cyl((0,s*.294,.038),.144,.108,ink,10,front)
        cyl((0,s*.348,.038),.093,.044,gold,10,front)
        gem((0,s*.374,.038),.047,.073,glint,white,.034,rx(-s*pi/2))
    p.build()
    q = Part('Barrel',p)
    lathe((0,0,0),[(-.568,.062),(-.45,.232),(-.309,.285),(-.054,.279),(.475,.198),(.56,.194),(.657,.238),(.764,.222)],navy,14,right,
          [brass,'354266',steel,'344363',navy,brass,gold])
    for x,r,w in [(-.319,.308,.093),(.137,.276,.067),(.517,.246,.069),(.729,.252,.097)]:
        lathe((x,0,0),[(-w*.54,r-.022),(-w*.36,r),(w*.36,r),(w*.56,r-.024)],gold,14,right,[ochre,gold,glint])
    cyl((.779,0,0),.18,.021,ochre,14,right)
    cyl((.795,0,0),.152,.013,dark,14,right)
    line((-.394,0,.192),(-.45,0,.305),.037,brass)
    line((-.45,0,.305),(-.604,0,.359),.019,bark)
    star((-.604,-.003,.36),.076,gold)
    q.build()


def ammunition():
    p = Part('Ball')
    orb((0,0,0),(.167,.167,.167),steel,10,6)
    cyl((0,0,0),.171,.053,gold,12,right)
    p.build()
    p = Part('Bomb')
    orb((0,0,0),(.175,.175,.175),red,10,6)
    cyl((0,0,0),.18,.059,brass,12)
    cyl((0,0,.165),.073,.063,coal,8)
    line((0,0,.176),(-.111,0,.272),.022,brass)
    star((-.111,0,.272),.093,glint)
    p.build()
    p = Part('Bolt')
    lathe((0,0,0),[(-.325,.019),(-.208,.117),(-.164,.076),(.066,.103),(.10,.156),(.4,.005)],gold,8,right,
          [blue,team,silver,gold,[glint,gold,white,brass]*2])
    for i in range(3):
        plaque((-.164,0,0),[(.1,.034),(-.166,.164),(-.101,.006)],team,.018,rx(tau*i/3)@front)
    p.build()


def hero(name):
    k,r = name=='Knight',name=='Ranger'
    accent = silver if k else '409861' if r else '8943CA'
    trim = ice if k else '92D764' if r else 'C982F6'
    glove = steel if k else oak if r else '53317D'
    p = Part(name)
    # Stance, scalloped cape, tunic, belt.
    for s in [-1,1]:
        lathe((s*.112,0,0),[(0,.095,.135),(.081,.094,.137),(.107,.071,.076),(.22,.069,.063)],bark,8,
              bands=[glove,glint,navy])
        orb((s*.112,-.076,.056),(.091,.108,.052),accent,7,3)
    lathe((0,.081,.044),[(0,.277,.159),(.043,.281,.132),(.38,.171,.077)],blue,8,bands=[gold,team])
    lathe((0,0,0),[(.135,.205,.151),(.174,.207,.156),(.24,.171,.127),(.288,.177,.128),(.396,.221,.161),(.451,.151,.133)],
          accent,9,bands=[trim,accent,bark,team,blue],a=pi/6)
    box((0,-.132,.253),(.104,.049,.095),gold,.012)
    gem((0,-.155,.254),.033,.039,ink,team,.012)
    for s in [-1,1]:
        line((s*.173,.002,.355),(s*.245,-.137,.284),.079,accent)
        orb((s*.195,.002,.389),(.117,.117,.088),accent)
        cyl((s*.195,0,.383),.12,.036,gold,8)
    # Shield or free hand on off side.
    orb((.231,-.172,.283),(.081,.097,.084),glove)
    if k:
        for y,w,c in [(-.209,.169,gold),(-.242,.141,ink)]:
            plaque((.222,y,.245),[(-w,w),(0,w*1.15),(w,w),(.84*w,-w*.47),(0,-w*1.22),(-w*.84,-w*.47)],c,.043)
        crest((.222,-.275,.258),.103)
    elif r:
        for i in range(3):
            x = .354+i*.051
            z = .605+i*.092
            line((.103,.181,.182),(x,.14,z),.017,oak)
            box((x-.02,.14,z-.064),(.035,.067,.113),scarlet,.004,ry(.52))
    p.build()

    head = Part(name+'Head',p,(0,0,.436))
    # Recessed dark face with glints in all three portraits.
    skin = dark if k else 'D98A54' if r else '492A67'
    orb((0,-.012,.604),(.229,.192,.227),skin,12,6)
    for s in [-1,1]:
        x=s*.087
        orb((x,-.196,.606),(.029,.031,.056),dark if r else 'FFEE94' if k else '5DFBFF',7)
        orb((x-.003,-.217,.626),(.012,.007,.018),ice,6,3)
        if r:
            box((x,-.179,.677),(.105,.029,.031),bark,.009,ry(-s*.19))
            orb((s*.136,-.177,.552),(.033,.014,.019),'AA4239',6,3)
    if k:
        lathe((0,0,.438),[(0,.231,.211),(.032,.239,.227),(.103,.229,.215)],steel,12,bands=[navy,silver])
        lathe((0,0,.60),[(.066,.281,.25),(.113,.291,.261),(.172,.25,.225),(.24,.168,.153),(.269,.094,.084)],silver,12,
                bands=[gold,steel,silver,ice])
        for s in [-1,1]:
            orb((s*.202,.009,.583),(.066,.226,.136),silver)
            cyl((s*.256,-.018,.604),.063,.04,gold,8,right)
            line((s*.217,.028,.694),(s*.39,.073,.877),.108,glint,7,.004)
            line((s*.213,.026,.691),(s*.366,.072,.771),.068,gold,7,.002)
        box((0,-.201,.607),(.045,.047,.193),gold,.007)
        gem((0,-.244,.737),.068,.099,brass,glint,.046)
        cyl((0,0,.882),.073,.111,brass,9)
        plume = [(0,0,.884),(-.053,.056,.976),(-.156,.102,1.007),(-.211,.132,.97),(-.277,.158,.852)]
        for i,(u,v) in enumerate(zip(plume,plume[1:])):
            line(u,v,.062 if i==0 else .079,team if i<2 else blue,7,.084 if i<3 else .012)
        orb(plume[1],(.083,.076,.079),team,7,4)
        orb(plume[2],(.081,.079,.077),team,7,4)
    elif r:
        orb((0,.086,.614),(.294,.241,.279),accent,10,6)
        for s in [-1,1]:
            line((s*.173,-.109,.722),(s*.217,-.069,.404),.081,'DF6324',7,.051)
            line((s*.239,-.061,.577),(s*.352,.031,.707),.061,'E8A057',7,.004)
        line((-.132,-.084,.719),(.211,-.09,.658),.123,'ED7828',7,.054)
        lathe((0,0,.581),[(.102,.306,.23),(.169,.284,.257),(.233,.245,.217),(.307,.103,.122)],pine,10,bands=[trim,accent,accent])
        line((-.117,-.144,.742),(-.345,.053,1.013),.074,gold,8,.003)
        gem((-.156,-.226,.74),.046,.058,ochre,glint,.032)
        lathe((0,0,.469),[(-.049,.216),(.015,.261),(.081,.228)],ink,11,bands=[blue,team])
        gem((0,-.252,.455),.058,.063,brass,glint,.026)
    else:
        for s in [-1,1]:
            line((s*.18,-.109,.556),(s*.158,-.143,.402),.084,ice,8,.052)
            line((s*.026,-.213,.524),(s*.151,-.227,.49),.052,white,7,.037)
            line((s*.151,-.227,.49),(s*.218,-.221,.542),.037,white,7,.003)
        orb((0,-.126,.485),(.20,.096,.071),ice)
        line((0,-.147,.49),(.012,-.221,.314),.113,white,8,.022)
        orb((0,-.223,.539),(.043,.047,.041),'EBAB80',7)
        lathe((0,0,.656),[(.029,.359,.322),(.083,.361,.335),(.122,.279,.258),(.176,.257,.239),(.28,.18,.158),(.343,.124,.107)],
              accent,11,bands=[gold,accent,ink,accent,accent])
        orb((0,0,.982),(.132,.121,.091),accent,9,4)
        line((-.019,0,.977),(-.216,.029,1.039),.104,accent,9,.028)
        orb((-.218,.029,1.039),(.051,.052,.05),glint)
        star((0,-.268,.824),.102,glint)
    head.build()

    arm = Part(name+'Hand',p,(-.206,-.079,.32))
    grip = (-.278,-.204,.304)
    orb(grip,(.091,.089,.095),glove)
    if k:
        line((-.248,-.207,.137),(-.303,-.205,.423),.039,oak)
        orb((-.245,-.206,.139),(.055,.062,.051),gold)
        box((-.302,-.214,.405),(.277,.057,.062),gold,.013,ry(-.204))
        gem((-.342,-.209,.572),.069,.214,ice,white,.029,front@rz(.207))
        gem((-.305,-.255,.407),.035,.046,blue,team,.022)
    elif r:
        bow = [(-.272,-.214,.023),(-.383,-.214,.167),(-.318,-.214,.317),(-.412,-.214,.479),(-.347,-.214,.664)]
        for a,b in zip(bow,bow[1:]):
            line(a,b,.031,oak)
        line(bow[0],bow[-1],.007,cream)
        for a in [bow[0],bow[-1]]:
            orb(a,(.031,.032,.044),gold,7,3)
    else:
        line((-.253,-.209,.038),(-.364,-.216,.577),.029,brass)
        orb((-.364,-.216,.561),(.066,.059,.064),gold)
        gem((-.389,-.222,.674),.077,.139,'1BB2FF','78FFFF',.064,front@rz(.175))
        for s in [-1,1]:
            line((-.364,-.216,.542),(-.389+s*.116,-.215,.688),.039,glint,7,.014)
    arm.build()


for key in ['Wall','WallWindow','WallMoss']:
    wall(key)
for build in [tower,parapet,roof,banner,gate,wood,armor,powder,crown,cannon,ammunition]:
    build()
for who in ['Knight','Ranger','Mage']:
    hero(who)

# Export neutral pose. A glTF node per rigid part allows clip-free runtime poses.
bpy.ops.export_scene.gltf(
    filepath=str(ROOT/'public/fortress.glb'),export_vertex_color='ACTIVE',
    export_texcoords=False,export_animations=False,export_skins=False,export_yup=True,
    export_copyright='Skybreach • Original citadel kit'
)
pack_gltf(ROOT/'public/fortress.glb')

# Save an arranged, animated source board. Front faces -Y.
for m in mats:
    nt = m.node_tree
    nt.links.new(nt.nodes['Team Multiply'].outputs[0],nt.nodes['Principled BSDF'].inputs[0])
layout = {
    'Wall':(-3.3,0,.5), 'WallWindow':(-2.2,0,.5), 'WallMoss':(-1.1,0,.5),
    'Wood':(0,0,.5),'Powder':(1.1,0,.5),'Armor':(2.2,0,.5),'Crown':(3.3,0,.5),
    'Turret':(-3.3,0,1.5),'Roof':(-3.3,0,2), 'Gate':(-2.2,0,1.5),
    'Parapet':(-2.2,0,2), 'Banner':(-1.1,0,1.77), 'Knight':(0,0,1.05),
    'Ranger':(1.1,0,1.05), 'Mage':(2.2,0,1.05), 'Cannon':(3.3,0,1.42),
    'Ball':(.1,0,2.52), 'Bomb':(.59,0,2.52), 'Bolt':(1.42,0,2.52)
}
for name,pos in layout.items():
    assets[name].location = pos


def pose(obj,axis,amount):
    for frame,factor in [(1,0),(15,1),(29,0),(43,-1),(57,0)]:
        obj.rotation_euler[axis] = amount*factor
        obj.keyframe_insert(data_path='rotation_euler',index=axis,frame=frame)


scene.frame_end = 57
for who in ['Knight','Ranger','Mage']:
    pose(bpy.data.objects[who+'Head'],2,.253)
    pose(bpy.data.objects[who+'Hand'],1,.186)
pose(bpy.data.objects['Pennant'],2,.18)
pose(bpy.data.objects['Barrel'],1,-.234)
scene.frame_set(1)
scene.world = bpy.data.worlds.new('Studio Sky')
if not scene.world.node_tree:
    scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.38,.62,.88,1.)
camera = bpy.data.objects.new('Art board',bpy.data.cameras.new('Board lens'))
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 9.1
camera.location = (1.79,-22,6.6)
camera.rotation_euler = (Vector((0,0,2.12))-camera.location).to_track_quat('-Z','Y').to_euler()
scene.collection.objects.link(camera)
scene.camera = camera
sun = bpy.data.objects.new('Key',bpy.data.lights.new('Key','SUN'))
sun.data.energy=2.83
sun.data.angle=.165
sun.data.color=(1,.845,.64)
sun.rotation_euler=Vector((.6,.63,-1)).to_track_quat('-Z','Y').to_euler()
scene.collection.objects.link(sun)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 1750,930
scene.render.resolution_percentage = 100
scene.render.filepath = '//fortress-proof.png'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.shading.color_type='VERTEX'
        area.spaces.active.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/fortress.blend'),compress=True)
if '--proof' in sys.argv:
    scene.render.filepath = os.environ.get('TMPDIR','/tmp')+'/skybreach-fortress.png'
    bpy.ops.render.render(write_still=True)


def render_icons():
    """Alpha portraits and inventory art from the exact same models as the battle."""
    directory = ROOT/'public/icons'
    directory.mkdir(parents=True,exist_ok=True)
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 192
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.compression = 95
    scene.cycles.samples = 17
    portraits = {
        # Crop from the chest up, facing right.
        'Knight':(1.014,-.24,.098,.624), 'Ranger':(.965,-.222,.089,.617),
        'Mage':(.963,-.176,.061,.676),
        'Ball':(.417,.4,.51,0), 'Bomb':(.608,.353,.254,.081), 'Bolt':(.763,.413,.312,0),
        'Cannon':(1.843,.534,.273,-.035), 'Roof':(2.67,.378,.192,1.159),
        'Wall':(1.62,.421,.31,0), 'Armor':(1.54,.32,.271,0), 'Crown':(1.49,.293,.241,0),
        'Turret':(1.537,.037,.278,0), 'Wood':(1.524,.346,.284,0), 'Powder':(1.529,.329,.262,0)
    }
    assets['Bolt'].rotation_euler.y = -.69
    assets['Ball'].rotation_euler.y = -.69
    bpy.data.objects['Barrel'].rotation_euler.y = -.37
    for name,(scale,x,z,h) in portraits.items():
        for key,obj in assets.items():
            obj.hide_render = key!=name
            for child in obj.children_recursive:
                child.hide_render = key!=name
        focus = assets[name].location+Vector((-.057 if name=='Mage' else 0,0,h))
        camera.data.ortho_scale = scale
        camera.location = focus+Vector((x,-1,z))*5
        camera.rotation_euler = (focus-camera.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath = str(directory/(name+'.png'))
        bpy.ops.render.render(write_still=True)


if '--icons' in sys.argv:
    render_icons()
