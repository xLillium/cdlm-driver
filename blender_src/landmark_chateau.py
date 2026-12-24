"""Château de Langeais. Ruled by survey stations rather than a symmetric plan.

The coordinates of the three cones, the return wing, the ridges and the gate
come from the local IGN study. Ornament is reconstructed from photographs.
The street-facing local plane is close to y=0, +x runs toward the north tower.
"""
import sys,math,random
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from landmark_arch import *
import landmark_site as Q
from landmark_gare import GLYPHS,sign


ORIGIN=(30.4,17.1,42.4)
ROT=math.atan2(14.4,-6)
# xy, shaft radius, roof drum radius, cone tip NGF, iron finial NGF
TOWERS=((-19.198,1.070,4.117,3.396,75.335,76.25),
        (11.275,-1.205,4.159,3.411,75.010,77.4),
        (28.757,-4.088,5.447,4.477,79.261,82.21))
TINT=(.949,.935,.915)
WORN=(.806,.788,.779)
SILL=(.991,.989,.984)
SOOT=(.432,.437,.455)
MOSS=(.352,.375,.327)
SLATE=(.87,.89,.92)
IRON=0x443D37


def patina(x,y,z):
    # Capillary rise at the talus, sheltered stone at the two stringcourses.
    foot=min(1.,max(0.,(4.16-z)/5.))
    bed=max(0.,1-abs(z-18.33)/.94,1-abs(z-21.07)/.56)
    return .973-.51*foot-.29*bed


def runoff(u,z,drips):
    """Distances in developed wall metres. Damp tracks narrow as they dry."""
    stain=0.
    for x,head,length,width in drips:
        t=(head-z)/length
        if 0<=t<1:
            lane=max(0.,1-abs(u-x)/(width*(1-.48*t)))
            stain=max(stain,lane*(1-t))
    return mod(patina(u,0,z),mix(1.,MOSS if z<5 else SOOT,stain*.84))


def croisee(S,x,y,z,w,h):
    """Stone cross in a cut opening. Local +Y goes into the building."""
    with S.local(x,y,z):
        tall=h>1.5
        depth=.352 if tall else .266
        rail=h*(.627 if tall else .48)
        bar=min(.184,w*.166)
        # The glass fits inside the chord even at the back of a round reveal.
        S.block(0,depth+.012,h*.5,w+.008,.024,h+.008,'leaded',.29)
        def shade(u,v,t):
            return 1-.56*max(0.,min(1.,v/depth))
        if tall:
            S.block(0,depth*.39,h*.5,bar,depth+.067,h+.018,'mineral',SILL,.034,vary=shade)
        S.block(0,depth*.42,rail,w+.018,depth+.056,bar,'mineral',SILL,.032,0,vary=shade)
        S.block(0,-.055,-.072,w+.43,.436,.158,'mineral',.88,.027,0)
        if S.low:return
        for side in (-1,1):
            # Splayed jamb, a narrow face fillet, and the rebate at the pane.
            S.prism([(side*(w*.5+u),v) for u,v in
                     ((.13,-.077),(.016,-.077),(-.057,.069),(-.057,depth),(.13,depth))],
                    -.012,h+.009,'mineral',.94,vary=shade)
            S.block(side*(w*.5+.095),-.081,h*.5,.061,.064,h,'mineral',.84,.012)
            S.block(side*(w*.5-.064),depth-.018,h*.5,.043,.045,h,'paint',0x342E2A)
        S.block(0,-.02,h+.064,w+.32,.284,.154,'mineral',.88,.023,0)
        S.block(0,-.062,h+.167,w+.49,.391,.101,'mineral',SILL,.021,0)
        S.block(0,-.028,-.197,w+.29,.242,.11,'mineral',.62,.023,0)
        if tall:
            S.block(0,-.078,h*.5,bar*.46,.055,h,'mineral',.92,.013)
            for t in (.29,.812):
                S.block(0,depth-.037,h*t,w-.074,.023,.024,'iron',0x323234)
        else:
            for side in (-1,1):
                S.beam((side*(w*.5+.169),-.142,h+.182),(0,-.142,h+.714),
                       .096,'mineral',SILL,.123)
            S.block(0,-.133,h+.685,.113,.171,.218,'mineral',.866,.017)


def street_wall(S,left,right,bottom,top,depth,holes,slots=()):
    """Break the face only where a sill sheds rain or a scupper drains."""
    cuts=list(holes)+list(slots)
    drips=[]
    if not S.low:
        for x,z,w,h in holes:
            for side in (-1,1):
                drips.append((x+side*(w*.5+.137),z,1.43+.34*side,.167))
        for x in (left+(right-left)*.345,right-4.21):
            S.block(x,-.452,18.469,.247,1.084,.178,'mineral',.712,.024,1)
            S.block(x,-.996,18.478,.138,.014,.078,'matte',0x393834)
            drips.append((x,18.36,3.98,.268))
    # Share vertices across courses. Only return the skin through the wall
    # at an exposed boundary, never between two adjacent masonry cells.
    xs={left,right}
    zs={bottom,top,17.42,18.36}
    for x,z,w,h in cuts:
        xs.update((x-w/2,x+w/2))
        zs.update((max(bottom,z),z+h))
    for x,head,length,width in drips:
        xs.update((x-width,x,x+width))
        zs.update((head,head-length))
    xs=sorted({round(x,5) for x in xs})
    zs=sorted({round(z,5) for z in zs if bottom<=z<=top})
    verts=[];faces=[];index={}
    def vertex(i,j,back):
        key=i,j,back
        if key not in index:
            index[key]=len(verts)
            verts.append((xs[i],depth if back else 0.,zs[j]))
        return index[key]
    cells=set()
    for i,(l,r) in enumerate(zip(xs,xs[1:])):
        for j,(lo,hi) in enumerate(zip(zs,zs[1:])):
            if not any(abs(l+r-2*x)<w and z<(lo+hi)/2<z+h for x,z,w,h in cuts):
                cells.add((i,j))
    for i,j in sorted(cells):
        ring=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
        front,back=[[vertex(a,b,k) for a,b in ring] for k in (0,1)]
        faces.extend([front,back[::-1]])
        for a,other in enumerate(((i,j-1),(i+1,j),(i,j+1),(i-1,j))):
            if other not in cells:
                b=(a+1)%4
                faces.append((front[a],back[a],back[b],front[b]))
    S.put(verts,faces,'stone',TINT,vary=lambda x,y,z:runoff(x,z,drips))
    for x,z,w,h in holes:croisee(S,x,0,z,w,h)


def turned_panel(S,r,lo,hi,a,b,col,zbreaks=(),res=68,drips=(),jambs=True):
    """Curved stone panel with real cut faces at each reveal."""
    if hi-lo<.001 or b-a<.0002:return
    n=max(1,int(math.ceil((b-a)*res/tau)))
    if S.low:n=max(1,n//2)
    samples=span(a,b,n)
    levels=[lo]+[z for z in zbreaks if lo+.001<z<hi-.001]+[hi]
    verts=[]; faces=[]; uv=[]; smooth=[]
    pitch=MATS['stone'][1]
    stride=n+1
    m=len(levels)*stride
    for rr in (r,r-.382):
        for z in levels:
            verts.extend((rr*sin(t),-rr*cos(t),z) for t in samples)
    for i in range(len(levels)-1):
        j=i*stride
        for k in range(n):
            l=j+k
            smooth.append(len(faces))
            faces.extend(((l,l+1,l+stride+1,l+stride),(l+m,l+stride+m,l+stride+m+1,l+m+1)))
            u0,u1=samples[k]*r/pitch,samples[k+1]*r/pitch
            v0,v1=levels[i]/pitch,levels[i+1]/pitch
            uv.extend([((u0,v0),(u1,v0),(u1,v1),(u0,v1)),None])
        if jambs:
            for p in (j,j+n):
                faces.append((p,p+m,p+stride+m,p+stride)); uv.append(None)
    for j in (0,m-stride):
        for k in range(n):
            p=j+k
            faces.append((p,p+m,p+m+1,p+1)); uv.append(None)
    S.put(verts,faces,'stone',col,uv,smooth,
          vary=lambda x,y,z:runoff(math.atan2(x,-y)*r,z,drips))


def turret_wall(S,r,z0,z1,col,holes,corbels=0):
    # Map openings to independent angular columns. Corners are true chords.
    # Duplicate stories share one reveal column.
    families={}
    for ang,z,w,h,kind in holes:
        families.setdefault((ang%tau,w),[]).append((z,h,kind))
    columns=sorted((a-math.asin(w*.5/r),a+math.asin(w*.5/r),w,windows)
                   for (a,w),windows in families.items())
    drips=[]
    breaks={8.62,13.3,15.9,17.45,18.75,20.5}
    if corbels and not S.low:
        for i in range(corbels):
            a=tau*(i+.33)/corbels
            drips.append((math.atan2(sin(a),cos(a))*r,18.34,1.21+(i*17%11)*.19,.233))
        for a,z,w,h,kind in holes:
            if kind=='slit':continue
            for side in (-1,1):
                drips.append((a*r+side*w*.5,z,1.46+side*.363,.212))
            breaks.update((z,z-1.6))
    for index,(a,b,w,windows) in enumerate(columns):
        end=columns[(index+1)%len(columns)][0]+(tau if index+1==len(columns) else 0)
        assert end>=b-.001,(a,b,end)
        turned_panel(S,r,z0,z1,b,end,col,sorted(breaks),max(68,corbels*2),drips)
        sill=z0
        for z,h,kind in sorted(windows):
            turned_panel(S,r,sill,z,a,b,col,(z-1.6,),drips=drips,jambs=False)
            sill=z+h
            with S.local(ang=(a+b)*.5):
                front=-math.sqrt(r*r-.25*w*w)
                if kind=='slit':
                    S.block(0,front+.328,z+h*.5,w+.015,.053,h+.015,'matte',0x17191B)
                    if not S.low:
                        S.block(0,front-.011,z-.021,w+.052,.09,.062,'mineral',mod(col,.69))
                else:
                    croisee(S,0,front,z,w,h)
        turned_panel(S,r,sill,z1,a,b,col,(17.45,),drips=drips,jambs=False)


def cone_trim(S,k,dr,tip):
    """Broken slate tails below the bellcast and standing seams up to the cap."""
    if S.low:return
    rng=random.Random(137+k)
    count=round(tau*(dr+.31)/.274)
    for i in range(count):
        with S.local(ang=i*tau/count):
            r=dr+rng.uniform(.324,.38)
            drop=rng.uniform(.0,.049)
            S.prism([(-r,25.162-drop),(-r,25.228-drop),(-dr-.246,25.305),
                     (-dr-.231,25.18)],-.134,.134,'slate',rng.uniform(.61,.94),0)
    for i in range(10):
        with S.local(ang=tau*(i+.22)/10):
            S.beam((0,-dr-.164,25.469),(0,-.158,tip-.347),.046,'paint',0x636975,.035)
    S.lathe(0,0,[(tip-.591,.292),(tip-.533,.288),(tip-.47,.245),(tip+.062,.076)],
            'paint',0x70747A,16)


def tower(S,k):
    x,y,r,dr,tip,fin=TOWERS[k]
    col=(WORN,TINT,1.)[k]
    name=('Tour sud','Tour médiane','Tour nord')[k]
    with S.local(x,y):
        S.section(name,'Soubassement et fruit')
        # Sloped talus and weathered water table.
        S.lathe(0,0,[(-4.,r+.496,.5),(.1,r+.288,.68),(.62,r+.219,.72),
                     (1.676,r+.152,.796),(3.36,r+.047,.91),(4.161,r,1.)],
                'damp',col,64,vary=patina)
        S.section(name,'Fût percé et croisées')
        if k==0:
            # The openings face rue Anne-de-Bretagne. The glacis and the
            # entire visible shaft from the main square are almost blind.
            holes=[(-1.203,z,.882,1.918,'window') for z in (6.28,10.48,14.61)]
        elif k==1:
            holes=[(.055,z,1.012,2.073,'window') for z in (7.341,11.413,15.364)]
            holes.extend([(-1.394,9.41,.148,.739,'slit'),(-1.394,13.928,.148,.739,'slit')])
        else:
            holes=[(-1.016,z,.912,1.885,'window') for z in (6.887,11.031,15.205)]
            holes.extend([(1.708,z,.84,1.946,'window') for z in (6.18,11.138,15.532)])
            if not S.low:
                # The lower opening above the cross-street has an iron grille.
                with S.local(ang=1.708):
                    for i in range(-2,3):
                        S.block(i*.147,-r-.013,7.153,.016,.024,1.88,'iron',IRON)
                    for z in span(6.309,7.99,7):
                        S.block(0.,-r-.02,z,.795,.026,.016,'iron',IRON)
        pieces=(37,38,47)[k]
        turret_wall(S,r,4.15,18.391,col,holes,pieces)
        S.section(name,'Mâchicoulis sculptés')
        face=r+.758
        # Set the soffit back behind the projecting lip. The carved consoles
        # carry it across open bays, leaving a dark throat between each pair.
        S.lathe(0,0,[(18.10,r-.021,.29),(18.182,r+.043,.32),(18.422,r+.044,.27),
                     (18.438,face-.149,.24),(18.473,face+.033,.59),(18.576,face+.033,.96)],
                'mineral',col,72,soft=False)
        if not S.low:
            for i in range(pieces):
                angle=tau*(i+.33)/pieces
                with S.local(ang=angle):
                    frieze(S,0,-r,17.415,.351,.802,'mineral',mod(col,.83+.035*(i%5)))
        S.section(name,'Chemin de ronde')
        apertures=[]
        n=(10,10,12)[k]
        for i in range(n):
            a=tau*(i+.064)/n
            apertures.append((a,19.696,.69,.789,'slit'))
            if not S.low:apertures.append((a+pi/n,19.762,.116,.61,'slit'))
        turret_wall(S,face,18.53,21.04,mod(col,.83 if k==0 else .96),apertures)
        S.section(name,'Couronne et tambour supérieur')
        S.lathe(0,0,[(20.912,face-.038,.68),(20.986,face+.04,.65),(21.057,face+.122,.97),
                     (21.142,face+.088,.97),(21.92,dr+.409,.9),(22.41,dr-.077,.86)],'slate',SLATE,56)
        windows=[((-.612,.13,-.372)[k],22.64,.681,1.111,'window'),(-1.979,22.55,.493,1.055,'window')]
        turret_wall(S,dr,22.031,25.126,col,windows)
        S.lathe(0,0,[(24.72,dr-.031,.51),(24.867,dr+.101,.56),(24.95,dr+.123,.87),
                     (25.15,dr+.158,.93),(25.215,dr+.274,.833)],'mineral',col,64)
        S.section(name,'Flèche, ardoises et épi')
        tip-=ORIGIN[2]
        S.lathe(0,0,[(25.156,dr+.293,.44),(25.245,dr+.311,.83),(25.465,dr+.162,.89),
                     (tip-.363,.16,.941),(tip,.055,.69)],'slate',SLATE,72)
        cone_trim(S,k,dr,tip)
        spire_cross(S,0,0,tip,fin-ORIGIN[2]-tip)


def parapet(S,x0,x1,y,col,d=.627,spacing=2.77):
    """Overhanging coursière with pierced firing apertures and carved supports."""
    nm=max(1,round((x1-x0)/spacing))
    step=(x1-x0)/nm
    ap=[]
    for i in range(nm):
        a=x0+step*(i+.5)
        ap.append((a,19.69,.631,.818))
        if i and not S.low: ap.append((a-step*.5,19.81,.119,.527))
    wall(S,x0,x1,y-d,18.396,21.039,1.12,ap,'stone',mod(col,.87),patina)
    for x,z,w,h in ap:
        S.block(x,y-d+.461,z+h*.5,w+.034,.071,h+.035,'matte',0x171719)
        if not S.low: S.block(x,y-d-.011,z-.025,w+.071,.08,.063,'mineral',mod(col,.712))
    S.block((x0+x1)*.5,y-d*.5,18.425,x1-x0,d+.087,.149,'mineral',mod(col,.62),.031,0)
    if S.low:return
    S.block((x0+x1)*.5,y-.008,18.204,x1-x0,.102,.31,'mineral',mod(col,.32))
    S.block((x0+x1)*.5,y-d,18.506,x1-x0,.171,.115,'mineral',col,.019,0)
    n=max(1,round((x1-x0)/.787))
    for i in range(n):
        x=x0+(x1-x0)*(i+.5)/n
        frieze(S,x,y,17.355,.344,d+.069,'mineral',mod(col,.81+.13*math.cos(i*13.53)))
    S.block((x0+x1)*.5,y-d-.021,21.03,x1-x0,.149,.124,'paint',0x454954,.014,0)


def chimney(S,x,y,w,d,h,angle):
    with S.local(x,y,0,angle):
        bottom=24.916 if x<-17.2 and y<6.3 or x>24. else 22.3
        for z0,z1,offset,shade in ((bottom,h-.379,0,.931),(h-.38,h-.302,.065,.69),
                                    (h-.314,h-.162,.102,.91),(h-.174,h-.075,.106,.76)):
            S.block(0,0,(z0+z1)*.5,w+offset,d+offset,z1-z0,'brick',float(shade),.026,
                    vary=lambda u,v,z:.788 if z>h-.642 else .952)
        S.block(0,0,h-.049,w+.21,d+.224,.105,'mineral',.725,.026)
        if not S.low:
            n=max(1,round(w/.56))
            for j in range(n):
                S.block(w*((j+.5)/n-.5),0,h+.011,w/n*.617,d*.682,.029,'matte',0x242525)


def stacks(S):
    S.section('Couvertures','Souches de cheminées')
    # Long-axis orientations and heights follow the individual LiDAR cap clusters.
    for x,y,w,d,h,angle in (
        (-21.03,26.45,1.777,1.02,73.41,.322),
        (-17.472,4.77,1.716,.954,74.89,1.184),
        (-19.461,-1.897,1.651,.826,74.878,-.11),
        (-9.103,4.998,1.811,.942,72.95,1.543),
        (-1.249,4.791,2.601,1.511,73.00,-.024),
        (4.146,6.434,1.841,1.015,73.0,1.542),
        (8.967,2.284,1.853,1.011,73.05,1.06),
        (13.738,-2.162,1.739,.925,73.,1.424),
        (15.107,.12,1.78,1.055,73.,1.223),
        (25.316,-1.151,1.627,.977,77.34,1.202),
        (27.407,-7.302,1.612,1.061,77.271,.279)):
        chimney(S,x,y,w,d,h-ORIGIN[2],angle)


def dormer(S,x,y,z,w,h,depth=1.5):
    """Deep stone roof lights with steep gables and small finials."""
    with S.local(x,y,z):
        shape=[(-w*.5,0),(w*.5,0),(w*.5,h),(0,h+w*.894),(-w*.5,h)]
        S.prism(shape,0,depth,'stone',.916,1)
        casement(S,0,-.196,.196,w*.536,h-.315,w>1.545,.993,.94,recess=.167)
        for k in (-1,1):
            S.beam((k*w*.52,-.082,h-.091),(0,-.082,h+w*.896),.143,'mineral',.965,.167)
            if not S.low:
                for j in range(1,5):
                    t=j/5
                    xx=k*w*.508*(1-t)
                    zz=h+w*.895*t
                    S.block(xx,-.086,zz,.232,.197,.089,'mineral',.94,.014)
        spire_cross(S,0,.021,h+w*.895,.649)


def lower_logis(S):
    """High-water staining, repointed beds and the distinctive exposed patch."""
    S.section('Logis principal','Reprises de maçonnerie et fruit sur la place')
    S.prism([(-.386,-1.3),(-.312,.387),(-.057,3.862),(-.013,4.004),
             (.21,4.004),(.21,-1.3)],-16.573,.671,'damp',(.86,.855,.844),axis=0)
    S.prism([(-.254,-1.3),(-.242,.265),(-.064,3.31),(-.019,4.31),
             (.19,4.314),(.19,-1.3)],4.421,8.678,'damp',(.916,.925,.951),axis=0)
    rng=random.Random(1491)
    # The damp wall was repointed at different times. Individual projecting
    # joints are most pronounced between the south tower and the staircase.
    if not S.low:
        for j in range(13):
            h=.222+.276*j+rng.uniform(-.041,.051)
            y=-.312+.255*(h-.387)/(3.862-.387)
            u=-15.949
            while u<-.485:
                v=min(u+rng.uniform(.276,2.4),.266)
                if rng.random()<.663:
                    S.beam((u,y,h),(v,y-.012,h+rng.uniform(-.018,.012)),
                           rng.uniform(.033,.073),'mineral',rng.uniform(.477,.786),.033)
                u=v+rng.uniform(.061,.32)
        for x in (-12.704,-7.591,-2.127):
            S.block(x,-.323,.23,.245,.073,.572,'matte',0x34362F)
    # A long exposed scar below the middle mullion, visible from rue Gambetta.
    # Ring radii vary continuously to avoid rectangular, decal-like patches.
    m=16 if S.low else 96
    def shape(t):
        c,s=math.cos(t),math.sin(t)
        x=math.copysign(abs(c)**.45,c)
        z=math.copysign(abs(s)**.595,s)
        amp=1.+.037*math.sin(5.1*t)+.021*math.sin(17*t)+rng.uniform(-.027,.023)
        return x*amp,z*amp
    points=[shape(i*tau/m) for i in range(m)]
    verts=[(-4.438,-.043,4.992)]
    cols=[(.73,.619,.461)]
    faces=[]
    for j,(scale,y,tone) in enumerate(((.86,-.065,.762),(.974,-.041,.947),(1.,-.009,1.))):
        for x,z in points:
            verts.append((-4.438+2.356*scale*x,y+rng.uniform(-.007,.005),4.992+.763*scale*z+.042*x))
            cols.append(mod((.866,.713,.522),tone*rng.uniform(.734,1.147)))
        for k in range(m):
            a=1+j*m+k;b=1+j*m+(k+1)%m
            if j:faces.append((a-m,b-m,b,a))
            else:faces.append((0,b,a))
    S.put(verts,faces,'rubble',cols)
    if S.low:return
    for x,z,w,h in [(-6.631,4.39,.161,.219),(-5.621,4.204,.473,.094),
                      (-2.67,4.294,.441,.122),(-1.954,5.356,.132,.295)]:
        S.block(x,-.001,z,w,.045,h,'rubble',(.788,.753,.615),.031,1)


def facade(S):
    S.section('Logis principal','Élévation est • grandes croisées')
    # True wing is not tangent to the central tower. Its slightly skewed face
    # stands 1.3 m back from the projecting stair shaft at x~2.
    with S.local(y=1.292,ang=-.028):
        holes=[]
        for x,w in ((-13.856,1.725),(-4.263,1.888),(-.688,.897)):
            for z,h in ((6.67,2.12),(10.895,2.164),(15.085,2.211)):
                holes.append((x,z,w,h))
        street_wall(S,-19.105,12.475,-3.93,19.865,1.429,holes)
        parapet(S,-19.136,12.553,0,TINT)
        # Cap, lower utility recess and weathered bedding stones.
        S.block(-3.281,3.916,19.722,30.585,5.911,2.529,'stone',WORN)
        lower_logis(S)
        S.section('Logis principal','Escalier en saillie')
        holes=[(2.404,7.828,.23,.628),(2.404,12.018,.23,.628),(2.404,15.46,.23,.653)]
        wall(S,.424,4.491,-1.271,-3.126,19.33,1.457,holes,'stone',WORN,patina)
        for x,z,w,h in holes: S.block(x,-1.012,z+h*.5,w+.1,.061,h+.055,'matte',0x22231F)
        parapet(S,.138,4.792,-1.274,WORN,.597,2.313)
        for side in (-1,1):
            xx=2.467+side*2.091
            S.block(xx,-.806,19.715,.385,1.771,2.487,'stone',WORN)
        pitched(S,2.44,-.392,21.05,4.998,3.168,7.528,2.375)
        spire_cross(S,2.51,-.381,28.573,.871)
        S.section('Logis principal','Grande toiture')
        pitched(S,-3.641,4.219,21.076,32.065,9.902,7.291,3.651,'slate',.83)
        if not S.low:
            for x in (-10.76,-4.762):
                with S.local(x,.22,20.94):
                    S.block(0,.266,.493,1.619,1.524,1.147,'slate',.76)
                    S.block(0,-.512,.584,.831,.051,.741,'matte',0x242629)
                    pitched(S,0,.252,1.137,1.762,1.692,.931,.434)
        S.section('Logis principal','Élévation cour • gothique flamboyant')
        with S.local(0,8.919,ang=pi):
            holes=[]
            for x,w in ((-5.342,1.779),(-1.865,.942),(5.819,1.898)):
                for z in (8.199,11.393,14.632,17.866):
                    holes.append((x,z,w,1.937))
            wall(S,-12.38,18.036,0,-1.049,21.109,1.063,holes,'stone',.98,patina)
            for x,z,w,h in holes:
                casement(S,x,0,z,w,h,w>1.12,.728,SILL)
            for x in (-5.342,-1.865,5.819): dormer(S,x,-.195,20.558,2.316 if x!=-1.865 else 1.556,2.159,3.1)
            eaves(S,-12.38,18.036,0,21.035,.943)
            for z in [10.947,14.172,17.409]:
                S.block(2.871,-.04,z,26.582,.138,.077,'mineral',.826,.018,0)
    for k,(x,y,r,tip) in enumerate(((-9.148,11.061,2.096,29.872),(9.928,10.184,2.116,28.716),
                                     (26.065,4.346,2.139,29.663))):
        S.section('Façade sur cour','Tourelle d’escalier '+str(k+1))
        with S.local(x,y,ang=pi):
            S.lathe(0,0,[(1.654,r+.115,.7),(7.941,r+.122,.871),(8.163,r,.965),
                         (20.88,r,.949),(21.043,r+.076,.871)],'stone',.981,14,phase=pi/14,soft=False)
            S.lathe(0,0,[(21.047,r+.168,.77),(21.254,r+.126,.983),(tip,.096,.859)],'slate',SLATE,14,
                    phase=pi/14,soft=False)
            spire_cross(S,0,0,tip,1.059)
            for z in (9.312,12.642,15.742,18.642):
                casement(S,0,-r-.161,z,.601,1.046,False,.71,.887,transom=False,recess=.133)
            # The openings spiral up the stair, leaving the raised door clear.
            with S.local(ang=(.647,-.732,.694)[k]):
                courtyard_door(S,0,-r-.058,7.263,k)


def return_wing(S):
    S.section('Aile sud','Logis en retour')
    # The return is skewed by 18°, it is not orthogonal to the main ridge.
    with S.local(*Q.C.uv(Q.W.x,Q.W.y),ang=1.894):
        width=24.177
        S.block(width/2-2.116,3.101,8.88,width-3.85,3.174,23.364,'stone',WORN)
        holes=[(x,z,1.783,1.95) for x in (4.219,10.997,17.281) for z in (8.255,11.455,14.617,17.842)]
        wall(S,-.982,width,-4.732,-3.046,21.059,1.152,holes,'stone',.956,patina)
        for x,z,w,h in holes:casement(S,x,-4.732,z,w,h,True,.765,SILL)
        for x in (4.219,10.997,17.281):dormer(S,x,-4.875,20.593,2.622,2.493,3.03)
        eaves(S,-1.,width,-4.741,21.073,.928)
        for z in (10.91,14.136,17.375):
            S.block(width*.5,-4.754,z,width,.148,.08,'mineral',.902,.013,0)
        with S.local(width,4.756,ang=pi):
            openings=[(7.23,z,1.843,2.025) for z in (7.597,11.326,15.036)]
            wall(S,0,width+1.544,0,-3.043,20.799,.978,openings,'stone',TINT,patina)
            for x,z,w,h in openings:casement(S,x,0,z,w,h,True,.89,SILL)
            parapet(S,0,width+1.413,0,TINT)
        with S.local(width,0,ang=pi/2):
            # The five pierced bays of the gallery end on the elevated rose terrace.
            S.block(0,.419,5.209,9.483,.984,12.969,'stone',.972,vary=patina)
            S.block(0,2.045,11.538,9.364,4.237,.316,'mineral',.741)
            S.block(0,3.821,13.787,9.364,.468,4.768,'rubble',.552)
            S.block(0,1.991,16.392,9.338,4.098,.361,'stone',.713)
            for j in range(5):
                x=(j-2.)*1.578
                pointed_wall(S,x,.411,11.686,1.578,1.027,3.07,3.966,4.664,.969,'stone',.978,9)
                if not S.low:
                    archivolt(S,x,-.092,14.756,1.027,.896,.131,.126,'mineral',.889,8,.01)
                    for side in (-1,1):
                        S.block(x+side*.573,-.101,13.21,.121,.133,3.089,'mineral',.867,.018)
            for side in (-1,1):
                S.block(side*4.344,.413,14.033,.923,.972,4.766,'stone',.968,vary=patina)
            wall(S,-4.743,4.739,-.073,16.213,20.678,.988,(),'stone',.972,patina)
            parapet(S,-4.839,4.845,-.073,TINT)
            S.block(0,.54,21.773,1.809,2.328,1.68,'stone',TINT)
            casement(S,0,-.813,21.212,.741,1.203,False,.434,.837,transom=.514,recess=.143)
            pitched(S,0,.864,22.591,2.467,3.637,4.468,1.217)
            spire_cross(S,0,.864,27.046,1.137)
            if not S.low:
                for side in (-1,1):
                    S.block(side*.58,-.631,22.418,.099,.098,.63,'mineral',.873,.011)
                    S.block(side*.58,-.669,22.172,.169,.153,.127,'mineral',.833,.016)
                    S.block(side*.651,-.667,21.553,.087,.089,.641,'mineral',.927,.016)
        pitched(S,width*.5,0,21.073,width+.844,10.913,7.383,3.716,'slate',.83)


def gatehouse(S):
    S.section('Châtelet','Portes cochère et piétonne')
    # Gate front approximates y=-3.6 at x=17 and rotates 5.4° more than the logis.
    with S.local(17.,-3.59,ang=-.096):
        S.block(1.521,4.211,.29,15.624,8.408,8.744,'stone',TINT,vary=patina)
        # A higher rear vault clears the rising flight to the courtyard.
        pointed_wall(S,0,2.18,4.623,3.588,2.857,2.256,3.88,4.403,4.36,'stone',.998,16)
        pointed_wall(S,0,6.372,4.623,3.588,2.857,3.939,5.567,5.761,4.072,'stone',.993,16)
        S.block(-3.151,4.203,6.809,2.736,8.409,4.459,'stone',.993)
        S.block(2.344,4.113,7.901,1.119,8.25,2.26,'stone',.981)
        S.block(6.155,4.205,6.803,6.516,8.406,4.453,'stone',TINT)
        # Open vaulted arch to the courtyard, steps rising toward the courtyard grade.
        S.block(0,3.44,4.491,3.052,7.14,.287,'mineral',mod(TINT,.72))
        S.block(2.365,2.632,4.507,1.235,5.454,.268,'mineral',.742)
        S.block(2.362,1.255,5.728,1.126,.238,2.202,'oak',.326)
        if not S.low:
            archivolt(S,0,-.04,6.879,2.849,1.621,.207,.148,'mineral',SILL,12,.006)
            for k in (-1,1): S.block(k*1.516,-.047,5.745,.182,.153,2.339,'mineral',.989,.014)
            for i in range(14):
                top=4.649+2.644*(i+1)/14
                y=4.612+(i+.5)*3.791/14
                S.block(0,y,(4.56+top)*.5,2.939,.272,top-4.56,'mineral',.834,.012,0)
            for side in (-1,1):
                # Open oak leaves and forged straps just inside the arch.
                S.block(1.342*side,.911,6.08,.121,1.442,2.916,'oak',.43,.017)
                for zz in (5.226,6.534,7.174):
                    S.block(1.266*side,.912,zz,.037,1.376,.086,'iron',0x362E2B)
                S.beam((side*1.319,4.542,5.609),(side*1.319,8.386,8.257),.069,'iron',IRON,sides=8)
                for t in (0.,.333,.667,1.):
                    S.block(side*1.351,lin(4.642,8.29,t),5.115+2.647*t,.041,.046,.928,'iron',IRON)
                S.block(side*1.524,8.418,8.018,.204,.189,1.236,'mineral',SILL,.019)
            archivolt(S,0,8.44,8.562,2.862,1.621,.211,.216,'mineral',SILL,12,.006)
        else:
            S.block(0,6.514,1.391,2.94,3.807,.203,'mineral',.823,skew=2.644/3.791)
        S.section('Châtelet','Rainures de flèches et fenêtres')
        holes=[(-.159,10.48,1.126,2.183),(-.159,14.875,1.126,2.13),
               (4.486,10.494,1.743,2.203),(4.486,14.817,1.743,2.172)]
        slots=[(a,8.715,.327,4.404) for a in (-1.568,1.578,2.774)]
        street_wall(S,-5.529,10.113,9.009,19.281,1.531,holes,slots)
        for x,z,w,h in slots:
            S.block(x,.304,z+h*.5,w+.008,.077,h+.182,'stone',.312)
            S.block(x,0,z+h+.076,w+.224,.15,.162,'mineral',.997,.013)
            for side in (-1,1):
                S.block(x+.201*side,-.013,z+h*.5,.105,.148,h,'mineral',.956,.013)
        S.block(.022,-.043,8.704,3.384,.277,.145,'mineral',.812,.019,0)
        S.block(1.617,4.113,15.415,15.047,5.746,10.289,'stone',.934)
        S.block(1.617,2.834,9.643,15.047,3.179,1.287,'stone',.934)
        for x,w in ((-3.815,4.173),(5.456,7.381)):
            S.block(x,5.656,9.643,w,2.603,1.287,'stone',.934)
        with S.local(0,8.39,ang=pi):
            rear=[(a,z,.797 if a<0 else 1.323,1.664) for a in (-3.277,-5.045,2.863)
                  for z in (8.66,11.75,14.97,18.015)]
            wall(S,-10.387,4.496,0,9.024,21.039,1.694,rear+[(0,9.01,3.518,1.237)],'stone',.913,patina)
            for x,z,w,h in rear:casement(S,x,0,z,w,h,w>1.,.693,.939)
            for x in (-3.277,-5.045,2.863):
                dormer(S,x,-.114,20.664,1.597,2.059,2.97)
        parapet(S,-4.621,10.896,0,.968,.711,2.533)
        S.section('Châtelet','Toit en pavillon')
        pitched(S,2.14,4.099,21.046,13.518,9.783,9.434,4.57,'slate',SLATE)
        for x in (-.039,4.319):spire_cross(S,x,4.1,30.371,1.625)
        drawbridge(S)


def chain(S,a,b,slack=0.):
    p,q=Vector(a),Vector(b)
    length=(q-p).length
    count=max(1,round(length/.195))
    d=(q-p).normalized()
    u=d.cross(Vector((1,0,0))).normalized()
    w=u.cross(d)
    def center(t):
        v=p.lerp(q,t)
        v.z-=4.*t*(1-t)*slack
        return v
    if S.low:
        S.beam(a,b,.039,'iron',IRON)
        return
    # Low-profile interlocked links. An elliptical centreline makes the silhouettes
    # legible when the player parks immediately below the gate.
    for i in range(count):
        c=center((i+.5)/count)
        ax=u if i%2 else w
        bend=(center((i+1)/count)-center(i/count)).normalized()
        r=.57*length/count
        verts=[]
        faces=[]
        n,k=8,4
        normal=bend.cross(ax).normalized()
        for th in span(0,tau,n,False):
            t=c+r*math.cos(th)*bend+.042*math.sin(th)*ax
            perp=(.042*cos(th)*bend+r*sin(th)*ax).normalized()
            verts.extend(tuple(t+.0127*(cos(v)*perp+sin(v)*normal)) for v in span(0,tau,k,False))
        for j in range(n):
            a1=j*k; a2=((j+1)%n)*k
            faces.extend((a1+l,a1+((l+1)%k),a2+((l+1)%k),a2+l) for l in range(k))
        S.put(verts,faces,'iron',IRON,smooth=range(len(faces)))


def drawbridge(S):
    S.section('Pont-levis','Tabliers, flèches de chêne et chaînes')
    for x,w in ((.002,3.207),(2.388,1.107)):
        y=-4.372
        S.block(x,y*.5,4.541,w,-y,.152,'oak',.556,.025,1)
        for off in (-.402,0,.402):
            S.block(x+off*w,y*.5,4.375,.15,-y,.222,'oak',.508,.013,1)
        if not S.low:
            for i in range(23):
                S.block(x,(i+.5)*y/23,4.613,w*.991,-y/23-.005,.048,'oak',
                        float(.692+.094*math.sin(19.331*i)),.006,0)
            for off in (-1,1):
                S.beam((x+off*w*.46,y+.13,4.36),(x-off*w*.46,-.08,4.36),.128,'oak',.633,.155)
                S.block(x+off*w*.478,y*.5,4.608,.069,-y,.175,'iron',IRON)
        S.block(x,y+.046,4.501,w+.069,.112,.324,'iron',IRON)
    for x in (-1.568,1.578,2.774):
        a=(x,.353,8.922)
        b=(x,-4.145,9.722)
        S.beam(a,b,.252,'oak',.598,.234)
        S.block(x,-.037,8.949,.318,.341,.389,'iron',IRON,.041)
        S.block(x,-3.96,9.683,.268,.133,.277,'iron',IRON,.014)
        chain(S,(x,-3.94,9.55),(x,-3.929,4.548))
        chain(S,(x,-.06,5.737),(x,-3.929,5.682),.212)


def entrance_panel(S):
    """The small red sign on the stone stair, observed on 27 June 2026.

    Lettering drawn by hand in metric strokes. Fine print changes over time.
    The simplified panel deliberately omits tariffs, opening hours and logos.
    """
    S.section('Pont-levis','Panneau d’entrée et modénature du palier')
    if S.low:return
    GLYPHS.update({
        'H':[[[0,0],[0,10]],[[0,5],[6.81,5]],[[6.81,0],[6.81,10]]],
        'Â':GLYPHS['A']+[[[1.055,11.38],[3.5,13.43],[5.945,11.38]]],
        'É':GLYPHS['E']+[[[1.653,11.38],[4.545,13.62]]],
    })
    # Four edges of the rebated stair moulding turn into the horizontal
    # course beneath the upper landing. Truncate the part hidden by the sign.
    for j,(r,c) in enumerate(((.042,.415),(.018,.902),(.014,.632))):
        y=-15.811-j*.009
        shift=.037*j
        for k in range(10):
            x=14.477+k*.326-shift
            z=1.328+.139*k+shift
            if k<9:
                S.block(x+.163,y,z,.331,.033,r,'mineral',c)
                S.block(x+.326,y,z+.071,r,.033,.146,'mineral',c)
            else:
                S.block((x+19.536)*.5,-15.827-.006*j,z,19.536-x,.032,r,'mineral',c)
    with S.local(9.448,-12.235,ang=-.388):
        for j,(r,c) in enumerate(((.041,.529),(.019,.921),(.014,.698))):
            shift=.037*j
            for idx in range(8):
                x=5.991-idx*.356-shift
                h=1.328-.139*idx+shift
                S.block(x-.178,-1.323-.008*j,h,.365,.035,r,'mineral',c)
                S.block(x-.355,-1.323-.008*j,h-.069,r,.035,.146,'mineral',c)
    # Large weathered facing blocks and narrow cream joints seen at close range.
    rand=random.Random(38491)
    for j in range(3):
        h=2.616+j*.275
        x=14.439
        while x<19.59:
            span=min(19.598-x,rand.uniform(.448,.996))
            if span>.08:
                S.block(x+span*.5,-15.812,h,span-.011,.021,.262,'stone',
                        mod((.744,.676,.611),rand.uniform(.659,1.096)),.009,1)
            x+=span
    red=0xB51426
    white=0xF9EEE2
    dark=0x4A3938
    with S.local(15.388,-15.881,1.682):
        for z in (-.591,.591):
            S.block(0,.044,z,.342,.061,.041,'iron',0x584345)
        S.block(0,.009,.0,.464,.045,1.366,'paint',0x512A28,.027,1)
        S.block(0,-.015,.0,.459,.028,1.367,'paint',red,.017,1)
        for side in (-1,1):
            for z in (-.641,.641):
                S.beam((side*.192,-.041,z),(side*.192,-.026,z),.015,'iron',0xBCACA7,sides=8)
        sign(S,'CHÂTEAU',0.,-.032,.475,.329,.049,white,.069,gap=2.35)
        sign(S,'DE',0.,-.032,.398,.072,.036,white,.069)
        sign(S,'LANGEAIS',0.,-.032,.303,.361,.057,white,.064,gap=2.57)
        for f in (-1.,1.):
            S.block(f*.146,-.032,.417,.093,.003,.004,'matte',white)
        S.block(0.,-.032,-.065,.436,.008,.306,'matte',white,.009,1)
        sign(S,'ENTRÉE',.013,-.039,-.047,.298,.05,dark,.082)
        for v in (-1.,1.):
            S.beam((-.12,-.039,-.135),(-.068,-.039,-.135+.037*v),.009,'matte',red)
        S.block(-.018,-.039,-.135,.207,.007,.01,'matte',red)
        S.block(0.,-.033,-.473,.307,.009,.211,'matte',white,.006,1)
        sign(S,'LANGEAIS',0.,-.04,-.519,.223,.031,dark,.087)
        S.block(0.,-.041,-.425,.234,.006,.005,'matte',red)
        for x,h in [(-.058,.044),(0.,.068),(.058,.044)]:
            S.block(x,-.041,-.425+h*.5,.033,.007,h,'matte',red)


def stair_arch(S,side,arc):
    """Individual projecting voussoirs along the two faces of the arch."""
    if S.low:return
    arr=np.array(arc)
    xs=span(-1.535,1.535,15)
    for j,(x0,x1) in enumerate(zip(xs,xs[1:])):
        x0+=.007;x1-=.007
        y0,y1=np.interp((x0,x1),arr[:,0],arr[:,1])
        ring=[(x0,y0-.012),(x1,y1-.012),(x1*1.122,y1+.249),(x0*1.122,y0+.249)]
        a,b=sorted((side*2.311,side*2.394))
        S.prism(ring,a,b,'mineral',.456+.049*math.cos(j*11.11),1)
    for x in (-1.691,1.677):
        for j in range(7):
            S.block(x,side*2.353,1.609-.269*j,.289,.067,.259,
                    'mineral',.476+.054*math.sin(1.63*j),.012,1)


def stair(S):
    S.section('Pont-levis','Pile et escalier sur arche')
    # The masonry stairs turn through an oblique angle from the plaza into the gate.
    S.block(17.612,-8.938,1.967,5.839,2.462,5.271,'stone',WORN,.117,vary=patina)
    S.block(17.612,-8.923,4.56,5.917,2.571,.136,'mineral',.752,.022)
    for x in (14.874,20.291):
        S.lathe(x,-8.466,[(-.665,.619,.605),(3.516,.624,.719),(3.588,.788,.719),
                           (3.718,.829,.85),(3.816,.852,.76),(3.865,.896,.81),
                           (4.04,.941,.803),(4.135,1.012,.906),(4.24,1.057,.954),
                           (4.853,1.058,.913),(4.967,1.113,.733),(5.043,1.122,.731)],'stone',WORN,24)
        S.lathe(x,-8.466,[(5.019,1.157,.619),(5.086,1.173,.855),(5.128,1.115,.791)],'mineral',WORN,24)
        if not S.low:
            for h,r in ((3.598,.805),(3.816,.871),(4.048,.989),(4.227,1.063),
                        (4.494,1.068),(4.743,1.068),(4.948,1.092)):
                S.lathe(x,-8.466,[(h-.028,r-.045,.72),(h-.021,r,.727),
                                  (h+.016,r,.998),(h+.027,r-.048,.956)],'mineral',.691,24)
    S.block(17.003,-14.552,.865,5.156,2.514,3.67,'stone',WORN,.021,vary=patina)
    S.block(16.93,-14.48,2.697,4.984,2.402,.119,'mineral',.724,.015)
    S.prism([(14.331,-14.881),(14.612,-15.255),(14.927,-15.107),(14.927,-13.293),
             (14.331,-13.21)],-.821,2.763,'mineral',.741)
    S.block(17.003,-15.521,2.873,5.231,.573,.821,'stone',WORN,.022)
    S.block(17.003,-15.521,3.301,5.292,.647,.113,'mineral',.531,.025)
    # Upper flight.
    with S.local(17.003,-11.866,ang=pi/2):
        # A shallow segmental arch supports the steps and leaves the lawn visible below.
        arc=[(-1.535,1.734),(-1.157,1.946),(-.55,2.121),(0,2.188),(.55,2.121),(1.157,1.946),(1.535,1.734)]
        section=[(-1.831,-1.392),(-1.535,-1.392)]+arc+[(1.535,-1.392),(1.901,-1.392),(1.901,4.57),(-1.831,2.694)]
        S.prism(section,-2.344,2.334,'stone',mod(WORN,.768),1)
        n=11
        for k in range(n):
            t=(k+.5)/n
            x=lin(-1.82,1.9,t)
            h=lin(2.764,4.619,(k+1)/n)
            S.block(x,0,h-.132,3.727/n,4.121,.262,'mineral',.815,.013,1)
        for side in (-1.,1.):
            j=side*2.264
            stair_arch(S,side,arc)
            shape=[(-1.886,2.504),(1.96,4.401),(1.96,5.163),(-1.886,3.312)]
            S.prism(shape,j-.223,j+.223,'stone',WORN,1)
            for idx in range(7):
                a,b=(lin(-1.922,1.982,q/7) for q in (idx+.006,idx+.994))
                za,zb=(lin(3.303,5.189,q/7) for q in (idx+.006,idx+.994))
                S.beam((a,j,za),(b,j,zb),.531,'mineral',.451+.051*math.sin(5.383*idx),.129)
            if not S.low:
                for k in range(n):
                    x=lin(-1.862,1.922,(k+.5)/n)
                    z=lin(2.613,4.514,(k+.5)/n)
                    S.block(x,j+side*.219,z,.373,.046,.078,'mineral',.894)
                    S.block(x+.162,j+side*.219,z+.086,.065,.047,.205,'mineral',.857)
    # Lower oblique flight runs from the south side of the plaza to the landing.
    with S.local(9.448,-12.235,ang=-.388):
        n=16
        for i in range(n):
            x=(i+.5)*5.679/n
            top=.382+2.356*(i+1)/n
            S.block(x,0,top*.5-.416,5.687/n,2.247,top+.779,'stone',WORN)
            S.block(x-.018,0,top-.037,5.723/n,2.339,.078,'mineral',.83,.012,1)
        for side in (-1.,1.):
            j=side*1.151
            S.prism([(0,-.799),(5.846,-.799),(5.846,3.329),(0,1.012)],j-.166,j+.166,'stone',WORN,1)
            for idx in range(11):
                a,b=(lin(-.024,5.837,q/11) for q in (idx+.008,idx+.992))
                za,zb=(lin(1.028,3.385,q/11) for q in (idx+.008,idx+.992))
                S.beam((a,j,za),(b,j,zb),.433,'mineral',.491+.066*math.sin(5.383*idx),.118)
            if not S.low and side>0:
                for k in range(n):
                    x=(k+.5)*5.67/n
                    z=.344+(k+.5)*2.331/n
                    S.block(x,j+side*.17,z,.373,.046,.074,'mineral',.889)
                    S.block(x+.148,j+side*.17,z+.077,.059,.046,.201,'mineral',.864)


def courtyard_door(S,x,y,z,k):
    """Late Gothic carved stone portals, wood, strap hinges and a grilled light."""
    with S.local(x,y,z):
        w=1.054 if k!=1 else 1.228
        height=2.045
        S.block(0,.028,1.034,w+.244,.224,2.127,'mineral',.471,.047,1)
        S.block(0,-.093,1.047,w,.069,2.113,'oak',(.697,.334,.294) if k!=1 else (.374,.299,.247),.021,1)
        if S.low:return
        for side in (-1,1):
            for i,(r,d,h,c) in enumerate(((.068,.183,.192,.914),(.193,.126,.266,.871),(.293,.054,.095,.977))):
                S.block(side*(w*.5+r),-.114,height*.5,d,h,height,'mineral',float(c),.019)
            S.block(side*(w*.5+.112),-.159,.188,.355,.359,.447,'mineral',.782,.029)
            for i in range(3):
                S.block(side*(w*.5+.115),-.158,height-.187+.077*i,.331-i*.042,.39-i*.031,.054,'mineral',.919,.014)
            for offset in (0.,.157,.279):
                # Ogee hood mould, modelled as a bowed stone rib.
                path=[(side*(w*.5+offset),-.193,height-.088),(side*(w*.465+offset*.87),-.193,height+.074),
                      (side*(w*.364+offset*.76),-.193,height+.156),(side*(w*.213+offset*.56),-.193,height+.203),
                      (side*(w*.103+offset*.3),-.193,height+.28+offset*.47),(0.,-.193,height+.45+offset)]
                for a,b in zip(path,path[1:]):
                    S.beam(a,b,.091,'mineral',SILL,.143)
            for j in range(3):
                S.block(side*(.173+j*.057),-.177,height+.478+j*.113,.077,.131,.148,'mineral',.852,.016)
        S.block(0,-.113,2.124,w+.04,.195,.188,'mineral',.86,.02)
        S.block(0,-.176,2.884,.147,.207,.456,'mineral',.934,.018)
        S.block(0,-.176,2.916,.436,.179,.137,'mineral',.934,.013,0)
        S.block(0,-.251,.04,w+.208,.473,.101,'mineral',.795,.011,0)
        for i in range(6):
            for j in range(7):
                if i in (2,3) and j in (4,5):continue
                dx=(i-2.5)*w/6.5
                S.block(dx,-.133,.263+j*.267,.049,.043,.049,'iron',0x342A26,.007,1)
        S.block(0,-.137,1.526,.348,.09,.459,'iron',0x44332C,.017)
        S.block(0,-.187,1.526,.267,.029,.354,'matte',0x232528)
        for dx in (-.089,0,.089):
            S.block(dx,-.205,1.526,.012,.014,.375,'iron',0x6B5543)
        for dz in (-.126,0,.126):
            S.block(0,-.206,1.526+dz,.261,.017,.013,'iron',0x705D50)
        S.block(-.446,-.184,1.033,.087,.102,.164,'bronze',0x695237,.017)


def moat_grade():
    """Cache only the nearby draped turf. Input is the generated game terrain."""
    cache=QA/'landmark_moat_grade.npy'
    if not cache.is_file():
        source=ROOT/'data'/'work'/'terrain.npy'
        grid=np.load(source,mmap_mode='r')
        # EN [-5.5, 65.5] × [-25.5, 62.5] at 1 m, north up.
        np.save(cache,grid[1437:1526,1494:1566].copy())
    q=np.load(cache)
    def sample(x,y):
        e,n=Q.C.xy(x,y)
        a,b=e+5.5,62.5-n
        i,j=int(a),int(b)
        s,t=a-i,b-j
        h=lin(lin(q[j,i],q[j,i+1],s),lin(q[j+1,i],q[j+1,i+1],s),t)
        return float(h)-ORIGIN[2]
    return sample


def frontage(S):
    """The grass verge and slender grilles are broken at the lower stair."""
    z=moat_grade()
    rng=random.Random(3107)
    for k,path in enumerate(Q.MARGINS):
        S.section('Abords','Fossé sec · '+('bord sud' if k==0 else 'bord nord'))
        height=.722
        for a,b in zip(path,path[1:]):
            length=math.dist(a,b)
            n=max(2,round(length/(1.663 if S.low else .658)))
            m=4 if S.low else 12
            verts=[];faces=[];shades=[]
            for j in range(n+1):
                x,y=lin(a[0],b[0],j/n),lin(a[1],b[1],j/n)
                inside=1.896-.029*x if k==0 else -2.937
                for i in range(m+1):
                    v=lin(y+.017,inside,i/m)
                    h=z(x,v)+.061
                    q=.675+.144*math.sin(1.462*x+.465*v)+.089*math.cos(.711*x-1.855*v)
                    if i==0: q*=.764
                    if i>=m-1:q*=.722
                    shades.append(mod((.888,.877,.834),q))
                    verts.append((x,v,h))
                    if i and j:
                        p=(m+1)*j+i
                        faces.append((p-m-2,p-1,p,p-m-1))
            S.put(verts,faces,'meadow',shades,smooth=range(len(faces)))
            count=max(1,round(length/1.49))
            for j in range(count):
                x,y=lin(a[0],b[0],j/count),lin(a[1],b[1],j/count)
                u,v=lin(a[0],b[0],(j+1)/count),lin(a[1],b[1],(j+1)/count)
                h=z(x,y);t=z(u,v)
                # Low limestone sill and gathered iron uprights.
                S.beam((x,y,h+.033),(u,v,t+.033),.157,'mineral',.627,.193)
                S.beam((x,y,h+height),(u,v,t+height),.033,'paint',0x676E68,.036)
                S.block(x,y,h+.346,.047,.063,.804,'paint',0x545E5C,.007)
                if S.low:continue
                S.beam((x,y,h+.174),(u,v,t+.174),.026,'paint',0x68706B,.029)
                for f in span(.103,.896,7):
                    sx,sy,sz=lin(x,u,f),lin(y,v,f),lin(h,t,f)
                    S.block(sx,sy,sz+.433,.017,.021,.576,'paint',0x6A7068)
                S.block(x,y,h+.757,.073,.074,.059,'iron',0x59645C,.011)
                if (j+k)%2==0:
                    S.lathe(x,y,[(h-.1,.083),(h+.058,.083),(h+.091,.068),(h+.637,.064),
                                      (h+.691,.081),(h+.739,.078),(h+.775,.043)],'iron',0x353934,8)
            if S.low:continue
            for i in range(round(length*10)):
                t=rng.random()
                x=lin(a[0],b[0],t);y=lin(a[1],b[1],t)+rng.uniform(.134,3.519)
                if k==0 and x>7.149 and y>-6.612:continue
                h=z(x,y)+.034
                for j in range(4):
                    phi=rng.uniform(0,tau)
                    dx,dy=cos(phi),sin(phi)
                    r=rng.uniform(.032,.114)
                    z1=h+rng.uniform(.096,.227)
                    verts=[(x-dy*.02,y+dx*.02,h),(x+dy*.018,y-dx*.018,h),
                           (x+dx*r,y+dy*r,z1),(x+dx*r*.58,y+dy*r*.58,z1-.035)]
                    shade=rng.choice((0x839254,0x737F3C,0x718239,0x9E9F5E,0x657835))
                    S.put(verts,[(0,1,2),(0,2,3)],'matte',shade)
                if rng.random()<.329:
                    S.block(x+dx*r,y+dy*r,z1,.041,.041,.029,'matte',0xDDD8B5)
        x,y=path[-1]
        S.block(x,y,z(x,y)+.349,.058,.062,.794,'paint',0x4F5552)


def build(low):
    # The castle stone courses are visibly lower than the bridge's concrete facing.
    MATS['stone']=(MATS['stone'][0],5.83,*MATS['stone'][2:])
    S=Scene('chateau',low)
    with S.local(ang=ROT):
        for i in range(3):tower(S,i)
        facade(S)
        return_wing(S)
        stacks(S)
        gatehouse(S)
        stair(S)
        entrance_panel(S)
        frontage(S)
    return S.write({'nom':'Château de Langeais','originLocalENU':ORIGIN,
                    'yaw':0.,'facade_angle_rad':ROT,'towers_local':TOWERS,
                    'main_gate_EN':list(Q.B.xy(0,0)),'threshold_NGF':47.049})


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--lod-only' not in args: build(False)
    if '--hero-only' not in args: build(True)
