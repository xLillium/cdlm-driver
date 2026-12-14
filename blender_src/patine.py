"""Age the *individual* street elevations of Rue Gambetta.

Run gambetta.py in Blender with -- --courses first. That writes plain
measurements, including the ground profile below each wall. This pass
needs NumPy, OpenCV and Pillow. No source pixels, photographs or templates.
The measurements are in metres, relief is in mm, pigments are sRGB.
"""
from hashlib import sha256
from pathlib import Path
import math
import json
import cv2
import numpy as np
from PIL import Image

SOURCE=Path(__file__).resolve().parent
BUILD=SOURCE.parent/'blender_out'
OUT=BUILD/'landmark_textures'
LAYOUT=SOURCE/'patine_layout.json'
W,H=4096,2048
GUARD=16
# Rooms have their own mapping. Here a whole frontage is one contiguous
# field, including narrow strokes which cross two or more cut wall panels.
SCALE={'cave':1.79,'porche':1.62,'banque':1.27,'galerie':1.17,
       'halles':1.08,'cafe':1.14,'pignon':1.15,'roumer':.84,
       'pavillon':.78,'concierge':.95,'pavillonrue':.94,'retour':.75,'passage':.81}

def pack(cuts,ppm):
    rects=[]
    for name,row in cuts.items():
        d=row['site']
        scale=round(ppm*SCALE.get(name,1))
        lim=max(max(o[2:]) for o in d['outline'])
        def cells(v): return math.ceil(v*scale/8.)*8+GUARD*2
        rects.append((cells(d['length']+.02),cells(lim+.82),name,scale))
    # Maximal empty rectangles. Do not rotate the grain, tangent normal
    # or drip directions. Eight-pixel alignment keeps JPEG blocks separate.
    free=[(0,0,W,H)]
    result={}
    for w,h,name,scale in sorted(rects,key=lambda t:-max(t[0],t[1])):
        fits=[(min(r-x-w,t-y-h),max(r-x-w,t-y-h),x,y)
              for x,y,r,t in free if x+w<=r and y+h<=t]
        if not fits:return None
        _,_,x,y=min(fits)
        empty=set()
        for a,b,c,d in free:
            if x+w<=a or x>=c or y+h<=b or y>=d:
                empty.add((a,b,c,d))
            else:
                if x>a:empty.add((a,b,x,d))
                if y>b:empty.add((a,b,c,y))
                if x+w<c:empty.add((x+w,b,c,d))
                if y+h<d:empty.add((a,y+h,c,d))
        free=[r for r in empty if not any(r!=s and s[0]<=r[0] and s[1]<=r[1]
              and s[2]>=r[2] and s[3]>=r[3] for s in empty)]
        result[name]=dict(box=[x,y,w,h],ppm=scale,
            source=sha256(json.dumps(cuts[name],sort_keys=True).encode()).hexdigest())
    return result

def layout(cuts):
    for density in range(57,43,-1):
        charts=pack(cuts,density)
        if charts:return dict(size=[W,H],guard=GUARD,datum=-.78,walls=charts)
    raise ValueError('Stone charts exceed the available space')

def sat(x):
    return np.clip(x,0.,1.)

def s(a,b,x):
    t=sat((x-a)/(b-a))
    return t*t*(3.-2.*t)

def paint(image,tint,mask):
    return image+(np.array(tint,dtype='f')-image)*mask[...,None]

def colour(rgb,level):
    return np.array(rgb,dtype='f')*level[...,None]

# Pigment, mean bed height, age factor, pale pointing (0 = recessed),
# and variation in cut stone. Measurements of marks are interpretations.
PALETTE={
    'cave':       ((213,199,176),.296,.71,.64,.91),
    'banque':     ((186,175,155),.318,.96,.96,.84),
    'balcon':     ((219,211,197),.313,.33,.06,.27),
    'galerie':    ((203,192,171),.329,.67,.95,.77),
    'robes':      ((211,193,161),.335,.86,.54,.79),
    'divine':     ((203,189,167),.322,.63,.66,.6),
    'boucher':    ((222,211,191),.35,.20,.46,.32),
    'porche':     ((221,212,201),0,.45,.50,.29),
    'cafe':       ((205,191,164),.336,.67,.97,.77),
    'pignon':     ((219,204,182),.300,.51,.49,.59),
    'vert':       ((207,193,167),.33,.59,.79,.69),
    'assurances': ((218,205,187),.33,.40,.74,.5),
    'halles':     ((221,213,198),.313,.26,.18,.21),
    'coiffure':   ((220,207,188),.33,.35,.29,.26),
    'fromagerie': ((209,192,166),.303,.74,.77,.73),
    'vins':       ((216,201,181),.312,.48,.43,.57),
    'tourelle':   ((198,184,158),.288,.88,.71,.94),
    'pavillonrue':((205,191,173),.321,.74,.73,.75),
    'patisserie': ((210,201,186),.332,.35,.44,.47),
    'rabelais':   ((212,200,182),.342,.49,.59,.55),
}
DEFAULT=((209,195,173),.323,.57,.53,.74)
RENDER=((212,201,185),0.,.49,.62,.44)


def courses(rng,x,z,bed,name,warp):
    """Unequal beds and bond. Each block keeps a single tone and cut history."""
    a=rng.uniform(.897,1.103,72).astype('f')*bed
    beds=np.cumsum(a)
    beds-=beds[6]
    if name=='cave':
        # The pale repair over the worn bottom courses is two blocks high.
        beds+=2.096-beds[13]
    else:
        beds+=rng.uniform(-bed*.5,bed*.5)
    X=x+warp
    Z=z+.49*warp
    dist=np.zeros_like(x);tone=dist.copy();warm=dist.copy();mend=dist.copy()
    # Row cuts, short header stones, tint changes and fresh white insertions.
    for j in range(len(beds)-1):
        left,right=beds[j:j+2]
        if right<Z[0,0]-.13:continue
        if left>Z[-1,-1]+.13:break
        lo=max(0,int((left-z[0,0]-.11)/(z[1,0]-z[0,0])))
        hi=min(len(z),math.ceil((right-z[0,0]+.11)/(z[1,0]-z[0,0]))+1)
        if hi<=lo:continue
        u=X[lo:hi];v=Z[lo:hi]
        r=(v>=left)&(v<right)
        edges=np.cumsum(rng.uniform(1.34,2.52,69).astype('f')*bed)
        edges-=edges[8]-rng.uniform(-.6,.6)
        k=np.searchsorted(edges,u[r])
        assert k.min(initial=2)>0 and k.max(initial=0)<len(edges)
        du=np.minimum(u[r]-edges[k-1],edges[k]-u[r])
        dv=np.minimum(v[r]-left,right-v[r])
        dist[lo:hi][r]=np.minimum(du,dv)
        tone[lo:hi][r]=rng.standard_normal(len(edges))[k]
        warm[lo:hi][r]=rng.standard_normal(len(edges))[k]
        mend[lo:hi][r]=rng.random(len(edges))[k]
    return dist,tone,warm,mend

def wall(name,measures,chart):
    site=measures['site']
    width=site['length']
    seed=int.from_bytes(sha256(('Langeais/'+name).encode()).digest()[:4],'little')
    rng=np.random.default_rng(seed)
    base,bed,age,white,var=PALETTE.get(name,RENDER if measures['finish']=='wash' else DEFAULT)
    _,_,w,h=chart['box']
    # Two samples per axis keep sub-texel mortar continuous on high gables.
    ppm=chart['ppm']
    rate=ppm*2
    shape=(2*h,2*w)
    z,x=np.indices(shape,dtype='f')
    z=(z+.5-2*GUARD)/rate-.78
    x=(x+.5-2*GUARD)/rate
    def noise(pitch,up=0):
        arr=rng.standard_normal((max(2,round(2*h/(rate*(up or pitch)))),max(2,round(2*w/(rate*pitch)))),dtype=np.float32)
        return cv2.resize(arr,(2*w,2*h),interpolation=cv2.INTER_CUBIC)
    ground=np.interp(x[0],np.linspace(.05,width-.05,len(site['ground'])),site['ground']).astype('f')
    grade=z-ground
    outline=site['outline']
    roof=np.interp(x[0],[p[0] for p in outline]+[outline[-1][1]],
                   [p[2] for p in outline]+[outline[-1][3]]).astype('f')
    # Different physical frequencies. The finish directions are independent
    # of the terrain, which only influences the rising damp and pipe shoes.
    sand=rng.standard_normal(shape,dtype=np.float32)
    pores=noise(.021)
    cut=noise(.049,.031)
    scale=noise(.121,.083)
    lime=noise(.325,.248)
    depth=noise(1.69,1.23)
    track=noise(.051,.43)
    wash=noise(.184,.78)
    veining=.48*lime+.29*cut+.31*scale+.19*pores
    weather=.41*wash+.35*depth+.31*lime+.22*scale+.115*pores
    pits=s(1.11,2.13,.77*pores+.42*sand+.39*cut+.26*lime)
    holes=s(1.31,1.86,.27*pores+.81*cut+.41*scale+.35*lime)
    chips=s(.69,1.34,.44*cut+.36*pores+.55*scale+.31*lime+.21*sand)
    drip=s(-.34,1.43,.48*track+.31*wash+.29*veining+.24*noise(.021,.319))
    # Fine, broken lime joints. Repointing is wider around a lost arris.
    if bed:
        warp=.0038*lime+.0019*scale+.0015*cut+.0011*pores+.006*noise(1.6)
        dist,tone,amber,pick=courses(rng,x,z,bed,name,warp)
        fresh=s(.975,.989,pick)*age
        lost=age*sat(.28+.61*weather+.41*cut+.23*track)
        edge=dist-.026*chips*age-.018*lost
        joint=s(.014,.001,edge+.0019*sand)
        bevel=s(.001,.036,edge)
        fill=s(.031,.004,edge)*white
    else:
        dist=tone=amber=fresh=lost=joint=fill=np.zeros_like(x)
        bevel=np.ones_like(x)
    # Rain thrown off either end of each sill. Halos below a projecting
    # course are narrow, runoff can continue down a longer sheltered bed.
    wet=np.zeros_like(x)
    dripline=np.zeros_like(x)
    for mx,mz,mw,mh in measures['windows']:
        dz=mz-.159-z
        dx=np.abs(x-mx)
        edge=dx-mw*.5-.086
        under=s(.083,-.06,edge)*s(-.05,.006,dz)
        splash=under*s(.153,.0,dz)*(.51+.56*drip)
        curl=s(.139,.021,np.abs(edge+.027+.015*veining))*s(-.051,.045,dz)
        curls=curl*s(1.03,-.21,dz-.11*wash)*(.31+drip)
        wet=np.maximum(wet,splash+curls*.7+under*s(.44,0,dz)*drip*.61)
        dripline=np.maximum(dripline,curl*s(.39,.03,dz))
    for height,d in measures['bands']:
        t=height-z
        mask=s(-.05,.024,t)*s(.31,.006,t)*(min(1.2,d*7.4))*(.42+.59*drip)
        wet=np.maximum(wet,mask)
    slope=roof-z
    wet+=s(.891,.035,slope)*(.17+.37*drip)
    pipe=measures['pipe']
    rust=np.zeros_like(x)
    if pipe is not None:
        dx=np.abs(x-pipe+.011*cut+.016*scale)
        wet+=s(.28,.019,dx)*(.26+.53*drip+.28*s(1.81,.06,grade))
        rust=s(.19,.035,dx)*s(1.09,.24,z)*(.32+.68*drip)
        for clamp in np.arange(.71,min(min(j[2:])for j in outline)-.12,1.82):
            gap=clamp-z
            rust+=s(.135,.021,dx)*s(-.04,.0,gap)*s(.42,-.01,gap)*(.2+drip)
    tide=grade+.037*lime+.013*cut+.009*pores+.058*wash+.035*scale
    tide=s(.208,.004,tide)*(.58+.39*veining+.27*track)+.31*s(.057,.017,tide)
    # The stone base is not the château's deeply stained wall material.
    foot=s(.431,.409,z) if measures['plinth'] else 0
    if name=='pignon':
        foot=s(.915,.896,z)
    if name=='halles':
        foot=s(.44,.411,z)*.45
    age_map=age*(.57*weather+.34*veining+.32*track)
    # A thin coat of lime on the cream fronts nearly bridges the joint.
    # A hard black joint on these houses makes them read as brickwork.
    line_gain={'balcon':.47,'halles':.39,'boucher':.53,'coiffure':.45,
               'vins':.58,'pignon':.69,'beaute':.69,'assurances':.78}.get(name,1.)
    # Surface pigment and rough open pores. Retain the pale sheltered areas.
    level=var*(7.2*tone+3.7*amber+4.*depth)+4.6*veining+3.1*pores+2.3*sand+2.9*cut
    level+=-10.5*foot-16.*age_map-12.5*age*chips-14.4*pits-20*age*holes
    rgb=colour(base,np.ones_like(x))+level[...,None]+colour((4.,.39,-5.),var*amber+.67*lime+.33*depth)
    bump=var*tone*1.25+.81*veining+.64*pores+.47*sand-.88*pits-2.6*age*chips-4.1*age*holes
    # The wall across the cellar grade is almost gold below the open
    # shutters. Keep a pale block return to the left of the lower window.
    honey=repair=decay=np.zeros_like(x)
    def patch(a,b,l,r,irregular=.006):
        margin=np.minimum(np.minimum(x-a,b-x),np.minimum(z-l,r-z))+irregular*(cut+.52*pores)
        return s(-.011,.008,margin)
    if name=='cave':
        honey=s(2.914,1.65,z+.13*lime+.13*scale)*s(1.064,1.447,x+.077*depth)
        honey=sat(honey+.24*s(1.82,.11,grade)+.07*amber)
        repair=patch(1.434,2.073,2.095,2.633)+patch(1.514,1.813,1.652,1.913)
        repair+=.7*patch(3.47,3.825,.41,.724)+.86*patch(4.14,4.717,2.625,2.954,.011)
        decay=s(3.13,2.29,z)*s(1.36,2.31,z)*s(1.94,4.91,x)*(.89*scale+.47*cut+.37*pores+.29)
        # Repointing and crazed mortar gather by the cellar arch. The
        # two vents have a lighter lime edge and a rain track underneath.
        wet+=s(.41,.165,np.abs(x-4.77))*s(3.21,2.38,z)*s(.86,1.73,z)*(.55+.35*drip)
        for vent in (2.12,2.728):
            dx=np.abs(x-vent)
            repair+=.55*s(.187,.136,dx+.008*cut)*s(.251,.19,np.abs(z-.555)+.012*pores)
            wet+=s(.27,.105,dx)*s(.421,.282,z)*s(.092,.341,z)*(.39+.36*drip)
        wet+=s(.15,.021,np.abs(x-1.383+.01*cut))*s(1.14,.29,z)
    if name=='fromagerie':
        honey=.86*s(2.10,.31,z)
        repair=s(1.602,1.589,z)*s(1.284,1.301,z)*.52
    if name=='banque':
        flank=s(3.28,3.69,z)*s(7.43,5.55,z)
        honey=flank*(.19+.13*lime)
        decay=flank*(.45*cut+.43*scale+.54*lime+.27*pores+.21*track+.14)
        # Exposed, fretted edge above the pale ribbed fascia.
        wet+=s(3.659,3.366,z)*s(3.29,3.398,z)*(.49+.33*scale+.23*cut)
        repair=patch(3.61,4.081,4.32,4.54,.031)+.58*patch(6.87,7.67,3.56,3.84,.022)
    if name in ('robes','galerie','cafe','vert','tourelle'):
        decay=s(6.07,3.94,z)*(.49*cut+.46*lime+.24*pores+.41*scale)
    if name=='porche':
        wet+=s(.81,.02,x)*s(.74,.37,z)*(.29+.27*wash+.43*scale)
        repair=patch(.817,1.79,2.53,2.779,.015)*.46
    if name=='pignon':
        honey=s(.873,.851,z)*.63+.34*s(2.94,2.27,z)*s(1.95,2.06,z)*s(3.26,3.83,x)
    if name=='balcon':
        wet+=s(1.741,1.294,np.abs(x-2.247))*s(3.44,3.753,z)*s(3.96,3.799,z)*(.29+.26*wash)
    rgb+=colour((1.5,-16.2,-33.),sat(honey))
    missing=s(.93,1.54,decay)
    friable=s(.57,1.44,decay+.11*age_map)*age
    rgb-=colour((19.,23.,25.),friable)
    bump-=3.9*friable+3.2*missing
    # Filled spalls and pale mortar are real changes to the tangent normal.
    fill=sat(fill+.44*lost+.78*missing+.29*chips*friable)
    clear=sat(.71*fresh+repair)
    rgb=paint(rgb,(228,218,197),clear*.79)
    rgb=paint(rgb,(229,220,204),fill*(.86+.07*cut))
    rgb-=colour((61,58,51),line_gain*(joint*(1.-white*.93)+.19*(1.-bevel)))
    bump+=line_gain*((6.3-2.16*white)*bevel-3.98*joint)+3.02*fill+1.45*clear
    rgb-=colour((49,45,38),sat(wet)*(.63+.48*age)*(.84+.21*cut))
    rgb-=colour((29.,57.,60.),sat(rust)*age)
    rgb-=colour((62.,58.,51.),sat(tide)*(.61+.43*age))
    rgb-=colour((22,20,19),s(.94,.039,grade)+.72*s(.91,.18,slope))
    rgb-=colour((12,10,8),s(.049,.003,np.minimum(x,width-x)))
    rgb+=colour((17,14,9),s(.06,.029,np.abs(grade-.17+.022*lime))*chips)
    # Preserve pigment through the mip border. Extend the *visible* limits,
    # including the wall behind the street level, without another facade.
    # Contact in porous horizontal beds, fine tool and lime cuts.
    if bed:rgb-=colour((32,29,25),line_gain*s(.010,.001,dist+.002*pores)*(1.-white*.84))
    rgb-=colour((19,16,13),s(1.47,1.92,.88*cut+.6*pores+.24*scale)*age)
    rgb=cv2.resize(rgb,(w,h),interpolation=cv2.INTER_AREA)
    rgb+=.69*(rgb-cv2.GaussianBlur(rgb,(5,5),.913))
    u=cv2.resize(bump,(w,h),interpolation=cv2.INTER_AREA)
    dy,dx=np.gradient(u)
    lt=ppm*.00159
    amp=127.5/np.sqrt(1.+lt*lt*(dx*dx+dy*dy))
    normal=np.stack([127.5-dx*lt*amp,127.5-dy*lt*amp,127.5+amp],axis=2)
    return rgb,normal


def grit():
    """Tile a fine aggregate. G is roughness, R provides a subtle pigment
    modulation in the game. Keep blue empty for dielectric glTF stone."""
    n=512
    rng=np.random.default_rng(37260)
    v,u=np.indices((n,n),dtype='f')/n
    def noise(k):
        a=rng.standard_normal((k,k),dtype=np.float32)
        return cv2.remap(a,u*k,v*k,cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP)
    frost=noise(37)*.27+noise(107)*.43+noise(219)*.38
    sand=noise(512)
    points=s(1.13,1.92,.48*sand+frost+.28*noise(172))
    h=frost-.97*points+.31*sand
    nx=np.roll(h,1,1)-np.roll(h,-1,1)
    ny=np.roll(h,1,0)-np.roll(h,-1,0)
    # Opposed gradients for a faint normal grain at grazing incidence.
    # G stays in the dry limestone roughness range in the editable model.
    grains=127.+13.*sand+19.*frost-148*points+24.*nx
    rough=199.+4.*sand+6.*frost+51.*points+21.*ny
    return np.stack((grains,rough,np.zeros_like(grains)),axis=2)

# Narrow surfaces that project out of the surveyed wall. Their rectangles
# occupy the offcuts left around the gables. Coordinates are elevation-local
# (centre in X, front depth, centre in Z, width, height), in metres.
TRIMS={
    'carriage':dict(box=[3544,1576,392,376],wall='boucher',at=[7.374,.109,1.443,2.99,2.794],boards=22),
    'fascia':dict(box=[0,1896,1248,144],wall='banque',at=[4.651,-.191,3.022,6.36,.648],boards=10),
    'balcony':dict(box=[0,1776,656,104],wall='balcon',at=[2.245,-.816,3.883,3.294,.232],boards=1),
    'lintel':dict(box=[2928,1952,648,72],wall='boucher',at=[7.236,-.204,2.956,3.559,.253],boards=1)
}

def offcuts(layout):
    used=np.zeros((H,W),dtype='uint8')
    for slot in (*layout['walls'].values(),*TRIMS.values()):
        x,y,w,h=slot['box']
        assert 0<=x<x+w<=W and 0<=y<y+h<=H
        assert not used[y:y+h,x:x+w].any(),('Chart collision',slot)
        used[y:y+h,x:x+w]=1
    layout['insets']=TRIMS

def trim(key,slot):
    _,_,w,h=slot['box']
    _,_,_,width,height=slot['at']
    n=slot['boards']
    z,x=np.indices((h,w),dtype='f')
    px=(w-2*GUARD)/width
    pz=(h-2*GUARD)/height
    x=(x+.5-GUARD)/px
    z=(z+.5-GUARD)/pz
    rng=np.random.default_rng(1284+len(key)*7)
    def noise(hx,hz=None):
        a=rng.standard_normal((max(2,round(h/pz/(hz or hx))),max(2,round(w/px/hx))),dtype='f')
        return cv2.resize(a,(w,h),interpolation=cv2.INTER_CUBIC)
    fleck=rng.standard_normal((h,w),dtype='f')
    grain=noise(.014,.092)
    base=noise(.211,.195)
    tide=noise(.088,.169)
    beat=noise(.041,.032)
    line=s(.28,.92,.4*grain+.3*fleck+.37*beat)
    index=np.clip(np.floor(x*n/width).astype('i'),0,n-1)
    tone=rng.normal(size=n).astype('f')[index]
    dist=np.abs((x*n/width+.5)%1.-.5)*width/n
    joint=s(.009,.001,dist)
    rim=s(.013,.005,dist)*(1.-joint)
    edge=s(.085,.01,np.minimum(z,height-z)+.011*beat)
    if key=='carriage':
        # Oxide-red paint. A pale worn ribbon on the lock side, a ghost
        # rail above the latch and scratches interrupted by the battens.
        mask=s(.46,.052,z+.14*base+.093*tide)+.18*s(.7,.29,np.abs(x-1.355))
        scuff=s(.67,1.44,.38*fleck+.54*beat+.51*grain+.19*tide-.19*base)
        chips=s(.43,.88,scuff*(mask+.31))+line*edge*.6
        rub=s(.09,.006,np.abs(z-1.791+.013*beat))*(.29+1.16*scuff)
        nails=s(.009,.001,np.hypot(dist-.048,z-1.783+.009*tide))*s(-.45,1.08,beat+.49*tone)
        worn=sat(.71*chips+.59*rub*scuff+.5*nails)
        rgb=colour((108,55,52),np.ones_like(x))
        rgb+=(4.*tone+4.1*grain+2.7*fleck+3.8*base-12*edge-38*joint+9*rim+9*rub)[...,None]
        rgb=paint(rgb,(197,162,129),worn*.85)
        rgb-=colour((19,15,12),s(.118,.006,z)*(.66+.26*grain))
        bump=-4.*joint+.63*grain+.27*fleck-.97*worn
    elif key=='fascia':
        # The cooler fluted facing below the old gable. Narrow joint cuts
        # through a diffuse vertical grain, old water streaks from above.
        lines=noise(.007,.38)
        wash=s(.213,.007,height-z+.018*base)*(.27+.67*line)
        rgb=colour((207,185,173),np.ones_like(x))
        rgb+=(6.2*grain+7.7*lines+2.95*base+2.1*tone+2.7*fleck-13*edge-39*joint+4*rim-37*wash)[...,None]
        bump=.227*lines+.31*grain-3.1*joint
    elif key=='balcony':
        # Black accretion follows the front of the projecting slab only.
        veil=s(-.62,.76,.61*tide+.38*grain+.42*base+.29*beat)
        soot=sat(.21+.74*veil+.22*s(.15,.024,z)+.11*fleck)
        rgb=colour((201,188,171),np.ones_like(x))
        rgb=paint(rgb,(71,62,54),soot)
        rgb+=(5*base+5.6*grain+7.4*fleck-15.*edge+19*line)[...,None]
        bump=1.2*grain+.85*fleck-2.7*line
    elif key=='lintel':
        # Deep longitudinal shakes, old split oak and a rubbed lower edge.
        g=noise(.131,.009)
        shakes=s(.51,1.26,.65*g+.38*beat+.37*fleck)
        rgb=colour((94,67,52),np.ones_like(x))
        rgb+=(12.9*g+9.3*fleck+8.9*base-34*shakes+25*edge+21*line)[...,None]
        bump=1.3*g+.37*fleck-3.3*shakes
    else:
        raise ValueError(key)
    dy,dx=np.gradient(bump)
    dx*=px*.001
    dy*=pz*.001
    amp=127.5/np.sqrt(1.+dx*dx+dy*dy)
    return rgb,np.stack([127.5-dx*amp,127.5-dy*amp,127.5+amp],axis=2)


def run():
    cv2.setNumThreads(1)
    cuts=json.loads((BUILD/'patine_cuts.json').read_bytes())
    plan=layout(cuts)
    offcuts(plan)
    base=np.full((H,W,3),[207,193,169],dtype='uint8')
    normal=np.full_like(base,[128,128,255])
    def pixels(a):return np.clip(a+.5,0,255).astype('uint8')
    for key,chart in {**plan['walls'],**TRIMS}.items():
        x,y,w,h=chart['box']
        colour,norm=trim(key,chart) if key in TRIMS else wall(key,cuts[key],chart)
        def guard(a):
            # Leave unclipped corners for the few millimetres of overhang
            # around the roof edge. Extend painted samples into the gutter.
            g=GUARD-3
            return cv2.copyMakeBorder(pixels(a[g:-g,g:-g]),g,g,g,g,cv2.BORDER_REPLICATE)
        base[y:y+h,x:x+w]=guard(colour)
        normal[y:y+h,x:x+w]=guard(norm)
    def save(name,data,q):
        file=OUT/f'patine-{name}.jpg'
        Image.fromarray(data[::-1]).save(file,quality=q,optimize=name!='orm',subsampling=0)
        print(file.name,data.shape,file.stat().st_size)
    save('color',base,94)
    save('normal',cv2.resize(normal,(W//2,H//2),interpolation=cv2.INTER_AREA),93)
    save('orm',pixels(grit()),94)
    LAYOUT.write_text(json.dumps(plan,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print(len(cuts),'frontages,',sum(len(t['windows']) for t in cuts.values()),'windows')

if __name__=='__main__':
    run()
