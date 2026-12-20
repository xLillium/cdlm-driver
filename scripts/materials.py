"""Seeded, repeating Touraine surfaces. Run after botany, fluvial and enclosures
if those legacy generators have exported their own bark, falun or moellon.
All colour is sRGB. Normals and packed AO / roughness / height are linear.
"""
from io import BytesIO
from pathlib import Path
import math
import cv2
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
TEX = ROOT/'public/textures'
TEX.mkdir(exist_ok=True, parents=True)
rng = np.random.default_rng(37130)


def unit(v):
    return np.clip(v, 0, 1)


def field(n, sx, sy=None):
    if sy is None:
        sy = sx
    grid = rng.standard_normal((sy, sx), dtype='f4')
    y,x = np.mgrid[:n,:n].astype('f4')/n
    return cv2.remap(grid, x*sx, y*sy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)


def fractal(n, f0=3, oct=8, p=.63):
    return sum(field(n, f0*2**i)*p**i for i in range(oct))


def pixels(n):
    y,x = (np.mgrid[:n,:n].astype('f4')+.5)/n
    return x,y


def blur(src, sigma):
    # GaussianBlur itself does not support BORDER_WRAP.
    r = math.ceil(3*sigma)
    a = cv2.copyMakeBorder(src, r,r,r,r, cv2.BORDER_WRAP)
    return cv2.GaussianBlur(a, (2*r+1,)*2, sigma)[r:-r,r:-r]


def dye(color, pigment, coverage):
    return color + (np.float32(pigment)-color)*coverage[...,None]


def tint(delta, weight):
    return weight[...,None]*np.float32(delta)


def sandwich(color, mask, grain, palette, strength=1):
    """Nested capillary fronts. Subtract the previous footprint so even
    sparse point deposits have an ochre edge and a cooler outer tide mark.
    Palette order is core, inner stain, outer stain.
    """
    core,inner,outer = palette
    near = np.maximum(mask, unit(blur(mask, 1.65)*(1.95+.27*grain)))
    far = np.maximum(near, unit(blur(near, 4.3)*(1.61-.23*grain)))
    return (color + tint(core, mask*strength) + tint(inner, (near-mask)*strength)
            + tint(outer, (far-near)*strength))


def runoff(color, source, meander, length, strength=1):
    """Integrate only upstream samples. Bitmap Y runs down on vertical walls.
    Follow the change in horizontal displacement along each flow line.
    """
    h,w = source.shape
    y,x = np.mgrid[:h,:w].astype('f4')
    stream = np.zeros_like(source)
    for i,delta in enumerate(((-36,-40,-45), (-9,-17,-25), (-2,-6,-12))):
        trail = np.zeros_like(source)
        for j in range(1,9):
            step = round(length*((8*i+j)/24)**1.55)
            dx = np.roll(meander, step, axis=0)-meander
            trail += cv2.remap(source, x+dx, y-step, cv2.INTER_LINEAR,
                               borderMode=cv2.BORDER_WRAP)
        density = unit(trail*.26)*(1-stream)
        color += tint(delta, density*strength)
        stream += density
    return color


def settle(color, height, weather, grain, depth, strength=1):
    """Compare local fill level with relief. Dry fines sit higher than
    humus, with small olive colonies only in damp, sheltered pockets.
    """
    fill = unit((blur(height, 7)-height)/depth-.16)
    dust = fill*unit(.46+.49*weather+.21*grain)
    humus = fill*unit(.27-.51*weather+.17*grain)
    moss = humus*unit(-weather+.26*grain-.89)
    color = dye(color, (207,188,153), dust*.49*strength)
    color = dye(color, (87,72,57), humus*.44*strength)
    return dye(color, (105,112,75), moss*.59*strength)


def normal(a, gain):
    dx = (np.roll(a,1,1)-np.roll(a,-1,1))*gain
    dy = (np.roll(a,-1,0)-np.roll(a,1,0))*gain
    v = np.stack([dx,dy,np.ones_like(dx)], axis=-1)
    return 127.5+127.5*v/np.linalg.norm(v, axis=-1, keepdims=True)


def cavity(height, gain):
    # Relief in units of texel pitch. Integrate the positive horizon slope
    # at three footprints. A planar slope or a convex crown stays exposed.
    occlusion = np.zeros_like(height)
    for radius,weight in ((1.3,.65), (4,.83), (11,.92)):
        rise = np.maximum(blur(height,radius)-height, 0)
        occlusion += weight*rise/radius
    return 252/(1+gain*occlusion)


def wrap_filter(data):
    # Lossy WebP clamps its deblocking and chroma interpolation at the
    # image edge. Filter across that missing block boundary at the two
    # native sampling pitches, preserving the mean on both sides.
    for rows in (data, data.swapaxes(0,1)):
        delta = (rows[-2:].mean(axis=0)-rows[:2].mean(axis=0))*.35
        delta -= (delta @ np.float32([.299,.587,.114]))[:,None]
        rows[:2] += delta
        rows[-2:] -= delta
        step = (rows[-1]-rows[0])*.13
        rows[0] += step
        rows[-1] -= step


def write_map(name, data, quality, lossless=False):
    if not np.isfinite(data).all():
        raise ValueError(f'Non-finite samples in {name}')
    if not lossless and not name.startswith('fonte') and name.endswith(('-n','-r')):
        wrap_filter(data)
    pixels = np.clip(np.rint(data),0,255).astype('u1')
    # Keep the previous tile readable while the encoder is running.
    encoded = BytesIO()
    Image.fromarray(pixels).save(encoded, 'WEBP', quality=quality,
                                 lossless=lossless, method=5)
    (TEX/(name+'.webp')).write_bytes(encoded.getvalue())


def save(name, color, height=None, strength=1, rough=None):
    if color is not None:
        write_map(name, color, 88, lossless=name=='loire')
    if height is not None:
        write_map(name+'-n', normal(height,strength), 84)
    if rough is not None:
        # Saturate isolated extrema so one broken grain cannot flatten
        # the useful parallax range. Use the same profile as the normals.
        low,high = np.percentile(height, [.05,99.95]).astype('f4')
        z = unit((height-low)/(high-low))
        arh = np.stack([cavity(height,strength), rough, 255*z], axis=-1)
        # Chroma subsampling smears individual beads and exposed chips
        # into the roughness channel. Retain independent samples there.
        if name in ('asphalt','marking','walkway','kerb','ruban','grit','bark','loire'):
            levels = np.float32([31,31,63])
            arh = np.rint(arh*(levels/255))*(255/levels)
            write_map(name+'-r', arh, 80, lossless=True)
        else:
            write_map(name+'-r', arh, 89)
    print(name, flush=True)


def fracture(n, across, up, warp=0):
    """Periodic angular cells in a possibly anisotropic metric. Return
    distance to the joint, cell id and local coordinates in cell units.
    """
    x,y = pixels(n)
    if warp:
        x += warp*(field(n,17)+.29*field(n,73)+.11*field(n,213))/across
        y += warp*(field(n,19)+.29*field(n,81)+.11*field(n,209))/up
    size = np.float32([across,up])
    sites = rng.random((across*up,2), dtype='f4')*size
    pos = np.stack((x,y),axis=2)*size
    dist,ids = cKDTree(sites, boxsize=size).query(pos, 2)
    cell = ids[:,:,0].astype('i4')
    local = (pos-sites[cell]+size*.5)%size-size*.5
    gap = (dist[:,:,1]-dist[:,:,0]).astype('f4')
    return gap,cell,local[:,:,0],local[:,:,1]


def fissures(shape, paths, generator):
    """Tapered, branching tar seals. Draw opposite-edge fragments too."""
    h,w = shape
    mask = np.zeros(shape,'u1')

    def copies(value, size):
        yield value
        if value<12:
            yield value+size
        if value>size-12:
            yield value-size

    def split(x, y, heading, steps, width):
        angle = heading
        for i in range(steps):
            angle += .24*(heading-angle)+generator.normal(0,.45)
            length = generator.uniform(2,10)
            dx,dy = math.cos(angle)*length, math.sin(angle)*length
            radius = width*min(1,(steps-i)/6)*generator.uniform(.67,1.14)
            value = int(generator.integers(155,256))
            for u in copies(x,w):
                for v in copies(y,h):
                    cv2.line(mask, (round(u),round(v)), (round(u+dx),round(v+dy)),
                             value, max(1,round(radius)), cv2.LINE_AA)
            if width>1 and generator.random()<.046:
                split(x,y,angle+generator.choice([-1,1])*.86,12,1)
            x,y = (x+dx)%w,(y+dy)%h
    for start in paths:
        split(*start)
    return mask.astype('f4')/255


def asphalt(n=1536):
    binder = fractal(n,4,7)
    grit = rng.standard_normal((n,n),dtype='f4')
    fines = field(n,579)
    gap,k,u,v = fracture(n,340,340,.068)
    chip = unit((gap-.03)*3.3)*unit(.73+fines*.23+grit*.12)
    stone = np.float32([[91,97,103],[118,108,96],[107,105,101],[80,82,85],
                        [112,112,109],[151,144,131],[71,70,69]])
    index = rng.choice(len(stone),340**2,p=[.19,.17,.22,.11,.14,.045,.125])[k]
    paths = [(*rng.uniform(0,n,2),rng.uniform(0,math.tau),int(rng.integers(10,48)),2)
             for _ in range(9)]
    seal = fissures(grit.shape, paths, rng)
    pits = unit((field(n,231)+.27*fines-1.29)*1.24)
    pore = unit((-fines+.24*grit-1.12)*1.23)
    face = chip*(1-pits)
    color = np.float32([76,74,73])+tint((5,4,3),binder)+tint((6,7,9),field(n,26))
    color = dye(color, stone[index], face)
    color += tint((1,.99,.96), 7*grit+5*fines+face*(u-v)*16-18*pits-9*pore)
    color += tint((33,33,30), unit(fines+grit*.58-1.54)*face)
    height = .28*face+.086*grit+.13*fines+.045*binder-.34*pits-.12*pore
    color = settle(color,height,field(n,29),grit,.42,.45)
    color = sandwich(color,seal,fines,((-34,-33,-32),(-12,-10,-8),(4,3,1)))
    height -= .44*seal
    rough = 207+3*grit+7*binder-26*face+14*pits-67*seal
    save('asphalt',color,height,.72,rough)


def beach(name, base, n=1024):
    # Soil has compacted clay clods, grit has broken flints and falun has
    # light shell fragments on rippled river sand.
    soil = name=='soil'
    shells = name=='falun'
    count = 106 if soil else 138 if shells else 171
    gap,k,_,_ = fracture(n,count,count,.093)
    grit = rng.standard_normal((n,n),dtype='f4')
    grain = field(n,452)
    patch = fractal(n,5,7,.69)
    flow = field(n,9,47)+.47*field(n,41,169) if shells else field(n,23)
    stone = unit((gap-.1)*2.8)*unit(.45+.38*field(n,78)+.13*grain)
    mineral = rng.choice(5,count**2,p=[.24,.19,.33,.15,.09])[k]
    palette = np.float32([[14,14,17],[-12,-5,2],[9,1,-11],[-42,-37,-30],[35,33,29]])
    grit_scale = .81 if soil else 1 if shells else 1.2
    height = grit_scale*(.1*grit+.128*grain+.091*flow+.05*patch+.56*stone)
    color = np.float32(base)+tint((6,5,3),patch)+tint((4,4,6),flow)
    color += tint((6,2,-5),field(n,17))+tint((1,.98,.93),grit*8+grain*8)
    color += palette[mineral]*stone[...,None]*(1 if soil else 1.7)
    if shells:
        ridges = unit(1-abs(gap-.39)*9)*stone*(mineral==4)
        height += .29*ridges
        color += tint((35,38,44),ridges)
    color = settle(color,height,flow,grain,.45,.28 if soil else .5)
    rough = (226 if soil else 214)+5*patch+6*grain-24*stone
    save(name,color,height,.84,rough)


def render(n=1024):
    # Short overlapping trowel sweeps with a fine raised outer edge.
    sweeps = np.zeros((n,n),'f4')
    for _ in range(132):
        cx,cy = rng.integers(n,size=2)
        size = int(rng.integers(57,182))
        angle = float(rng.normal(0,28))
        end = float(rng.uniform(257,334))
        power = float(rng.uniform(-.6,1))
        for x in (cx-n,cx,cx+n):
            for y in (cy-n,cy,cy+n):
                cv2.ellipse(sweeps,(int(x),int(y)),(size,size//2),angle,202,end,power,3)
    arcs = blur(sweeps,1.4)-blur(sweeps,6)
    patch = fractal(n,5,7)
    sand = field(n,444)
    grit = rng.standard_normal((n,n),dtype='f4')
    gap,_,_,_ = fracture(n,13,13,.13)
    craze = unit((.021-gap)*53)*unit((field(n,7)+.31*patch-.32)*1.64)
    pits = unit((sand+.5*grit-1.54)*1.3)
    stain = unit((.54*field(n,18)+.24*patch+.31*sand-.71)*1.3)
    stain *= unit(.58+.42*field(n,113,9))
    color = np.float32([236,231,218])+tint((3,4,6),patch)+tint((3,1,-4),field(n,13))
    color += tint((1,.97,.89), grit*4+sand*5+arcs*12-18*craze-15*pits)
    color = sandwich(color,stain,sand,((-9,-10,-8),(-4,-5,-6),(1,1,2)))
    color = runoff(color,stain,field(n,23,10)*1.8,94,.34)
    height = .045*grit+.06*sand+.066*patch+.114*arcs-.185*pits-.136*craze
    save('render',color,height,.93,219+5*sand+6*patch-13*arcs+14*pits)


def courses(n, across, up, irregularity, radius):
    """A running bond with shared, wandering saw cuts and eased corners.
    All distances are in texels. The displacement is shared across joints.
    """
    x,y = pixels(n)
    v = y*up+.37+irregularity*(.024*field(n,12)+.009*field(n,115))
    row = np.floor(v).astype('i4')%up
    phase = rng.uniform(-.16,.16,up).astype('f4')[row]
    u = x*across+row*.5+.21+irregularity*(phase+.021*field(n,21)+.009*field(n,125))
    col = np.floor(u).astype('i4')%across
    cuts = rng.uniform(-.088,.088,(up,across)).astype('f4')*irregularity
    col = (col-(u%1<cuts[row,col])+(u%1>1+cuts[row,(col+1)%across]))%across
    left = cuts[row,col]
    width = 1+cuts[row,(col+1)%across]-left
    local = (u-col+.5)%across-.5-left
    dx = np.minimum(local,width-local)*n/across
    dy = (.5-abs(v%1-.5))*n/up
    index = row*across+col
    r = radius*rng.uniform(.52,1.48,up*across).astype('f4')[index]
    dist = np.maximum(np.minimum(dx,dy),r)-np.hypot(np.maximum(r-dx,0),np.maximum(r-dy,0))
    return dist,index,v%1


def limestone(n, k, count, warm):
    """Bedding and occasional blue-grey replacement stone."""
    if warm:
        palette = [[213,183,146],[221,200,166],[200,166,135],[193,169,154],
                   [205,177,150],[161,156,151]]
    else:
        palette = [[228,216,195],[236,227,209],[227,208,176],[216,210,201],
                   [223,216,198],[205,197,182]]
    hue = rng.choice(6,count,p=[.24,.21,.17,.13,.19,.06])[k]
    tone = rng.standard_normal(count,dtype='f4')[k]
    vein = field(n,29,53)+.32*field(n,100)+.11*field(n,231)
    thread = unit(1-abs(vein)*6)*unit(.33+field(n,13)*.61)
    color = np.float32(palette)[hue]+tint((7,7,7),tone)
    return color+tint((3,2,-1),vein)+tint((13,14,16),thread)


def masonry(name, across, up, n=1024):
    paving = name=='pavers'
    d,k,_ = courses(n,across,up,.94 if paving else .58,7 if paving else 3)
    grit = rng.standard_normal((n,n),dtype='f4')
    grain = field(n,391)
    weather = fractal(n,5,7)
    pits = unit((grain+.47*field(n,206)+.23*grit-1.22)*1.6)
    chip = unit(field(n,119)+grain*.41-.89)
    d -= .42*grain+3.46*chip
    face = unit((d-1.1)/2.3)
    lip = unit((d-.96)/5.8)
    crown = lip*(2-lip)
    color = limestone(n,k,across*up,paving)
    if paving:
        color += np.float32([-9,-1,6])
        scoring = .56*field(n,150)
    else:
        x,y = pixels(n)
        rake = rng.choice([-1,1],across*up).astype('f4')[k]
        scoring = np.sin(math.tau*(x*149+rake*y*39+.19*field(n,29)))
        scoring *= unit(.46+.31*field(n,14))
    color += tint((1,.98,.92),6*weather+5*grain+4*scoring-19*pits+8*(1-lip))
    mortar = np.float32([133,115,93] if paving else [184,174,151])+tint((7,8,7),weather)
    color = dye(mortar,color,face)+tint((6,6,6),grit)
    height = crown*(1.15 if paving else .81)+.06*weather+.053*scoring*face
    height += .052*grit+.065*grain-.224*pits-.15*chip
    color = settle(color,height,weather,grit,.59,.79 if paving else .34)
    if not paving:
        bloom = unit((.5*weather+grain*.36+field(n,91)*.54-1.37)*1.5)
        color = sandwich(color,bloom,grain,((-49,-43,-34),(-15,-15,-9),(-4,-5,-6)))
        color = runoff(color,(1-face)*unit(-weather-.32),field(n,29,8)*1.54,67,.56)
    rough = 231-(42 if paving else 25)*crown+12*pits+6*weather+4*grain
    save(name,color,height,.94,rough)


def moellon(n=1024):
    # Narrow horizontal rubble, interlocked flints and weathered lime beds.
    gap,k,u,v = fracture(n,9,16,.077)
    grit = rng.standard_normal((n,n),dtype='f4')
    grain = field(n,316)
    weather = fractal(n,6,7)
    pocks = unit((field(n,143)+grain*.35-1.13)*1.44)
    d = gap*38-.53*grain-1.87*pocks
    face = unit((d-1.41)/2.7)
    crown = unit((d-.8)/7)
    palette = np.float32([[194,174,144],[213,200,175],[180,159,129],[164,157,150],
                          [128,123,118],[204,181,144],[183,174,156]])
    stone = palette[rng.choice(7,144,p=[.19,.2,.13,.13,.07,.11,.17])[k]]
    slope = (u*rng.normal(size=144).astype('f4')[k]+v*rng.normal(size=144).astype('f4')[k])
    stone += tint((9,8,7),slope)+tint((6,4,1),field(n,31))
    color = dye(np.float32([161,151,131]),stone,face)
    color += tint((1,.98,.92),weather*7+grain*8+grit*6-pocks*23+10*face*(1-crown))
    height = crown*(1.7-.58*crown)+.146*face*slope+.12*weather+.12*grain+.063*grit-.28*pocks
    color = settle(color,height,weather,grain,.53,.83)
    color = runoff(color,(1-face)*unit(.46*weather-.25),field(n,22,12)*1.7,79,.58)
    save('moellon',color,height,1.04,231-29*crown+grain*6+weather*5+11*pocks)


def slate(n=1024):
    d,k,v = courses(n,14,18,.46,2)
    grit = rng.standard_normal((n,n),dtype='f4')
    cleft = field(n,19,116)+.35*field(n,44,274)
    weather = fractal(n,5,7)
    lap = unit((d-.23-.41*cleft)/2.4)
    color = np.float32([[83,96,112],[102,103,119],[93,105,119],[85,94,105],[96,108,116]])[
        rng.integers(5,size=14*18)[k]]
    # The exposed lower edge stands proud of the course beneath it.
    color += tint((1,.99,.95), 5*weather+5*grit+cleft*5+13*(v-.5)-37*(1-lap))
    lichen = unit((field(n,54)+.63*weather+.41*grit-2.15)*1.74)
    color = sandwich(color,lichen,grit,((60,53,18),(14,16,2),(-5,-4,-4)))
    height = .62*v+.54*lap+.027*grit+.06*cleft+.086*lichen
    save('slate',color,height,1,199-19*lap+7*weather+7*cleft+42*lichen)


def bark(n=1024):
    x,y = pixels(n)
    warp = 14*field(n,9,4)+4*field(n,23,13)+1.4*field(n,97,38)
    def fibres(w,h):
        return cv2.remap(field(n,w,h), x*n+warp,y*n,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
    plate = fibres(38,9)
    fibre = fibres(133,24)+.62*fibres(292,67)
    grain = field(n,405)
    weather = fractal(n,6,7)
    split = 1/(1+32*(plate+.15*fibre+.04*grain-.23)**2)
    fissure = split*unit(.83+.22*field(n,26,12))
    color = np.float32([110,97,79])+tint((9,6,4),plate)+tint((9,10,10),fibre)
    color += tint((6,5,4),grain)+tint((5,7,10),weather)
    color = sandwich(color,fissure,fibre,((-42,-40,-34),(-6,-8,-10),(5,4,3)))
    lichen = unit((field(n,35)+.5*weather+.48*grain+.26*fibre-1.66)*1.57)*(1-fissure)
    color = sandwich(color,lichen,grain,((47,57,38),(11,18,6),(-6,-4,-6)))
    height = .15*plate+.097*fibre+.04*grain-.69*fissure+.096*lichen
    save('bark',color,height,1.55,209+26*fissure+6*fibre+5*weather+12*lichen)


def river(n=1024):
    # Keep the existing normal-only sampling path usable. Suspended silt
    # supplies a subtle water colour for consumers of the complete set.
    swell = field(n,16,43)*.74+field(n,28,110)*.56
    ripples = field(n,95,206)*.23+field(n,263,104)*.21+field(n,388,427)*.1
    silt = field(n,6,12)+.46*field(n,11,39)
    color = np.float32([67,86,80])+tint((5,3,-2),silt)+tint((2,2,2),swell)
    save('loire',color,swell+ripples,.64,28+14*abs(ripples)+2*silt)


def sky(w=4096,h=2048):
    global rng
    rng=np.random.default_rng(10977)
    # A two-layer sky. Projected cloud coordinates approach the horizon
    # continuously at the equirectangular seam. Ray direction follows Three.js.
    f=fractal(2048,5,9,.69)
    f2=fractal(2048,6,9,.67)
    img=np.zeros((h,w,3),'f4')
    def colour(rgb):return np.array(rgb,dtype='f4')[None,None,:]
    lon=(np.arange(w,dtype='f4')/w-.5)*math.tau
    for top in range(0,h,128):
        elev=(.5-np.arange(top,top+128,dtype='f4')[:,None]/h)*np.pi
        z=np.cos(elev)*np.sin(lon);x=np.cos(elev)*np.cos(lon);y=np.sin(elev)
        horizon=unit((y+.03)*1.32)**.48
        sun=unit((-.78*x+.50*y+.37*z)/math.sqrt(.78**2+.50**2+.37**2))
        rgb=colour([229,221,198])*(1-horizon[...,None])+colour([53,123,184])*horizon[...,None]
        rgb=rgb+sun[...,None]**6*colour([33,19,8])
        rgb+=sun[...,None]**74*colour([40,33,19])
        def sample(grid,X,Z):
            return cv2.remap(grid,(X+1.013)*714,(Z-.054)*714,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
        d=1/np.maximum(y+.052,.035)
        u=x*d*.29;v=z*d*.29
        a=sample(f,u,v)
        b=sample(f2,u*.73,v*.67)
        shape=a*.68+b*.5
        lit=unit(.53+(sample(f,u+.035,v-.019)-a)*.44+b*.09)
        cloud=unit((shape-.18)*.98)*unit((y-.01)*5)*.88
        wisps=unit((sample(f2,.33*u,.81*v)-.02)*.4)*unit(y*4)*.36
        rgb=rgb*(1-wisps[...,None])+colour([246,241,232])*wisps[...,None]
        air=colour([163,178,192])+lit[...,None]*colour([100,80,54])+sun[...,None]**7*colour([18,16,10])
        rgb=rgb*(1-cloud[...,None])+air*cloud[...,None]
        rgb+=sun[...,None]**590*colour([160,139,112])
        rgb=np.where((y<-.008)[...,None],colour([80,88,68])*np.maximum(.37,1+y*.86)[...,None],rgb)
        img[top:top+128]=rgb
    save('touraine',img)


def main():
    asphalt()
    beach('soil', [211,208,190])
    beach('grit', [161,153,133])
    beach('falun', [211,193,163])
    render()
    masonry('pavers',12,16)
    masonry('tuffeau',6,12)
    moellon()
    slate()
    bark()
    river()


if __name__=='__main__':
    main()
