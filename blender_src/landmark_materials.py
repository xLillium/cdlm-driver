"""Bake original, seamless metric PBR textures for the Langeais landmarks.

Run with the system Python (NumPy, Pillow and SciPy), before Blender.
All faces, aggregate, lichen, slate, grain, joints and wear are generated.
There is no photograph, scan, downloaded material or asset input.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

OUT = Path(__file__).resolve().parents[1] / 'blender_out' / 'landmark_textures'
OUT.mkdir(exist_ok=True, parents=True)
SEED = 37130


def begin(px, off):
    global n, rng, x, y
    n = px
    rng = np.random.default_rng(SEED + off)
    y, x = np.indices((n, n), dtype=np.float32) / n
    # Author in lower-left UV convention.
    y = 1 - y - 1/n


def noise(w, h=None):
    h = h or w
    src = rng.standard_normal((h, w), dtype=np.float32)
    if w == h == n:
        return src
    return ndi.map_coordinates(src, (y*h, x*w), mode='grid-wrap', order=3)


def field(freq, weights):
    return sum(a*noise(f) for f, a in zip(freq, weights))


def clamp(a):
    return np.clip(a, 0, 1)


def tint(rgb, light):
    return light[..., None] * np.array(rgb, dtype=np.float32)


def export(name, albedo, bump_mm, rough, pitch_m, normal=True):
    def save(kind, data, quality):
        image = Image.fromarray(np.uint8(np.clip(data + .5, 0, 255)))
        image.save(OUT / (name+'-'+kind+'.jpg'), quality=quality, optimize=True, subsampling=0)
    if albedo.shape[-1]==4:
        Image.fromarray(np.uint8(np.clip(albedo+.5,0,255))).save(OUT/(name+'-color.png'),optimize=True)
    else:
        save('color', albedo, 91)
    # Positive U is east on a planar wall, positive V is up, and pixels run downward.
    # The green channel of each tangent normal points toward +V in glTF.
    dd = (n / pitch_m) * .0005
    nx = (np.roll(bump_mm, 1, 1)-np.roll(bump_mm, -1, 1))*dd
    ny = (np.roll(bump_mm, -1, 0)-np.roll(bump_mm, 1, 0))*dd
    il = 127.5 / np.sqrt(1 + nx*nx + ny*ny)
    if normal:
        save('normal', np.stack((127.5+nx*il, 127.5+ny*il, 127.5+il), 2), 90)
    # Pack glTF roughness (G) and zero metallic (B). Red is neutral occlusion.
    save('orm', np.stack((np.full_like(rough, 255), clamp(rough)*255, np.zeros_like(rough)), 2), 82)


def ashlar(damp=False):
    begin(1536, 1)
    # 8 m tile. The limestone courses range between 0.29 and 0.45 m.
    # Each course has independent cut lengths. Sample the joints in physical units.
    warp = field([4, 33, 146, 440], [.005, .0028, .0014, .0008])
    xx = (x*8 + warp + .0013*noise(783)) % 8
    yy = (y*8 + .5*warp + .0014*noise(560)) % 8
    rows = 21
    cut = rng.uniform(.86, 1.15, rows)
    cuts = np.r_[0, np.cumsum(cut)] * (8 / cut.sum())
    cuts[-1] = 8.001
    row = np.digitize(yy, cuts)-1
    dv = np.minimum(yy-cuts[row], cuts[row+1]-yy)
    du, tone, warmth = np.zeros_like(xx), np.zeros_like(xx), np.zeros_like(xx)
    for r in range(rows):
        nc = rng.integers(10, 15)
        lens = rng.uniform(.66, 1.45, nc)
        edges = np.r_[0, np.cumsum(lens)] * (8/lens.sum())
        edges[-1] = 8.001
        mask = row == r
        u = (xx[mask] + r*.291 + rng.random()*.2) % 8
        col = np.digitize(u, edges)-1
        du[mask] = np.minimum(u-edges[col], edges[col+1]-u)
        tone[mask] = rng.normal(0, .028, nc)[col]
        warmth[mask] = rng.normal(0, .55, nc)[col]
    dust = noise(n)
    grains = field([17, 61, 190, 620], [.37, .33, .28, .17])
    stain = clamp(-.18 + .27*noise(14, 4)+.21*noise(37, 5)+.1*noise(95, 10)+.1*grains)
    age = clamp(.4*noise(5)+.23*grains+.1*dust-.27)
    fossils = clamp(grains+.33*dust-.96)
    d = np.minimum(du, dv)
    chips = clamp(noise(311)+.4*grains-1.13)
    joint = clamp(.9-(d-.0013-.003*chips)*134)
    bevel = clamp((d-.0003-.004*chips)/.014)
    sand = field([4, 17, 79, 337], [.024, .015, .015, .013])
    brightness = 1 + tone + sand + .022*dust - .24*joint - .065*(1-bevel) - .18*age - .22*stain - .13*fossils
    rgb = tint((215, 205, 182), brightness) + tint((3, 0, -6), warmth+age)
    rgb += tint((-5, -2, 4), stain)
    # Relieve the shallow lime joints without turning them into a deep brick bond.
    bump = (6.2*bevel - 1.45*joint + tone*14 + .41*dust + grains*.95 - 1.3*fossils + 2.5*sand)
    rough = .79 + .067*grains + .028*dust + .09*joint - .052*stain + .08*age
    if not damp:
        export('tuffeau', rgb, bump, rough, 8)
        return
    # Older courses at the foot of the château are dark between broad,
    # irregularly repointed lime beds. Their drainage follows the joints.
    # Use the same cutting pattern as the dry wall at its upper boundary.
    z=np.where(y>.812,y-1,y)*5.83
    lichen=field([4,13,39,106,210],[.39,.33,.23,.17,.13])
    footprint=noise(9,3)*.33+noise(37,4)*.13+noise(129,9)*.079
    tide=clamp((3.47+.21*noise(4,2)+.18*lichen-z)*1.48)
    tide*=clamp((4.04-z)*2.7)*clamp((z+1.031)*2.8)
    seep=clamp(.42+footprint-.62*lichen-.084*grains+.101*noise(7,25))
    moisture=clamp(.615+.55*seep-.11*lichen-.11*grains+.062*dust)
    flake=clamp(.71*noise(30,48)+.36*noise(135)+.35*grains-.32)
    repoint=clamp(1.43-(d-.017*flake-.006*chips)*77)
    white=clamp(repoint+.237*flake+.154*age)
    stain=tide*clamp(.19+.806*seep+.231*moisture+.184*flake)
    rgb+=tint((-101,-94,-81),stain*(1-white*.717))
    rgb+=tint((22,20,20),white*tide)+tint((-6,3,-8),tide*lichen)
    bump+=tide*(repoint*2.9-2.6*flake+1.14*grains-.55*dust)
    rough+=tide*(.074*repoint-.161*stain)
    export('soubassement',rgb,bump,rough,5.83)


def weathered_ashlar():
    ashlar(damp=True)


def slate():
    begin(1024, 2)
    # Small overlapping blue-grey roof slates. Courses face broad edge downward.
    course = 31
    cell = 23
    yy = y*course + .008*noise(82) + .008*noise(346)
    row, v = np.floor(yy).astype('int32') % course, yy % 1
    xx = x*cell + (row % 2)*.5 + .01*noise(201) + rng.uniform(-.13, .13, course)[row]
    col, u = np.floor(xx).astype('int32') % cell, xx % 1
    tone = rng.normal(0, .092, (course, cell))[row, col]
    edge = np.minimum(u, 1-u)
    lap = clamp((v-.78)*5.5) + .38*clamp(1-v*21)
    slit = clamp((.036-edge)*24)
    patina = clamp(.68*noise(8)+.35*noise(48)-.5)
    tooth = field([12, 72, 199, 570, n], [.042,.035,.038,.03,.046])
    bright = 1 + tone + tooth - lap*.52 - slit*.48 + .21*clamp(1-v*12) - patina*.18
    colors = tint((66, 76, 91), bright) + tint((9, 6, 0), patina)
    bump = (1-v)*4.9 - 3.1*slit - 2*clamp(1-v*21) + tone*3.1 + tooth*3
    rough = .53 + tone*.5 + tooth*.55 + slit*.18 + .1*patina
    export('ardoise', colors, bump, rough, 4)


def aggregate():
    begin(1024, 3)
    grit = field([11, 42, 190, 560, n], [.036, .038, .034, .051, .059])
    flecks = clamp((noise(747)-.87)*.7)
    moss = clamp(.42*noise(8)+.29*noise(48)+.2*noise(213)-.7)
    diff = 1 + grit - .19*flecks - .18*moss
    rgb = tint((200, 190, 175), diff) + tint((16, 11, -19), moss)
    bump = 3.9*grit - .8*flecks + .08*noise(n)
    rough = .77 + .53*grit + .04*moss
    export('mineral', rgb, bump, rough, 3)


def oak():
    begin(1024, 4)
    belt = noise(27, 4)
    u = x*88 + .53*belt + .3*noise(9, 2) + .068*noise(119, 8)
    grain = np.sin(u*np.pi*2)*.041 + .054*noise(236, 13) + .047*noise(394, 45)
    wear = clamp(noise(59, 5)*.8 + .44*grain-.98)
    light = 1 + grain + .083*belt + .038*noise(644) - .32*wear + .107*noise(6)
    colors = tint((143,111,77),light)
    export('chene', colors, grain*3.7 - wear*.32, .695 + .35*grain, 2)


def coursed_roof():
    begin(1024, 5)
    yy = y*18 + .006*noise(227)
    row, v = np.floor(yy).astype('int32') % 18, yy%1
    xx = x*22 + .008*noise(270) + rng.uniform(-.035,.035,18)[row]
    col, u = np.floor(xx).astype('int32')%22, xx%1
    tone = rng.normal(0, .09, (18, 22))[row,col]
    ridge = np.exp(-((u-.27)/.17)**2)
    edge = clamp((v-.88)*9.8)
    grain = field([18, 57, 283, n], [.032,.052,.054,.041])
    light = 1 + tone + grain + .12*ridge - .28*edge - .15*clamp(1-u*10)
    export('tuile', tint((145, 92, 63), light), 11*ridge + (1-v)*5 - edge*4 + grain*3, .7+grain*.42, 4)


def diamond_lead():
    begin(512, 6)
    # Diamond lead cames and subtly misaligned handmade panes.
    u=(x*6+y*4+.006*noise(17))%1
    v=(x*6-y*4+.006*noise(17))%1
    edge=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v))
    came=clamp((.032-edge)*48)
    du=np.floor(x*6+y*4)
    dv=np.floor(x*6-y*4)
    tone=.12*np.sin(78*du+32*dv) + .21*np.sin(22*du+51*dv)
    fleck=field([9,14,55,258],[.084,.078,.04,.035])
    rgb=tint((65,77,91),1+tone+fleck)*(1-came[...,None])+tint((38,39,41),came)
    export('plomb',rgb,1.3*came+.55*fleck+.34*tone,.24+.34*came+.16*fleck,1.25)


def chimney():
    begin(512, 7)
    yy=y*38+.029*noise(69)
    row,v=np.floor(yy).astype(int)%38,yy%1
    xx=x*14+(row%2)*.5
    col,u=np.floor(xx).astype(int)%14,xx%1
    tone=rng.normal(0,.086,(38,14))[row,col]
    mortar=clamp(np.maximum((.055-np.minimum(v,1-v))*14,(.021-np.minimum(u,1-u))*37))
    grit=field([8,95,n],[.049,.057,.063])
    rgb=tint((168,104,75),1+tone+grit)*(1-mortar[...,None])+tint((192,178,151),mortar)
    export('brique',rgb,3.8*tone+3.1*grit-2.4*mortar,.76+grit*.52,3.5)


def rubble():
    """Split local limestone and broad lime joints of the early keep."""
    begin(1024, 8)
    yy=y*5.44+.019*noise(36)+.012*noise(81)+.004*noise(176)
    row=np.floor(yy/.17).astype(int)%32
    dy=(yy/.17)%1
    xx=x+.0047*noise(33)+.0017*noise(116)
    nstone=rng.integers(16,25,32)
    uu=nstone[row]*xx+rng.random(32)[row]+.081*noise(23,9)
    col=np.floor(uu).astype(int)%nstone[row]
    light=rng.normal(.997,.079,(32,25))[row,col]
    rust=rng.normal(.04,.77,(32,25))[row,col]
    dx=uu%1
    dist=np.minimum(np.minimum(dx,1-dx)*.255,np.minimum(dy,1-dy)*.17)
    grit=field([28,70,202,496,n],[.049,.078,.073,.067,.041])
    age=clamp(.65*noise(8)+.22*noise(52)+.156*noise(163)-.28)
    joint=clamp((.015-dist+grit*.011)*128)
    edge=clamp((dist-.009+grit*.009)*42)
    bright=light+.817*grit-.148*joint-.088*(1-edge)-.201*age+.041*noise(8)
    rgb=tint((200,189,164),bright)+tint((7,3,-8),rust)
    bump=edge*11+grit*7.7-1.6*joint+light*10
    export('moellon',rgb,bump,.81+grit*.304+.064*age,5.44)


def limewash():
    """Lime-and-sand render with small rubble patches, soft joints, damp and grit."""
    begin(1024,16)
    yy=(y+.0028*noise(63)+.0012*noise(157)+.0078*noise(12))*37
    row=np.floor(yy).astype(int)%37
    width=rng.integers(16,30,37)
    xx=(x+.0031*noise(53)+.0014*noise(106))*width[row]+rng.random(37)[row]
    col=np.floor(xx).astype(int)%width[row]
    frac=lambda a:np.minimum(a%1,1-a%1)
    joint=np.minimum(frac(yy)*.146,frac(xx)*.236)
    grit=field([32,94,384,n],[.033,.046,.054,.072])
    age=clamp(.374*noise(7)+.243*noise(19)+.194*noise(60)+.119*noise(177)+.357)
    stain=clamp(.217*noise(8)+.164*noise(38)+.126*noise(93)+.112)
    loss=clamp((joint+grit*.036-.016)*65)
    wear=clamp(age+grit*.63)*loss
    pits=clamp(noise(231)-1.351)
    block=rng.normal(.93,.103,(37,30))[row,col]
    warm=rng.normal(0.,1.,(37,30))[row,col]
    wash=1.+grit-.142*stain-.163*pits+.017*noise(21)
    value=wash*(1.-wear)+(block+grit-.073*stain)*wear
    rgb=tint((198,187,172),value)+tint((8,1,-9),warm*wear)
    relief=3.62*wear+2.291*loss*age+grit*6.87-1.6*pits-.535*age
    export('enduit',rgb,relief,.823+grit*.403+wear*.052,5.17)


def meadow():
    """A clipped meadow with fine grasses, clover and dry straw."""
    begin(1024,9)
    blades=.397*noise(560,320)+.385*noise(313,573)+.296*noise(n)
    patches=field([4,13,48,143,362],[.046,.043,.059,.063,.078])
    blade=clamp(blades-.61)
    dry=clamp(.18+.183*noise(6)+.174*noise(34)+.18*noise(128))
    shadow=clamp(-.69-blades)
    value=1+patches+.181*blades+.047*noise(107,33)-.134*shadow+.18*blade
    rgb=tint((98,118,55),value)+tint((42,24,16),dry)
    export('prairie',rgb,3.35*blades+4.3*patches,.868+.081*blades,5.5)


def foliage():
    """Overlapping individual box leaves, rasterised periodically."""
    begin(768,10)
    shade=np.zeros_like(x)+.45
    depth=np.zeros_like(x)
    yy,xx=np.mgrid[-13:14,-13:14]
    for light,nleaves in ((.755,15713),(.98,8411),(1.045,7103)):
        for i in range(nleaves):
            alpha=rng.random()*np.pi
            a,b=np.cos(alpha),np.sin(alpha)
            xi,yi=rng.integers(0,n,2)
            dx=(xx*a+yy*b)/rng.uniform(6.,12.5)
            dy=(-xx*b+yy*a)/rng.uniform(3.1,5.2)
            r=dx*dx+dy*dy
            idx=np.where(r<1.)
            dst=((yy[idx]+yi)%n,(xx[idx]+xi)%n)
            vein=clamp(1-abs(dy[idx])*.86)
            shade[dst]=light*(.733+.378*vein+.068*dx[idx]+rng.normal(0,.15))
            depth[dst]=light*4.178+1.86*vein
    light=shade+.025*noise(5)+.046*noise(33)+.063*noise(277)
    export('buis',tint((73,101,44),light)+tint((5,3,1),noise(13)),depth,.812+.089*noise(73),1.81)


def gravel():
    begin(1024,11)
    sand=field([8,19,44,138,420,n],[.023,.018,.024,.025,.047,.093])
    grains=clamp((noise(303)-.706)*.82)
    salt=clamp((noise(415)-1.01)*.78)
    worn=clamp(.471*noise(12)+.173*noise(45)+.171*noise(228)-.592)
    light=1+sand-.16*grains+.144*salt-.157*worn
    export('falun',tint((205,185,148),light),sand*4.13+1.34*grains+1.13*salt,.861+.147*sand,3.9)


def school_cladding():
    """Dry-jointed pale panels with subtle oxides and mineral inclusions."""
    begin(1024,12)
    u=(x*4)%1
    v=(y*5)%1
    d=np.minimum(np.minimum(u,1-u)*1.2,np.minimum(v,1-v)*.96)
    grit=field([9,27,73,137,311,n],[.013,.018,.019,.017,.024,.021])
    seam=clamp((.0085-d)*218.)
    fade=clamp((d-.0014)*88.)
    pours=clamp(-.63+.52*noise(17,5)+.22*noise(260,42))*(.47+.47*(1-v))
    pores=clamp(.65*noise(385)+.34*noise(n)-1.17)
    j=np.floor(y*5).astype(int); i=np.floor(x*4).astype(int)
    variation=rng.normal(.998,.013,(5,4))[j,i]
    tone=variation+grit-.104*pours-.242*pores-.387*seam-.071*(1-fade)
    rgb=tint((223,219,210),tone)+tint((3,1,-2),noise(26))
    export('parement',rgb,grit*3.1+fade*1.35-2.37*seam-.42*pores,.753+grit*.43+pores*.13,4.8)


def folded_steel():
    """Folded sheet with secondary ribs, folded returns and washer heads."""
    begin(768,13)
    u=(x*12)%1; v=(y*3)%1
    d=np.minimum(u,1-u)
    rib=clamp((.126-d)*15.9)
    fold=clamp((.053-np.abs(d-.279))*24.4)
    flash=clamp((.006-np.minimum(v,1-v))*150.)
    age=field([6,19,126,470,n],[.017,.009,.009,.015,.013])
    screw=clamp((.009-np.hypot((u-.17)*.31,(v-.056)*1.24))*392)
    rain=clamp(noise(48,6)*.3-.25)+.27*clamp(noise(170,9)-.73)
    value=1+age-.082*rain-.16*screw+.014*rib-.13*flash
    export('bacacier',tint((172,183,195),value),rib*16+fold*2.7+3.1*screw+1.94*flash+age*7,
           .508+rain*.094+age,3.72)


def sports_surface():
    """Aged courts and yard asphalt, with aggregate and fine checking."""
    begin(1024,14)
    grit=field([14,94,283,535,n],[.016,.016,.028,.044,.08])
    pocks=clamp(noise(365)-1.026)
    grain=clamp(noise(448)-1.19)
    pools=clamp(.3*noise(5)+.21*noise(16)+.14*noise(52)-.14)
    offset=noise(5)*.11+.029*noise(33)+.008*noise(263)
    crack=clamp((.0031-np.abs(np.sin((x+y+offset)*np.pi)))*346)*clamp(.46+noise(4))
    fade=field([3,5,21,46],[.021,.021,.027,.014])
    value=1+grit+.18*grain-.15*pocks+fade-.13*pools-.42*crack
    export('enrobe',tint((121,120,117),value)+tint((1,2,-2),noise(8)),
           3.28*grit+.57*grain-.45*pocks-.88*crack,.851+grit*.417+fade,6.)


def woven_wire():
    """Interlaced, thin diamond wire. Rotated UVs turn the weave into square netting."""
    begin(512,21)
    u=(x+y)*12
    v=(x-y)*12
    a,b=np.abs((u+.5)%1-.5),np.abs((v+.5)%1-.5)
    r=np.minimum(a,b)
    ridge=clamp(1.-(r/.067)**2)**.5
    # Alternate which strand crosses in front of the other at a knot.
    crossing=clamp((.12-np.maximum(a,b))*10)
    over=np.sign(np.cos(np.pi*u)*np.cos(np.pi*v))
    knot=crossing*over*np.sign(a-b)
    alpha=clamp((.061-r)*32.)
    light=.918+.076*ridge+.06*knot+.027*np.cos(np.pi*2*u)+.018*np.cos(np.pi*2*v)
    rgb=tint((231,232,229),light)
    export('mailles',np.dstack((rgb,alpha*255)),2.3*ridge+knot*.64,.65-.087*ridge,.96)


def photovoltaic():
    begin(768,15)
    u=(x*20)%1;v=(y*20)%1
    edge=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v))
    cut=clamp((.043-np.minimum(u,1-u)-np.minimum(v,1-v))*43)
    traces=clamp((.017-np.abs((u*4)%1-.5))*61)
    border=clamp((.019-edge)*54)
    alu=clamp((.006-np.minimum((x*4)%1,(y*2)%1))*158)
    tone=rng.normal(.98,.061,(20,20))[(y*20).astype(int),(x*20).astype(int)]
    varnish=field([3,17,142,n],[.07,.028,.04,.021])
    rgb=tint((34,43,60),tone+varnish)+tint((52,51,46),border+traces*.39+cut*.4)+tint((91,94,99),alu)
    export('cellules',rgb,1.66*alu,.283+.071*varnish+.167*alu,3.36)


def bake_all():
    from landmarks_plantings import bake as plantings
    for bake in (ashlar, slate, aggregate, oak, coursed_roof, diamond_lead, chimney,
                 rubble, meadow, foliage, gravel, school_cladding, folded_steel,
                 sports_surface, photovoltaic, limewash, weathered_ashlar, plantings, woven_wire):
        print('Baking', bake.__name__, flush=True)
        bake()


if __name__ == '__main__':
    bake_all()
