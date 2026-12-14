"""Collège Marie-Amélie LE FUR, formerly Collège du Champ de la Motte.

The linked classroom bars, administration, tensile canopy, half-round court
roof, dining wing, apartments and courtyard are editable independent parts.
Look along the positive F.Y axis from the playground to face Avenue des Mistrais.
"""
from landmarks_school import *
from landmark_jardins import bough
import random
from pavillon import Quartier  # lettering and local ground materials

WARM=(1.,.945,.849)
PALE=(.972,.993,1.)
ZINC=0x9CA8AE
TITLE=0x333C4E
GREEN=0x526561


def accueil(S):
    """The north face seen across the taxi stand.

    Opening positions fitted to the ends of the LiDAR wall. Panel joints,
    reveals and the widths of mullions are estimates from external views.
    The two blind bays sit together, to the left of the glazed doors.
    """
    base=87.221
    pitch=(91.46-base)/5
    head=base+3*pitch
    bays=[(-13.69,-11.902,0),(-11.49,-9.708,0),(-7.474,-4.785,3),(-3.859,-2.015,2)]
    # Set the masonry behind the cladding. Each opening cuts through both.
    u=-23.14
    for a,b,n in bays+[(.42,0,0)]:
        box(S,u,a,.004,.393,86.22,head,'beton',.702)
        u=b
    box(S,-23.14,.42,.004,.393,head,90.324,'beton',.711)
    box(S,-23.14,.42,.004,.393,86.216,base,'beton',.64)
    if S.low:
        for a,b,n in bays:
            glare(S,a,b,.095,base,head,'glass' if n else 'paint',0x3e4947 if n else 0x9b9f97)
        return
    S.section('01 · Avenue des Mistrais','Panneaux, baies et volets roulants')
    # Layout follows the junctions of the five courses with the rails
    # above each blind. Keep a narrow shadow gap in front of the backing.
    widths=[-23.14,-21.32,-15.783,-13.69,-11.902,-11.49,-9.708,-7.474,-4.785,-3.859,-2.015,.42]
    rand=random.Random(3108)
    for x0,x1 in zip(widths,widths[1:]):
        n=max(1,round((x1-x0)/.91))
        for i in range(n):
            a=lin(x0,x1,i/n);b=lin(x0,x1,(i+1)/n)
            for k in range(5):
                if k<3 and any(l<=a+.01 and b-.01<=r for l,r,_ in bays):continue
                z=base+pitch*k
                c=mod(0xf8ecd6,rand.uniform(.936,1.04))
                S.block((a+b)*.5,-.018,z+pitch*.5,b-a-.011,.078,pitch-.012,'crepi',c,.003,1,
                        vary=lambda _x,_y,_z: .66 if _z<87.3 else (.809 if _z>91.44 else .99))
    S.block(-11.36,-.049,91.47,23.634,.166,.065,'iron',0xb7b6ac)
    for x,d in [(-21.34,.138),(-15.776,.064)]:
        gutter(S,x,-.087-d*.5,87.315,91.33,0xbcc0bc,d)
        S.block(x,-.084,91.392,d+.046,.188,.127,'iron',0xbdbeb7)
        S.block(x,-.077,87.45,d+.058,.245,.47,'iron',0x797970,.011)
    for a,b,n in bays:
        w=b-a;x=(a+b)*.5;h=head-base
        S.block(x,.127,head-.029,w+.126,.419,.065,'paint',0xd3cbb8,.008)
        S.block(x,.079,base+.075,w+.009,.314,.152,'beton',.965)
        for t in (a+.029,b-.029):
            S.block(t,.088,base+h*.5,.063,.315,h,'crepi',0xd2c7af)
            S.block(t,.169,base+h*.5,.083,.086,h-.143,'paint',0x928976)
        if not n:
            # Profiled shutters immediately behind the projecting lintel.
            S.block(x,.213,base+h*.5,w-.096,.057,h-.086,'paint',0xb1b1a3)
            for j in range(43):
                p=base+.106+(h-.14)*j/43
                glare(S,a+.056,b-.056,.176,p,p+.009,'matte',0x767a71)
            S.block(x,.164,base+.152,w-.089,.066,.081,'paint',0x7d8178)
            S.block(x,.157,head-.124,w-.086,.112,.166,'paint',0x888576)
            continue
        # Tall frames, return at the jamb, paired horizontal kick rails.
        c=0xc4b8a2
        S.block(x,.352,base+h*.5,w,.034,h,'matte',0x1e2725)
        for j in range(n):
            l=a+.057+j*(w-.114)/n;r=a+.057+(j+1)*(w-.114)/n
            col=(0x505d5e,0x444f4e,0x454947)[j]
            z0=base+.122
            for z1,tint in [(base+.797,0x1d2829),(base+1.86,0x455042),(head-.127,col)]:
                p=mod(tint,.732);q=mod(tint,1.143)
                S.put([(l,.244,z0),(r,.244,z0),(r,.244,z1),(l,.244,z1)],[(0,1,2,3)],'glass',[p,p,q,q])
                z0=z1
            if j:S.block(l,.184,base+h*.5,.091,.133,h-.076,'paint',c)
            for k in range(4):
                t=l+(r-l)*(.13+.241*k)
                glare(S,t,t+.048,.231,base+1.312,base+1.338,'matte',0xc2ceb7)
        for u in (a+.087,b-.087):
            S.block(u,.19,base+h*.5,.089,.129,h-.134,'paint',c)
        for z in (base+.169,base+.792,head-.128):
            S.block(x,.183,z,w-.088,.14,.086,'paint',c)
        S.block(x,.059,base+.096,w+.06,.344,.062,'iron',0xbcb8af)
        for u in (x-.126,x+.126):
            S.block(u,.114,base+1.212,.022,.035,.194,'iron',0x8c867b)
    S.section('01 · Avenue des Mistrais','Lettres en relief et cartouche Touraine')
    sign(S,'Collège Marie-Amélie LE FUR',-3.598,-.11,90.789,7.453,.368,TITLE,.216,gap=3.46)
    S.block(-.676,-.079,90.057,1.235,.093,.494,'paint',0xf5f5ef,.009,1)
    Quartier.lettering(S,'TOURAINE',-.80,-.148,90.093,.783,.13,TITLE)
    Quartier.lettering(S,'LE DÉPARTEMENT',-.806,-.148,89.961,.754,.069,TITLE)
    for k,dx in enumerate((.018,.083,.148)):
        S.block(-.328+dx,-.156,90.103,.045,.032,.136+.029*k,'paint',0x535a50)
    for x,z,d in [(-6.11,90.173,.132),(-.643,89.422,.066)]:
        S.beam((x,-.066,z),(x,-.198,z),2*d,'iron',0x6a6d62,sides=12)
        S.beam((x,-.194,z),(x,-.237,z),d*1.6,'glass',0xa8a98b,sides=12)


def administration(S):
    S.section('01 · Avenue des Mistrais','Accueil et plaque du département')
    with S.local(-10.4,-10.48,ang=.1686):
        # The parapet masks a lower roof and two solar arrays.
        roofbox(S,-.42,23.14,-7.11,-.084,86.22,91.46,'panel',WARM,roof=1.147,inset=.389)
        if not S.low:
            panelbank(S,.19,8.35,-5.01,-.86,90.462)
            panelbank(S,10.05,15.26,-5.11,-.88,90.462)
            box(S,16.9,22.72,-6.47,-1.09,90.28,90.685,'sport',.7)
            box(S,17.42,20.78,-5.81,-2.36,90.66,91.13,'tray',.94)
            box(S,17.37,20.86,-5.85,-2.28,91.08,91.19,'iron',ALU)
        # Read right-to-left along survey axis from the public sidewalk.
        with S.local(0.,-.084,ang=pi):
            accueil(S)
        for x,angle in ((-.42,-pi/2),(23.14,pi/2)):
            with S.local(x,-3.58,ang=angle):
                ribbon(S,0,87.289,4.992,2.293,4,doors=x<0,louver=True,frame=BEIGE)
        with S.local(0,-7.11):
            ribbon(S,17.88,87.721,7.74,1.64,6,frame=BEIGE)
        S.section('01 · Avenue des Mistrais','Patio, bureaux et circulation')
        roofbox(S,-1.44,12.681,-29.47,-7.085,86.55,91.401,'panel',WARM,roof=.231)
        roofbox(S,12.66,27.56,-29.374,-23.104,86.58,91.377,'panel',WARM,roof=.24)
        roofbox(S,21.786,27.58,-36.962,-29.365,86.57,91.39,'panel',WARM,roof=.232)
        roofbox(S,1.19,7.26,-34.544,-29.45,86.78,91.399,'panel',WARM,roof=.223)
        if not S.low:
            panelbank(S,.46,3.98,-27.9,-8.11,91.313)
            panelbank(S,5.04,8.51,-21.03,-8.04,91.313)
            for x in (8.3,10.77):
                for y in (-25.1,-13.21):
                    S.block(x,y,91.436,.68,.622,.416,'paint',ALU)
                    S.block(x,y,91.661,.77,.703,.086,'iron',SOOT)
        for x,angle in ((-1.44,-pi/2),(12.681,pi/2)):
            with S.local(x,-18.48,ang=angle):
                for j,u in enumerate((-8.46,-4.241,0.,4.241,8.46)):
                    ribbon(S,u,87.368 if j==2 else 88.127,3.397,2.439 if j==2 else 1.68,
                           3,frame=BEIGE,doors=j==2,louver=True)
                gutter(S,-10.456,-.181,87.453,91.29)
        with S.local(20.037,-23.104,ang=pi):
            ribbon(S,0.,88.261,12.626,1.553,8,frame=BEIGE,louver=True)
        for path in (D.GATE,D.GATE2):fence(S,path,87.082,2.169,GREEN,1.739,True)
        slab(S,D.APRON,D.ENTRY,.417,'sport',1.238)
        # The public fence and gates are part of the continuous avenue model.
        # The paving is exposed at the gate and under the tensile canopy only.
        slab(S,[(-.33,.092),(23.095,.092),(23.116,2.375),(21.426,5.477),(.434,5.501),
                (-.356,3.126)],D.ENTRY,.212,'pelouse',0xfff6ca,above=.106)
        if not S.low:
            for x in (-10.09,-.28,-2.34,-4.86):
                S.block(x,-9.409,88.38,.165,.173,2.68,'paint',GREEN)
            S.block(-5.18,-9.388,89.595,10,.239,.205,'paint',GREEN)
            for y in (1.945,4.033):S.block(-19.882,y,87.05,9.43,.326,.284,'mineral',CRETE)
            x,y=D.SCHOOL_LIGHT
            z=87.141
            S.lathe(x,y,[(z-.23,.106),(z+.147,.106),(z+.302,.073),(z+3.683,.051),
                         (z+3.785,.086),(z+3.871,.155)],'iron',0x828580,n=10)
            S.lathe(x,y,[(z+3.845,.152),(z+3.981,.284),(z+4.066,.32)],'glass',0xfff6de,n=16)
            S.lathe(x,y,[(z+4.033,.335),(z+4.072,.387),(z+4.174,.387),(z+4.218,.174),
                         (z+4.226,.036)],'paint',0xb7b9b1,n=20)
        S.section('01 · Avenue des Mistrais','Salle polyvalente à couverture inclinée')
        # The hall by the staff parking rises eastwards by 2.45 metres.
        p=[(33.27,-38.39),(51.26,-41.37),(51.28,-23.18),(33.19,-23.12)]
        slope=(.138,0,87.29)
        slab(S,p,slope,7.98,'panel',WARM,above=-.22)
        slab(S,p,slope,.254,'tray',.972,above=.006)
        with S.local(51.279,-32.197,ang=pi/2):
            ribbon(S,-.436,90.965,14.803,1.953,10,frame=IVORY)
            for i in (-6.77,-2.33,2.132,6.219):
                ribbon(S,i,87.325,2.32,2.501,2,frame=BEIGE,doors=True)
        with S.local(42.08,-23.12,ang=pi-.004):
            ribbon(S,0,88.072,15.279,1.923,12,louver=True)
        with S.local(33.213,-31.36,ang=-pi/2):
            ribbon(S,0,88.036,12.97,1.761,10,frame=BEIGE)
            gutter(S,-5.925,-.176,87.384,91.9)


def classes(S):
    for k,(x,y) in enumerate(((-3.762,-64.482),(26.188,-79.191))):
        S.section('02 · Enseignement',('Aile ouest sur la cour','Aile est en retrait')[k])
        with S.local(x,y,ang=-.0062):
            # Two stepped, three-storey classroom bars. The height of the
            # sunshades is visible as straight, dense bands in the LiDAR.
            roofbox(S,0,29.957,0,21.715,86.133,97.777,'panel',PALE,roof=.644)
            if k==0:
                roofbox(S,-3.836,.009,.064,16.97,86.348,97.812,'panel',PALE,roof=.267)
                roofbox(S,29.941,36.898,8.823,21.673,86.721,97.746,'panel',PALE,roof=.212)
                roofbox(S,29.81,33.95,6.99,9.136,86.738,97.758,'panel',PALE,roof=.228)
                S.block(-2.688,10.862,98.056,1.285,3.043,.905,'paint',ALU)
            else:
                roofbox(S,29.937,33.372,.12,14.374,85.927,97.721,'panel',PALE,roof=.158)
                S.block(32.272,7.11,97.883,1.042,2.462,.637,'paint',ALU)
            for j in (0,1):
                with S.local(0 if not j else 29.957,0 if not j else 21.715,ang=pi*j):
                    for i,(z,h) in enumerate(((91.653,1.287),(94.848,1.312))):
                        ribbon(S,12.46 if not j else 11.331,z,18.007 if not j else 16.383,h,
                               15 if not j else 14,louver=True,shade=IVORY)
                        ribbon(S,25.15,z,4.995,h,4,louver=True,shade=IVORY)
                        if not S.low:
                            for q in (15.54,16.771,17.931):
                                glare(S,q-.533,q+.531,-.116,z,z+h,'matte',0xA7A79C)
                    if not k and not j:
                        for xx in (5.352,9.169,12.988,16.807):
                            ribbon(S,xx,88.147,3.219,1.623,3,frame=BEIGE)
                        ribbon(S,23.484,87.273,6.833,2.56,6,frame=BEIGE,doors=True)
                    else:
                        for i,xx in enumerate((3.699,8.215,12.732,17.249,21.766,26.284)):
                            ribbon(S,xx,87.318 if i==3 else 88.229,3.745,2.414 if i==3 else 1.502,
                                   3,frame=BEIGE,doors=i==3)
                    for dx in ((.554,29.33) if j==1 else (29.319,)):
                        gutter(S,dx,-.22,87.499,97.642)
                    if not S.low:
                        S.block(14.979,-.021,90.383,29.952,.066,.094,'paint',0xBDC3C2)
                        for dz in [93.687,96.946]:
                            S.block(14.979,-.011,dz,29.935,.035,.035,'paint',0xB0B4B5)
            if k==0:
                # Continuous cream stair enclosure with narrow paired slit windows.
                with S.local(-3.836,.064,ang=-pi/2):
                    ribbon(S,-1.374,87.273,2.7,2.482,2,frame=BEIGE)
                    ribbon(S,-12.131,87.27,5.288,2.473,4,frame=BEIGE,doors=True)
                    gutter(S,-15.99,-.171,87.502,97.697)
                with S.local(-3.836,.064):
                    for dz in (92.861,95.969):ribbon(S,1.625,dz,1.364,.247,2)
                    ribbon(S,1.539,87.273,2.971,2.464,2,frame=BEIGE)
                    if not S.low:
                        S.block(1.532,-.127,88.097,2.958,.113,.09,'paint',BEIGE)
                        for k,c in enumerate((0xBFB9AA,0xEEE9DD,0x9DAE95,0xB19569,0x823740)):
                            a=.278+.422*k
                            glare(S,a,a+.312,-.096,88.197,88.617,'matte',c)
                with S.local(36.898,15.441,ang=pi/2):
                    for dz in (91.838,95.012):ribbon(S,0,dz,8.48,1.178,6)
            else:
                for xq,angq in ((-.013,-pi/2),(33.372,pi/2)):
                    with S.local(xq,7.452,ang=angq):
                        for dz in (91.848,95.108):ribbon(S,1.956,dz,4.029,1.219,4)
                        ribbon(S,-1.412,87.266,2.366,2.37,2,frame=BEIGE,doors=True)
            S.section('02 · Enseignement','Toiture papillon, travées photovoltaïques '+str(k+1))
            for y0,y1,sl in ((.68,8.19,-.0412),(13.37,21.04,.0412)):
                panelbank(S,1.07,29.075,y0,y1,97.463,sl)
            for xq in (8.931,18.887):
                S.block(xq,10.352,97.523,3.816,1.47,.734,'paint',IVORY)
                S.block(xq,10.352,97.917,3.637,1.286,.076,'glass',0x9DABAB)
                if not S.low:
                    for m in (-1.799,-.893,.0,.893,1.799):
                        S.block(xq+m,10.352,97.966,.044,1.346,.045,'iron',ALU)
            if S.low:continue
            for xx in (3.17,23.158,26.457):
                S.lathe(xx,9.487,[(97.15,.202),(97.783,.202),(97.796,.312),(97.872,.319),
                                  (97.933,.086)],'iron',ALU,n=10)


def covered_walk(S):
    S.section('02 · Enseignement','Cour · auvent courbe et portique')
    with S.local(5.401,-72.838):
        R=6.315
        path=[(20.768,R)]+[(R*cos(t),R*sin(t)) for t in span(pi*.5,pi*1.5,13 if S.low else 32)]+[(20.768,-R)]
        # Convex cylindrical crown and half-round western lip, open below.
        def z(y):return 91.952-.01325*y*y
        for a,b in zip(path,path[1:]+path[:1]):
            S.beam((*a,z(a[1])-.104),(*b,z(b[1])-.104),.151,'iron',ZINC,.221)
        count=9 if S.low else 30
        for a,b in zip(span(0,pi,count),span(0,pi,count)[1:]):
            ya=R*cos(a);yb=R*cos(b)
            A=-R*sin(a);B=-R*sin(b)
            verts=[(A,ya,z(ya)),(B,yb,z(yb)),(20.778,yb,z(yb)),(20.778,ya,z(ya))]
            verts.extend([(x,y,h-.211) for x,y,h in verts[:]])
            S.put(verts,[(0,1,2,3),(7,6,5,4)],'paint',0xA7B6BD)
        for x,y in D.MAIN_COLS:
            S.beam((x,y,86.912),(x,y,z(y)-.18),.143,'iron',ALU,sides=8)
            if S.low:continue
            S.lathe(x,y,[(86.989,.144),(87.382,.144),(87.466,.098)],'paint',SOOT,n=10)
        if S.low:return
        for x in (.12,3.917,7.716,11.52,15.32,19.12):
            for t in (-1,1):
                S.beam((x,.0,91.566),(x,6.084*t,91.113),.158,'iron',ALU,.194)
        for y in (-4.74,-2.37,0.,2.37,4.74):
            S.beam((.208-math.sqrt(R**2-y*y),y,z(y)-.293),(20.566,y,z(y)-.293),.112,'iron',FRAME,.145)
        for side in (-1,1):
            with S.local(18.511,5.16*side,ang=pi if side>0 else 0):
                ribbon(S,0.,87.273,8.744,3.681,8,frame=BEIGE,doors=True)
        with S.local(14.131,0.,ang=-pi/2):
            ribbon(S,.0,87.273,10.377,3.68,9,doors=True,frame=BEIGE)


def textile(S):
    S.section('03 · Préau','Membrane blanche · six voûtes sur appuis en V')
    with S.local(-34.055,-19.807,ang=.1761):
        for x,y,tip in D.CANOPY_LEGS:
            S.beam((x,y,86.829),(tip,y,89.812),.163,'paint',IVORY,.118)
            if not S.low:
                S.block(x,y,87.12,.286,.337,.13,'iron',ALU)
                S.block(tip,y,89.721,.369,.223,.205,'paint',IVORY)
        for side in (-1,1):S.block(0,side*4.881,89.776,30.23,.154,.186,'paint',IVORY)
        depth=4.948; pitch=5.0133
        ns,nt=(5,6) if S.low else (12,18)
        for k in range(6):
            def membrane(s,t):
                x=(k-3+s)*pitch
                y=t*depth
                f=4*s*(1-s)
                return (x,y,89.938+.166*(1-t*t)+.954*f**.84*(1-abs(t)**2.644))
            verts=[membrane(i/ns,-1+2*j/nt) for j in range(nt+1) for i in range(ns+1)]
            nv=len(verts)
            faces=[]
            for j in range(nt):
                for i in range(ns):
                    m=i+j*(ns+1)
                    faces.append((m,m+1,m+ns+2,m+ns+1))
            under=[(x,y,h-.031) for x,y,h in verts]
            faces+= [tuple(i+nv for i in f[::-1]) for f in faces]
            cols=[mod(0xE9E8DD,.954+.025*math.cos(1.72*x)) for x,y,h in verts]
            S.put(verts+under,faces,'matte',cols+[mod(0xDFD5BB,.9)]*nv,smooth=range(len(faces)))
            x=(k-3)*pitch
            if S.low:continue
            for select in range(3):
                # Ribs arch from corner to corner beneath the canvas.
                path=[]
                for j in range(13):
                    t=j/6.-1
                    s=(t*.5+.5) if select==0 else (.5-.5*t) if select==1 else 0.
                    xx,yy,z=membrane(s,t)
                    path.append((xx,yy,z-.068))
                for a,b in zip(path,path[1:]):S.beam(a,b,.055 if select<2 else .081,'paint',IVORY,sides=6)
            S.block(x+pitch*.5,0.,90.863,.299,.183,.156,'paint',SHADOW)
            S.block(x+pitch*.5,0.,90.777,.263,.165,.023,'glass',0xF9EEE2)
            for side in (-1,1):
                y=side*depth
                S.block(x,y,89.887,.155,.187,.219,'iron',ALU)
                S.beam((x,y,89.92),(x+pitch,y,89.92),.041,'iron',ALU,sides=6)


def livraisons(S):
    """West face of the kitchen block and its canopy, viewed from Racan."""
    S.section('04 · Demi-pension','Cuisine · entrée de service et loggia')
    roofbox(S,-66.73,-48.96,-82.123,-64.64,85.669,90.921,'crepi',.967,roof=.215)
    with S.local(-67.16,-64.64,ang=-pi*.5):
        edge=0.
        for u,w in [(9.79,.537),(11.037,.522),(12.348,.526),(13.613,.532),(15.651,1.788)]:
            l=u-w/2;r=u+w/2
            box(S,edge,l,0,.445,85.655,90.921,'crepi',.97)
            edge=r
            z=87.119 if w>1 else 88.694
            box(S,l,r,0,.448,85.655,z,'crepi',.958)
            box(S,l,r,0,.448,89.447,90.921,'crepi',.956)
            if w>1:
                for s in (-1,1):
                    a=u+s*.431
                    S.block(a,.137,88.245,.859,.096,2.284,'paint',0xdddacc)
                    S.block(a,.079,88.085,.821,.034,.873,'paint',0xd1cdbd)
                    S.block(u+s*.123,.017,88.107,.145,.081,.043,'iron',0x827d70)
                S.block(u,.106,87.177,w+.042,.317,.113,'beton',.831)
            else:
                S.block(u,.19,89.048,w+.011,.042,.729,'glass',0x534f46)
                S.block(u,.126,89.331,w,.097,.192,'paint',0xc2bdb2)
                S.block(u,.003,88.693,w+.111,.391,.078,'beton',.952)
                for x in (l+.024,r-.024):S.block(x,.136,89.033,.048,.118,.63,'paint',0x9b9383)
        box(S,edge,17.483,0,.45,85.658,90.921,'crepi',.973)
        S.block(8.756,-.023,90.931,17.597,.217,.092,'iron',ALU)
        S.block(8.836,-.039,87.114,17.396,.112,.187,'beton',.889)
        box(S,.023,6.759,-2.978,.053,89.815,90.065,'beton',1.)
        S.block(3.393,-2.954,90.143,6.794,.145,.493,'crepi',0xd8d6ca)
        S.block(3.393,-2.963,90.394,6.842,.208,.074,'iron',0x848786)
        for u in (.283,6.551):
            S.block(u,-2.646,88.318,.186,.185,3.019,'iron',0x9dacae)
        for u in (1.318,3.274,5.234):
            ribbon(S,u,87.247,1.564,2.174,2,frame=0xbaaf98,doors=True)
        if not S.low:
            gutter(S,14.197,-.143,87.288,90.925,0xa0a5a4)
            S.block(14.842,-.139,88.172,.475,.349,.668,'paint',0xab4535,ch=.024)
            S.block(14.832,-.34,88.278,.273,.056,.245,'paint',0x933d37)
            S.block(8.595,-.045,88.443,.882,.119,.637,'iron',0xbbbdb3)
            for u in (8.416,8.672):
                S.block(u,-.108,88.465,.162,.055,.329,'paint',0x41494b)
    # Shed fall from 89.68 NGF at the yard to 89.18 at the lawn.
    S.section('04 · Demi-pension','Abri de service à deux ouvertures')
    for x0,x1 in [(-80.529,-80.364),(-79.072,-75.388),(-74.277,-74.087)]:
        box(S,x0,x1,-75.612,-75.429,86.154,89.571,'crepi',.947)
    box(S,-80.531,-74.087,-73.433,-73.177,86.159,89.137,'crepi',.956)
    for x in (-80.522,-74.292):
        S.prism([(-75.458,86.194),(-73.363,86.194),(-73.363,89.133),(-75.458,89.536)],
                x,x+.205,'crepi',.967,0)
    S.prism([(-76.046,89.607),(-73.015,89.058),(-73.015,89.198),(-76.046,89.747)],
            -80.63,-73.795,'tray',.866,0)
    S.block(-77.216,-76.008,89.663,6.848,.11,.203,'iron',0x7f8687)
    for x in (-79.711,-74.786):
        S.block(x,-73.532,88.129,1.199,.204,2.268,'matte',0x393e3d)
        S.block(x,-75.443,89.469,1.382,.164,.228,'iron',0x606966)
    S.block(-77.299,-75.621,86.999,6.482,.099,.108,'beton',.675)
    if S.low:return
    for x in (-80.581,-73.837):
        S.beam((x,-76.035,89.659),(x,-73.011,89.141),.141,'iron',0x777e81,depth=.121)
    gutter(S,-80.389,-72.977,87.038,89.179,0x939c9e)
    S.block(-77.222,-73.008,89.123,6.741,.147,.128,'iron',ALU)
    for x in (-79.762,-74.869):
        S.block(x,-74.946,87.509,.796,.743,1.109,'paint',0x344351,ch=.064)
        S.block(x,-74.988,88.065,.872,.833,.089,'paint',0x265687,ch=.035)


def services(S):
    S.section('04 · Demi-pension','Restaurant et cuisines, rue ouest')
    livraisons(S)
    S.section('04 · Demi-pension','Restaurant · jardins et couvertures')
    roofbox(S,-70.26,-49.439,-64.997,-38.557,85.998,90.767,'panel',WARM)
    roofbox(S,-64.87,-47.691,-65.599,-58.428,86.038,93.161,'panel',PALE)
    roofbox(S,-57.916,-51.305,-55.733,-46.979,86.403,93.042,'panel',WARM)
    with S.local(-48.96,-73.29,ang=pi*.5):
        ribbon(S,-.16,88.147,14.887,1.709,12,louver=True,frame=BEIGE,shade=IVORY)
    with S.local(-49.439,-47.998,ang=pi*.5):
        for x in (-7.66,-3.701,.26,4.22,8.04):
            ribbon(S,x,87.17,3.229,2.331,3,frame=BEIGE,doors=True)
    with S.local(-70.26,-51.434,ang=-pi*.5):
        for u in (-8.74,-3.03,2.34,8.764):
            ribbon(S,u,87.709,4.31,1.872,4,louver=True)
    with S.local(-57.75,-82.123):
        ribbon(S,0,87.903,14.099,1.866,10,frame=BEIGE)
    panelbank(S,-66.312,-50.127,-81.16,-66.613,90.839)
    for x0,x1,y0,y1,lo in ((-70.12,-57.441,-55.76,-38.38,91.557),(-60.27,-51.75,-35.077,-21.998,91.326)):
        h0=lo;h1=lo+.127*(y1-y0)
        S.prism([(y0,86.365),(y1,86.365),(y1,h1-.113),(y0,h0-.113)],x0,x1,'panel',WARM,0)
        S.prism([(y0-.183,h0-.246),(y1+.196,h1-.246),(y1+.196,h1+.042),(y0-.183,h0+.042)],
                x0-.199,x1+.179,'tray',1.,0)
        with S.local((x0+x1)*.5,y1,ang=pi):
            ribbon(S,0,88.446,x1-x0-1.684,1.897,5,frame=BEIGE)
            ribbon(S,0,91.1,x1-x0-1.584,1.318,5,frame=BEIGE)
        if y1>-25:
            with S.local(x1,(y0+y1)*.5,ang=pi/2):
                ribbon(S,0.,87.218,10.417,2.791,8,doors=True,frame=BEIGE)
    box(S,-51.551,-48.629,-56.661,-26.383,89.647,89.917,'paint',IVORY)
    for y in D.DINING_COLS:
        S.block(-48.928,y,88.27,.138,.152,3.095,'iron',ALU)


def lodging(S):
    S.section('05 · Logements','Maisons jumelées et garages sur le chemin')
    with S.local(-10.4,-10.48,ang=.1686):
        for i,(x,y) in enumerate(((70.29,-32.346),(71.818,-20.408),(72.889,-8.329))):
            with S.local(x,y,ang=.0177):
                roofbox(S,.0,8.658,.0,7.971,85.699,93.038,'panel',WARM,roof=.182)
                roofbox(S,0.,8.772,7.964,11.927,85.715,90.758,'tray',.884,roof=.129)
                roofbox(S,8.648,10.869,.0,4.588,85.724,90.618,'panel',WARM)
                with S.local(.0,5.747,ang=-pi/2):
                    ribbon(S,4.167,88.172,2.132,1.412,2,louver=True,frame=BEIGE)
                    ribbon(S,.926,87.263,1.741,2.437,2,doors=True,frame=BEIGE)
                    ribbon(S,1.634,90.93,4.61,1.369,4,louver=True,frame=BEIGE)
                    S.block(-4.144,-.027,88.397,3.371,.148,2.34,'paint',0x849396)
                    if not S.low:
                        for dz in range(9):S.block(-4.144,-.107,87.333+.245*dz,3.347,.033,.027,'paint',SOOT)
                with S.local(8.658,5.986,ang=pi/2):
                    ribbon(S,-1.327,90.851,5.224,1.384,4,frame=BEIGE)
                    ribbon(S,.2,88.227,2.189,1.399,2,frame=BEIGE)
                with S.local(8.772,11.927,ang=pi):
                    ribbon(S,4.215,88.1,6.721,1.681,4,louver=True,frame=BEIGE)
                gutter(S,-.139,7.977,87.389,92.959)
        with S.local(74.57,-32.346):
            for h in (88.141,90.871):ribbon(S,0,h,6.611,1.459,5,louver=True,frame=BEIGE)


def grounds(S):
    S.section('06 · Cour et abords','Enrobé, rangs et stationnement')
    slab(S,D.SCHOOL,D.YARD,.325,'sport',.877)
    slab(S,D.PARK,D.CARPARK,.258,'sport',.716)
    if not S.low:
        for i in range(11):
            line(S,(-6.49+1.328*i,-78.672),(-5.944+1.328*i,-78.672),D.YARD,.314,0xC6C5B8)
        for y in (-41.165,-52.341):
            for dy in (-.68,.68):
                S.lathe(-24.574,y+dy,[(Q.height(D.YARD,-24.574,y+dy)+.038,.407),
                         (Q.height(D.YARD,-24.574,y+dy)+.065,.391)],'matte',0xCBCAB8,n=18)
        for k in range(9):
            y=-23.927+k*2.554
            for xa,xb in ((22.944,27.99),(34.606,39.324),(47.212,52.041)):
                dy=.144*(xa-23.)
                if y+dy>-3 or y<-25+.13*(xb-23):continue
                line(S,(xa,y+dy),(xb,y+dy+.74),D.CARPARK,.084,0xBDBDB4)
        for x,y in ((-18.76,-22.87),(-15.666,-65.32),(-41.83,-23.33)):
            z=Q.height(D.YARD,x,y)
            S.block(x,y,z+.065,.511,.431,.027,'iron',0x515451)
            for j in range(9):S.block(x-.205+j*.051,y,z+.081,.026,.376,.012,'iron',0x252A29)
    S.section('06 · Cour et abords','Jeux, bancs, arbres et clôtures')
    for x,y in D.TABLES:
        z=Q.height(D.YARD,x,y)
        S.block(x,y,z+.811,1.529,2.741,.117,'mineral',CRETE,.021)
        if not S.low:
            S.block(x,y,z+.876,1.463,2.674,.01,'paint',0x778783)
            S.block(x,y,z+.891,.029,2.647,.016,'matte',IVORY)
            S.block(x,y,z+.917,1.614,.036,.165,'paint',0x575F5E)
        for side in (-1,1):
            S.block(x,y+side*.767,z+.369,1.193,.197,.778,'mineral',CRETE)
    rng=random.Random(3713026)
    for x,y,h in D.TREES:
        z=Q.height(D.YARD,x,y)
        S.lathe(x,y,[(z-.187,.209),(z+.441,.142),(z+2.231,.107),(z+3.254,.075)],'oak',.58,n=8)
        if not S.low:
            S.block(x,y,z+.054,1.399,1.342,.037,'sand',.461)
            for side in (-1,1):
                S.block(x+side*.747,y,z+.118,.085,1.557,.153,'mineral',CRETE)
                S.block(x,y+side*.74,z+.118,1.45,.086,.153,'mineral',CRETE)
        for j in range(3 if S.low else 7):
            a=tau*j/7.1+rng.uniform(-.13,.13)
            r=rng.uniform(.94,1.58);dx=math.cos(a)*r;dy=math.sin(a)*r
            if not S.low:S.beam((x,y,z+1.97),(x+dx,y+dy,z+3.67),.076,'oak',.59,sides=6)
            bough(S,rng,x+dx,y+dy,z+2.404,rng.uniform(1.17,1.418),rng.uniform(1.77,h-2.317),
                  (1.115,1.29,.879),7)
        bough(S,rng,x,y,z+3.249,1.639,h-3.245,(1.337,1.395,.899),8)
    for x,y in D.BENCHES:
        z=Q.height(D.YARD,x,y)
        for j in range(4):S.block(x+.097*j,y,z+.517,.086,1.972,.076,'oak',.947)
        for dy in (-.678,.678):S.block(x+.154,y+dy,z+.269,.431,.144,.498,'mineral',CRETE)
    fence(S,D.BOUNDARY,(-.00384,.0024,87.141),1.826,GREEN,spacing=2.79)


def model(S):
    administration(S)
    classes(S)
    covered_walk(S)
    textile(S)
    services(S)
    lodging(S)
    grounds(S)
