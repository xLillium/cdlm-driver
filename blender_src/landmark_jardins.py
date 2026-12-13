"""Langeais. Château gardens, retaining walls, Foulques Nerra keep and look-out.

All elevations here are absolute IGN69 metres. The colliders, pedestrian
ramps, upper terraces and visible grades use the shared landmark_site survey.
No photograph, plant model or third-party asset is included.
"""
import math,sys,random
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from landmark_arch import *
import landmark_site as Q

ORIGIN=(30.4,17.1,42.4)
STONE=(.876,.881,.886)
LIGHT=(.998,.984,.956)
AGED=(.664,.689,.676)
WARM=(.851,.71,.536)
GRASS=(.812,.916,.693)
WROUGHT=0x34362F
RAILING=0x56554C
DARK=0x352F2B
TIMBER=(.608,.602,.6)
SEED=13037


def loc(S,F):
    return S.local(F.x,F.y,ang=F.angle)


def part(S,group,name):
    S.section(group,name)


def skin(S,xy,h,mat,col,base=None,offset=0.,soft=False):
    """Raise a pavement with proper vertical skirts and the same top as its floor."""
    n=len(xy)
    z=[Q.height(h,x,y)+offset for x,y in xy]
    if base is None:base=min(z)-5.25
    vs=[(x,y,base) for x,y in xy]+[(x,y,h) for (x,y),h in zip(xy,z)]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    faces.extend((j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n))
    cols=[mod(col,.61)]*n+[mod(col,.944+.05*sin(.911*x+.663*y)) for x,y in xy]
    S.put(vs,faces,mat,cols)


def slab(S,x0,y0,x1,y1,h,mat,col,d=.093):
    skin(S,Q.rect(x0,y0,x1,y1),h,mat,col,min(Q.height(h,x,y) for x,y in Q.rect(x0,y0,x1,y1))-d)


def railing(S,a,b,material='iron',col=RAILING,high=1.023,timber=False):
    x,y,z=a;u,v,h=b
    n=max(1,round(math.hypot(u-x,v-y)/1.62))
    width=.097 if timber else .052
    for j in range(n+1):
        p,q,r=lin(x,u,j/n),lin(y,v,j/n),lin(z,h,j/n)
        S.block(p,q,r+high*.5-.062,width,width,high+.169,material,col,.013)
    for k in (.433,.974):
        S.beam((x,y,z+high*k),(u,v,h+high*k),width,material,col,width*.859)


def boundary(S,name,a,b,w,base,kind):
    x,y,z=a;u,v,h=b
    if kind=='timber':
        railing(S,(x,y,z-1.071),(u,v,h-1.071),'oak',TIMBER,timber=True)
        return
    d=math.hypot(u-x,v-y)
    with S.local(x,y,ang=math.atan2(v-y,u-x)):
        dz=.11 if kind=='seat' else .146
        S.prism([(0.,base),(d,base),(d,h-dz*.36),(0.,z-dz*.36)],-w*.5,w*.5,
                'stone' if kind in ('seat','court') else 'rubble',STONE,1,
                vary=lambda x,y,zz:.583 if zz<base+.415 else .924+.065*cos(.383*x+.531*zz))
        S.beam((-.074,0,z-dz*.5),(d+.056,0,h-dz*.5),w+.127,'mineral',STONE,dz)
        if S.low or kind=='seat':return
        n=max(1,round(d/1.125))
        for j in range(n):
            t=(j+.5)/n; level=lin(z,h,t)
            S.block(t*d,0,level-dz*.53,.024,w+.142,dz+.007,'mineral',AGED)
        if kind in ('court','rampart'):
            count=max(1,round(d/3.82))
            out=1 if kind=='court' else -1
            q=out*(w/2+.023)
            for k in range(count):
                x=(k+.5)*d/count
                level=lin(z,h,x/d)
                if kind=='court':
                    for r in (-1,1):
                        S.beam((x-.25,q,level-1.106-.293*r),(x+.25,q,level-1.106+.293*r),
                               .045,'iron',0x524840)
                S.block(x,q,level-2.283,.241,.15,.431,'mineral',AGED,.023)
                S.block(x,q+out*.056,level-2.25,.126,.069,.294,'matte',0x3E3A33)
            if kind=='court':
                # The northern wall has a deep ditch on the town side.
                for k in range(max(1,round(d/7.153))):
                    ux=(k+.5)*d/max(1,round(d/7.153))
                    S.block(ux,q,base+(z-base-2.927)*.5,.568,.613,z-base-2.927,'stone',AGED,.034)


def terrace(S,P):
    part(S,'01 · Terrasses','Cour, escarpes et chemins')
    for name,F,xy,h,kind in P.skins:
        with loc(S,F):
            if kind in ('steps','rosiers'):
                x0,y0=xy[0];x1,y1=xy[2]
                if kind=='steps':
                    n=22
                    for i in range(n):
                        x=lin(x0,x1,(i+.5)/n)
                        z=Q.height(h,lin(x0,x1,i/n),y0)
                        S.block(x,(y0+y1)*.5,z-2.517,(x1-x0)/n+.006,y1-y0,4.994,'stone',STONE)
                        S.block(x+.014,(y0+y1)*.5,z-.062,(x1-x0)/n+.029,y1-y0+.06,.117,
                                'mineral',mod(LIGHT,.738+.157*((i*23)%84)/84),.018,1)
                    if not S.low:
                        for s in (-1.,1.):
                            y=y0+.081 if s<0 else y1-.09
                            railing(S,(x0,y,Q.height(h,x0,y)),(x1,y,Q.height(h,x1,y)),'paint',RAILING,.94)
                else:
                    for i in range(3):
                        y=lin(y0,y1,(i+.5)/3)
                        z=Q.height(h,x0,y)+.082
                        S.block((x0+x1)*.5,y,z-.424,x1-x0,(y1-y0)/3+.007,.849,'mineral',STONE,.018,0)
                continue
            mat,col={'sand':('sand',(.853,.785,.712)),'gravel':('sand',LIGHT),
                     'lawn':('meadow',GRASS),'meadow':('meadow',(.881,.855,.793)),
                     'ivy':('hedge',(.931,.935,.638))}[kind]
            skin(S,xy,h,mat,col,base=42.581 if kind=='sand' else None)
    part(S,'01 · Terrasses','Remparts, banquettes et mur de soutènement')
    for name,F,a,b,w,base,k in P.edges:
        with loc(S,F):boundary(S,name,a,b,w,base,k)
    with loc(S,Q.G):
        # The south embankment projects slightly beyond the gallery of the logis.
        h=Q.COURT
        for y in (-15.655,):
            slab(S,31.922,y-.647,53.819,y+.487,(h[0],h[1],h[2]+.057),'mineral',STONE)
        if not S.low:
            for x in span(32.418,53.61,19):
                S.block(x,-15.619,Q.height(h,x,-15.619)+.051,.019,1.022,.025,'mineral',AGED)
            for x in (29.42,46.6,56.31):
                z=Q.height(h,x,18.43)
                S.block(x,18.743,z+.336,2.833,.611,.218,'mineral',STONE,.036,0)
                for dx in (-.943,.943):
                    S.block(x+dx,18.743,z+.089,.338,.497,.399,'mineral',AGED,.032)


def keeper(S):
    part(S,'02 · Donjon','Donjon roman | Mur oriental et baies')
    # East wall of the old keep. The four deep openings are visible from the beds.
    with loc(S,Q.K):
        rng=random.Random(SEED)
        openings=[(-6.322,1.837,68.811,1.414),(-2.486,.614,69.786,1.04),
                  (3.071,.689,69.941,.92),(6.654,1.137,68.768,1.629)]
        x0=-10.321; x1=10.224
        y=-.731; depth=1.763
        for idx,(x,w,z,spring) in enumerate(openings):
            left=x0 if not idx else .5*(openings[idx-1][0]+x)
            right=x1 if idx==3 else .5*(openings[idx+1][0]+x)
            top=(72.916,73.151,72.947,72.844)[idx]
            width=min(x-left,right-x)*2-.049
            S.block((right+left)*.5,y+depth*.5,(z+57.107)*.5,right-left,depth,z-57.107,
                    'rubble',(.871,.857,.814),vary=lambda a,b,c:.627 if c<60 else .901+.075*cos(a*.87))
            for a,b in ((left,x-width*.5),(x+width*.5,right)):
                if b-a>.0002:
                    S.block((a+b)*.5,y+depth*.5,(z+top)*.5,b-a,depth,top-z,'rubble',STONE)
            pointed_wall(S,x,y+depth*.5,z,width,w,spring,spring+w*.5,top-z,depth,
                         'rubble',STONE,9)
            if S.low:continue
            for line in (y,-.034+y+depth):
                archivolt(S,x,line,z+spring,w,w*.5,.252,.183,'stone',AGED,9,.023)
            for d in (-1,1):
                for i in range(5):
                    S.block(x+d*(w*.5+.106),y+.008,z+spring*(i+.5)/5,.234,.173,spring/5-.004,
                            'stone',mod(STONE,rng.uniform(.72,.993)),.013)
            S.block(x,y+.13,z-.081,w+.399,.651,.194,'stone',AGED,.012)
        for cx in (-9.583,.024,8.851):
            w=1.284 if cx<0 or cx>1 else 1.682
            shape=[(-1.781,59.441),(-1.55,63.41),(-1.245,72.917),(-.301,73.001),(-.238,59.441)]
            S.prism(shape,cx-w*.5,cx+w*.5,'stone',STONE,0)
            if not S.low:
                for i in range(16):
                    r=61.91+i*.665
                    S.block(cx-.26,-1.56+(r-63.7)*.031,r,w*.486,.144,.231,'stone',
                            mod(STONE,rng.uniform(.602,.914)),.032)
        S.block(8.523,4.656,66.609,1.17,7.991,12.587,'rubble',STONE,.058)
        if not S.low:
            # Holes in the masonry at the old timber putlog stations.
            for k in range(8):
                for j in range(11):
                    x=-9.287+j*1.88+rng.uniform(-.418,.139)
                    z=62.914+k*1.258+rng.uniform(-.209,.128)
                    if abs(x)<.853 or abs(x)>8.221 or (z>68.45 and any(abs(x-a)<w*.5+.364 for a,w,*_ in openings)):continue
                    d=rng.uniform(.105,.243)
                    S.block(x,-.765,z,d,.115,d*1.217,'matte',0x514639,.012,1)
                    S.block(x,-.785,z-d*.67,d*1.263,.132,.064,'stone',AGED,.01,1)
            for j in range(43):
                x=lin(-10.16,10.031,j/42)
                top=73.002+.178*math.exp(-((x+.765)*.67)**2)+rng.uniform(-.097,.097)
                S.block(x,.126,top-.172,.539,1.802,.531,'rubble',mod(STONE,rng.uniform(.661,.913)),.052)
            for j in range(13):
                S.block(8.512,1.066+.601*j,72.79+rng.uniform(-.115,.115),1.229,.617,.342,'stone',AGED,.061)
            # Stabilised fragment by the solitary yew.
            for j in range(23):
                t=j/22; x=-5.022+.152*sin(13*t)
                S.block(x,-1.082,61.73+.359*j,1.571-.927*t,.784+.241*cos(15*t),.423,
                        'rubble',mod(STONE,.84+.114*cos(7*t)),.036)
    part(S,'02 · Donjon','Porte de la promenade | Courtine crénelée')
    with loc(S,Q.G):
        with S.local(-37.599,-13.731,ang=pi/2):
            # Real opening into the wooded park. Side arches are blind.
            pointed_wall(S,0,0,55.437,4.143,3.519,4.177,5.951,6.544,1.421,'stone',STONE,12)
            if not S.low:
                archivolt(S,0,-.696,59.614,3.518,1.764,.223,.171,'stone',LIGHT,9,.015)
                for j in (-1,1):
                    S.block(j*1.802,-.716,58.409,.163,.263,2.701,'stone',LIGHT,.022)
                    S.block(j*2.186,-.756,58.651,.553,.157,.861,'paint',0x888956,.019)
                    S.block(j*2.186,-.848,58.555,.37,.023,.427,'matte',0xCEBA8B)
            for side in (-1,1):
                lo,hi=(-7.852,-2.066) if side<0 else (2.066,8.754)
                S.block((lo+hi)*.5,0,57.621,hi-lo,1.421,8.725,'stone',STONE)
                if not S.low:
                    for center in (side*3.841,side*6.852):
                        path=[(center-1.149,55.3)]+[(center+dx,59.589+dy) for dx,dy in lancet(1.149,1.149,7)]+[(center+1.149,55.3)]
                        S.prism(path,-.745,-.68,'rubble',AGED,1)
                        archivolt(S,center,-.731,59.589,2.298,1.148,.188,.181,'stone',STONE,8,.014)
            for lo,hi,z,n in ((-7.86,-3.734,61.733,3),(-3.734,4.4,61.986,5),(4.4,8.815,63.757,3)):
                base=61.891 if lo<0<hi else 60.662
                S.block((lo+hi)*.5,0,(z+base)*.5,hi-lo,1.462,z-base,'stone',STONE)
                S.block((lo+hi)*.5,0,z-.075,hi-lo,1.574,.172,'mineral',AGED,.022,0)
                for i in range(n):
                    x=lin(lo,hi,(i+.5)/n);w=(hi-lo)*.75/n
                    for sense in (-1.,1.):
                        S.block(x+sense*(w*.25+.036),-.021,z+.64,w*.5-.072,1.111,1.284,'stone',LIGHT,.024)
                    S.block(x,-.02,z+1.287,w+.137,1.176,.181,'mineral',AGED,.031)
                    S.block(x,-.02,z+.24,w,1.117,.488,'stone',STONE)
        S.block(-38.75,18.861,59.38,1.141,8.698,8.513,'stone',STONE)
        for y in span(15.601,22.367,4):
            S.block(-38.75,y,64.14,1.131,1.13,1.095,'stone',STONE,.033)
            S.block(-38.75,y,64.716,1.211,1.276,.152,'mineral',AGED,.029)
        # Exposed limestone ledge beneath the raised keep.
        for j in range(13):
            y=lin(-1.941,6.51,j/12)
            S.block(-25.216+.186*sin(j),y,56.179+.26*cos(j*1.71),1.712,.941,2.582,
                    'rubble',mod(AGED,.731+.232*abs(cos(9*j))),.169)


def scaffolding(S):
    part(S,'02 · Donjon','Échafaudage | Emmarchement et plate-forme')
    for name,F,run,w,lo,hi,n in Q.STAIRCASES:
        with loc(S,F):
            h=(hi-lo)/n
            for j in range(n):
                x=run*(j+.5)/n;z=lo+h*(j+1)
                S.block(x,0,z-h*.5,run/n+.021,w,h,'oak',mod(TIMBER,.965+.13*sin(14*j)))
                if not S.low:
                    S.block(x-.018,0,z-.026,run/n+.038,w+.041,.055,'oak',TIMBER,.009,1)
            for side in (-1,1):
                y=w*.459*side
                S.beam((0,y,lo-.139),(run,y,hi-.152),.123,'oak',mod(TIMBER,.837),.21)
                railing(S,(0,y,lo),(run,y,hi),'oak',TIMBER,timber=True)
    for name,xy,z in Q.LANDINGS:
        with loc(S,Q.K):
            x0,y0=xy[0];x1,y1=xy[2]
            n=max(1,round((x1-x0)/.248)) if not S.low else 1
            S.block((x0+x1)*.5,(y0+y1)*.5,z-.089,x1-x0,y1-y0,.071,'oak',mod(TIMBER,.613))
            for j in range(n):
                S.block(lin(x0,x1,(j+.5)/n),(y0+y1)*.5,z-.058,(x1-x0)/n-.006,
                        y1-y0,.117,'oak',mod(TIMBER,.886+.122*abs(sin(j*.811))))
            for y in (y0+.104,y1-.104):
                S.block((x0+x1)*.5,y,z-.191,x1-x0,.172,.181,'oak',TIMBER)
    part(S,'02 · Donjon','Échafaudage | Poteaux, contrevents et engin de levage')
    with loc(S,Q.K):
        posts=((-8.129,68.49),(-6.924,68.48),(-4.561,68.876),(-2.063,69.28),
               (.495,69.764),(2.887,69.86),(5.914,69.85))
        for x,z in posts:
            for y in (1.123,2.227):
                S.block(x,y,(60.456+z)*.5,.146,.164,z-60.456,'oak',TIMBER,.017)
            for level in (62.621,64.948,67.087,z-.256):
                S.block(x,1.71,level,.163,2.006,.189,'oak',TIMBER,.014)
        for j in range(len(posts)-1):
            x0=posts[j][0];x1=posts[j+1][0]
            for i,z in enumerate((62.392,64.688,66.963)):
                S.beam((x0,2.296,z),(x1,2.296,z),.132,'oak',TIMBER,.165)
                if (i+j)%2==1:x0,x1=x1,x0
                S.beam((x0,2.295,z),(x1,2.295,z+min(2.28,posts[j][1]-z-.24)),.107,'oak',TIMBER,.146)
        for x in (-8.116,-6.979,-4.764,-2.172):
            for y in (5.099,6.038,7.82):
                z=(66.512 if x<-6 else 64.056) if y<6.36 else 63.934
                if x<-6 and y>6.36: continue
                S.block(x,y,(60.878+z)*.5,.126,.121,z-60.878,'oak',TIMBER)
        # Compact timber windlass and pulley over the eastern end of the scaffold.
        S.block(4.319,2.302,70.328,.176,.173,4.07,'oak',TIMBER)
        S.beam((4.319,2.178,72.05),(4.319,4.283,72.05),.13,'oak',TIMBER,.187)
        S.beam((4.319,2.271,70.738),(4.319,3.922,72.043),.117,'oak',TIMBER,.114)
        S.beam((4.216,4.067,71.983),(4.421,4.067,71.983),.342,'oak',TIMBER,sides=12)
        S.beam((4.32,4.149,71.855),(4.32,4.149,63.391),.033,'matte',0x8B7657)
        if not S.low:
            for i in range(8):
                S.block(4.319,4.149,63.044+i*.049,.447,.497,.041,'oak',TIMBER)
            for x in (3.28,5.46):
                S.block(x,2.204,70.427,.133,.137,1.717,'oak',TIMBER)
            S.beam((3.167,2.204,71.04),(5.563,2.204,71.04),.232,'oak',TIMBER,sides=14)
            for i in range(11):
                x=3.951+i*.044
                S.beam((x,2.204,71.04),(x+.042,2.204,71.04),.269,'matte',0x83745C,sides=12)


def hedge(S,a,b,z0,z1,width,h,color=.982):
    x,y=a;u,v=b
    d=math.hypot(u-x,v-y)
    with S.local(x,y,ang=math.atan2(v-y,u-x)):
        shape=[(-.089,z0-.15),(d+.089,z1-.15),(d+.075,z1+h-.047),
               (d-.009,z1+h),(-.012,z0+h),(-.089,z0+h-.046)]
        S.prism(shape,-width*.48,width*.48,'hedge',color,1,
                vary=lambda x,y,z:.523 if z<lin(z0,z1,x/d)+.1 else .955)
        if not S.low:
            for yy in (-.439*width,.439*width):
                S.beam((0,yy,z0+h-.103),(d,yy,z1+h-.103),.168,'hedge',color,.179)
            rng=random.Random(round(2131*x-3103*y+798*d))
            for i in range(math.ceil(d*3.43)):
                u=rng.random()*d
                v=width*rng.choice((-.442,.442))
                z=lin(z0,z1,u/d)+h
                a=(1 if v>0 else -1)*pi/2+rng.uniform(-.27,.27)
                twig(S,rng,u,v,z-.181,rng.uniform(.162,.323),rng.uniform(.181,.251),.098,a,0,
                     mod(color,rng.uniform(.417,.793)))


def cone(S,x,y,z,r,h,taper=True):
    p=[(z,.763*r,.43),(z+.091*h,r,.653),(z+.216*h,r*.914,.89)]
    if taper:p+=[(z+.847*h,.179*r),(z+h,.036*r,.961)]
    else:p+=[(z+.567*h,.86*r,.93),(z+.841*h,.651*r),(z+h,.307*r)]
    S.lathe(x,y,p,'hedge',(.672,.731,.619),14)


def fountain(S):
    x=.086;y=.181;z=53.633
    S.lathe(x,y,[(z-.123,1.399),(z+.193,1.393),(z+.211,1.228),(z+.142,1.161)],
            'mineral',LIGHT,12 if S.low else 6,pi/6,soft=False)
    S.lathe(x,y,[(z+.143,1.167),(z+.151,1.163)],'glass',0x5C7366,12 if S.low else 6,pi/6)
    S.lathe(x,y,[(z+.111,.285),(z+.249,.286),(z+.34,.187),(z+.801,.172),(z+.984,.521),
                 (z+1.052,.684),(z+1.183,.714),(z+1.17,.682),(z+1.091,.328)],
            'mineral',STONE,24)
    S.lathe(x,y,[(z+1.097,.349),(z+1.105,.368)],'glass',0x536860,16)


def parterres(S):
    with loc(S,Q.G):
        part(S,'03 · Jardins','Parterres | Buis et fontaine')
        fountain(S)
        h=Q.PARTERRE
        for path in Q.HEDGES:
            for a,b in zip(path,path[1:]):
                hedge(S,a,b,Q.height(h,*a),Q.height(h,*b),.88,1.063,(.866,.846,.672))
        for a in (-1.,1.):
            for b in (-1.,1.):
                x=a*1.894;y=b*1.921+.183
                z=Q.height(h,x,y)
                cone(S,x,y,z,.949,1.733,False)
                x=a*6.96;y=b*6.37+.183
                z=Q.height(h,x,y)
                cone(S,x,y,z,.913,2.273,True)
        hedge(S,(-13.711,-15.27),(-1.22,-15.27),54.113,54.11,.839,1.033)
        hedge(S,(1.22,-15.27),(30.571,-15.27),54.11,54.11,.839,1.033)
        hedge(S,(-13.711,-22.121),(30.964,-22.121),54.11,54.11,.756,.791)
        hedge(S,(-23.722,17.332),(-13.722,15.542),53.69,53.647,.951,1.12)
        cone(S,-34.7,.158,60.759,1.071,6.11,False)
        S.lathe(-34.7,.158,[(59.9,.213),(61.991,.169)],'oak',.74,9)


def twig(S,rng,x,y,z,width,height,lean,angle,style=0,color=1.,fold=.0):
    """Thin curved sprays extending from a stem point in three dimensions."""
    dx,dy=math.cos(angle),math.sin(angle)
    tile_x=.5*(style%2)
    tile_y=.5*(style//2)
    right=.001+rng.random()*.004
    left=.5-right
    if rng.random()<.5:right,left=left,right
    w=width*.5
    mids=[(0.,0.,.577),(1.,1.,1.)] if fold==0 else [(0.,0.,.571),(.549+fold,.55,.872),(1.,1.,1.)]
    pts=[];cols=[];uv=[];faces=[]
    bend=rng.uniform(-.135,.121)
    for k,(h,t,c) in enumerate(mids):
        u=x+dx*lean*t
        v=y+dy*lean*t
        pts.extend(((u+dy*w,v-dx*w,z+h*height+w*bend),(u-dy*w,v+dx*w,z+h*height-w*bend)))
        cols.extend((mod(color,c),mod(color,c*rng.uniform(.857,1.14))))
        if k:
            i=2*k
            faces.append((i-2,i-1,i+1,i))
            a=tile_y+.001+.498*mids[k-1][1]
            b=tile_y+.001+.498*t
            uv.append(((tile_x+right,a),(tile_x+left,a),(tile_x+left,b),(tile_x+right,b)))
    S.put(pts,faces,'leaf',cols,uv,smooth=range(len(faces)))


def bough(S,rng,x,y,z,r,h,c,n=8):
    """Irregular foliage volume with a dark skirt and lit tips."""
    if S.low:n=max(4,n//2)
    phase=rng.uniform(-.45,.45)
    verts=[];shades=[];faces=[]
    levels=[(.015,.372,.38),(.407,.628,.542),(.707,.431,.799)] if not S.low else [(.082,.813,.573),(.754,.743,1.)]
    for j,(lift,radius,albedo) in enumerate(levels):
        for i in range(n):
            angle=tau*i/n+phase+j*.183
            u=r*radius*rng.uniform(.799,1.219)
            verts.append((x+u*cos(angle),y+u*sin(angle),z+h*(lift+rng.uniform(-.073,.089))))
            shades.append(mod(c,albedo*rng.uniform(.771,1.171)))
        if j:
            for i in range(n):
                b=j*n+i;a=b-n
                d=j*n+(i+1)%n;e=d-n
                faces.extend(((a,e,b),(e,d,b)))
    verts.append((x+r*.111,y-.109*r,z+h*(.813 if not S.low else .949)))
    shades.append(mod(c,1.17))
    end=len(verts)-1
    for i in range(n):
        faces.append((end-n+i,end-n+(i+1)%n,end))
    faces.append(tuple(range(n-1,-1,-1)))
    S.put(verts,faces,'hedge',shades,smooth=range(len(faces)-1))
    if S.low:return
    lush=h>.61
    # Stable local variation keeps the planting layout fixed on rebuild.
    rr=random.Random(round(91393*x-3930*y+115*z))
    count=39 if lush else 19
    for k in range(count):
        a=k*2.399963+phase+rr.uniform(-.18,.18)
        t=(k+rr.random())/count
        rad=r*(.422-.223*t*t)
        base=z+h*(.029+.732*t)
        green=mod(c,rr.uniform(.647,1.03))
        tip=h*(.337+.343*(1-t)) if not lush else h*(.326+.126*rr.random())
        side=r*rr.uniform(.325,.78)
        size=r*rr.uniform(.629,1.038)
        twig(S,rr,x+rad*cos(a),y+rad*sin(a),base,size,tip,side,a,
             int(lush and rr.random()<.71),green,rr.uniform(.07,.31) if lush else 0.)


def spray(S,rng,x,y,z,size,c):
    """A small rosebush with its own local orientation and bud colour."""
    rose=mix((1.,1.,1.),c,.281)
    for k in range(3):
        a=rng.uniform(-.368,.368)+k*tau/3.
        h=size*rng.uniform(.831,1.263)
        twig(S,rng,x,y,z,h*rng.uniform(.633,.961),h,size*rng.uniform(.169,.488),a,
             2 if k<2 else 0,rose,rng.uniform(.119,.176))


def bed(S,rng,x0,y0,x1,y1,h):
    x0,x1=sorted((x0,x1));y0,y1=sorted((y0,y1))
    w=x1-x0;d=y1-y0
    ox=(x0+x1)*.5;oy=(y0+y1)*.5
    contour=Q.rect(x0,y0,x1,y1)
    z=Q.height(h,ox,oy)
    slab(S,x0,y0,x1,y1,z+.077,'meadow',(.364,.284,.21))
    for (x,y),(u,v) in zip(contour,contour[1:]+contour[:1]):
        S.beam((x,y,z+.089),(u,v,z+.089),.146,'mineral',(.628,.629,.596),.199)
    if S.low:
        S.block(ox,oy,z+.237,w-.127,d-.112,.299,'hedge',.935)
        return
    palette=[0xF5E5B6,0xE2DFB2,0xFFEBCC,0xBD7895,0xC34B68,0xB6A8C8,0xE3CB93,0xD6B2BB]
    rows=max(2,round(d/.767));cols=max(2,round(w/.762))
    for i in range(cols):
        for j in range(rows):
            x=x0+w*(i+rng.uniform(.331,.686))/cols
            y=y0+d*(j+rng.uniform(.314,.667))/rows
            s=rng.uniform(.19,.686)
            foliage=rng.choice(((.831,.898,.683),(.616,.786,.838),(.996,.974,.961),(.958,.867,.654)))
            bough(S,rng,x,y,z+.076,rng.uniform(.312,.588),s,foliage,6)
            c=rng.choice(palette)
            for k in range(2):
                spray(S,rng,x+rng.uniform(-.27,.27),y+rng.uniform(-.25,.25),z+s*.413,s*.786+.09,c)


def pots(S,rng):
    for i,(x,y) in enumerate(Q.FLOWERPOTS):
        z=54.116
        S.block(x,y,z+.071,.416,.415,.153,'mineral',.691,.043)
        profile=[(.144,.176),(.214,.163),(.291,.081),(.362,.101),(.407,.158),
                 (.562,.219),(.772,.239),(.802,.268),(.851,.276),(.854,.219)]
        if S.low:profile=profile[::2]
        S.lathe(x,y,[(z+h,r) for h,r in profile],'mineral',(.509,.397,.287),10)
        if S.low:continue
        color=0xE5A8AD if (i%6)<3 else 0xEEE3C5
        bough(S,rng,x,y,z+.802,.28,.308,(.968,.934,.763))
        for j in range(5):
            spray(S,rng,x+rng.uniform(-.191,.191),y+rng.uniform(-.171,.171),z+.884,
                  rng.uniform(.199,.423),color)
    for x in (-5.548,6.01,17.177,27.28):
        z=54.114;y=-19.546
        S.lathe(x,y,[(z-.066,.261),(z+.214,.191),(z+.35,.157),(z+.426,.462),
                     (z+.672,.57),(z+.756,.573),(z+.789,.526)],'mineral',AGED,14)
        if not S.low:bough(S,rng,x,y,z+.681,.532,.465,(.823,.893,.73))


def trees(S,rng):
    for i in range(7):
        x=15.026;y=-10.518+3.839*i
        z=Q.height(Q.PARTERRE,x,y)
        S.lathe(x,y,[(z-.215,.135),(z+.824,.086),(z+2.013,.064)],'oak',.502,7)
        if S.low:
            bough(S,rng,x,y,z+1.062,.799,1.748,(.997,.989,.743))
            continue
        for j in range(6):
            a=2.399*j+.421*i
            r=.464 if j<5 else .052
            u=x+r*cos(a);v=y+r*sin(a)
            h=z+1.505+.121*j
            S.beam((x,y,z+.713),(u,v,h+.144),.049,'oak',.459,sides=5)
            bough(S,rng,u,v,h-.379,.518,1.071,(.877,.871,.681))
            for k in range(2):
                t=a+k*.696
                bough(S,rng,u+.227*cos(t),v+.227*sin(t),h+.139*k,.356,.687,
                      rng.choice(((.977,.998,.769),(.996,.827,.621),(.998,.992,.704))),7)


def garden_details(S):
    rng=random.Random(SEED+114)
    with loc(S,Q.G):
        part(S,'03 · Jardins','Plessis fleuris | Quatre quartiers')
        h=Q.PARTERRE
        for sx in (-1.,1.):
            for sy in (-1.,1.):
                for x0,y0,x1,y1 in ((4.173,3.717,9.309,9.325),(.931,4.336,3.157,9.254),
                                    (4.693,.963,9.122,2.574)):
                    bed(S,rng,x0*sx,y0*sy+.183,x1*sx,y1*sy+.183,h)
                if S.low:continue
                with S.local(1.158*sx,1.147*sy+.183,53.629,ang=pi*.25*sx*sy):
                    S.block(0,0,.346,.368,1.528,.121,'mineral',STONE,.023,1)
                    for k in (-1.,1.):S.block(0,k*.449,.16,.24,.221,.326,'mineral',AGED,.014)
        part(S,'03 · Jardins','Vasques de la terrasse haute')
        pots(S,rng)
        part(S,'03 · Jardins','Alignement, massifs et buis')
        trees(S,rng)
        # A low trimmed line frames the terrace without obscuring the view.
        hedge(S,(-19.312,22.695),(15.743,17.446),52.706,50.43,.776,.677,(.931,.908,.557))
        if S.low:return
        # The rough rock and creeping shrubs break the bank beneath the castle.
        for j in range(24):
            y=lin(-1.971,6.37,j/23)
            z=56.833+.366*cos(y*1.84)
            bough(S,rng,-24.352,y,z-.084,rng.uniform(.378,.793),rng.uniform(.589,1.137),
                  (.689,.733,.588),7)
            bough(S,rng,-24.763,y,55.18,rng.uniform(.489,.944),rng.uniform(.916,1.477),
                  (.692,.724,.511),7)
        for j in range(25):
            x=rng.uniform(-11.677,12.367)
            for y in (-15.928,-21.664):
                bough(S,rng,x,y,54.1,.358,.325,(.994,.992,.641),6)
        # Keep the sloping lawn low so that the lookout stays visible from
        # the logis. Tall clumps of boxwood here would conceal the turf.
        for i in range(243):
            x=16.78+(rng.random()**2)*7.047
            if i%4==0:x=23.773-rng.random()**2*1.333
            y=rng.uniform(-11.58,12.992)
            z=Q.height(Q.TALUS,x,y)
            a=rng.uniform(-.448,.448)
            w=rng.uniform(.11,.303)
            h=rng.uniform(.085,.179)
            twig(S,rng,x,y,z-.042,w,h,.067,a,3,rng.uniform(.658,.959))
            if i%3==0:
                twig(S,rng,x,y,z-.037,w*.534,h*.817,.023,a+1.414,3,.997)


def build(low):
    S=Scene('jardins',low)
    P=Q.assemble()
    MATS['stone']=(MATS['stone'][0],6.34,*MATS['stone'][2:])
    with S.local(-ORIGIN[0],-ORIGIN[1],-ORIGIN[2]):
        terrace(S,P)
        keeper(S)
        scaffolding(S)
        parterres(S)
        garden_details(S)
    info=S.write({'nom':'Château de Langeais · Parc et donjon','originLocalENU':ORIGIN,
                  'yaw':0.,'axis_rad':Q.G.angle,'keep_EN':Q.K.xy(0,0),'garden_EN':Q.G.xy(0,0)})
    P.write()
    return info


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--lod-only' not in args: build(False)
    if '--hero-only' not in args: build(True)
