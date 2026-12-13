"""Collège Marie-Amélie LE FUR, formerly Collège du Champ de la Motte.

The linked classroom bars, administration, tensile canopy, half-round court
roof, dining wing, apartments and courtyard are editable independent parts.
Look along the positive F.Y axis from the playground to face Avenue des Mistrais.
"""
from landmarks_school import *
from landmark_jardins import bough
import random

WARM=(1.,.945,.849)
PALE=(.972,.993,1.)
ZINC=0x9CA8AE
TITLE=0x333C4E
GREEN=0x526561


def administration(S):
    S.section('01 · Avenue des Mistrais','Accueil et plaque du département')
    with S.local(-10.4,-10.48,ang=.1686):
        # The parapet masks a lower roof and two solar arrays.
        roofbox(S,-.42,23.14,-7.11,-.084,86.22,91.46,'panel',WARM,roof=1.147)
        if not S.low:
            panelbank(S,.19,8.35,-5.01,-.86,90.462)
            panelbank(S,10.05,15.26,-5.11,-.88,90.462)
            box(S,16.9,22.72,-6.47,-1.09,90.28,90.685,'sport',.7)
            box(S,17.42,20.78,-5.81,-2.36,90.66,91.13,'tray',.94)
            box(S,17.37,20.86,-5.85,-2.28,91.08,91.19,'iron',ALU)
        # Read right-to-left along survey axis from the public sidewalk.
        with S.local(0.,-.084,ang=pi):
            for i,u in enumerate((3.47,6.99,10.36,13.83,17.28,20.78)):
                ribbon(S,-u,87.326,2.185,2.208,2,frame=BEIGE,doors=i in (1,5),louver=i!=5)
                if S.low:continue
                if i in (0,1,2):
                    for j in range(11):
                        glare(S,-u-.99,-u+.99,-.087,87.827+j*.062,87.877+j*.062,
                              'matte',mod(0x7B8079,.77+j*.012))
            if not S.low:
                # Geometric lettering, including lower-case and accents.
                sign(S,'Collège Marie-Amélie LE FUR',-4.109,-.062,90.772,7.864,.383,TITLE,.177,gap=3.34)
                S.block(-.676,-.079,90.057,1.235,.093,.494,'paint',0xF5F5EF,.009,1)
                sign(S,'TOURAINE',-.80,-.148,90.071,.744,.142,TITLE,.106,gap=2.65)
                sign(S,'LE DEPARTEMENT',-.806,-.148,89.951,.764,.074,TITLE,.122,gap=3.15)
                for k,dx in enumerate((.018,.083,.148)):
                    S.block(-.328+dx,-.156,90.103,.045,.032,.136+.029*k,'paint',0x535A50)
                for u in (-21.889,-1.092):
                    S.block(u,-.111,89.339,.124,.226,.103,'paint',IVORY)
                    S.beam((u,-.161,89.374),(u,-.29,89.307),.14,'paint',IVORY,sides=8)
                    S.beam((u,-.288,89.31),(u,-.316,89.295),.089,'glass',SHADOW,sides=8)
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
        fence(S,D.SCREEN,D.ENTRY,1.566,GREEN,2.17)
        if not S.low:
            for x in (-10.09,-.28,-2.34,-4.86):
                S.block(x,-9.409,88.38,.165,.173,2.68,'paint',GREEN)
            S.block(-5.18,-9.388,89.595,10,.239,.205,'paint',GREEN)
            for dx in (-13.991,-3.641):
                S.block(dx,5.866,87.94,.188,.173,1.951,'paint',GREEN)
            S.block(-3.646,5.998,88.349,.277,.133,.375,'paint',SOOT)
            S.block(-3.646,6.068,88.388,.164,.015,.166,'glass',ALU)
            S.block(-11.82,5.935,88.17,1.268,.091,.891,'paint',0x9BA89D)
            for i in range(4):S.block(-12.243+.273*i,5.993,88.232,.244,.041,.354,'matte',IVORY)
            for y in (1.945,4.033):S.block(-19.882,y,87.05,9.43,.326,.284,'mineral',CRETE)
            shade_post(S,*D.SCHOOL_LIGHT,87.117,4.445)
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


def services(S):
    S.section('04 · Demi-pension','Restaurant et cuisines, rue ouest')
    roofbox(S,-67.16,-48.96,-82.123,-64.64,85.669,90.921,'panel',WARM,roof=.215)
    roofbox(S,-70.26,-49.439,-64.997,-38.557,85.998,90.767,'panel',WARM)
    roofbox(S,-64.87,-47.691,-65.599,-58.428,86.038,93.161,'panel',PALE)
    roofbox(S,-57.916,-51.305,-55.733,-46.979,86.403,93.042,'panel',WARM)
    with S.local(-48.96,-73.29,ang=pi*.5):
        ribbon(S,-.16,88.147,14.887,1.709,12,louver=True,frame=BEIGE,shade=IVORY)
    with S.local(-49.439,-47.998,ang=pi*.5):
        for x in (-7.66,-3.701,.26,4.22,8.04):
            ribbon(S,x,87.17,3.229,2.331,3,frame=BEIGE,doors=True)
    with S.local(-67.17,-74.087,ang=-pi*.5):
        ribbon(S,0.,88.042,13.287,1.561,10,louver=True,frame=BEIGE)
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
    roofbox(S,-80.53,-74.058,-75.541,-73.177,85.029,88.939,'panel',.863)
    with S.local(-77.238,-75.541):
        for dx in (-2.044,0,2.044):S.block(dx,-.052,87.655,1.76,.11,2.254,'paint',GREEN)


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
