"""Langeais town hall and its two flanking pavilions, Place du 14 Juillet.

Metric reconstruction at the measured origin of the historic municipal building.
The Maison de services, lower town hall steps and façade letters are separate
editable parts. No outside typeface, image or building geometry is required.
"""
import sys,math,random
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import landmark_site as Q
from landmark_arch import *
from landmark_jardins import spray,bough
from landmarks_school import GLYPHS,sign,gutter
from mansart import persiennes,voile

ORIGIN=(188.2,.5,40.7)
CREAM=(.995,.994,.984)
TRIM=(.983,.987,.966)
WOOD=0xE2DFD7
RAIL=0x30363C
COPPER=0x6E725D
ROD=0x5E5D55
SHADE=0x3D4447
BRASS=0xA08857
ROOF=(.943,.968,1.)
ZINC=0x888C8A
TITLE=0x473F35
GLYPHS['B']=[[(0,0),(0,10),(4.1,10),(5.76,9.42),(6.16,7.89),(5.71,6.42),(4.23,5.26),
              (0,5.26)],[(4.12,5.26),(5.85,4.81),(6.67,3.54),(6.67,2.29),(5.94,.769),(4.3,0),(0,0)]]


def box(S,x0,x1,y0,y1,z0,z1,mat='mineral',col=CREAM,ch=0.):
    S.block((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5,x1-x0,y1-y0,z1-z0,mat,col,ch)


def architrave(S,x,y,z,w,depth=.194,h=.239,trim=TRIM):
    for k,(v,t,b,widen,c) in enumerate(((.153,.304,.731,.016,.845),(.393,.14,.822,.096,.68),
        (.564,.249,.891,.137,.872),(.843,.308,1.,.218,.957))):
        S.block(x,y-depth*t*.036,z+v*h,w+widen*h,depth*b,t*h,'mineral',mod(trim,c),.009,0)


def column(S,x,y,z0,z1,width,depth,trim=TRIM):
    h=z1-z0
    S.block(x,y,z0+h*.5,width,depth,h,'mineral',trim,.019)
    if S.low:return
    for side in (-1,1):
        S.block(x+side*width*.386,y-depth*.48,z0+h*.5,width*.065,.071,h-.028,
                'mineral',mod(trim,.779),.008)
    for k in (0,1):
        architrave(S,x,y,z1-.219 if k else z0,width+.057,depth+.106,.219,trim)


def railing(S,x,y,z,w,h=.638,col=RAIL):
    if S.low:return
    for dz in (.042,h*.781,h):
        S.block(x,y,z+dz,w,.048,.045 if dz!=h else .061,'iron',col)
    for p in span(x-w*.5,x+w*.5,max(2,int(w/.116))):
        S.block(p,y,z+h*.50,.022,.028,h,'iron',col)
    for side in (-1,1):
        S.block(x+side*w*.5,y,z+h*.51,.054,.062,h+.067,'iron',col)
        S.block(x+side*w*.5,y+.129,z+h,.046,.262,.051,'iron',col)
        if h>.6:
            S.block(x+side*w*.5,y+.129,z+.042,.037,.262,.037,'iron',col)
            for dx in (.155,.411):
                u=x+side*dx*w
                S.block(u,y-.016,z+h*.516,.036,.042,h*.968,'iron',col)
                for t in (.219,.695):
                    S.block(u,y-.023,z+h*t,.071,.056,.046,'iron',BRASS)


def window(S,x,z,w,h,top=False,guard=False,door=False,width=2,trim=TRIM,paint=WOOD,
           glass=0x3B4D58,shutters=None,drop=0.):
    """Window facing negative Y. Call with a corresponding cut in the wall."""
    with S.local(x,0.,z):
        S.block(0,.329,h*.5,w+.08,.087,h+.069,'glass',mod(glass,.858))
        if shutters:persiennes(S,0,0,w,h,*shutters)
        if S.low:return
        if drop:voile(S,0,.273,0,w,h,drop)
        for side in (-1,1):
            S.block(side*(w*.5+.093),-.022,h*.5,.191,.157,h+.121,'mineral',trim,.016)
            S.block(side*(w*.5+.034),-.089,h*.5,.052,.082,h+.09,'mineral',mod(trim,.769),.009)
            S.block(side*(w*.5-.017),.076,h*.5,.047,.193,h,'mineral',mod(trim,.71))
            S.block(side*(w*.5-.041),.216,h*.5,.086,.113,h,'paint',paint)
        S.block(0,-.013,h+.075,w+.391,.14,.176,'mineral',trim,.012,0)
        S.block(0,.221,h-.061,w,.091,.119,'paint',paint)
        S.block(0,.213,.043,w,.111,.091,'paint',paint)
        S.block(0,-.092,-.069,w+.474,.514,.139,'mineral',mod(trim,.874),.014,0)
        S.block(0,-.261,-.157,w+.345,.107,.052,'mineral',mod(trim,.683),.009,0)
        if not top:
            S.prism([(-.128,h-.023),(.128,h-.023),(.171,h+.199),(-.171,h+.199)],
                    -.172,.011,'mineral',mod(trim,.841),1)
        for i in range(1,width):
            u=lin(-w*.5,w*.5,i/width)
            S.block(u,.207,h*.5,.089,.129,h,'paint',paint)
            S.block(u,.136,h*.5,.033,.026,h-.056,'paint',mod(paint,.736))
        for f in ((.307,.691) if top else (.761,)):
            S.block(0,.219,h*f,w,.083,.045 if top else .086,'paint',paint)
        if top:
            # Classical consoles flanking the projecting upper lintel.
            architrave(S,0.,-.114,h+.323,w+.669,.348,.151)
            S.block(0,-.036,h+.232,w+.452,.156,.208,'mineral',trim)
            for s in (-1,1):
                u=s*(w*.5+.181)
                for j in range(4):
                    S.block(u,-.093-j*.037,h+.031+j*.074,.179+j*.012,.181+j*.041,.089,
                            'mineral',mod(trim,.724+.059*j),.017,0)
        if guard:railing(S,0.,-.284,.0,w+.022,.779 if top else .513)
        if door:
            S.block(0,.182,.286,w,.197,.574,'paint',paint)
            S.block(0,.192,1.103,w,.123,.114,'paint',paint)
            S.block(-.174,.097,1.16,.045,.089,.349,'iron',BRASS)


def cornice(S,x0,x1,z,y=0.,tone=TRIM):
    w=x1-x0;xc=(x0+x1)*.5
    for u,h,p,c in ((-.511,.127,.126,.816),(-.389,.121,.239,.887),(-.257,.137,.352,.952),(-.131,.134,.469,.824)):
        S.block(xc,y-.378*p,z+u,w+p*1.7,p,h,'mineral',mod(tone,c),.014,0)
    S.block(xc,y-.237,z-.027,w+.882,.528,.069,'iron',ZINC)
    if not S.low:
        for u in span(x0+.381,x1-.381,round(w/.568)):
            S.prism([(y-.052,z-.556),(y-.181,z-.512),(y-.287,z-.313),
                     (y-.287,z-.215),(y-.052,z-.215)],u-.093,u+.093,'mineral',mod(tone,.847),0)


def boxflowers(S,rng,x,y,z,w):
    if S.low:return
    S.block(x,y,z+.082,w,.283,.193,'mineral',.699,.023)
    S.block(x,y,z+.189,w+.074,.331,.056,'mineral',.788,.013)
    for j in range(round(w/.209)):
        u=x+rng.uniform(-w*.429,w*.429)
        bough(S,rng,u,y,z+.121,.21,rng.uniform(.219,.395),(.879,1.,.655),6)
    for j in range(round(w/.072)):
        spray(S,rng,x+rng.uniform(-w*.442,w*.442),y+rng.uniform(-.135,.145),z+.176,rng.uniform(.264,.631),
              rng.choice((0xD85868,0xECDADD,0xA53D4B,0xAC7A98,0xC75362)))


def lantern(S,x):
    if S.low:return
    y=-.767;z=46.951
    S.block(x,-.116,46.096,.107,.166,.976,'iron',RAIL)
    for h in (45.835,46.328):
        S.block(x,-.428,h,.058,.747,.057,'iron',RAIL)
    S.block(x,y,46.217,.064,.079,.773,'iron',RAIL)
    S.beam((x,-.139,45.847),(x,-.662,46.329),.042,'iron',RAIL)
    S.lathe(x,y,[(z-.433,.115),(z-.37,.149),(z-.315,.148),(z+.167,.228),
                 (z+.192,.24),(z+.232,.249),(z+.383,.064),(z+.436,.068),(z+.507,.021)],
                 'iron',RAIL,n=6,soft=False)
    S.lathe(x,y,[(z-.337,.159),(z+.155,.239)],'glass',0xBEBDAB,n=6,soft=False)
    for a in span(0,tau,6,False):
        S.beam((x+.161*cos(a),y+.161*sin(a),z-.339),(x+.244*cos(a),y+.244*sin(a),z+.171),.025,'iron',RAIL)


def emblem(S):
    # Scrolled limestone cartouche standing proud of the roof face.
    with S.local(0.,-6.454,52.676):
        shape=[(-1.977,-.09),(-1.273,.139),(-1.077,.353),(-.98,.823),(-.944,1.279),
               (-.661,1.633),(-.361,1.889),(0.,1.992),(.377,1.889),(.684,1.644),
               (.956,1.255),(.981,.836),(1.094,.364),(1.317,.164),(1.995,-.09)]
        S.prism(shape,.0,.409,'mineral',.871,1)
        S.prism([(-.967,0.),(-.962,1.254),(.0,1.951),(.963,1.259),(.966,0)],.358,3.32,'slate',ROOF,1)
        if S.low:return
        for a,b in zip(shape,shape[1:]):
            S.beam((a[0],-.058,a[1]),(b[0],-.058,b[1]),.143,'mineral',TRIM,.136)
        # Heraldic shield with an incised border, wreath and mural crown.
        p=[(-.237,1.144),(-.237,.71),(-.131,.551),(0,.48),(.137,.561),(.24,.718),(.24,1.144)]
        S.prism(p,-.081,-.008,'mineral',.742,1)
        for a,b in zip(p,p[1:]+p[:1]):
            S.beam((a[0],-.108,a[1]),(b[0],-.108,b[1]),.036,'mineral',TRIM,.053)
        S.block(0.,-.097,1.274,.602,.119,.149,'mineral',.746)
        for j in range(5):S.block(-.247+j*.124,-.089,1.401,.083,.122,.144,'mineral',.841)
        for side in (-1,1):
            for j in range(10):
                a=j*.167
                x=.641*side*sin(a);z=1.148-.803*cos(a)
                S.beam((x,-.074,z),(x+.127*side*cos(a+.761),-.096,z+.121*sin(a+.761)),
                       .079,'mineral',mod(TRIM,.672+.188*(j%2)),.081)
        S.lathe(0,.082,[(1.989,.164),(2.073,.092),(2.168,.116),(2.283,.017)],'iron',COPPER,n=10)


def banner(S,x,y,z,w=.63,h=1.091):
    """Sewn blue, white and red vertical bands with a slight free-edge bow."""
    S.beam((x,y+.033,z),(x,y-.693,z+.991),.036,'iron',ROD,sides=8)
    if S.low:return
    for i,c in enumerate((0x243E80,0xEDECE8,0xA7323F)):
        rows,cols=8,3
        v=[];faces=[]
        for j in range(rows+1):
            b=j/rows
            for k in range(cols+1):
                a=(i+k/cols)/3.
                v.append((x+(a-.5)*w+.092*b*b,y-.639-b*.149+.084*sin(4*pi*a+2*b),
                          z+.927-h*b+.047*sin(3*pi*a-.58*b)))
        for j in range(rows):
            for k in range(cols):
                a=j*(cols+1)+k
                faces.append((a,a+1,a+cols+2,a+cols+1))
        n=len(v)
        S.put(v+[(a,b+.009,d) for a,b,d in v],faces+[tuple(ix+n for ix in f[::-1]) for f in faces],
              'matte',c,smooth=range(2*len(faces)))


def steps(S,rng):
    S.section('01 · Hôtel de ville','Perron, balustres et rampes de fer')
    front=-10.539;end=-7.408;lo=41.683;hi=43.366;n=10
    for j in range(n):
        a,b=lin(front,end,j/n),lin(front,end,(j+1)/n)
        z=lin(lo,hi,(j+1)/n)
        box(S,-1.709,1.714,a,b+.017,40.649,z-.041,'mineral',.666)
        box(S,-1.786,1.786,a-.028,b+.012,z-.092,z,'mineral',.793,.018)
    box(S,-1.749,1.749,end-.001,-6.183,40.54,hi,'mineral',.868)
    S.block(0.,-6.511,43.425,1.966,.384,.118,'mineral',.808,.019,0)
    for side in (-1,1):
        x=1.918*side
        shape=[(front,40.811),(front,lo+.376),(end,hi+.313),(-6.19,hi+.313),(-6.19,40.81)]
        S.prism(shape,x-.196,x+.196,'stone',.868,0)
        for y,z in ((front+.1,lo),(end+.019,hi)):
            S.block(x,y,z+.406,.493,.479,1.114,'mineral',.877,.035)
            S.block(x,y,z+1.,.583,.572,.146,'mineral',.971,.023,0)
            boxflowers(S,rng,x,y,z+1.062,.422)
        for a,b,z0,z1,count in ((front+.064,end,lo,hi,8),(end,-6.232,hi,hi,3)):
            for dz,w,h,c in ((.244,.459,.093,.779),(.938,.374,.124,.736),(1.011,.393,.056,.811)):
                S.beam((x,a,z0+dz),(x,b,z1+dz),w,'mineral',c,h)
            if S.low:continue
            for k in range(1,count):
                t=k/count;v=lin(a,b,t);z=lin(z0,z1,t)
                S.lathe(x,v,[(z+.228,.113),(z+.303,.124),(z+.36,.064),(z+.477,.054),
                             (z+.559,.099),(z+.651,.112),(z+.759,.088),(z+.802,.067),
                             (z+.847,.113),(z+.944,.122)],'mineral',TRIM,n=9)
        for u in (.173*side,):
            S.beam((u,front+.136,lo+.994),(u,end+.025,hi+.984),.041,'iron',RAIL,sides=8)
            S.beam((u,end+.026,hi+.984),(u,end+.421,hi+.984),.041,'iron',RAIL,sides=8)
            for t in (.064,.465,.966):
                y=lin(front,end,t);z=lin(lo,hi,t)
                S.beam((u,y,z+.051),(u,y,z+.981),.038,'iron',RAIL,sides=8)
            if not S.low:
                arc=[(u,front+.144+.154*cos(a),lo+.835+.154*sin(a)) for a in span(pi*.5,pi*1.77,12)]
                for a,b in zip(arc,arc[1:]):S.beam(a,b,.038,'iron',RAIL,sides=6)


def portal(S):
    # Keystone, curved pediment, shuttered main doors and lanterns.
    S.block(0,.277,45.102,1.767,.129,3.456,'oak',(.126,.171,.171))
    for side in (-1,1):
        column(S,1.049*side,-.064,43.424,46.84,.319,.262)
        lantern(S,side*3.037)
    S.block(0.,-.047,47.071,2.489,.309,.719,'mineral',CREAM,.017,1)
    architrave(S,0.,-.222,47.366,2.876,.373,.192)
    sign(S,'MAIRIE',0.,-.242,46.932,1.669,.291,TITLE,.102,gap=3.494)
    # Segmental pediment profile calculated on a circular arc, crown 48.2 m.
    d=1.521;rise=.641;r=(d*d+rise*rise)/(2*rise)
    arc=[(u,47.516+math.sqrt(r*r-u*u)-(r-rise)) for u in span(-d,d,9 if S.low else 22)]
    S.prism(arc,-.244,.053,'mineral',.887,1)
    if S.low:return
    for a,b in zip(arc,arc[1:]):
        S.beam((a[0],-.249,a[1]),(b[0],-.249,b[1]),.227,'mineral',TRIM,.117,ref=(0,0,1))
        S.beam((a[0],-.292,a[1]-.061),(b[0],-.292,b[1]-.061),.036,'mineral',.659,.044)
    for u in span(-.767,.767,10):
        S.block(u,.123,45.064,.03,.07,3.167,'iron',RAIL)
    for v in (43.62,44.01,44.89,45.83,46.091,46.507):
        S.block(0.,.122,v,1.681,.074,.056,'iron',RAIL)
    S.block(0.,.111,45.075,.089,.092,3.382,'iron',RAIL)
    S.block(-.157,.041,44.528,.272,.101,.063,'bronze',BRASS)
    # The memorial plaque is modelled as cast bronze with a fine incised field.
    S.block(2.411,-.113,45.075,1.157,.094,.657,'bronze',0x584D40,.021,1)
    for u in (1.916,2.883):
        for v in (44.82,45.331):
            S.beam((u,-.191,v),(u,-.121,v),.027,'bronze',BRASS,sides=6)
    for j in range(7):
        S.block(2.407,-.17,44.901+j*.064,.721 if j in (0,6) else .891,.015,.017,'bronze',0x766648)
    S.block(1.48,-.093,44.451,.181,.08,.238,'bronze',BRASS)
    banner(S,0.,-.317,48.453,.873,1.332)


def municipal(S,rng):
    W=14.831;D=12.493;roof=52.655
    for face in range(4):
        S.section('01 · Hôtel de ville',('Façade républicaine','Retour ouest','Façade sur la cour','Retour est')[face])
        w,d=(W,D) if face%2==0 else (D,W)
        a=face*pi*.5
        windows=[]
        with S.local(d*.5*sin(a),-d*.5*cos(a),ang=a):
            if face in (0,2):
                windows += [(u,48.188,1.492,2.379,True) for u in (-4.221,0.,4.221)]
                windows += [(u,43.692,1.621,2.452,False) for u in (-4.221,4.221)]
                if face==2:windows.append((0.,43.548,1.661,2.637,False))
            elif face==1:
                windows.append((.686,48.33,3.918,2.396,False))
            else:
                windows.extend((u,48.231,1.412,2.34,True) for u in (-2.89,2.875))
                windows.extend((u,43.897,1.437,2.116,False) for u in (-2.89,2.875))
            holes=windows+([(0.,43.357,1.731,3.356)] if not face else [])
            wall(S,-w*.5,w*.5,.0,43.28,roof-.184,.421,holes,'stone',CREAM)
            S.block(0,.18,41.771,w,.443,3.081,'mineral',.77)
            S.block(0,.029,43.268,w+.087,.179,.178,'mineral',.886)
            box(S,-w*.5,w*.5,.027,.297,52.428,roof,'mineral',.853)
            for x,z,b,h,top in windows:
                window(S,x,z,b,h,top=top,guard=face in (0,2),width=3 if b>2 else 2,
                       glass=(0x485261,0x444F5E,0x394252)[int(x)%3],
                       drop=(.69 if x<0 else .44) if top and x else 0.)
                if face==0 or face==1:
                    boxflowers(S,rng,x,-.385,z+.064,1.79 if face==1 else 1.192)
            for dz,t,b,c in ((47.184,.086,.165,.795),(47.289,.123,.285,.941),(47.394,.074,.364,.713),
                             (48.032,.082,.135,.782),(52.001,.076,.134,.834)):
                S.block(0.,-.27*b,dz,w+.727*b,b,t,'mineral',c,.013,0)
            for side in (-1,1):
                u=side*(w*.5-.275)
                column(S,u,-.034,43.313,52.164,.577,.144,TRIM)
                S.block(u,.005,41.966,.596,.239,2.744,'mineral',.751)
                if face in (0,2):
                    t=u-.256*side
                    gutter(S,t,-.201,41.756 if face==0 else 41.164,52.379,0x657376,.116)
                    if not S.low:
                        S.lathe(t,-.201,[(51.956,.066),(52.117,.129),(52.152,.14)],
                                'iron',ZINC,10)
            cornice(S,-w*.5,w*.5,roof)
            if face==0:
                for u,word,extent in [(-4.221,'LIBERTE',1.646),(0.,'EGALITE',1.702),(4.221,'FRATERNITE',2.238)]:
                    S.block(u,-.059,51.777,extent+.198,.178,.468,'mineral',.919,.024,1)
                    sign(S,word,u,-.175,51.642,extent,.251,TITLE,.094,gap=2.92)
                portal(S)
            elif face==2:
                for u in (-4.221,0.,4.221):
                    S.block(u,-.051,42.079,1.327,.142,.994,'glass',SHADE)
                    if not S.low:
                        for xx in span(u-.62,u+.62,7):S.block(xx,-.126,42.087,.031,.067,1.038,'iron',RAIL)
    S.section('01 · Hôtel de ville','Toit, cartouche sculpté et cheminées')
    pitched(S,-.027,-.058,roof,15.847,13.416,4.256,5.494,'slate',ROOF,.103)
    for side in (-1,1):
        x=side*7.018;z=56.41+.099*side
        S.block(x,-3.099,54.427,.597,2.022,3.901,'brick',.831,.019)
        S.block(x,-3.099,z-.138,.652,2.105,.195,'brick',.921)
        S.block(x,-3.099,z,.716,2.143,.106,'mineral',.661,.024)
        if not S.low:
            # Square mitrons. The six dark throat faces are smoke anchors.
            S.block(x,-3.099,z-.32,.679,2.095,.071,'iron',ZINC)
            for yy in (-3.627,-3.11,-2.61):
                S.block(x,yy,z+.163,.345,.347,.248,'terra',.873,.016)
                S.block(x,yy,z+.299,.394,.387,.065,'terra',.985,.012)
                S.block(x,yy,z+.333,.293,.294,.015,'matte',0x211D1C)
    emblem(S)
    steps(S,rng)


def neighbours(S):
    S.section('02 · Place du 14 Juillet','Immeuble en retrait côté sud')
    for j in range(4):
        angle=pi*.5*j
        w,d=(8.331,11.93) if j%2==0 else (11.93,8.331)
        with S.local(-19.563+d*.5*sin(angle),-.368-d*.5*cos(angle),ang=angle):
            openings=[]
            if j in (0,1,2):
                for i,u in enumerate((-w*.249,w*.24)):
                    openings.append((u,45.772,1.412,2.018,False))
                    openings.append((u,41.671 if i==0 else 41.822,1.552 if i==0 else 2.337,
                                     2.472 if i==0 else 2.295,i==0))
            wall(S,-w*.5,w*.5,0,40.198,48.782,.372,openings,'mineral',(.925,.833,.762))
            for u,z,b,h,door in openings:
                shutters=None
                if z>45:
                    state=('ol','ro','oo')[j][int(u>0)]
                    shutters=(0x899993,state)
                window(S,u,z,b,h,door=door,width=2 if b<1.78 else 3,
                       shutters=shutters,drop=.76 if shutters and u<0 else 0.)
            for u in (-w*.5+.169,w*.5-.169):
                S.block(u,-.025,45.112,.329,.123,7.166,'stone',TRIM)
            S.block(0,-.021,45.01,w,.139,.108,'mineral',.813)
            S.block(0,-.089,48.606,w+.159,.264,.198,'mineral',.866)
            gutter(S,-w*.5+.078,-.197,41.721,48.686,ROD)
    with S.local(-19.568,-.401,ang=pi/2):
        pitched(S,0,0,48.849,12.691,9.047,3.354,3.912,'slate',.969,.097)
        for u,v in ((-3.239,3.882),(.512,.694),(2.971,1.373)):
            S.block(u,v,51.641,.612,.57,1.822,'brick',.922,.016)
            S.block(u,v,52.612,.673,.632,.149,'mineral',.742)
            if not S.low:S.lathe(u,v,[(52.67,.106),(52.989,.124),(53.069,.148)],'terra',.84,n=9)
    box(S,-23.794,-15.599,5.473,9.522,39.61,44.03,'stone',.839)
    S.prism([(5.432,43.862),(5.432,45.877),(9.622,43.947)],-23.826,-15.585,'slate',.832,0)
    S.section('02 · Place du 14 Juillet','Pavillon de l’accueil municipal')
    corner=[(15.35,6.29),(15.32,2.29),(19.78,2.04),(20.01,-4.92),(29.19,-4.74),(29.46,7.5),(26.21,12.98)]
    S.prism(corner,40.295,45.198,'mineral',CREAM)
    # The polygonal pavilion has two intersecting hipped roofs.
    with S.local(24.629,1.476,ang=pi/2+.011):
        pitched(S,0,0,45.126,13.733,9.878,4.104,4.231,'slate',.872,.129)
    with S.local(22.604,6.691,ang=.526):
        pitched(S,0,0,45.118,13.828,8.357,4.187,4.672,'slate',.922,.125)
    for a,b in zip(corner,corner[1:]+corner[:1]):
        S.beam((*a,45.077),(*b,45.077),.256,'mineral',.853,.164)
    from landmarks_school import ribbon
    with S.local(24.584,-4.844,ang=.0196):
        ribbon(S,-1.153,42.031,4.665,2.332,2,WOOD,tints=(0x4E6878,))
        for u in (2.12,3.389):ribbon(S,u,41.968,.813,2.421,1,WOOD)
        if not S.low:
            # Painted graphic on the public-facing display board.
            for j in range(4):
                z=42.212+j*.163
                S.block(-1.143,-.115,z,4.374,.032,.141,'matte',(0x737963,0x7B866E,0x758785,0x819398)[j])
            for i in range(12):
                u=-3.136+i*.357;h=.241+.172*math.sin(1.394*i)
                S.block(u,-.119,42.84+h*.5,.348,.052,h,'matte',0xB8B8A0)
                S.prism([(u-.171,42.84+h),(u+.171,42.84+h),(u,42.991+h)],-.155,-.131,'matte',0x586673,1)
    with S.local(19.872,-1.397,ang=-pi*.4894):
        ribbon(S,0.,41.751,5.643,2.718,5,WOOD,doors=True)
        S.block(0.,-.104,44.808,6.839,.281,.391,'mineral',CREAM)
        sign(S,'ACCUEIL MAIRIE',0.,-.286,44.699,4.714,.209,TITLE,.097,gap=3.04)
        banner(S,-.436,-.116,44.516,.466,.799)
        banner(S,.436,-.119,44.516,.466,.799)
    with S.local(17.553,2.168,ang=-.051):
        ribbon(S,0.,41.739,3.61,2.717,3,WOOD)
    for u,v,angle in ((15.332,4.279,-pi/2),(29.328,1.344,pi/2-.022)):
        with S.local(u,v,ang=angle):
            ribbon(S,0.,42.314,2.787 if u<19 else 8.29,1.924,3 if u<19 else 7,WOOD)
    if not S.low:
        for dy in (-.446,1.647):
            S.beam((20.984,dy,46.393),(22.179,dy,47.39),1.081,'paint',ZINC,.217)
            S.beam((21.021,dy,46.539),(22.047,dy,47.409),.951,'glass',0x627480,.153)


def build(low):
    S=Scene('mairie',low)
    MATS['stone']=(MATS['stone'][0],6.412,*MATS['stone'][2:])
    with S.local(0.,0.,-ORIGIN[2],ang=Q.TOWN.angle):
        municipal(S,random.Random(3713027))
        neighbours(S)
    return S.write({'nom':'Mairie · Place du 14 Juillet','originLocalENU':ORIGIN,
         'yaw':0.,'axis_rad':Q.TOWN.angle,'BD_TOPO_ids':['batiment.'+str(i) for i in (327767,327663,327672,327673)],
         'stairs_EN':Q.TOWN.xy(0.,-10.54),'landing_NGF':43.366,
         'estimates':'Rear windows, plaster, emblem, flower beds, civic flag and service roof intersection'})


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--lod-only' not in args:build(False)
    if '--hero-only' not in args:build(True)
