"""Original road materials for Rue Gambetta.

The colours are estimates against the Panoramax ground sequence. All cells,
joints, chips, tar, oxidation and ironwork are constructed in metric space.
Convention: the origin of each chart is its lower left UV corner.
"""
import math
import cv2
import numpy as np
from materials import (blur, cavity, dye, fissures, normal, sandwich, save,
                       settle, tint, write_map)

F=np.float32
def sat(x):return np.clip(x,0.,1.)
def fall(x,width):return np.exp(-np.square(x/width))
def mix(a,b,t):return a+(b-a)*t
def colour(a):return F(a)
def rgb(a):return a[...,None]
def grid(w,h,length,width,seed):
    rng=np.random.default_rng(seed)
    y,x=(np.mgrid[0:h,0:w].astype('f4')+.5)
    x/=w;y/=h
    def noise(pitch):
        if not pitch:return rng.standard_normal((h,w),dtype='f4')
        a,b=max(2,round(length/pitch)),max(2,round(width/pitch))
        v=rng.standard_normal((b,a),dtype='f4')
        return cv2.remap(v,x*a,y*b,cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP)
    return x*length,y*width,noise,rng

def road_maps(key,albedo,mm,rough,ppm):
    # Metric grid Y points up. Mirror before differentiating in bitmap
    # space so both tangent slopes and all the packed channels agree.
    save(key,albedo[::-1],mm[::-1],ppm*.0005,rough[::-1])


def calade():
    # 24 courses, each 132 mm high, 144 mm nominal along the road.
    # Split the stone with opposed wedges, then ease the corners. The
    # along-course offset is inherited by neighbouring blocks at a joint.
    n=1536;side=3.168
    x,y,f,rng=grid(n,n,side,side,371301)
    y0=y+.051+f(.33)*.0019+f(.04)*.00088
    row=np.floor(y0/.132).astype(np.int32)%24
    phase=rng.uniform(-.135,.135,24).astype('f4')[row]
    dx=x/.144+.5*(row%2)+phase+f(.21)*.017+f(.026)*.007
    index=np.floor(dx).astype('i4')
    col=index%22
    def speck():return rng.standard_normal((24,22),dtype='f4')[row,col]
    # Adjacent blocks share each vertical cut. Clamp the cuts at both
    # extremes before moving the local origin into a block.
    cuts=rng.uniform(-.09,.09,(24,22)).astype('f4')
    left=cuts[row,col]
    col=(index-np.int32(dx%1<left)+np.int32(dx%1>1+cuts[row,(col+1)%22]))%22
    t0=cuts[row,col];t1=1+cuts[row,(col+1)%22]
    u=((dx-col+.5)%22-.5-t0)/(t1-t0)
    v=(y0/.132)%1
    # Signed distance in millimetres. A few edges have lost their corners.
    radius=np.clip(7.7+speck()*2.2,3.8,14)
    a=abs(u-.5)*144-72+radius
    b=abs(v-.5)*132-66+radius
    dist=radius-(np.hypot(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0))
    grit=f(None)
    veins=f(.055)
    grain=f(.008)
    pits=sat((f(.011)+f(.018)*.69-1.6)*1.56)
    d=dist-grain*.68-abs(veins)*.32-pits*3.86-grit*.27
    face=sat((d-1.13)/2.13)
    crown=sat((d-1.4)/6.6)
    lip=fall(d-5.3,1.9)
    worn=(1.-(1.-crown)**2)
    flake=sat(.83*f(.013)+.41*f(.021)-1.38)
    mm=3.84*worn+.78*face+speck()*.52*face
    mm+=.109*grit+.178*grain+.165*veins+.134*f(.19)-.68*flake-.96*pits*lip
    # Sand and pink feldspar run through the pale limestone. A minority of
    # bluestone repairs interrupt the stagger, without regular checker rows.
    tone=speck()
    rose=sat(speck()*.79+.21)
    slate=sat((speck()-1.3)*1.6)
    color=colour([207,181,146])+rgb(tone*10.4)+rgb(rose)*colour([1,-7,7])
    cream=sat((speck()-.55)*1.3)
    color+=tint([-42,-22,2],slate)+tint([11,17,22],cream)
    thread=sat(1-abs(veins+.19*grain)*6)*sat(.55+f(.25)*.41)
    color+=tint([12,14,16],thread)+tint([5,3,-1],f(.17))
    color+=rgb(veins*3.6+f(.43)*3.76+grain*5.08+lip*8.6-pits*8.11-4*flake)
    quartz=sat(grain+grit-2.)
    sand=colour([100,83,70])+rgb(f(.065)*9.1+grain*7.7)
    color=mix(sand,color,rgb(face))+rgb(grit*6.2+quartz*15.3)
    color=settle(color,mm,f(.16)+.34*veins,grit,2.4,.78)
    polish=sat((d-7)/19)*sat(.89+.16*f(.32)-.32*pits)
    rough=233-33*face-24*polish-speck()*6+grit*5+veins*6+10*pits
    road_maps('calade',color,mm,rough,n/side)

def ruban():
    # Straight course under the tyres, a small dressing of pink setts on
    # either side and the longer pale gutter stones beyond. No painted line.
    w=2560;h=640;length=15.36;width=3.84
    x,y,f,rng=grid(w,h,length,width,371302)
    y-=width*.5
    grain=f(None);base=f(.033);mist=f(.382)
    # A soft pair of wheel tracks and a dull, less travelled middle.
    lane=fall(abs(y)-.777+.045*f(1.43),.221)
    binder=fall(y,.305)
    rut=lane*(.82+.19*f(.87))
    bit=grain*.71+f(.014)*.62+base*.32
    stone=sat((bit-1.1)*.84)
    tar=sat((-bit-1.07)*1.45)
    border=1.504+.008*f(.231)+.0023*base+.003*grain
    inside=border-abs(y)
    # Shallow, torn edge patches and short, broken bitumen seals.
    patch=sat((-inside+.102+.15*f(1.33)+.037*mist+.01*base)*71.)
    blotch=sat((f(.79)+.5*f(.267)+.2*base-1.17)*.9)
    paths=[(s*w/length,(off+width*.5)*h/width,drift,steps,2)
           for s,off,drift,steps in [(1.3,-1.64,.8,53),(5.9,1.55,-2.14,36),
                                    (11.4,-1.62,1.33,26),(8.,1.62,-.52,49),
                                    (13.7,.25,2.78,38),(3.75,-.53,.24,19)]]
    cracks=fissures((h,w),paths,rng)
    albedo=colour([85.2,83.,83.4])+rgb(bit*13.4+stone*11-tar*6+mist*2.35+base*2)
    albedo+=rgb(3.9*rut-3.6*binder-5.5*patch-6*blotch+4*f(1.5))
    albedo+=tint([9,3,-6],f(.024)*stone)+tint([3,1,-2],f(.23))
    albedo=sandwich(albedo,cracks,base,((-37,-35,-33),(-13,-12,-12),(6,4,2)))
    relief=bit*.63+base*.29+mist*.3-2.7*cracks-1.6*patch-.6*tar
    rough=213+8*grain-36*rut-15*binder-16*patch-61*cracks
    # Two distinct runs in the references. The stone setting is part of
    # the drivable cross-section, with the original contact and camber.
    side=(y>0).astype('i4')
    gutter=abs(y)
    for size,origin,breadth,srgb,drop in [(.128,1.504,.114,[185,146,118],.0),
                                           (.768,1.618,.252,[198,175,154],2.2)]:
        u=(x+.0018*base+.0009*grain+side*.211)/size
        ix=np.int32(np.floor(u))%round(length/size)
        entry=inside if size<.2 else origin-gutter+.001*grain+.0017*f(.12)
        v=-entry/breadth
        def block():
            return rng.standard_normal((2,round(length/size)),dtype='f4')[side,ix]
        random=block()
        warmth=block()
        a=(.5-abs(u%1-.5))*size
        b=(.5-abs(v-.5))*breadth
        chip=sat((f(.019)+grain*.37+.34*base-.86)*1.37)
        d=np.minimum(a,b)-.0083*chip-.0018*np.maximum(0,(grain+base*.4-.71))
        edge=sat((d-.0006)*149.)
        mixin=sat((v+.042)*14.)*sat((1.04-v)*15.)
        scuff=sat(-block()-.74)*fall(v-.28+.15*(u%1-.49),.084)*sat(.7+.24*base)
        dirt=sat(f(.26)*.46+mist*.31+.2)
        rgb1=colour(srgb)+rgb(base*5.4+grain*10+random*8.75+mist*3.4)
        rgb1+=tint([7,2,-6],warmth)+tint([-44,-39,-31],scuff)
        rgb1-=rgb(dirt*(14+drop)+69*(1-edge)+11*chip)
        albedo=mix(albedo,rgb1,rgb(mixin))
        rough=mix(rough,197+grain*9+random*9-19*scuff-dirt*13+(1-edge)*32,mixin)
        relief=mix(relief,2.38+random*.63+base*.32+grain*.38-4.9*(1-edge)
                   -drop*fall(v-.51,.28)-.72*chip,mixin)

    # A discontinuous wash of fines running into the low side of the
    # watercourse. Leave the stone crowns and raised aggregate exposed.
    collar=sat(1-abs(inside-.021+.021*mist)/(.128+.035*sat(f(.19))))
    basin=sat((blur(relief,8)-relief+.24)/1.52)
    wash=collar*sat(.62+.48*f(.22)+.23*base+.18*grain)
    dust=wash*basin
    albedo=settle(albedo,base*.18+relief,mist,grain,1.28,collar*.72)
    albedo=dye(albedo,[200,177,142],dust*.58)
    # Tiny curled leaf fragments catch in the same gutter, parallel to it.
    leaves=np.zeros((h,w),'f4')
    for _ in range(292):
        cx=int(rng.integers(w))
        cy=round(h*.5+rng.choice([-1,1])*rng.normal(1.476,.05)*h/width)
        angle=float(rng.normal(0,32))
        axes=(int(rng.integers(2,7)),int(rng.integers(1,3)))
        for xx in (cx-w,cx,cx+w):
            cv2.ellipse(leaves,(xx,cy),axes,angle,0,360,1.,-1)
    leaves*=sat(.38+.46*mist+.47*basin+.15*grain)*collar
    albedo=dye(albedo,colour([148,107,58])+tint([21,18,8],base),leaves)
    relief+=.64*dust+.93*leaves
    rough+=17*dust+13*leaves
    road_maps('ruban',albedo,relief,rough,w/length)

def fonte():
    """Nine non-repeating relief charts. Castings and stone share the
    material and UV transform. Here alone the packed response is AO,
    roughness, metal coverage. Charts 0-4 are iron and 5-8 stone.
    Each chart has a 416 px sampling area and 16 px guards per side."""
    n=448
    atlas=np.empty((3,3*n,3*n,3),dtype='u1')
    for k in range(9):
        x,y,f,rng=grid(n,n,.70,.70,371304+k)
        u=(x/.70-.5)*(n/(n-32))
        v=(y/.70-.5)*(n/(n-32))
        a=np.abs(u);b=np.abs(v)
        r=np.hypot(u,v)
        angle=np.arctan2(v,u)
        grit=f(None)
        grain=f(.008)
        pits=sat(-grain*.9+grit*.6-1.6)
        tarnish=f(.12)
        scale=.155*grit+.18*grain-.68*pits
        def rim(centre,t,w=.012):return sat((w-np.abs(t-centre))/.004+.31)
        def band(a,low,high):return sat((a-low)*334+.5)*sat((high-a)*334+.5)
        def hole(s,t,w,h):
            return sat((np.minimum(w-np.abs(s),h-np.abs(t)))*310+.5)
        if k<5:
            # Distinct table, frame, dark open joints, real recesses for
            # lifting keys and diamond or radial anti-slip ribs.
            square=k in (2,3)
            d=np.maximum(a,b) if square else r
            boltCount=4 if k==0 else 8
            bolts=(angle*boltCount/math.tau+.5)%1-.5
            metal=sat((.5-d)*218.)
            if square:
                rim1=rim(.456,d,.012)+rim(.405,d,.006)
                slot=hole(a-.282,v,.05,.024)
                heads=np.hypot(a-.443,b-.441)
            else:
                rim1=rim(.455,d,.012)+rim(.398,d,.0075)
                slot=hole(a-.312,v,.045,.021)
                heads=np.hypot(bolts*(2.76/boltCount),r-.443)
            dim=22 if k in (0,1) else 17
            k0=np.abs(((u+v)*dim+.5)%1-.5)/dim
            k1=np.abs(((u-v)*dim+.5)%1-.5)/dim
            ridge=sat((.0071-np.minimum(k0,k1))*278+.45)
            depth=np.zeros_like(u)
            if k in (0,4):
                rib=sat((.205-np.abs((angle*(22 if k==0 else 29)/math.tau+.5)%1-.5))*9.)
                relief=rim(.165,r,.014)+rim(.318,r,.012)+rim(.364,r,.009)
                relief+=rib*band(r,.187,.296)+band(r,.013,.105)*ridge
                slot=hole(u,v,.072,.036)
            elif k==1:
                relief=ridge*sat((.366-r)*231)*sat((r-.124)*212)
                relief+=rim(.114,r,.012)+hole(u,v,.042,.042)*.55
            elif k==2:
                relief=ridge*sat((.378-d)*211)
                slot=hole(a-.058,b-.302,.034,.028)
            else:
                # Slotted cover with a heavy cast spine and cross ribs.
                relief=np.zeros_like(u)
                depth=band(a,.035,.371)*sat((.031-np.abs((v*10+.5)%1-.5)/10.)*211)
                depth*=sat((.368-b)*211)
                slot=hole(a-.446,v,.013,.047)
            screw=sat((.022-heads)*271.)
            joint=rim(.427,d,.007)+rim(.487,d,.008)
            keyway=rim(.015,heads,.004)
            void=sat(slot+depth)
            top=sat(rim1+relief+screw)*(1-void)*(1-keyway)
            mm=scale*.52+rim1*1.91+relief*1.52-slot*5.7-joint*2.85-4.1*depth+1.4*screw-.56*keyway
            # Wheel contact burnishes the exposed crests. Oxides nucleate
            # below them, along bolt shoulders and the casting's outer ring.
            wear=top*sat(.89+.13*f(.065)+.078*grain-.27*pits)
            pocket=sat((blur(mm,5)-mm)*.76+.74*joint+.71*keyway+.4*pits)
            pocket*=(1-top)*(1-void)*metal
            rust=pocket*sat(.38+.41*tarnish+.35*f(.037)+.17*grain+.21*joint)
            scale_color=tint([4,5,6],tarnish)+rgb(5*grain+5*grit-13*pits)
            body=colour([73,74,75])+scale_color
            body+=tint([68,70,72],wear)+tint([14,14,15],top)
            body-=rgb(28*joint+28*keyway)
            body=dye(body,[15,16,17],void*.94)
            oxidized=sandwich(body,rust,grain,((64,21,-4),(44,13,-8),(15,8,0)))
            body=dye(body,oxidized,(1-top)*(1-void))
            silt=pocket*sat(-.29*tarnish+.37*grain+.31*grit-.23)
            body=dye(body,[159,137,102],.64*silt)
            surround=colour([86,83,78])+rgb(grit*9.4+grain*7+6*tarnish)
            color=dye(surround,body,metal)
            rough=mix(211+grain*6,168+grit*6+grain*5-81*wear+58*rust
                      +39*silt+24*joint+59*void,metal)
            metallic=metal*(1-void)*sat(.72+.27*wear-.65*rust-.55*silt-.23*joint-.13*pits)
        else:
            tool=f(.056)
            fade=fall(a-.495,.019)
            t=fall(b-.49,.024)
            chafe=fall(u,.236)*fall(v-.31,.14)
            dead=sat(-.62*tarnish+.57*grain+.31*grit-1.12)
            base=colour([[197,172,146],[210,188,166],[185,160,137],[194,163,135]][k-5])
            vein=f(.034)*6.21+grain*6.32+tool*3.01+5.61*grit+tarnish*5.6
            mm=scale*.67+.23*tool+.28*tarnish-.64*dead-.76*chafe
            seam=np.maximum(fade,t)
            color=base+rgb(vein-23*dead-20*seam+13*chafe)+tint([5,1,-4],f(.097))
            metallic=np.zeros_like(u)
            rough=204+grit*8+grain*12-36*chafe+dead*25
            if k==5:
                # Light dressed course at the margin of the carriageway.
                mm-=seam*2.4+1.7*fall(u,.37)
                color-=rgb(seam*23)
            if k==6:
                # Rain and grit collect on the inside of a tread. The far
                # edge is worn smooth and slightly dipped at the centre.
                mm-=2.0*sat((v-.464)*35.)
                color-=rgb(43*fall(v+.491,.079)+24*fall(a-.501,.019))
            if k==7:
                # Dark local stone triangle set into the lighter border.
                triangle=sat((u-.024)*317)*sat((-2.03*b+1.97*(.476-u))*121.)
                mm-=1.61*triangle+1.2*seam
                color=mix(color,colour([66,63,61])+rgb(vein),rgb(triangle))
            if k==8:
                # Stone lining in the well.
                cut=rim(.236,b,.008)
                mm-=2.28*cut
                color-=rgb(46*cut+11*dead+35*fall(v+.471,.16))
            color=settle(color,mm,tarnish,grain,.82,.59)
        slopes=normal(mm[::-1],.37)[::-1]
        ao=cavity(mm,.37)
        if k<5:
            # The openings continue below the shallow normal-map relief.
            ao*=1-.68*void
        orm=np.stack([ao,rough,metallic*255],axis=2)
        j,i=divmod(k,3)
        for out,a in zip(atlas,[color,slopes,orm]):
            # Guard mips at both the corners and all four edges.
            q=np.pad(a[16:-16,16:-16],((16,16),(16,16),(0,0)),mode='edge')
            out[j*n:j*n+n,i*n:i*n+n]=np.clip(q+.5,0,255).astype('u1')
    write_map('fonte',atlas[0,::-1],90)
    write_map('fonte-n',atlas[1,::-1],88)
    # Lossless RGB keeps metal off stone even at subpixel rib boundaries.
    # Quantize to six bits before compression to discard casting noise.
    response=np.rint(atlas[2,::-1].astype('f4')*(63/255))*(255/63)
    write_map('fonte-r',response,85,lossless=True)
    print('fonte',flush=True)


if __name__=='__main__':
    calade()
    ruban()
    fonte()
