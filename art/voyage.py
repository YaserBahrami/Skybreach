"""Bake the five Skybreach campaign worlds, characters and machine rigs.
Blender Z up, -Y faces the camera. All dimensions in world units.
Run blender -b --factory-startup --python art/voyage.py -- --icons --proof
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
rng = random.Random(51966)
rand, pick = rng.uniform, rng.choice
assets = {}
white, cream, mortar, shade = 'FFF4D5', 'F1DEBA', '88664E', 'AD8B69'
stone = ['E0C7A2', 'F9EAC4', 'DAB995', 'F1DEBA', 'F0CFA9', 'EAD1AB']
gold, glint, brass, ochre = 'FFBA3D','FFDF6E','D77B27','A7541B'
oak, bark, coal = 'AD572B','5B2A23','341F29'
navy, dark, steel, silver, ice = '203051','12182D','556689','8BA1BD','D9F0FF'
red, scarlet, pink = 'AE2323','F13C26','FF8560'
leaf, pine, lime = '67AC2C','296439','ACD938'
aqua,cyan,teal,jade = '6DFFFB','1BDCF2','018C9E','14BA83'
violet,purple,indigo,iris = 'B576FF','6938BA','321E6B','EBCCFF'
rock = ['5B4252','7C5350','75484A','96604F']
ink = '2E337E'
azure = '2277E1'
frost = ['6DDCFA','B1F4FF','ABEAFF','3CBEF9']
volcanic = ['312435','5D3444','472B3D','382A46']
# Share the citadel's mesh construction conventions and sRGB palette.



def rgb(c):
    def lin(x):
        return x / 12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4
    return tuple(lin(x / 255) for x in bytes.fromhex(c)) + (1.,)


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
    nt.links.new(color.outputs[0], shader.inputs[0])
    return m


mats = [material('Voyage','FFFFFF')]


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
        mesh.materials.append(mats[0])
        for f,c in zip(mesh.polygons,self.colors,strict=True):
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


def dial(x,y,z,r,colors,n=12):
    for j,(scale,c) in enumerate(colors):
        cyl((x,y-r*.07*j,z),r*scale,r*.103,c,n,front)


def beacon():
    p = Part('Mark')
    orb((0,0,0),(.49,.36,.49),red,12,5)
    dial(0,-.23,0,.473,[(1,coal),(.966,gold),(.9,scarlet),(.65,white),(.4,red)],16)
    gem((0,-.39,0),.184,.212,scarlet,pink,.10)
    for i in range(4):
        a = tau*(i+.5)/4
        gem((.475*cos(a),-.27,.475*sin(a)),.066,.115,brass,glint,.056,front@rz(a-pi/2))
    p.build()


def guide():
    p = Part('Friend')
    # A courier from the lantern guild, waving a mint-green signal flag.
    for side in [-1,1]:
        x = .101*side
        orb((x,0,-.437),(.087,.144,.076),bark)
        cyl((x,0,-.371),.063,.106,cream)
    lathe((0,0,0),[(-.356,.221),(-.318,.231),(-.151,.175),(-.08,.201),(-.026,.171)],
          teal,10,bands=[glint,jade,teal,jade])
    lathe((0,0,-.215),[(-.037,.199),(.04,.181)],bark,10)
    gem((0,-.2,-.215),.047,.066,gold,glint)
    box((-.25,.113,-.148),(.129,.205,.214),oak,.041)
    line((-.174,0,-.109),(-.242,-.092,-.178),.088,jade)
    orb((-.242,-.117,-.188),(.071,.072,.075),cream)
    orb((0,.024,.103),(.296,.231,.28),bark,10,5)
    orb((.018,-.08,.112),(.241,.21,.211),'FFD399',10,5)
    for side in [-1,1]:
        x = .015+side*.096
        orb((x,-.27,.115),(.029,.022,.058),navy)
        orb((x+.006,-.292,.142),(.012,.009,.013),white,5,3)
        orb((x*1.58,-.232,.052),(.037,.021,.018),pink,6,3)
        orb((side*.223,-.118,.208),(.066,.098,.119),oak,7,4)
    line((-.031,-.282,.034),(.017,-.286,.018),.011,bark)
    line((.017,-.286,.018),(.064,-.28,.039),.011,bark)
    lathe((0,0,.24),[(-.028,.387),(.021,.389),(.047,.277),(.11,.258),(.177,.197),(.234,.072)],
          glint,12,bands=[gold,glint,teal,jade,jade],rot=ry(-.059))
    star((0,-.287,.322),.093,glint)
    orb((-.218,.027,.403),(.087,.095,.077),ice)
    p.build()
    hand = Part('FriendHand',p,(.18,-.065,-.093))
    line((.166,-.061,-.083),(.303,-.18,-.033),.079,jade)
    orb((.33,-.18,-.018),(.086,.076,.082),cream)
    line((.314,-.2,-.118),(.393,-.207,.35),.021,brass)
    plaque((.349,-.21,.165),[(.003,.01),(.22,.057),(.132,.122),(.22,.192),(.035,.158)],jade)
    hand.build()


def drone():
    p = Part('Drone')
    orb((0,0,-.034),(.453,.312,.338),navy,12,6)
    for side in [-1,1]:
        x = side*.302
        orb((x,.011,.03),(.155,.3,.235),red)
        dial(x,-.258,.01,.092,[(1,gold),(.58,brass)])
        line((side*.164,0,-.235),(side*.266,.026,-.441),.097,brass,6,.024)
        line((x,0,.169),(side*.449,.12,.314),.051,scarlet,6,.008)
    dial(0,-.275,0,.25,[(1,steel),(.91,dark),(.76,red),(.57,scarlet),(.35,glint)])
    orb((-.033,-.369,.041),(.047,.027,.049),white)
    for side in [-1,1]:
        box((side*.159,-.338,.162),(.337,.09,.097),gold,.019,ry(-.32*side))
    cyl((0,0,.33),.063,.176,brass)
    p.build()
    rotor = Part('DroneRotor',p,(0,0,.415))
    orb((0,0,.429),(.153,.153,.083),gold)
    for i in range(3):
        plaque((0,0,.412),[(.078,-.036),(.603,-.119),(.744,-.071),(.68,.073),(.114,.036)],
               silver,.042,rz(tau*i/3))
    rotor.build()


def ammo():
    """The comet, the thistle and the stormglass all fire along +X."""
    p = Part('Frost')
    lathe((0,0,0),[(-.272,.008),(-.112,.158),(-.074,.189),(.082,.163),(.298,.006)],
          cyan,8,right,[[azure,cyan]*4,ice,[teal,azure]*4,[cyan,aqua,ice,cyan]*2])
    for i in range(6):
        rot = rx(tau*i/6)@front
        plaque((0,0,0),[(.032,.12),(-.186,.261),(-.132,.12),(-.011,.07)],ice,.029,rot)
        gem((0,0,0),.087,.084,aqua,ice,.044,rot)
    star((0,-.198,0),.131,white)
    p.build()
    p = Part('Flare')
    orb((.028,0,0),(.201,.188,.188),'FF6524',10,6)
    for i in range(6):
        rot = rx(tau*i/6)@front
        plaque((0,0,0),[(.099,.141),(.018,.213),(-.31,.17),(-.187,.115),
                        (-.279,.062),(-.016,.027)],scarlet,.074,rot)
        plaque((0,0,0),[(.068,.127),(-.24,.169),(-.138,.097),(-.199,.066),(.031,.03)],
               gold,.081,rot)
    cyl((.041,0,0),.221,.092,coal,12,right)
    for x in [-.019,.097]:
        cyl((x,0,0),.22,.026,gold,12,right)
    dial(.041,-.211,0,.104,[(1,brass),(.783,glint),(.531,white)],8)
    p.build()
    p = Part('Storm')
    orb((0,0,0),(.214,.209,.209),indigo,10,6)
    for s in [-1,1]:
        lathe((s*.13,0,0),[(-.085,.198),(-.059,.213),(.011,.18),(.051,.158),(.118,.082)],
              violet,10,ry(s*pi*.5),[iris,purple,violet,iris])
        for j in [-1,1]:
            cyl((s*.241,0,j*.029),.094,.051,gold,8,right)
    plaque((0,-.229,0),[(.021,.22),(.173,.214),(.024,.029),(.147,.029),(-.133,-.241),
                        (-.058,-.045),(-.17,-.046)],glint,.072)
    gem((.086,-.27,.151),.036,.072,white,white,.019,front@rz(-.66))
    p.build()


def glacier():
    p = Part('Ice')
    box((0,0,0),(.983,1.128,.981),'56CFF4',.092)
    plaque((0,-.568,0),[(-.403,-.351),(-.403,.363),(-.348,.416),(.366,.416),
                          (.417,.357),(.127,.272),(-.31,.234)],'BAF7FF',.009)
    plaque((0,-.584,0),[(-.391,-.355),(-.36,-.244),(.32,.396),(.389,.36),(.36,.274),
                         (-.314,-.4)],'C7F6FF',.017)
    plaque((0,-.586,0),[(.418,-.02),(.396,-.381),(.023,-.398)],'30ACEA',.011)
    for x,z,k in [(.265,.303,.147),(-.267,-.236,.078),(-.211,.265,.06)]:
        star((x,-.61,z),k,ice)
    p.build()


def ring(pos,outer,inner,depth,c,n=24,rot=front,phase=0):
    """A hollow annulus whose four bands take separate colors."""
    vertices, faces, colors = [], [], []
    for r,d in [(outer,-1),(outer,1),(inner,1),(inner,-1)]:
        vertices.extend(Vector(pos)+rot@Vector((r*x,r*y,d*depth*.5)) for x,y in circle(n,phase))
    for i in range(4):
        a,b = i*n,((i+1)%4)*n
        for j in range(n):
            k = (j+1)%n
            faces.append((a+j,a+k,b+k,b+j))
            colors.append(c[i] if isinstance(c,list) else c)
    part.add(vertices,faces,colors)


def generator():
    p = Part('Shield')
    orb((0,0,0),(.319,.31,.339),purple,8,5)
    shape = [(0,-.332),(-.21,-.133),(-.276,.201),(0,.337),(.276,.201),(.21,-.133)]
    plaque((0,-.267,0),shape,glint,.083)
    plaque((0,-.315,0),[(x*.8,z*.814) for x,z in shape],indigo,.04)
    gem((0,-.34,0),.144,.217,cyan,aqua,.084)
    p.build()
    rim = Part('Aegis',p)
    ring((0,0,0),.442,.357,.217,[violet,iris,indigo,purple],12)
    for i in range(6):
        a=tau*i/6
        gem((.421*sin(a),-.084,.421*cos(a)),.068,.12,gold,glint,.116,front@rz(-a))
    rim.build()


def hoist():
    p = Part('Rope')
    for s in [-1,1]:
        box((0,0,.432*s),(.832,.483,.123),oak,.038)
        box((0,0,.418*s),(.29,.51,.173),steel,.024)
        dial(0,-.268,.418*s,.079,[(1,navy),(.63,gold)],8)
        for j in range(7):
            a,b = pi*j/3,pi*(j+1)/3
            line((s*.041*cos(a),s*.041*sin(a),j*.111-.389),
                 (s*.041*cos(b),s*.041*sin(b),j*.111-.278),.073,brass if s==1 else glint)
    dial(0,-.08,0,.184,[(1,bark),(.853,red)],10)
    for s in [-1,1]:
        box((0,-.106,0),(.209,.034,.039),white,rot=ry(s*.785))
    p.build()


def skiff():
    p = Part('Ship')
    plaque((0,0,0),[(-.56,-.08),(-.399,-.396),(-.29,-.462),(.32,-.447),
                    (.528,-.149),(.541,-.038),(.276,-.154),(-.16,-.14)],oak,.474)
    plaque((0,-.251,0),[(-.442,-.27),(-.347,-.399),(.314,-.391),(.417,-.273)],red,.03)
    box((0,0,-.184),(1.039,.543,.087),gold,.018)
    for x in [-.245,0,.23]:
        dial(x,-.273,-.319,.08,[(1,brass),(.726,navy)],8)
    line((-.026,0,-.12),(-.026,0,.518),.032,bark)
    plaque((-.026,0,.388),[(0,0),(.225,.089),(0,.149)],scarlet)
    p.build()
    sail = Part('ShipSail',p,(-.026,-.047,-.116))
    plaque((0,-.042,0),[(-.436,-.097),(-.376,.169),(-.243,.344),(.23,.344),
                         (.146,.119),(.143,-.034)],cream,.037)
    plaque((0,-.063,0),[(-.347,-.069),(-.286,.147),(-.164,.341),(.129,.341),
                         (.042,.11),(.033,-.05)],scarlet,.022)
    star((-.115,-.089,.131),.121,glint)
    sail.build()


def spruce(x,y,z,h,snow=False):
    line((x,y,z),(x,y,z+.5*h),h*.054,bark,5)
    for i in range(3):
        k = h*(1-.19*i)
        start = z+h*(.16+.214*i)
        lathe((x,y,start),[(0,.197*k),(.086*k,.23*k),(.61*k,.014*k)],
              pine,7,bands=[pine,ice if snow else [pine,'3E8D46',leaf][i]])


def shard(x,y,z,r,h,angle=0,colors=frost):
    n=6
    lathe((x,y,z),[(0,r*.782),(.149*h,r),(.723*h,r*.746),(h,.018)],
          colors[0],n,ry(angle),[[colors[(j+i)%len(colors)] for j in range(n)] for i in range(3)])


def spill(x,y,w,h,lava=False):
    # Inclined broken ribbons carry the molten and water highlights down the cliff.
    colors = ['E9401F','FD661E','FF9320','FFDA3F'] if lava else ['127BC8','1CBDFF','42DDFF','BCF7FF']
    for i in range(6):
        u = x+(i-2.5)*w/6
        k = h*rand(.647,1.041)
        path = [(u,y+.18,.025),(u,y-.101,-.114),(u,y-.29,-k*.44),(u,y-.33,-k)]
        for j,(a,b) in enumerate(zip(path,path[1:])):
            line(a,b,w*.139,colors[[1,0,2,3,1,0][i]],5,w*.139 if j<2 else .021)
        line((u,y-.401,-k*1.063),(u,y-.426,-k*1.182),.035,colors[i%4],5,.011)


def bollard(x,y,z):
    lathe((x,y,z),[(-.681,.146),(-.416,.131),(.168,.148),(.267,.152),(.332,.141)],
          brass,8,bands=[steel,oak,gold,bark])
    cyl((x,y,z+.351),.129,.041,shade,8)
    cyl((x,y,z+.373),.051,.018,oak,8)


def rootland(world):
    """Slab edge and broken cliff, with screen-readable bits of each biome."""
    p = Part('Land'+str(world))
    crags = [rock,['4F687A','384E76','6287A1','344761'],frost,volcanic,
             ['514D9A','655AA5','442D81','9483CC']][world]
    trim,soil,grass = [(pine,'589838',lime),(bark,brass,'D98A45'),
                       ('3AA4E4','72D0FB',ice),(coal,'D43722','5C4253'),(brass,gold,cream)][world]
    rim = [(-.76,-1),(.76,-1),(.953,-.62),(1,-.32),(1,.44),(.68,1),(-.72,1),(-1,.4),(-1,-.43)]
    prism(rim,[(-3,.317,.168),(-1.72,1.615,.899),(-.38,2.91,1.631),(-.276,2.977,1.699)],
          crags[0],bands=[[pick(crags) for _ in rim] for _ in range(3)])
    for i in range(-4,5):
        x = i*.62
        k = 1-abs(x)/3.24
        t = rand(1.83,2.684)*k + .453
        y = -1.329 + max(abs(x)-2,0)*.81
        lathe((x,y,-.28),[(-t,.042,.022),(-t*.46,.384,.294),(-.071,.47,.439),(0,.322,.432)],
              crags[0],5,a=rand(0,1),bands=[[pick(crags) for _ in range(5)] for _ in range(3)])
        for j in range(2):
            lathe((x+rand(-.22,.22),y-.323,-.36),
                  [(-t*rand(.33,.8),.023),(-.18,.17),(.06,.15)],pick(crags),5,a=rand(0,1))
    prism(rim,[(-.47,2.926,1.719),(-.28,2.992,1.82),(-.08,3,1.84),(0,2.976,1.779)],
          grass,bands=[trim,soil,grass])
    if world==0:
        for i in range(20):
            x = rand(-2.57,2.57)
            y = -1.78+max(0,abs(x)-2.18)*.83
            size = rand(.072,.207)
            orb((x,y,-.123),(size*1.54,size,size),pick([leaf,'7BBD31','8CD239']),6,3)
            if i%5==0:
                for j in range(7):
                    gem((x+sin(j*2)*.087,y-.095,-.19-j*.113),.079,.113,pine,leaf,.045,front@rz((-1)**j*.61))
            if i%3==0:
                for j in range(3):
                    orb((x+j*.09,y-.033,.057+j*.013),(.043,.046,.062),pick([scarlet,white,glint]),5,3)
        p.build()
        p = Part('Saplings',p)
        for x,y,h in [(-2.26,.81,1.217),(-1.892,1.19,.89),(2.33,.85,.942),(2.04,1.17,1.329)]:
            spruce(x,y,0,h)
    elif world==1:
        for i in range(-8,9):
            box((i*.34,0,-.069),(.334,3.617-max(abs(i)-6,0)*.848,.15),
                pick(['B8653F','CC7846','D9935F','BF774D']))
        for x in [-2,-.75,.75,2]:
            bollard(x,-1.755,0)
        for a,b in [(-2,-.75),(.75,2)]:
            for i in range(8):
                def knot(t):
                    return a+(b-a)*t,-1.79,.174-sin(pi*t)*.226
                line(knot(i/8),knot((i+1)/8),.036,cream,6)
        for a in circle(4):
            x,z = a
            box((.375*x,-1.97,-.535+.375*z),(.242,.242,.173),scarlet,.025,
                ry(pi*.5 if x else 0))
        ring((0,-1.96,-.535),.457,.255,.183,ice,16)
        for s in [-1,1]:
            line((s*.787,-1.854,-1.652),(s*1.919,-1.79,-.39),.113,bark,6)
            box((s*.78,-1.682,-.973),(.227,.33,1.482),oak,.016)
            spill(1.485*s,-1.879,.348,1.658)
        for i in range(-2,3):
            if i:
                bollard(i*1.032,1.221,0)
    elif world==2:
        for i in range(-11,12):
            x=.207*i
            y=-1.734+rand(-.029,.052)
            lathe((x,y,-.021),[(-rand(.375,1.491),.021),(-.129,.131),(.039,.137)],pick(frost),5)
            orb((x,y,-.031),(.242,.159,rand(.148,.22)),ice,6,3)
        for s in [-1,1]:
            spruce(2.259*s,.858,0,1.468,True)
            spruce(1.822*s,1.197,0,1.103,True)
            for j in range(3):
                shard((2.423+j*.128)*s,-.331,-.116,.146,.358+j*.217,(j-.734)*s*.24)
    elif world==3:
        for i in range(-5,6):
            x,y = i*.468,-1.645+rand(-.067,.069)
            lathe((x,y,0),[(-.51,.211),(-.22,.331),(.001,.277)],pick(volcanic),6)
        for x,k,w in [(-1.799,.986,.27),(-.427,2.076,.589),(.992,1.326,.417),(1.451,1.164,.153)]:
            spill(x,-1.99,w,k,True)
        for s in [-1,1]:
            for i in range(7):
                h = rand(.392,1.128)
                lathe((s*(1.527+i*.195),1.096-i*.154,-.149),[(0,.229),(h*.678,.23),(h*.744,.205),(h,.18)],
                      pick(volcanic),6,ry(s*rand(-.134,.294)),[pick(volcanic),scarlet,pick(volcanic)])
    else:
        prism(rim,[(-.582,2.784,1.674),(-.489,2.967,1.821),(-.312,2.96,1.857)],
              gold,bands=[gold,indigo])
        for i in range(-3,4):
            x = i*.611
            h = 1.806-abs(x)*.443
            lathe((x,-1.767,-.101),[(-h,.047),(-h*.53,.184),(-.429,.221),(-.339,.249),(-.237,.241)],
                  iris,6,bands=[purple,cream,white,gold])
            gem((x,-2.043,-.427),.123,.174,violet,iris,.073)
        for s in [-1,1]:
            x = 2.295*s
            lathe((x,.949,-.078),[(0,.284),(.262,.279),(.375,.204),(.994,.204),
                  (1.078,.239),(1.16,.266)],gold,8,bands=[purple,gold,cream,violet,gold])
            gem((x,.929,1.386),.158,.317,indigo,violet,.192)
        star((0,-2.136,-.458),.532,glint,.098)
        gem((0,-2.231,-.464),.13,.26,violet,iris,.112)
    p.build()


def shire(x,y,z,w,h,c):
    box((x,y,z+h*.5),(w,w*.814,h),cream,.029)
    plaque((x,y,z+h),[(-w*.5,-.04),(w*.5,-.04),(0,w*.446)],white,w*.8)
    for sign in [-1,1]:
        box((x+sign*w*.29,y,z+h+w*.208),(w*.823,w,.13),c,.014,ry(sign*.714))
        box((x+sign*w*.462,y-w*.429,z+h*.51),(.059,.083,h),oak)
    arch((x,y-.437*w,z),.29*w,.503*h,bark)
    arch((x,y-.454*w,z),.19*w,.422*h,oak)
    cyl((x,y-w*.422,z+h+.106*w),w*.104,.05,bark,8,front)
    cyl((x,y-w*.446,z+h+.106*w),w*.066,.05,glint,8,front)
    for sign in [-1,1]:
        box((x+sign*w*.303,y-w*.436,z+h*.593),(.151*w,.05,.31*h),bark)
        box((x+sign*w*.303,y-w*.462,z+h*.593),(.101*w,.047,.247*h),glint)
    box((x+.25*w,y+.219*w,z+h+.314*w),(.15*w,.22*w,.453*w),oak)


def knoll(top,rim,base,stones):
    lathe((0,0,0),[(-.87,.182,.13),(-.507,1.428,.921),(-.184,2.047,1.268),
                   (-.033,2.132,1.335),(.075,2.044,1.218)],top,14,
          bands=[[pick(stones) for _ in range(14)],base,rim,top])
    for i in range(9):
        a = (i+1)*pi/10
        t = rand(.28,.83)
        lathe((1.77*cos(a),-1.08*sin(a),-.134),[(-t,.036),(-t*.216,.276),(.053,.302)],pick(stones),5)


def windmill():
    p = Part('Vista0')
    knoll(lime,leaf,rock[2],rock)
    for i in range(6):
        spruce(-1.8+i*.71,.461+rand(-.11,.22),.063,rand(1.332,2.178))
    shire(-1.21,-.418,.055,1.045,.875,scarlet)
    shire(1.36,-.183,.052,.883,.74,azure)
    for i in range(12):
        a = (i+1)*pi/13
        orb((1.769*cos(a),-1.093*sin(a),.125),(.31,.241,rand(.119,.253)),pick([lime,leaf,'7BC335']),7,3)
    lathe((0,0,0),[(.044,.759),(.258,.756),(.306,.697),(2.286,.459),(2.327,.548),(2.42,.54)],
          cream,10,bands=[oak,brass,white,bark,oak])
    lathe((0,0,2.325),[(0,.718),(.105,.723),(.437,.514),(.786,.063)],scarlet,10,bands=[red,scarlet,'FF6430'])
    orb((0,0,3.147),(.108,.108,.119),gold)
    arch((0,-.681,.05),.483,.806,bark,.146)
    arch((0,-.746,.056),.329,.713,oak,.047)
    arch((0,-.606,1.129),.318,.51,brass)
    arch((0,-.621,1.156),.231,.411,glint)
    for z,r,c in [(.887,.656,oak),(1.844,.561,brass),(2.21,.525,oak)]:
        cyl((0,0,z),r,.081,c)
    cyl((0,-.619,2.143),.183,.666,oak,10,front)
    p.build()
    pos = (0,-.974,2.143)
    sails = Part('Windmill',p,pos)
    for i in range(4):
        rot = front@rz(.647+tau*i/4)
        plaque(pos,[(-.054,.09),(.136,.423),(.296,1.672),(-.147,1.711)],oak,.102,rot)
        plaque((0,-1.041,2.143),[(.004,.491),(.08,.5),(.226,1.59),(-.081,1.64)],white,.034,rot)
        for j in range(3):
            a = .73+j*.32
            plaque((0,-1.062,2.143),[(-.066,a),(.14+.057*j,a),(.14+.057*j,a+.039),(-.066,a+.039)],brass,.013,rot)
    dial(0,-1.097,2.143,.266,[(1,bark),(.858,gold),(.624,red)])
    star((0,-1.156,2.143),.14,glint)
    sails.build()


def sentry():
    p = Part('Sentry')
    lathe((0,0,0),[(-.494,.446),(-.441,.501),(-.346,.501),(-.311,.437),(.009,.426),
                    (.059,.477),(.099,.477)],steel,12,bands=[navy,steel,silver,red,brass,gold])
    for i in range(6):
        a=i*tau/6
        gem((.441*sin(a),-.441*cos(a),-.146),.075,.151,brass,gold,.036,rz(a)@front)
    orb((.092,0,.218),(.363,.377,.302),scarlet,10,5)
    dial(.103,-.315,.184,.167,[(1,coal),(.733,gold),(.48,red)])
    box((.108,-.343,.302),(.25,.061,.059),navy,.011,ry(.167))
    p.build()
    barrel = Part('Gunner',p,(0,0,.218))
    lathe((0,0,.218),[(.211,.161),(.263,.177),(.462,.139),(.483,.183),(.593,.173)],
          dark,10,ry(-pi/2),[gold,navy,brass,gold])
    barrel.build()


def haven():
    p = Part('Vista1')
    knoll(cyan,'167DC1',navy,[teal,steel,navy,'1C5881'])
    # Small jetty sheltered by a pair of fisher huts.
    for i in range(12):
        box(((i-5.5)*.292,-.019,.114),(.284,1.42,.147),pick([oak,brass,'B06D38']))
    for s in [-1,1]:
        shire(s*1.023,.039,.173,.816,.622,teal if s==-1 else azure)
        for j in [-1,1]:
            bollard(s*1.464,.592*j,.139)
    for x,y in [(-.917,-.739),(1.237,-.816),(.626,-1.111),(-.061,-.948)]:
        orb((x,y,.111),(.26,.065,.021),ice,6,3)
    ring((-1.021,-.635,.311),.228,.124,.118,ice,16)
    for x,z in circle(4):
        box((-1.021+.172*x,-.635,.311+.172*z),(.136,.133,.109),scarlet,rot=ry(pi*.5 if x else 0))
    lathe((0,0,0),[(.149,.739),(.32,.707),(.381,.617),(.98,.552),(1.547,.49),(2.09,.431),
                    (2.408,.39),(2.626,.673),(2.708,.675)],white,12,
          bands=[navy,steel,white,scarlet,ice,scarlet,steel,navy])
    arch((0,-.583,.194),.43,.669,brass,.07)
    arch((0,-.634,.202),.327,.594,navy)
    dial(0,-.505,1.332,.185,[(1,gold),(.723,navy),(.468,cyan)])
    dial(0,-.436,1.977,.163,[(1,navy),(.773,glint)])
    for x,y in circle(12):
        cyl((x*.632,y*.632,2.816),.019,.289,navy,5)
    ring((0,0,2.952),.682,.602,.056,navy,12,rx(0))
    lathe((0,0,2.7),[(.51,.424),(.59,.525),(.638,.528),(.867,.282),(.93,.087)],
          scarlet,12,bands=[navy,red,scarlet,'FF6331'])
    orb((0,0,3.694),(.11,.11,.136),gold)
    p.build()
    light = Part('LightBeacon',p,(0,0,2.966))
    cyl((0,0,2.966),.348,.542,glint,10)
    for x,y in circle(6):
        cyl((x*.373,y*.373,2.966),.037,.57,navy,6)
    dial(0,-.326,2.966,.202,[(1,brass),(.903,gold),(.754,white)])
    light.build()


def icecourt():
    p = Part('Vista2')
    knoll(ice,'9CCFFF',cyan,frost)
    for i in range(15):
        a = (i+1)*pi/16
        shard(1.806*cos(a),-1.069*sin(a),-.106,.122,rand(.419,.838),pi)
    for s in [-1,1]:
        for i in range(5):
            shard(s*(.674+i*.165),.33,.051,.311,rand(1.455,2.332),s*i*.106)
        spruce(s*1.594,-.376,.073,1.059,True)
    for x,y,r,h in [(-1,.018,.376,1.502),(1,.018,.376,1.502),(.018,.232,.649,2.302),
                    (-.627,-.624,.271,1.051),(.627,-.624,.271,1.051)]:
        lathe((x,y,.057),[(0,r*1.08),(.217,r),(h*.69,r*.839),(h*.83,r*.831),
                          (h*.904,r*.974),(h,r*.941)],ice,8,
              bands=[azure,ice,'9CCFFF',gold,ice])
        for s in [-1,1]:
            shard(x+s*r*.719,y-r*.427,.11,r*.218,h*.812,s*.081)
        arch((x,y-r*.86,h*.498),r*.473,.417,ink,.084)
        arch((x,y-r*.86-.039,h*.516),r*.255,.291,aqua,.067)
        lathe((x,y,h+.052),[(0,r*1.233),(.063,r*1.277),(.307*h,r*.452),
                             (.412*h,r*.122)],azure,8,bands=[ice,azure,'5A75FA'])
        cyl((x,y,h+.051),r*1.251,.053,white,8)
        orb((x,y,h*1.417+.082),(r*.204,r*.204,r*.273),glint)
    box((0,-.541,.612),(1.129,.79,1.184),'8CDCF8',.048)
    arch((0,-.951,.103),.714,.978,ice,.063)
    arch((0,-.992,.103),.52,.88,azure,.041)
    arch((0,-1.033,.103),.393,.752,indigo,.049)
    star((0,-1.09,.552),.182,aqua)
    p.build()
    pearl = Part('PearlCrown',p,(0,.232,3.453))
    gem((0,.236,3.63),.171,.281,violet,iris,.145)
    gem((0,.239,3.63),.171,.281,'6CCAFF',ice,.145,rz(pi)@front)
    pearl.build()


def caldera():
    p = Part('Vista3')
    knoll(volcanic[1],scarlet,volcanic[2],volcanic)
    # Basalt strata along the tongue of a molten river.
    lathe((0,0,0),[(.019,1.866,1.129),(.431,1.481,1.1),(1.217,1.009,.844),
                   (2.214,.697,.581),(2.267,.693,.577)],'FF9F25',13,
          bands=[[pick(volcanic) for _ in range(13)] for _ in range(3)]+[gold])
    for i in range(16):
        a=i*tau/16
        k = rand(1.976,2.468)
        lathe((.943*cos(a),.786*sin(a),1.029),[(-.874,.257),(.31,.169),(.436,.171),(.642,.199),(k-1.07,.169)],
              pick(volcanic),6,axis_to_rim(a),[pick(volcanic),'EB3A17',pick(volcanic),pick(volcanic)])
    for s in [-1,1]:
        for i in range(5):
            x=s*rand(1.01,1.676)
            y=rand(-.503,.323)
            lathe((x,y,.069),[(0,.31),(.577,.261),(.64,.26),(rand(.761,1.441),.103)],
                  volcanic[0],6,ry(s*rand(.175,.421)),[pick(volcanic),scarlet,pick(volcanic)])
        for i in range(4):
            shard(s*rand(.918,1.5),-.622,.003,.167,rand(.293,.768),s*.605,[red,scarlet,pink,gold])
    for x in [-.428,0,.256]:
        path = [(x*.49,-.592,2.237),(x-.147,-.891,1.872),(x-.202,-1.041,1.284),
                (x+.041,-1.184,.748),(x-.016,-1.341,.077),(x+.034,-1.385,-.459)]
        for a,b in zip(path,path[1:]):
            line(a,b,.148,scarlet)
            line((a[0],a[1]-.097,a[2]),(b[0],b[1]-.097,b[2]),.091,gold)
    p.build()
    plume = Part('LavaPlume',p,(0,0,2.151))
    for x,y,r,z in [(-.248,.03,.227,2.748),(.184,.026,.247,2.843),(.041,.201,.304,3.403),(-.179,-.153,.213,3.064)]:
        lathe((x,y,z),[(-.681,.217),(-.183,r),(-.104,r*.67),(0,.031)],scarlet,7,bands=[gold,'FF7517',scarlet],rot=ry(x*.649))
    for i in range(13):
        orb((rand(-.973,.973),rand(-.537,.508),rand(2.578,3.514)),(.071,.076,.128),
            pick([scarlet,gold,volcanic[0],glint]),5,3)
    plume.build()


def axis_to_rim(a):
    return rz(a)@ry(-.284)


def sanctuary():
    p = Part('Vista4')
    knoll(cream,gold,purple,['514D9A','655AA5','442D81','9483CC'])
    for i in range(13):
        a=(i+1)*pi/14
        gem((1.921*cos(a),-1.242*sin(a),-.188),.109,.258,violet,iris,.166)
    for s in [-1,1]:
        for i in range(3):
            x=.817+i*.474
            y=.318-i*.329
            h=2.166-i*.537
            lathe((x*s,y,.043),[(0,.201),(.226,.229),(.31,.164),(h-.276,.144),
                                 (h-.197,.206),(h-.049,.201),(h,.236)],gold,8,
                  bands=[indigo,gold,cream,gold,violet,gold])
            shard(x*s,y,h,.186,.568,0,[indigo,violet,purple,iris])
    lathe((0,0,0),[(.017,.961),(.212,.976),(.33,.892),(1.207,.761),
                    (1.249,.874),(1.352,.851)],gold,12,bands=[indigo,gold,white,gold,purple])
    arch((0,-.887,.21),.827,1.238,brass,.079)
    arch((0,-.95,.21),.673,1.144,gold,.067)
    arch((0,-1.01,.229),.543,.971,indigo,.069)
    star((0,-1.068,.766),.207,glint)
    lathe((0,0,1.278),[(0,.891),(.161,.907),(.446,.813),(.776,.454),(.884,.174)],purple,12,
          bands=[gold,violet,purple,gold])
    ring((0,.072,2.828),.827,.743,.067,[gold,glint,brass,gold],32)
    orb((0,0,2.809),(.369,.363,.364),indigo,12,6)
    gem((0,-.33,2.809),.163,.301,cyan,aqua,.134)
    p.build()
    wheel = Part('Eclipse',p,(0,0,2.828))
    ring((0,0,2.828),.572,.493,.117,[brass,gold,glint,gold],16)
    for i in range(8):
        a=tau*i/8
        gem((.696*sin(a),-.087,2.828+.696*cos(a)),.103,.368,gold,glint,.097,front@rz(-a))
    wheel.build()


# The five guardians sit behind separate, collidable mission pieces. Their rims and
# armour avoid circular red-and-white markings so the target beacon stays distinct.
def gear(x,y,z,r,c,rim,hub,teeth=12):
    ring((x,y,z),r,r*.74,r*.35,[rim,c,rim,c],teeth*2)
    for i in range(teeth):
        a=i*tau/teeth
        box((x+r*sin(a),y,z+r*cos(a)),(.33*r,.35*r,.24*r),c,rot=ry(a))
        if i%3==0:
            line((x,y,z),(x+.853*r*sin(a),y,z+.853*r*cos(a)),.113*r,rim,5)
    dial(x,y-.13*r,z,r,[(.389,rim),(.221,hub)],10)


def walker():
    body=Part('Boss0')
    # Oak carapace girdled by an iron belt. The gate doubles as its visor.
    box((0,0,-.112),(3.895,1.56,1.228),bark,.139)
    for i in range(-6,7):
        box((i*.29,-.782,-.083),(.276,.133,.973),pick([oak,'C7753E','CD7B43']),.016)
    for z,c in [(-.57,navy),(.454,steel)]:
        box((0,0,z),(4.197,1.761,.206),c,.062)
        for i in range(-6,7):
            cyl((i*.312,-.895,z),.045,.065,brass,6,front)
    for s in [-1,1]:
        x=s*1.494
        box((1.099*s,-.867,-.024),(.163,.111,1.034),brass,.041,ry(.589*s))
        # Twin crenellated towers and wind-torn valley banners.
        lathe((x,0,.445),[(0,.522),(.126,.547),(.262,.457),(.82,.44),(.93,.523),(1.051,.525)],
              cream,10,bands=[brass,shade,stone[2],mortar,white])
        for a,b in circle(8):
            box((x+.464*a,.464*b,1.583),(.214,.193,.228),white,.027,rz(math.atan2(b,a)))
        for u in [-1,1]:
            arch((x+.147*u,-.43,.832),.158,.341,bark,.032)
            arch((x+.147*u,-.453,.862),.092,.279,glint,.021)
        cyl((x,0,1.823),.032,.782,bark,7)
        orb((x,0,2.24),(.086,.086,.084),gold,6,3)
        plaque((x,0,2.135),[(.023*s,0),(.747*s,-.024),(.578*s,-.166),(.741*s,-.332),(.022*s,-.307)],'217745',.052)
        gem((x+.295*s,-.029,1.984),.09,.122,lime,glint,.025)
        # Siege rams with reinforced hardwood striking pads.
        lathe((s*1.685,0,-.053),[(.208,.493),(.448,.389),(.624,.316),(.711,.481),
                                  (.913,.468),(1.134,.371)],steel,8,ry(s*pi/2),[steel,gold,brass,navy,steel])
        for v in [-1,0,1]:
            line((2.716*s,-.039,-.053+.238*v),(3.051*s,-.043,-.052+.242*v),.147,glint,6,.013)
        gear(x,-.979,0,.376,'487044',bark,gold)
    lathe((0,.12,.412),[(0,.825),(.352,.763),(.726,.838),(.836,.908)],stone[3],10,bands=[shade,cream,brass])
    lathe((0,.12,1.191),[(0,1.069),(.12,1.067),(.55,.562),(.871,.064)],'3D9952',10,bands=[pine,'45AC43',leaf])
    orb((0,.12,2.084),(.139,.124,.117),gold)
    arch((0,-.855,-.584),1.634,1.657,brass,.14)
    arch((0,-.943,-.584),1.46,1.586,cream,.112)
    arch((0,-1.019,-.584),1.213,1.463,navy,.063)
    for i in range(-2,3):
        box((i*.194,-1.049,-.384),(.094,.063,.317),steel,.023)
    for s in [-1,1]:
        box((s*.271,-1.071,.199),(.354,.082,.212),glint,.031,ry(-.32*s))
        box((s*.351,-1.103,.404),(.799,.093,.21),pine,.037,ry(-.264*s))
    star((0,-1.149,.748),.243,gold,.05)
    body.build()
    for s in [-1,1]:
        x=.987*s
        leg=Part('StrideL' if s<0 else 'StrideR',body,(x,0,-.514))
        for j in [-1,1]:
            u=s*(1.487+.184*j)
            line((x+.185*j,0,-.473),(u,0,-1.311),.132,steel)
            line((u,0,-1.311),(x+.265*j,0,-1.917),.138,brass)
        dial(s*1.487,-.283,-1.292,.423,[(1,navy),(.826,steel),(.618,gold),(.37,bark)])
        line((s*1.487,-.123,-1.331),(x,-.136,-1.897),.205,brass,7)
        box((x,-.103,-1.931),(1.082,1.192,.431),navy,.094)
        box((x,-.075,-1.734),(.911,.974,.246),steel,.064)
        for j in [-1,0,1]:
            box((x+.337*j,-.65,-1.944),(.312,.297,.366),brass,.046)
        leg.build()


def dreadnought():
    hull=Part('Boss1')
    # Tide cutter. A narwhal ram and ironclad lower deck below double lateen sails.
    shape=[(-2.607,-.194),(-2.367,-1.097),(-1.638,-1.784),(1.991,-1.772),
           (2.49,-1.198),(2.666,-.011),(1.119,-.274),(-1.753,-.324)]
    plaque((0,0,0),shape,navy,1.283)
    plaque((0,-.649,0),[(-2.35,-1.029),(-1.699,-1.654),(1.984,-1.654),(2.457,-1.089)],'0E797B',.045)
    for z,width,c in [(-1.532,3.931,brass),(-1.27,4.404,teal),(-1.078,4.794,gold),(-.292,5.145,brass)]:
        box((.093,0,z),(width,1.473,.098),c,.032)
    for i in range(7):
        dial((i-3)*.589,-.667,-.752,.228,[(1,steel),(.816,brass),(.625,dark)],9)
    for s in [-1,1]:
        x=s*1.675
        lathe((x,0,-.246),[(0,.587),(.355,.509),(.579,.588),(.672,.59)],
              steel,9,bands=[steel,teal,gold])
        for a in [-1,0,1]:
            dial(x+a*.255,-.444,.084,.108,[(1,navy),(.762,aqua)],7)
        for j in range(3):
            box((x+(j-1)*.371,-.035,.467),(.204,.711,.196),navy,.032)
    for a in [-1,0,1]:
        line((1.876+.183*a,.29,-.061),(2.23+.228*a,.267,.799-.145*a),.106,navy,7)
        cyl((2.23+.228*a,.267,.799-.145*a),.127,.109,brass,8,ry(.337))
    for x,h in [(.342,2.127),(-1.196,1.419)]:
        cyl((x,.02,h*.5-.142),.066,h+.562,bark)
        orb((x,.02,h+.167),(.097,.091,.106),gold,8,4)
    line((.342,.033,2.17),(-2.286,.183,.249),.026,shade)
    line((.342,.033,2.17),(2.135,.18,.162),.026,shade)
    plaque((.342,-.06,2.161),[(.062,.01),(.871,.157),(.652,-.061),(.973,-.193),(.075,-.315)],scarlet,.059)
    for x,y,k in [(-1.204,-.034,.63),(.342,-.183,.953)]:
        # Repeated curved profiles model the belly of the canvas.
        for j in range(4):
            span=2.17*k/4
            u=x+(j-1.5)*span
            top=1.881*k
            lower=.176*k
            lathe((u,y,0),[(lower,span*.495,.049),((top+lower)/2,span*.486,.282),(top,span*.467,.052)],
                  teal,8,bands=['2AC3BC','27BCB4'] if j in [1,2] else [teal,'159C9E'])
        for z in [.167*k,1.88*k]:
            cyl((x,y,z),.061,2.473*k,brass,7,right)
        crest((x,y-.302,1.038*k),.58*k)
    line((-2.3,-.093,-.517),(-3.079,-.094,.64),.272,glint,7,.025)
    dial(-2.281,-.625,-.203,.381,[(1,brass),(.833,gold),(.709,aqua),(.41,navy)])
    gear(1.786,-.792,-.999,.687,brass,navy,glint)
    hull.build()
    guns=Part('Broadside',hull,(0,-.714,-.718))
    for j in [-1,0,1]:
        lathe((j*.678,-.676,-.71),[(0,.192),(.14,.21),(.363,.17),(.392,.229),(.491,.228)],
              dark,10,front@ry(-.7),[gold,steel,brass,gold])
    guns.build()


def icegiant():
    sky_steel = "7296D1"
    torso=Part('Boss2')
    # Cold-forged glacier giant, with two huge gauntlets joined at the shoulders.
    lathe((0,.035,0),[(-1.436,.47),(-1.133,.713),(-.909,.828),(-.707,.914),(-.163,1.216),
                        (.418,1.392),(.647,1.157),(.791,.91)],azure,10,
          bands=[navy,steel,azure,navy,'2D64BB',sky_steel,navy])
    for s in [-1,1]:
        x=s*.699
        box((x,.059,-1.436),(.682,.71,.837),steel,.111,ry(-.182*s))
        box((x,-.11,-1.878),(1.129,1.139,.53),navy,.143)
        for j in [-1,0,1]:
            box((x+.334*j,-.621,-1.871),(.289,.326,.456),frost[1],.059)
        for j in range(3):
            shard(s*(.911+.318*j),.153,.39,.304,1.439-j*.19,s*(.279+.241*j))
        plaque((0,-.963,-.131),[(.042*s,-.118),(.358*s,-.723),(.959*s,-.303),
                                   (1.216*s,.261),(1.352*s,.711),(.368*s,.387)],'449EEB',.099)
        plaque((0,-1.035,-.131),[(.055*s,.063),(.338*s,-.272),(.915*s,.099),
                                   (1.342*s,.685),(.397*s,.367)],ice,.057)
    dial(0,-1.122,-.373,.521,[(1,navy),(.9,steel),(.78,indigo)])
    gem((0,-1.243,-.373),.309,.407,cyan,ice,.175)
    box((0,0,1.079),(1.522,1.228,1.191),sky_steel,.222)
    box((0,-.472,1.049),(1.483,.471,.756),navy,.176)
    for s in [-1,1]:
        box((s*.335,-.731,1.122),(.406,.143,.221),aqua,.058,ry(-.395*s))
        box((s*.407,-.774,1.316),(.807,.181,.221),ice,.046,ry(-.286*s))
        shard(s*.591,-.064,1.526,.226,.726,s*.447)
        shard(s*.659,-.328,.917,.209,.636,pi-s*.241)
    for i in range(-2,3):
        lathe((i*.202,-.751,.896),[(-.61+abs(i)*.105,.012),(-.166,.113),(0,.093)],steel,6,bands=['B7EEFF',sky_steel])
    shard(0,-.089,1.473,.356,.896)
    gem((0,-.663,1.584),.159,.26,violet,iris,.079)
    torso.build()
    for s in [-1,1]:
        x=s*1.522
        arm=Part('FistL' if s<0 else 'FistR',torso,(x,0,.214))
        line((s*.948,0,.336),(s*2.231,0,-.312),.334,navy,8)
        orb((x,0,.296),(.644,.723,.64),sky_steel,8,5)
        dial(x,-.527,.261,.411,[(1,navy),(.783,silver),(.528,azure),(.312,cyan)])
        for k in [-1,0,1]:
            shard(x+s*(.312*k+.087),.014,.701,.206,.667+k*.192,s*(.401+.242*k))
        x=s*2.176
        box((x,0,-.704),(1.319,1.381,1.181),azure,.176,ry(-s*.235))
        for j in range(3):
            u=x+s*(j-1)*.367
            box((u,-.546,-.736+(j-1)*.112),(.389,.666,.812),ice,.089,ry(-s*.235))
            shard(u,-.545,-1.022+(j-1)*.112,.192,.521,pi-s*.135)
        box((x-.427*s,-.762,-.479),(.51,.526,.552),frost[0],.112,ry(.326*s))
        arm.build()


def wyrm():
    frame=Part('Boss3')
    # A furnace on articulated scales. Teeth stay attached to their moving jaw.
    segments=[(-1.344,.897,.449),(-1.057,.536,.482),(-.93,.112,.511),
              (-.682,-.338,.658),(-.19,-.633,.769),(.496,-.7,.678),
              (1.038,-.849,.52),(1.582,-1.135,.37),(2.15,-1.153,.281),
              (2.546,-.768,.232),(2.64,-.308,.156),(2.392,.065,.075)]
    for i,(x,z,r) in enumerate(segments):
        orb((x,0,z),(r*1.152,r*.903,r*1.054),red if i%2 else volcanic[0],9,5)
        if i>0:
            prev_x,prev_z,prev_r = segments[i-1]
            line((prev_x,0,prev_z),(x,0,z),prev_r*.862,scarlet,9,r*.821)
        ang=min(i*.35-pi*.5,pi*.5)
        u,v = sin(ang),cos(ang)
        if i<10:
            line((x+.671*r*u,0,z+.671*r*v),(x+1.681*r*u+.224,0,z+1.61*r*v),.362*r,brass,6,.012)
        gem((x,-r*.875,z),.741*r,.608*r,brass,gold,.132,front@rz(ang))
    for u,s in [(-.488,-1),(.823,1)]:
        a=(u,.081,-.807)
        b=(u+.216*s,.04,-1.33)
        c=(u+.077*s,0,-1.796)
        line(a,b,.277,red,6,.209)
        line(b,c,.189,steel,7,.156)
        dial(b[0],-.133,b[2],.239,[(1,coal),(.77,brass),(.43,scarlet)])
        for j in range(3):
            x=c[0]-.038*j
            y=.252-.226*j
            line((x,y,-1.724),(x-.392,y,-2.041),.159,glint,6,.025)
    # Cast-metal skull with horn, nostril vents and illuminated eye.
    plaque((0,0,0),[(-2.904,.624),(-2.943,1.074),(-2.526,1.168),(-2.104,1.563),
                      (-1.502,1.513),(-1.222,1.162),(-1.412,.625)],scarlet,.823)
    plaque((0,-.416,0),[(-2.437,.863),(-2.329,1.21),(-1.822,1.448),(-1.309,1.155),
                          (-1.877,.871)],coal,.081)
    plaque((0,-.482,0),[(-2.373,1.096),(-1.872,1.308),(-1.961,1.057),(-2.184,.981)],glint,.066)
    box((-2.102,-.521,1.13),(.071,.047,.259),coal,.014,ry(.211))
    box((-2.671,-.416,.936),(.213,.089,.076),bark,.019,ry(.185))
    dial(-1.581,-.455,.831,.309,[(1,dark),(.72,brass),(.451,coal),(.275,scarlet)])
    for y in [-.144,.237]:
        line((-1.931,y,1.316),(-1.297,y,1.636),.223,brass,7,.159)
        line((-1.297,y,1.636),(-1.011,y,2.069),.159,glint,7,.029)
    for j in range(4):
        u=-2.795+j*.315
        line((u,-.268,.673),(u+.055,-.272,.254+(j%2)*.133),.12,white,6,.011)
    gear(.052,-.622,-.629,.548,brass,coal,gold)
    dial(.052,-.791,-.629,.392,[(1,red),(.827,scarlet),(.612,'FF9621'),(.421,glint)])
    frame.build()
    jaw=Part('DragonJaw',frame,(-1.581,0,.831))
    plaque((0,0,0),[(-1.607,.788),(-1.386,.592),(-1.908,.017),(-2.91,-.123),
                       (-2.929,.114),(-2.091,.311)],red,.688)
    line((-2.874,-.293,.108),(-1.924,-.271,.294),.091,gold)
    for j in range(3):
        u=-2.68+j*.331
        line((u,-.287,.128+.058*j),(u+.106,-.278,.362+.05*j),.097,cream,6,.012)
    jaw.build()
    wing=Part('DragonWing',frame,(.23,.207,-.529))
    waypoints=[(.03,.483),(.764,2.197),(1.887,2.056),(3.021,1.133),(2.421,1.077),
               (2.114,.381),(1.488,.54),(1.196,-.199),(.742,-.123),(.418,-.548)]
    plaque((0,.14,0),waypoints,red,.206)
    line((.23,.099,-.529),(.03,.035,.483),.176,brass,8,.112)
    dial(.254,.007,-.218,.234,[(1,coal),(.77,brass),(.441,scarlet)])
    for i,j in [(0,1),(1,2),(2,3),(1,5),(1,7),(1,9)]:
        u,v=waypoints[i]
        x,z=waypoints[j]
        line((u,.021,v),(x,.021,z),.096,coal,7,.059)
        line((u,-.054,v),(x,-.054,z),.038,'FF7E18',6,.022)
    for i in [1,2]:
        u,v=waypoints[i]
        dial(u,-.04,v,.132,[(1,brass),(.781,gold),(.399,coal)],8)
    wing.build()


def orrery():
    altar=Part('Boss4')
    # A moving astronomical clock surrounded by spears of ivory stone.
    for s in [-1,1]:
        for j in range(3):
            u=1.678+.496*j
            h=1.664-j*.337
            lathe((s*u,.184,0),[(-h*.748,.012),(-h*.55,.314),(-h*.458,.292),
                        (h*.259,.23),(h*.308,.302),(h*.366,.273),(h*.93,.111),(h,.018)],gold,8,
                  bands=[purple,gold,white,brass,gold,indigo,violet])
            gem((s*u,-.083,-.088),.094,.253,teal,cyan,.103)
            for k in [-1,1]:
                plaque((0,.196,-.176),[(s*(u-.071),.146*k),(s*(u+.363),.426*k),
                                         (s*(u+.531),.093*k),(s*(u+.166),-.136*k)],gold,.167)
        plaque((0,.037,0),[(s*.662,-1.027),(s*1.973,-.449),(s*2.911,-.361),
                             (s*2.194,-.967),(s*1.392,-1.081)],indigo,.448)
        line((s*1.345,-.17,-1.04),(s*2.919,-.203,-.363),.084,glint,7,.023)
    orb((0,0,0),(1.314,.779,1.307),indigo,16,7)
    ring((0,-.603,0),1.288,1.233,.251,[brass,gold,glint,brass],36)
    ring((0,-.821,0),.677,.544,.181,[glint,gold,brass,gold],16)
    for s in [-1,1]:
        plaque((0,-.724,0),[(.021*s,.202),(.233*s,.443),(.832*s,.533),(.634*s,.208),
                              (.418*s,.127),(.694*s,-.306),(.406*s,-.991),(.092*s,-.427)],cream,.074)
    gem((0,-.877,0),.383,.557,cyan,ice,.221)
    gem((0,-1.097,0),.129,.301,indigo,purple,.088)
    altar.build()
    rim=Part('SunWheel',altar)
    ring((0,0,0),1.927,1.821,.208,[brass,gold,white,gold],48)
    for i in range(12):
        a=tau*i/12
        x,z=1.892*sin(a),1.892*cos(a)
        k=.348 if i%3 else .642
        gem((x,-.112,z),.233,k,brass,glint,.187,front@rz(-a))
        gem((x,-.293,z),.123,k*.526,purple,violet,.089,front@rz(-a))
    rim.build()
    moon=Part('MoonWheel',altar)
    ring((0,-.226,0),1.638,1.437,.256,[indigo,violet,gold,purple],32)
    for i in range(16):
        a=tau*i/16
        gem((1.541*sin(a),-.362,1.541*cos(a)),.103,.177,ice,iris,.083,front@rz(-a))
        star((.934*sin(a),-.838,.934*cos(a)),.11,glint)
    moon.build()


def build():
    beacon()
    guide()
    drone()
    rootland(0)
    windmill()
    for f in [ammo,glacier,generator,hoist,skiff,sentry]:
        f()
    for i in range(1,5):
        rootland(i)
    for f in [haven,icecourt,caldera,sanctuary,walker,dreadnought,icegiant,wyrm,orrery]:
        f()


rotations = {'Windmill':(1,-tau,True),'DroneRotor':(2,tau*2,True),'FriendHand':(1,-.44,False)}
rotations.update({'ShipSail':(1,.13,False),'Aegis':(1,tau,True),'Saplings':(1,.04,False)})
rotations.update({'LightBeacon':(2,tau,True),'PearlCrown':(2,tau,True),
                  'LavaPlume':(1,.09,False),'Eclipse':(1,-tau,True),'Gunner':(1,.33,False)})


rotations.update({'StrideL':(1,.26,False),'StrideR':(1,-.26,False),
                  'Broadside':(1,.18,False),'FistL':(1,.32,False),'FistR':(1,-.32,False),
                  'DragonJaw':(1,.17,False),'DragonWing':(1,.19,False),
                  'SunWheel':(1,tau,True),'MoonWheel':(1,-tau,True)})


def pose():
    scene.frame_end = 72
    for name,(axis,amount,turn) in rotations.items():
        ob = bpy.data.objects[name]
        for frame,factor in [(1,0),(19,.25),(37,.5),(55,.75),(73,1)]:
            ob.rotation_euler[axis] = amount*(factor if turn else math.sin(tau*factor))
            ob.keyframe_insert(data_path='rotation_euler',index=axis,frame=frame)
        if turn:
            for fc in ob.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
                for key in fc.keyframe_points:
                    key.interpolation='LINEAR'
    scene.frame_set(1)


def studio():
    scene.world = bpy.data.worlds.new('Morning')
    if not scene.world.node_tree:
        scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.444,.614,.91,1.)
    bpy.ops.object.light_add(type='SUN',location=(-4,-3,6))
    sun = bpy.context.object
    sun.data.energy=2.74
    sun.data.angle=.14
    sun.data.color=(1,.851,.711)
    sun.rotation_euler=Vector((.6,.64,-1)).to_track_quat('-Z','Y').to_euler()
    focus = Vector((0,0,2.96))
    bpy.ops.object.camera_add(location=focus+Vector((.068,-1,.093))*48)
    cam = scene.camera = bpy.context.object
    cam.data.type='ORTHO'
    cam.data.ortho_scale=37.16
    cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.engine='CYCLES'
    scene.cycles.samples=5
    scene.cycles.use_denoising=True
    scene.render.resolution_x,scene.render.resolution_y=2250,1030
    scene.render.resolution_percentage=100
    scene.render.filepath='//voyage-proof.png'
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.shading.color_type='VERTEX'
            area.spaces.active.overlay.show_overlays=False


def icons():
    out = ROOT/'public/voyage'
    out.mkdir(exist_ok=True)
    scene.render.film_transparent=True
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.image_settings.compression=100
    scene.cycles.samples=12
    camera=scene.camera
    for name,root in assets.items():
        if name.startswith('Vista'):
            size,scale,h,x,z = 512,5.49,1.37,.223,.254
        elif name.startswith('Boss'):
            size,scale,h,x,z = 320,6.83,.065,-.19,.177
        elif name in ('Storm','Frost','Flare'):
            size,scale,h,x,z = 192,.721,0,.12,.216
            root.rotation_euler.y = -.56
        elif name in ('Mark','Friend','Drone','Ice','Shield','Ship','Rope','Sentry'):
            size,scale,h,x,z = 128,1.31,0,-.16,.141
            if name=='Drone':
                scale=1.57
        else:
            continue
        for key,obj in assets.items():
            obj.hide_render=key!=name
            for child in obj.children_recursive:
                child.hide_render=key!=name
        scene.render.resolution_x=scene.render.resolution_y=size
        camera.data.ortho_scale=scale
        focus=root.location+Vector((0,0,h))
        camera.location=focus+Vector((x,-1,z))*14
        camera.rotation_euler=(focus-camera.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath=str(out/(name+'.png'))
        bpy.ops.render.render(write_still=True)


def publish():
    dest = ROOT/'public/voyage.glb'
    bpy.ops.export_scene.gltf(filepath=str(dest),export_vertex_color='ACTIVE',export_texcoords=False,
                              export_animations=False,export_skins=False,export_yup=True,
                              export_copyright='Skybreach • Original campaign kit')
    pack_gltf(dest)
    actors = ['Frost','Flare','Storm','Ice','Mark','Friend','Drone','Shield','Ship','Rope','Sentry']
    for name,obj in assets.items():
        if name in actors:
            obj.location=((actors.index(name)-5)*2,0,10.188)
        else:
            obj.location=((int(name[-1])-2)*7,0,{'Land':-1.664,'Vista':0,'Boss':6.741}[name[:-1]])
        print(name,sum(len(o.data.loop_triangles) for o in [obj,*obj.children_recursive]),'triangles')
    pose()
    studio()
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/voyage.blend'),compress=True)
    if '--proof' in sys.argv:
        scene.render.filepath = os.environ.get('TMPDIR','/tmp')+'/skybreach-voyage.png'
        bpy.ops.render.render(write_still=True)
    if '--icons' in sys.argv:
        icons()


build()
publish()
