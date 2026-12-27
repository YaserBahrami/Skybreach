"""Bake Skybreach scenery with Blender. See islands.md for units and controls."""

from math import sin, cos, pi, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT / 'art'))
from pack_gltf import pack_gltf

rng = Random(73164)
rand = rng.uniform
pick = rng.choice
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.view_settings.view_transform = 'Standard'
bpy.context.preferences.filepaths.save_version = 0

# Colors are authored in sRGB. Vertex colors become linear normalized COLOR_0
# during glTF export, no texture download or UV atlas required.
def linear(value):
    x = value / 255.0
    return x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4


def rgb(value):
    if isinstance(value, str):
        return tuple(linear(int(value[i:i+2], 16)) for i in (0, 2, 4))
    return value


def shade(color, factor):
    return tuple(min(1., x * factor) for x in rgb(color))


def mix(a, b, f):
    return tuple(i * (1 - f) + j * f for i, j in zip(rgb(a), rgb(b)))


def material(name, tint='FFFFFF', roughness=.87):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = name != 'Cascade'
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = roughness
    node = mat.node_tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Paint'
    node.location = (-450, 350)
    if tint == 'FFFFFF':
        mat.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*rgb(tint), 1)
    mat.diffuse_color = (*rgb(tint), 1)
    return mat


STONE = material('Skyrock')
WATER = material('Cascade', roughness=.43)
LIVERY = material('TeamCanvas', '387BFA')
parts = {}


def group(name, offset):
    global collection, origin
    collection = bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    origin = offset
    parts[name] = []


class Section:
    """Keep the editable diorama in themed sections, then batch for GLB."""
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.colors = []

    def face(self, points, color):
        first = len(self.vertices)
        self.vertices.extend(points)
        self.faces.append(tuple(range(first, len(self.vertices))))
        if isinstance(color, list):
            assert len(points) == len(color)
            self.colors.extend(map(rgb, color))
        else:
            self.colors.extend([rgb(color)] * len(points))

    def flush(self, name, mat=STONE):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.materials.append(mat)
        layer = mesh.color_attributes.new(name='Paint', type='BYTE_COLOR', domain='CORNER')
        layer.data.foreach_set('color', [c for value in self.colors for c in (*value, 1)])
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        collection.objects.link(ob)
        ob.location = origin
        parts[collection.name].append(ob)
        self.__init__()


shape = Section()
face = shape.face


def ring(x, y, z, rx, ry, n, phase=0):
    return [(x+rx*cos(phase+tau*i/n), y+ry*sin(phase+tau*i/n), z) for i in range(n)]


def join(a, b, low, high=None, variation=0, split=False):
    """Skin two counterclockwise rings from bottom to top."""
    for i in range(len(a)):
        v = rand(1-variation, 1+variation)
        c1 = shade(low, v)
        c2 = shade(high or low, v)
        if split:
            face([a[i-1], a[i], b[i]], [c1,c1,c2])
            face([a[i-1], b[i], b[i-1]], [c1,c2,c2])
        else:
            face([a[i-1], a[i], b[i], b[i-1]], [c1,c1,c2,c2])


def tip(loop, apex, a, b=None, variation=.12, reverse=False):
    for i in range(len(loop)):
        v = rand(1-variation, 1+variation)
        c = shade(a, v)
        j, k = (i, i-1) if reverse else (i-1, i)
        face([loop[j], loop[k], apex], [c, c, shade(b or a, v)])


def rod(a, b, r1, color, n=6, r2=None, caps=True):
    p = Vector(a)
    q = Vector(b)
    w = (q-p).normalized()
    u = w.orthogonal().normalized()
    v = w.cross(u)
    dirs = [u * cos(tau*i/n) + v * sin(tau*i/n) for i in range(n)]
    bottom = [tuple(p+r1*d) for d in dirs]
    top = [tuple(q+(r2 or r1)*d) for d in dirs]
    join(bottom, top, color)
    if caps:
        face(bottom[::-1], color)
        face(top, color)


def stone(x,y,z,r,w,h,color,n=5, taper=.76):
    # Soft wedge with chamfered crown and a shaded foot
    f = rand(0, tau)
    low = ring(x,y,z-h*.23,r*.8,w*.8,n,f)
    mid = ring(x,y,z+h*.40,r,w,n,f+.21)
    high = [(x+r*taper*cos(f+i*tau/n), y+w*taper*sin(f+i*tau/n), z+h*rand(.74,1.1)) for i in range(n)]
    join(low,mid,shade(color,.54),color,.17)
    join(mid,high,color,shade(color,1.11),.18)
    face(high,shade(color,1.22))
    face(low[::-1],shade(color,.6))


def bush(x,y,z,r):
    base = pick(['5EAE34','7FC926','62BC40','44A647'])
    stone(x,y,z,r,r*.87,r*1.16,base,6,.59)
    stone(x+r*.81,y-r*.35,z,r*.7,r*.59,r*.81,shade(base,1.18),5,.52)
    stone(x-r*.68,y-r*.42,z,r*.58,r*.55,r*.57,'94CA2F',5,.5)


def fir(x,y,z,h,shade_index=None):
    # Broad layered boughs with uneven flared hems.
    i = rng.randrange(3) if shade_index is None else shade_index
    dark = ['117B69','08715A','166366'][i]
    mid = ['44B552','63B72F','28A667'][i]
    light = ['B4DD46','CBDE47','83D852'][i]
    rod((x,y,z-.02),(x,y,z+h*.52),h*.049,'71362A',5,h*.027,False)
    radius = h*rand(.184,.235)
    for k,(height, width, length) in enumerate(((.17,1,.45),(.36,.86,.40),(.53,.67,.36),(.68,.45,.32))):
        f = rand(0,tau)
        r = width*radius
        p = z+h*height
        n = 8 if k < 2 else 6
        rim = [(x+r*cos(tau*j/n+f),y+r*sin(tau*j/n+f),p+h*(.044*(j%2)+rand(-.014,.014))) for j in range(n)]
        tip(rim,(x,y,p+h*length), mix(dark,mid,.18*k),mix(mid,light,.22*k),.24)
        tip(rim,(x,y,p+h*.079),shade(dark,.5),'155744',.1,True)


def crystal(x,y,z,w,h,lean,green=False):
    phase = rand(0,tau)
    color = '41F4CD' if green else '43DFFF'
    base = ring(x,y,z,w*.85,w*.85,5,phase)
    tipring = ring(x+lean*.72,y,z+.70*h,w,w,5,phase)
    apex = (x+lean,y,z+h)
    if h < 0:
        base.reverse()
        tipring.reverse()
    join(base,tipring,'2241BE',color,.33)
    tip(tipring,apex,color,'F2FEFF',.2)


def meadow(x,y,z,r,count=11):
    for _ in range(count):
        u = rand(-r,r)+x
        v = rand(-.49*r,.49*r)+y
        w = rand(.01,.038)
        h = rand(.055,.15)
        c = pick(['F4F67B','D5F44A','7DC933','B9EF2B'])
        face([(u-w,v,z),(u+w,v,z),(u+rand(-.06,.06),v,h+z)],['539B3B','539B3B',c])
    for _ in range(count//3):
        u = rand(-r,r)+x
        v = rand(-.48*r,.48*r)+y
        c = pick(['FFF3DF','FFE93A','FF8156','FFF9EC','FED226'])
        h = rand(.045,.092)
        loop = ring(u,v,z+h,.052,.049,5)
        tip(loop,(u,v,z+.016),c,'609F15',.11,True)
        tip(loop,(u,v,z+h+.037),c,'FFBE22')


def ridge(boundary,s,z,rough=0,shift=0):
    return [(x*s+shift,y*s,z+rand(-rough,rough)) for x,y,_ in boundary]


def cliffs(boundary,satellite=False):
    # Four major strata. The cap is almost flat to keep paths and flowers readable.
    k = .51 if satellite else 1
    top = ridge(boundary,.978,0)
    edge = ridge(boundary,1,-.07*k,.035*k)
    lip = ridge(boundary,1.002,-.20*k,.068*k)
    moss = ridge(boundary,.976,-.31*k,.075*k)
    dirt = ridge(boundary,.955,-.69*k,.13*k)
    basalt = ridge(boundary,.92,-1.06*k,.24*k)
    jaw = ridge(boundary,.845,-1.86*k,.31*k)
    deep = ridge(boundary,.58,-3.38*k,.40*k,.21*k)
    point = ridge(boundary,.215,-4.57*k,.24*k,.60*k)
    tip(top,(0,0,0),'B8DA3A','80BA34',.01)
    join(edge,top,'ABDB28','C4E83A',.082)
    join(lip,edge,'64A224','B1E627',.105)
    join(moss,lip,'47752D','6DA324',.165)
    join(dirt,moss,'BB5C38','96502B',.20)
    join(basalt,dirt,'834B44','CF7743',.21,True)
    join(jaw,basalt,'584453','94625E',.19,True)
    join(deep,jaw,'383957','70515D',.24,True)
    join(point,deep,'303064','484969',.23,True)
    tip(point,(.53*k,.06,-5.54*k),'464876','696BA6',.13,True)
    shape.flush('Cradle • terraces')
    # Interlocking pillars exposed through the lower crust.
    for i,(x,y,_) in enumerate(boundary):
        s = rand(.63,1.02)*k
        depth = rand(1.77,3.69)*k
        if i % 3 == 0:
            depth *= 1.25
        start = rand(.74,1.54)*k
        n = 5
        angle = rand(0,tau)
        r = s*rand(.68,.94)
        upper = ring(x*.84,y*.83,-start,r*.79,r*.8,n,angle)
        middle = ring(x*.84,y*.83,-start-.39*k,r,r,n,angle+.06)
        bottom = ring(x*.69,y*.69,-depth*.79,r*.64,r*.62,n,angle+.19)
        color = pick(['807475','67586A','765963','856D68','806675'])
        face(upper,shade(color,1.32))
        join(middle,upper,color,shade(color,1.25),.15)
        if depth*.79 > start+.39*k:
            join(bottom,middle,'475071',color,.2)
            tip(bottom,(x*.61,y*.61,-depth-.42*k),'464367','494D83',.2,True)
        else:
            tip(middle,(x*.76,y*.76,-depth-.58*k),color,'47486C',.15,True)
        if i % 3 == 1:
            stone(x*.927,y*.92,-start+.09*k,r*.57,r*.54,.3*k,'B77549',4)
    for i in range(9 if satellite else 15):
        x,y,_ = pick(boundary)
        d = rand(.42,.64)
        rx = x*d
        ry = y*d
        r = rand(.39,1.07)*k
        a = ring(rx,ry,-2.79*k,r,r,5,rand(0,tau))
        tip(a,(rx*.69+.14*k,ry*.69,-rand(3.83,5.2)*k),'3F3F60','5B649E',.27,True)
        face(a,'655469')
    shape.flush('Cradle • dolerite')
    for i,(x,y,_) in enumerate(boundary):
        if i%4 == 1 or -.54 < x/(4.8*k) < -.23 and y < 0:
            continue
        # Short moss scallops and trailing ivy break the skyline.
        r = k*rand(.17,.44)
        stone(.974*x,.976*y,-.32*k,r,.84*r,.21*k,'7EB42F',5)
        if i%3 == 2:
            drop = rng.randint(3,6)
            for j in range(drop):
                stone(.989*x+.047*k*cos(j*3),.987*y,(-.38-.12*j)*k,r*.45,r*.39,.14*k,
                      mix('57912C','83BD2F',j/drop),4)
    shape.flush('Clover • rim')


def cascade(x,y,w,k):
    """A stepped curtain with layered ribbons, a foam lip and droplets."""
    rows = [(.0,-.99,.029,.46),(-.19,-.63,.030,.71),(-.014,-.32,.034,1.02),
            (.0,-.15,.024,.92),(.0,.034,-.086,.96),(.018,.17,-.33,.91),
            (.057,.31,-.95,.88),(.142,.48,-2.44,.79),(.165,.54,-4.31,.72),
            (.23,.62,-5.34,.67)]
    hues = ['3CCBC7','32DEE0','43DBEF','A7FFFD','E2FFFF','53EEFF','26C5F1',
            '22A4FF','6CCBFF','BDE9FF']

    def ribbon(left,right,light,offset,early,late):
        def point(j,u):
            dx,dy,z,width = rows[j]
            # y is the front edge in Blender, toward the camera (-Y).
            return (x+(dx+u*width)*w,y-dy*k-offset,z*k+max(0,.16-j*.043)*offset)
        for j in range(early,late):
            a = mix(hues[j],'E4FFFF',light)
            b = mix(hues[j+1],'E4FFFF',light)
            l = point(j+1,left)
            r = point(j+1,right)
            if j == 8:
                f = rand(.06,.47)
                dx = f*(r[0]-l[0])
                l = (l[0]+dx,l[1],l[2]+rand(-.25,.48)*k)
                r = (r[0]-dx,r[1],r[2]+rand(-.25,.46)*k)
            face([l,r,point(j,right),point(j,left)], [b,b,a,a])

    for i in range(8):
        ribbon(-.5+i/8,-.5+(i+1)/8,rand(.01,.22),0,0,9)
    for i in range(11):
        d = -.51+i*.097+rand(-.024,.02)
        ribbon(d,d+rand(.018,.075),rand(.26,.88),rand(.013,.068)*k,rng.randrange(3,6),rng.randrange(6,10))
    # Ripples and broken foam flecks
    for _ in range(8):
        u = x+rand(-.39,.27)*w
        v = y+rand(.174,.67)*k
        face([(u-.074*k,v,.039*k),(u+.032*k,v-.018*k,.039*k),
              (u+.109*k,v,.039*k),(u-.034*k,v+.025*k,.039*k)],'DFFFFF')
    for i in range(13):
        r = rand(.027,.092)*k
        stone(x+w*rand(-.47,.47),y+rand(-.15,.06)*k,rand(-.06,.019)*k,r,r,r,'E1FFFF',5,.56)
    for i in range(17):
        z = rand(.46,4.9)
        u = x+w*(pick([-.45,.48])+rand(-.061,.095)+z*.038)
        v = y-k*(.39+.069*z+rand(-.09,.14))
        r = rand(.012,.048)*k
        tip(ring(u,v,-k*z,r,r,4),(u,v,-k*z-r*rand(1.74,5)),'F3FFFE','84E4FF',.07,True)
    shape.flush('Glasswater',WATER)


def island():
    group('Island',(0,0,0))
    boundary = [
        (-5.25,-1.16),(-4.87,-1.68),(-4.43,-2.38),(-3.49,-2.46),(-3.13,-2.89),
        (-2.85,-3.10),(-2.28,-3.11),(-1.69,-3.13),(-1.13,-3.26),(-.58,-3.27),
        (.21,-3.48),(1.13,-3.33),(1.92,-3.35),(2.41,-3.07),(3.36,-2.91),
        (3.91,-2.44),(4.69,-2.29),(5.08,-1.63),(5.03,-.97),(5.46,-.17),
        (5.25,.5),(5.28,1.29),(4.59,1.73),(4.21,2.49),(3.59,2.59),
        (2.92,3.03),(1.78,3.31),(.8,3.12),(-.06,3.4),(-1.14,3.36),
        (-1.93,3.10),(-2.83,3.03),(-3.64,2.66),(-4.29,2.03),(-4.61,1.55),
        (-5.25,1.28),(-5.41,.55),(-5.33,-.4)
    ]
    cliffs([(x,y,0) for x,y in boundary])
    cascade(-2.25,-3.13,1.12,1)
    # A small pool fed by the spring below the fortress.
    for x,y,r,h in [(-2.26,-1.91,.57,.42),(-2.83,-2.21,.33,.2),(-1.83,-2.03,.34,.27),
                    (-2.96,-2.59,.19,.19),(-1.61,-2.61,.16,.15)]:
        stone(x,y,0,r,r*.69,h,'788082')
    for x,y,r,h in [(-4.09,.14,.86,.92),(-4.59,-.15,.53,.45),(-3.41,-1.43,.43,.46),
                    (-.71,-2.61,.32,.23),(2.28,-1.71,.44,.35),(4.14,1.14,.69,.54),
                    (4.55,.61,.31,.29),(1.4,2.09,.54,.56),(-1.91,2.3,.69,.61)]:
        stone(x,y,0,r,r*.77,h,pick(['817573','9C8D77','858990']))
    shape.flush('Spring • boulders')
    for x,y,h,i in [(-4.06,.93,2.63,0),(-4.42,-.77,2.14,2),(-4.89,-.17,1.19,1),
                    (-3.88,-1.27,1.11,1),(-3.37,1.84,1.91,2),(-2.73,2.21,1.26,1),
                    (-1.47,2.38,1.37,0),(.84,2.01,1.22,1),(2.04,2.17,1.55,0),
                    (3.13,1.91,1.29,2),(3.81,1.17,1.86,0),(4.41,1.07,1.19,1),
                    (3.79,-1.41,.83,1),(4.17,-1.27,.56,2)]:
        fir(x,y,0,h,i)
    shape.flush('Windbreak • pines')
    for x,y,r in [(-4.6,-1.12,.28),(-3.78,-1.67,.31),(-2.82,-1.72,.37),(-3.31,-2.0,.24),
                  (-1.66,-1.69,.39),(-1.29,-2.28,.27),(-.5,-2.36,.28),(1.87,-1.81,.36),
                  (2.69,-1.67,.33),(3.36,-1.79,.27),(4.28,.12,.26),(3.41,1.61,.41),
                  (-3.14,1.51,.3),(.16,1.73,.41),(1.26,2.39,.46)]:
        bush(x,y,0,r)
    for x,y,r in [(-4.42,-1.47,.3),(-3.51,-2.22,.47),(-1.24,-2.99,.3),(-.39,-2.73,.61),
                  (.76,-2.96,.61),(1.64,-2.4,.45),(2.61,-2.13,.42),(3.62,-2.19,.36),
                  (4.21,-1.73,.38),(4.62,-.54,.38),(-4.84,.72,.3),(1.19,2.36,.49)]:
        meadow(x,y,.002,r)
    shape.flush('Windbreak • flower beds')
    for x,y,z,d in [(-3.39,-2.02,-1.61,-1),(.84,-2.86,-1.82,1),(4.57,-.47,-1.14,1),
                    (-4.59,.12,-1.25,-1),(2.7,1.35,-2.34,1)]:
        crystal(x,y,z,.22,-1.22,.31*d)
        crystal(x+d*.29,y,z,.143,-.89,.41*d,True)
        crystal(x-d*.19,y+.04,z,.138,-.76,.05*d)
    for x,y in [(-4.28,-1.62),(2.81,-1.96),(4.62,.41)]:
        crystal(x,y,-.03,.103,.39,.13)
        crystal(x-.14,y,-.04,.074,.32,-.041,True)
    shape.flush('Caverns • aether crystals')
    # A few limestone pavers curve toward the edge of the plateau.
    for x,y,r in [(0,-.83,.34),(.08,-1.21,.37),(.23,-1.58,.33),
                  (.47,-1.91,.39),(.78,-2.23,.31),(1.17,-2.52,.29),
                  (1.34,-2.84,.22),(1.29,-3.12,.2)]:
        stone(x,y,.008,r,.177,.043,pick(['CFBC8D','E2CD97','D7C895']),6,.83)
    shape.flush('Aerial causeway')


def islet():
    group('Islet',(9,0,0))
    angles = [tau*i/19 for i in range(19)]
    boundary = [(2.44*cos(t)*rand(.93,1.06),1.72*sin(t)*rand(.9,1.07),0) for t in angles]
    cliffs(boundary,True)
    cascade(-.48,-1.71,.65,.59)
    stone(-.43,-.89,0,.55,.42,.47,'78837A')
    stone(.66,.1,0,1.17,1.16,.84,'99978E')
    fir(.57,.37,.53,2.18,2)
    fir(1.4,.33,.14,1.75,1)
    fir(1.26,-.34,.24,1.39,0)
    fir(-1.3,-.13,0,1.15,1)
    fir(-.85,.36,0,1.67,0)
    fir(-1.77,.37,0,.79,2)
    bush(-1.35,-.78,0,.26)
    bush(.49,-.91,0,.39)
    bush(1.42,-.65,0,.27)
    crystal(.61,-.94,-.87,.16,-1.03,.27)
    crystal(.89,-.91,-.67,.14,-.91,.36,True)
    shape.flush('Eyrie • grove')


def peak():
    group('Peak',(-13,0,0))
    # A pointed snow ridge with asymmetrical buttresses.
    for x,y,z,w,s in [(0,0,7.51,4.41,.61),(-3.1,.16,4.85,3.03,.43),(3.28,-.7,4.99,2.86,-.12),
                      (1.02,-2.2,3.4,2.37,.41),(-1.95,-1.61,4.3,2.66,.37)]:
        phase = rand(0,tau)
        vectors = [(rand(.81,1.1)*cos(phase+tau*i/11),rand(.81,1.1)*sin(phase+tau*i/11)) for i in range(11)]
        def course(h,m):
            return [(x+s*h+w*dx*m,y+dy*w*m,z*rand(h-.08,h+.06)) for dx,dy in vectors]
        base = course(0,1)
        earth = course(.34,.7)
        roof = course(.69,.34)
        edge = [(u,v,h+z*rand(-.12,.01)) for u,v,h in roof]
        crown = course(.85,.16)
        join(base,earth,'78BDD9','4881B9',.21,True)
        join(earth,edge,'4881B9','426FAD',.22,True)
        join(edge,crown,'BDDDFB','F1F7FF',.1,True)
        tip(crown,(x+s,y-.1,z),'F1F7FF','FFFFFF')
        face(base[::-1],'78BDD9')
    shape.flush('The Blue Horns')


def airship():
    """The Halcyon, a packet ship carried by a laced, twelve-gore balloon."""
    group('Airship',(6,0,4.7))
    gold, honey, oak, ink, wine, canvas = 'FFBA3D','FFDF6E','AD572B','263364','5B2A23','FFF2CB'
    balloon = [(-1.39,.13),(-1.29,.29),(-1.12,.47),(-.88,.601),(-.56,.713),
               (-.19,.758),(.2,.767),(.54,.707),(.87,.607),(1.10,.47),
               (1.26,.295),(1.34,.126)]
    def gore(x,r):
        result = []
        for i in range(12):
            a = tau*i/12 + pi/12
            for delta,k in [(0,.944),(.5,1.012)]:
                t = a+delta*tau/12
                result.append((x,cos(t)*r*k,.32+sin(t)*r*k*1.034))
        return result
    rings = [gore(x,r) for x,r in balloon]
    # The envelope uses a heavier royal blue band around the middle.
    for team in (False,True):
        for j,(a,b) in enumerate(zip(rings,rings[1:])):
            for i in range(24):
                if (i//2 % 2 == 0 or j in (4,5,6)) != team:
                    continue
                col = 'FFFFFF' if team else canvas
                face([a[i],a[(i+1)%24],b[(i+1)%24],b[i]],col)
        shape.flush('Envelope • azure' if team else 'Envelope • cream',LIVERY if team else STONE)
    for j in [2,4,7,9]:
        x,r = balloon[j]
        for dx,s,c in [(-.053,.030,oak),(-.029,.039,gold),(.028,.031,oak)]:
            join(gore(x+dx,r+s),gore(x+dx+.057,r+s),c)
    # Rolled brass end caps and pointed masthead
    for d,x in [(-1,-1.372),(1,1.32)]:
        rod((x-d*.038,0,.32),(x+d*.051,0,.32),.201,oak,12,.14)
        rod((x-d*.01,0,.32),(x+d*.04,0,.32),.184,gold,12,.168)
        rod((x+d*.04,0,.32),(x+d*.13,0,.32),.155,honey,12,.055)
        rod((x+d*.11,0,.32),(x+d*.23,0,.32),.081,gold,10,.006)
    shape.flush('Envelope • harness')
    # Royal seal on both flanks. The fluted four-point star matches the fort flags.
    for d in (-1,1):
        for y,r,c in [(.749,.362,oak),(.777,.345,gold),(.798,.304,ink)]:
            rod((0,d*(y-.048),.32),(0,d*y,.32),r,c,16)
        star=[]
        for i in range(8):
            a=tau*i/8
            r=.274 if i%2==0 else .088
            star.append((cos(a)*r,d*.806,.32+sin(a)*r))
        tip(star,(0,d*.889,.32),gold,honey,.13,d==1)
        for a in [pi*.25,pi*.75,pi*1.25,pi*1.75]:
            x,z=cos(a)*.217,.32+sin(a)*.217
            rod((x,d*.799,z),(x,d*.815,z),.021,honey,6)
    # Hanging cables
    for d in (-1,1):
        for (x,r),end in [(balloon[2],-.697),(balloon[4],-.31),(balloon[7],.29),(balloon[9],.677)]:
            start=(x,d*(r+.015),.246)
            center=(x*.827,d*(r*.55+.09),-.381)
            stop=(end,d*.171,-.781)
            rod(start,center,.017,wine,5,caps=False)
            rod(center,stop,.017,wine,5,caps=False)
            rod((x,start[1]-.031,.246),(x,start[1]+.031,.246),.059,honey,8)
            rod((center[0],center[1],center[2]-.04),(center[0],center[1],center[2]+.04),.04,gold,6)
        rod((-.914,.108*d,-.025),(-.631,d*.112,-.78),.023,wine,5)
        rod((.914,.108*d,-.025),(.631,d*.112,-.78),.023,wine,5)
    # Swept wooden hull with a raised quarterdeck and golden prow
    decks=[(-.986,.141,.19),(-.77,.225,.125),(-.53,.253,.047),(-.21,.276,0),
           (.32,.242,.01),(.628,.204,.042),(.852,.121,.135),(1.067,.022,.24)]
    def hull_ring(z,dx,dy):
        def side(d):
            return [(x*dx,d*y*dy,z+lift) for x,y,lift in decks]
        return side(-1) + side(1)[::-1]
    courses=[(-1.20,.748,.45,wine),(-1.13,.85,.77,oak),(-1.056,.937,.91,'703E24'),
             (-1.032,.942,.93,gold),(-.90,.984,.983,oak),(-.843,.994,1,wine),
             (-.792,1,1.08,gold)]
    bottom=hull_ring(*courses[0][:3])
    face(bottom[::-1],wine)
    for z,x,y,c in courses[1:]:
        top=hull_ring(z,x,y)
        join(bottom,top,c,variation=.11)
        bottom=top
    face(top,'D28F42')
    for d in (-1,1):
        for x in [-.47,-.21,.05,.31,.57]:
            h = abs(x)*.113-.977
            y = (.244-abs(x)*.1)*d
            rod((x,y,h),(x,y+d*.083,h),.062,gold,8)
            rod((x,y+d*.083,h),(x,y+d*.091,h),.044,ink,8)
        rod((-.85,.19*d,-.684),(-.85,.19*d,-.457),.026,wine,5)
        rod((-.52,.19*d,-.737),(-.52,.19*d,-.479),.026,wine,5)
        rod((-.896,.19*d,-.463),(-.49,.19*d,-.493),.03,gold,6)
    rod((.857,0,-.709),(1.282,0,-.293),.063,oak,6,.036)
    rod((1.246,0,-.33),(1.33,0,-.248),.071,gold,6,.01)
    rod((-.99,0,-.77),(-1.21,0,-.77),.083,gold,8,.049)
    # Pinwheel
    for i in range(4):
        a=tau*i/4+.38
        rod((-1.139,0,-.77),(-1.139,.30*cos(a),-.77+.30*sin(a)),.037,oak,5,.077)
        rod((-1.139,.271*cos(a),-.77+.271*sin(a)),(-1.139,.323*cos(a),-.77+.323*sin(a)),.081,gold,5,.053)
    shape.flush('Barque • cabin and rigging')
    # Folded tail fins, stitched hems and trailing pennant
    for d in (-1,1):
        a,b,c,e = [(-1.17,0,.32+.278*d),(-.86,0,.32+.534*d),
                   (-1.33,0,.32+.698*d),(-1.61,0,.32+.67*d)]
        for side in (-1,1):
            tip([a,b,c,e],(-1.32,.059*side,.32+.511*d),'FFFFFF',reverse=side*d==1)
    shape.flush('Tail • sails',LIVERY)
    for d in (-1,1):
        rod((-.875,0,.32+.554*d),(-1.604,0,.32+.692*d),.039,gold,6,.032)
        rod((-1.596,0,.32+.68*d),(-1.212,0,.32+.27*d),.031,oak,6)
    rod((-1.5,0,1.008),(-1.5,0,1.242),.019,oak,5)
    stone(-1.5,0,1.213,.042,.042,.064,gold)
    flag=[(-1.5,0,1.228),(-1.673,-.026,1.248),(-1.945,.018,1.182),
          (-1.793,-.01,1.151),(-1.915,.022,1.091),(-1.673,-.026,1.136),(-1.5,0,1.098)]
    for path in [flag,flag[::-1]]:
        face(path,'FF6038')
    shape.flush('Tail • streamer')


def studio():
    scene.render.engine='CYCLES'
    scene.cycles.samples=5
    scene.cycles.use_denoising=True
    scene.render.resolution_x=1680
    scene.render.resolution_y=840
    scene.render.resolution_percentage=100
    scene.world=bpy.data.worlds.new('Noon')
    scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.44,.65,.93,1)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=1.18
    bpy.ops.object.light_add(type='SUN', location=(-3,-5,8))
    sun = bpy.context.object
    sun.rotation_euler=Vector((4,3,-7)).to_track_quat('-Z','Y').to_euler()
    sun.data.energy=3.1
    sun.data.color=(1,.86,.68)
    sun.data.angle=.08
    target = Vector((-3,0,.85))
    bpy.ops.object.camera_add(location=target+Vector((.23,-1,.265))*55)
    scene.camera=bpy.context.object
    scene.camera.rotation_euler=(target-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=33
    scene.render.filepath='//islands-proof.png'


def render_preview(subject,path):
    scene.render.resolution_x=1180
    scene.render.resolution_y=864
    for ob in scene.objects:
        if ob.type == 'MESH':
            ob.hide_render=ob.name!=subject
    scale={'Island':13.6,'Islet':8.3,'Airship':4.01,'Peak':14}[subject]
    target=Vector((0,0,{'Island':-1,'Islet':-.08,'Airship':0,'Peak':3.57}[subject]))
    scene.camera.location=target + Vector((.27,-1,.29))*scale*1.53
    scene.camera.rotation_euler=(target-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.type='PERSP'
    scene.camera.data.lens=56
    scene.render.filepath=path
    bpy.ops.render.render(write_still=True)


def bake():
    studio()
    bpy.ops.object.select_all(action='DESELECT')
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.shading.color_type='VERTEX'
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.overlay.show_overlays=False
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'art/islands.blend'),compress=True)
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if args and args[0]=='Board':
        scene.render.filepath=args[1]
        bpy.ops.render.render(write_still=True)
    for name, objects in parts.items():
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objects:
            ob.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        if len(objects)>1:
            bpy.ops.object.join()
        ob=bpy.context.object
        ob.location=(0,0,0)
        ob.name=name
        ob.data.name=name
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=.000005)
        bpy.ops.object.mode_set(mode='OBJECT')
        ob.data.calc_loop_triangles()
        print(name,len(ob.data.loop_triangles),'triangles')
    output=ROOT / 'public/islands.glb'
    bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',
                              export_animations=False,export_yup=True,export_vertex_color='ACTIVE',
                              export_texcoords=False,export_copyright='Skybreach original artwork')
    pack_gltf(output)
    if args and args[0]!='Board':
        render_preview(*args)


island()
islet()
peak()
airship()
bake()
