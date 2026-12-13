"""Prieuré Saint-Laurent and the walled arrival from the Culeveaux, Langeais.

Axes are independently surveyed from the nave and the street. All z coordinates
are NGF elevations. The offset in build() is the only conversion to model space.
"""
import math,sys,random
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import landmark_site as Q
from landmark_arch import *
from landmark_eglise import roundel,ring
from landmark_mairie import box,architrave,cornice
from landmark_jardins import spray,bough
from landmarks_school import GLYPHS,sign,gutter

ORIGIN=(-528.,365.,43.4)
FACING=(.978,.946,.868)
LIGHT=(.991,.99,.972)
WOOD=(.314,.206,.179)
SLATE=(.942,.917,.874)
VERGE=(.419,.351,.331)
ZINC=0x5C5D56
MOSS=(.562,.692,.418)
IRON=0x413D39
WROUGHT=0x514539
GLYPHS['X']=[[(0.,0.),(7.,10.)],[(7.,0.),(0.,10.)]]
GLYPHS['3']=[[(0.,8.55),(1.222,9.759),(3.047,10.),(5.069,9.49),(6.09,8.36),(6.051,6.942),
              (5.148,5.78),(3.126,5.221),(2.101,5.221)],
             [(3.126,5.221),(5.281,4.76),(6.151,3.456),(6.088,1.693),(5.065,.488),
              (3.09,0.),(1.194,.392),(0.,1.788)]]


def roof(S,x0,x1,y,eave,rise,half,ends=True,tiles=True):
    """Two inclined slate planes. The ridge follows the measured building axis.
    Mortared clay ridge caps, zinc troughs, sawn bargeboards and return rafters.
    """
    top=eave+rise
    for side in (-1,1):
        ya=y+side*half
        length=math.hypot(half,rise)
        pts=[(x0,ya,eave),(x1,ya,eave),(x1,y,top),(x0,y,top)]
        uv=[(x0/4.,0.),(x1/4.,0.),(x1/4.,length/4.),(x0/4.,length/4.)]
        S.put(pts+[(a,b,c-.095) for a,b,c in pts],
              [(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],
              'slate',SLATE,[uv,None,None,None,None,None])
        if S.low:continue
        S.beam((x0,ya,eave-.066),(x1,ya,eave-.066),.111,'oak',VERGE,.149)
        S.beam((x0+.025,ya+side*.035,eave-.092),(x1-.024,ya+side*.035,eave-.092),
               .136,'iron',ZINC,sides=8)
        for u in span(x0+.169,x1-.175,max(2,round((x1-x0)/1.46))):
            S.beam((u,ya+side*.035,eave-.095),(u+.043,ya+side*.035,eave-.095),
                   .148,'iron',0x444440,sides=8)
        if ends:
            for u in (x0,x1):
                S.beam((u,ya,eave-.034),(u,y,top-.026),.089,'oak',VERGE,.097)
                start=u+(.196 if u==x0 else -.193)
                for f in (.137,.516,.932):
                    a=lin(ya,y,f);z=eave+rise*f-.151
                    S.block(start,a,z,.337,.147,.147,'oak',mod(VERGE,.754),.013,0)
    if S.low:return
    if tiles:
        # The pale lichen along the weathered ridge is strongest on the sacristy.
        n=round((x1-x0)/.464)
        r=random.Random(137+n)
        for i in range(n):
            xa,xb=lin(x0,x1,i/n),lin(x0,x1,(i+1)/n)
            z=top+r.uniform(-.021,.001)
            c=r.choice(((.924,.627,.412),(.862,.839,.611),(.683,.69,.635),(.947,.882,.782)))
            S.beam((xa,y,z),(xb-.009,y,z),.182,'mineral',c,sides=7)
            S.beam((xa-.011,y,z),(xa+.036,y,z),.189,'mineral',mod(c,.742),sides=6)
    else:
        S.beam((x0,y,top),(x1,y,top),.133,'iron',ZINC,sides=7)


def triangle(S,x0,x1,wc,width,eave,peak,half,mat,col):
    a=width*.5
    k=peak-(peak-eave)*a/half
    S.prism([(wc-a,eave-.274),(wc-a,k-.071),(wc,peak-.063),(wc+a,k-.071),
             (wc+a,eave-.274)],x0+.011,x1-.011,mat,col,axis=0)


def scar(S,rng,x,y,z,w,h,depth,tone=FACING):
    """Rough limestone repair stone with broken rather than machined corners."""
    w,h=w*.5,h*.5
    outline=[(-.977,-.619),(-.726,-.94),(.632,-.933),(.983,-.43),(.971,.591),
             (.684,.952),(-.629,.96),(-.993,.64)]
    points=[(x+u*w*rng.uniform(.843,1.071),z+v*h*rng.uniform(.846,1.104)) for u,v in outline]
    S.prism(points,y-depth,y+.019,'mineral',mod(tone,rng.uniform(.668,1.024)),1)


def wounds(S,rng,left,right,z0,z1,p=.628,tone=FACING):
    if S.low:return
    z=z0
    while z<z1-.03:
        h=rng.uniform(.152,.338)
        x=left+rng.uniform(-.126,0.)
        while x<right-.15:
            b=min(right-x,rng.uniform(.18,.514))
            if rng.random()<p:scar(S,rng,x+b*.5,0.,z+h*.5,b,h,rng.uniform(.012,.068),tone)
            x+=b
        z+=h


def grille(S,x,z,w,h,y=.074):
    # Crossing diagonals trimmed against the two jambs, head and sill.
    for side in (-1.,1.):
        for v in np.arange(-w*.5,h+w*.5,.205):
            a=max(-w*.5,-v); b=min(w*.5,h-v)
            if b-a>.029:
                S.beam((x+side*a,y+side*.008,z+v+a),(x+side*b,y+side*.008,z+v+b),
                       .019,'iron',0x635F56)
    S.block(x,y-.025,z+h*.5,.027,.038,h,'iron',IRON)
    S.block(x,y-.028,z+h*.45,w,.04,.025,'iron',IRON)


def light(S,x,sill,w,h,reveal=.21,trim=FACING,metal=True):
    # Call at the outside face of a rectangular opening, normal towards -Y.
    r=w*.5
    spring=sill+h-r
    pointed_wall(S,x,.176,spring-.018,w+.078,w,.018,r+.018,r+.155,.35,'stone',trim)
    path=[(x-r,sill-.022)]+[(x+a,spring+b) for a,b in lancet(r,r,8)]+[(x+r,sill-.022)]
    S.prism(path,reveal,reveal+.093,'leaded',(.577,.631,.696),1)
    if S.low:return
    for side in (-1,1):
        u=x+(r+.089)*side
        S.block(u,-.004,.5*(sill+spring),.178,.137,spring-sill,'stone',trim,.011)
        S.block(x+side*(r-.017),reveal-.025,.5*(sill+spring),.043,.056,spring-sill,'oak',WOOD)
    S.block(x,-.03,sill-.076,w+.432,.198,.155,'mineral',mod(trim,.779),.015,0)
    archivolt(S,x,.013,spring,w,r,.167,.139,'mineral',trim,8,.014)
    if metal:
        grille(S,x,sill+.021,w-.036,h-r+.01,reveal-.073)
        for ang in span(0.,pi,6):
            S.beam((x,reveal-.055,spring),(x+r*cos(ang),reveal-.055,spring+r*sin(ang)),
                   .015,'iron',IRON)


def portal(S,rng):
    # Two distinct rings. The inner round arch was re-cut into the old entrance.
    sill=44.492;spring=46.416;r=1.264
    wall_tone=(.959,.924,.887)
    pointed_wall(S,0.,.252,sill,9.942,2*r,spring-sill,spring+r-sill,48.557-sill,.502,'wash',wall_tone,16)
    box(S,-4.971,4.971,.002,.491,42.01,sill,'stone',FACING)
    for side in (-1,1):
        S.block(side*(r+.327),-.009,(sill+spring)*.5,.654,.118,spring-sill,'mineral',LIGHT,.017)
        S.block(side*1.961,.007,(sill+spring)*.5,.194,.058,spring-sill,'stone',FACING)
        if not S.low:
            S.block(side*(r+.025),.113,(sill+spring)*.5,.071,.328,spring-sill,'mineral',.841,.008)
    archivolt(S,0.,-.017,spring,2*r,r,.654,.096,'mineral',LIGHT,13,.008)
    archivolt(S,0.,.012,spring,2*(r+.654),r+.654,.196,.091,'stone',FACING,12,.013)
    path=[(-r-.018,sill-.071)]+[(a,spring+b) for a,b in lancet(r+.018,r+.017,18)]+[(r+.018,sill-.071)]
    S.prism(path,.234,.39,'oak',mod(WOOD,.706),1)
    if not S.low:
        # Vertical oak battens are individually trimmed to the arch.
        x0=-r;j=0
        while x0<r-.04:
            x1=min(r,x0+.158)
            za=spring+sqrt(max(0.,r*r-x0*x0))
            zb=spring+sqrt(max(0.,r*r-x1*x1))
            S.prism([(x0+.004,sill+.008),(x0+.004,za),(x1-.004,zb),(x1-.004,sill+.008)],
                    .137+rng.uniform(.0,.017),.256,'oak',mod(WOOD,rng.uniform(.82,1.069)),1)
            if j%2==0:
                for v in (44.972,45.753,46.439):
                    S.beam((x0+.071,.123,v),(x0+.071,.177,v),.023,'iron',IRON,sides=6)
            x0=x1;j+=1
        S.block(0,.122,46.073,.052,.044,3.173,'oak',mod(WOOD,.671),.006)
        S.block(0,.122,44.837,2*r,.056,.14,'oak',mod(WOOD,.793),.008)
        S.block(.071,.088,45.681,.081,.038,.181,'iron',IRON,.009)
        ring(S,.085,.051,45.597,.064,.014,.017,'iron',IRON,n=13)
        archivolt(S,0.,.105,spring,2*r,r,.05,.284,'mineral',.853,16,.003)
    # Punched west light with iron grille.
    wall(S,-4.97,4.97,.0,48.557,50.407,.481,[(0.,48.557,1.038,1.76)],'wash',mod(wall_tone,.861))
    light(S,0.,48.557,1.038,1.76,.281,FACING)
    W=9.942
    S.prism([(-W*.5,50.365),(-W*.5,50.657),(-.052,55.375),(W*.5,50.657),
             (W*.5,50.365)],.017,.416,'wash',mod(wall_tone,.771),1)
    for side in (-1,1):
        x=side*4.573
        S.block(x,-.083,46.432,.944,.319,8.341,'stone',FACING,.036)
        S.block(x,-.156,45.411,1.007,.324,2.733,'stone',mod(FACING,.731),.029)
        S.block(x,-.165,46.714,1.033,.352,.176,'mineral',.864,.024,0)
        if S.low:continue
        for zq in (44.918,45.538,46.31,46.767,47.892,49.066,50.126):
            scar(S,rng,x+rng.uniform(-.282,.205),-.23,zq,.32,.187,.034)
    if S.low:return
    # Ragged shoulders of the vanished porch, soot pockets and putlog holes.
    for xa,xb in ((-4.204,-2.085),(2.082,4.193)):
        wounds(S,rng,xa,xb,44.561,48.743)
    for xa,xb in ((-4.14,-1.041),(1.08,4.16)):
        wounds(S,rng,xa,xb,48.69,50.165,.338)
    for side in (-1.,1.):
        x=2.388*side
        for z,w in ((46.934,.232),(47.117,.261),(47.98,.193),(48.177,.434),(48.375,.239)):
            dx=rng.uniform(-.251,.186)
            scar(S,rng,x+dx,.007,z,w,.197,.033,(.294,.282,.267))
            scar(S,rng,x+dx+.065,-.028,z+.1,w+.051,.112,rng.uniform(.057,.161),FACING)
    for x,z in [(-2.,48.629),(-.761,51.016),(1.106,51.326),(-2.732,50.724),(.06,53.562)]:
        S.block(x,-.022,z,.134,.078,.199,'mineral',.281,.009)
    # Small enamelled wayfinding plaque recovered in the south buttress photo.
    S.block(4.643,-.26,47.044,.615,.061,.274,'paint',0xD5D5C9)
    S.block(4.635,-.292,47.136,.567,.016,.029,'paint',0x686D7B)
    for j in range(2):
        S.block(4.64,-.293,46.998+.055*j,.309 if j==0 else .449,.015,.013,'paint',0x383B42)


def nave(S,rng):
    S.section('01 · Église Saint-Laurent','Façade ouest · cintres, vantaux et moellons')
    with S.local(.124,-.183,ang=-pi/2):
        portal(S,rng)
    S.section('01 · Église Saint-Laurent','Nef, baies hautes et couvertures')
    for side in (-1,1):
        with S.local(10.681,4.787 if side==1 else -5.153,ang=pi if side==1 else 0.):
            openings=[(u,47.541,.734,1.774) for u in (-6.145,-.113,5.828)]
            wall(S,-10.559,10.559,0.,42.124,50.451,.45,openings,'stone',FACING)
            for x,z,w,h in openings:light(S,x,z,w,h,.233)
            eaves(S,-10.548,10.5,0,50.161,mod(FACING,.793))
            for u in (-9.972,9.451):
                gutter(S,u,-.146,43.375,50.136,ZINC,.099)
            if not S.low:
                wounds(S,rng,-9.831,9.571,43.328,45.025,.267)
                for x in span(-9.861,9.857,20):
                    S.block(x,-.144,49.812,.153,.391,.173,'mineral',.71,.017)
    roof(S,-.079,28.452,-.231,50.139,5.312,5.574)
    triangle(S,27.825,28.212,-.231,9.84,50.139,55.451,5.574,'rubble',.969)
    # The low shed along the north boundary follows the line of the side road.
    S.section('01 · Église Saint-Laurent','Appentis du clos')
    with S.local(3.622,5.026,ang=-.295):
        box(S,-1.264,1.339,-.366,9.391,42.311,47.148,'oak',(.437,.382,.318))
        S.prism([(-1.568,47.341),(-1.568,47.485),(1.47,47.92),(1.47,47.781)],
                -.531,9.625,'tray',(.691,.339,.251),1)
        if not S.low:
            for x in span(-1.217,1.25,8):
                box(S,x-.036,x+.036,-.372,9.423,43.09,47.352,'oak',WOOD)
            for y in span(.08,9.25,11):
                S.block(-1.279,y,45.191,.094,.069,4.317,'oak',VERGE)
            S.block(-1.303,4.576,46.983,.094,9.687,.162,'oak',VERGE)


def vestry_window(S,x,z,w,h,top=False):
    S.block(x,.163,z+h*.5,w+.128,.11,h+.091,'glass',0x2F2823)
    if S.low:return
    if not top:
        for side in (-1,1):
            S.block(x+side*(w*.5+.121),.022,z+h*.5,.249,.116,h+.271,'stone',.873)
            S.block(x+side*(w*.5-.028),.098,z+h*.5,.061,.099,h,'oak',WOOD)
        S.block(x,.104,z+h*.511,w,.094,.049,'oak',WOOD)
        S.block(x,.097,z+.041,w,.121,.072,'oak',WOOD)
        S.block(x,-.011,z-.091,w+.438,.182,.172,'stone',.792)
        S.block(x,-.065,z-.029,w+.155,.154,.059,'oak',WOOD)
        S.beam((x-.387-w*.5,-.029,z+h+.067),(x+.422+w*.5,-.045,z+h+.093),.137,'oak',VERGE,.142)
    else:
        S.block(x,.007,z+h+.054,w+.157,.172,.143,'mineral',.852)


def cutting(S,x,y,z,w,h,trim=FACING):
    """Slim squared spur with a sloping limestone cap."""
    S.block(x,y,z+h*.5,w,.456,h,'stone',trim,.019)
    S.prism([(y-.237,z+h-.042),(y+.257,z+h-.042),(y+.248,z+h+.561),
             (y-.231,z+h+.049)],x-w*.522,x+w*.522,'mineral',mod(trim,.876),0)
    if S.low:return
    S.block(x,y,z+1.018,w+.146,.564,2.088,'stone',mod(trim,.856),.012)
    S.block(x,y,z+2.081,w+.159,.589,.109,'mineral',mod(trim,.711),.021)


def chevet(S,rng):
    S.section('01 · Église Saint-Laurent','Croisillons et chœur')
    # The crossing roof projects beyond the nave on each side.
    for side in (-1,1):
        cy=-8.376 if side<0 else 8.229
        with S.local(24.451,cy,ang=pi if side>0 else 0.):
            holes=[] if side<0 else [(0.,47.131,.721,1.679)]
            wall(S,-3.433,3.433,0.,42.165,50.431,.408,holes,'wash',.962)
            for x,z,w,h in holes:light(S,x,z,w,h)
            for u in (-3.119,3.067):
                cutting(S,u,-.181,42.266,.62,7.287)
            if not S.low:
                wounds(S,rng,-2.716,2.716,43.211,47.086,.309)
                if side<0:
                    S.block(-.539,-.052,50.286,.536,.269,.391,'iron',0x393F44,.024)
                    S.block(-.543,-.196,50.326,.433,.039,.249,'glass',0xA7A998)
        box(S,21.023,21.437,min(cy,4.544*side),max(cy,4.544*side),42.165,50.554,'stone',.938)
    box(S,27.507,27.927,-8.311,8.211,42.141,50.689,'stone',.986)
    with S.local(24.579,-.077,ang=pi/2):
        roof(S,-8.741,8.46,0.,50.158,3.038,3.78)
        for x in (-8.366,7.802):
            triangle(S,x,x+.408,0.,6.805,50.158,53.196,3.78,'wash',.96)
    # Freestanding round chevet, tucked into the ashlar choir gable.
    centre=-.469
    for side in (-1,1):
        y=centre+side*3.179
        with S.local(30.79,y,ang=pi if side>0 else 0.):
            openings=[(.709,46.709,.614,1.235)] if side<0 else [(.451,46.149,.771,1.702)]
            wall(S,-3.186,3.182,0,42.093,50.039,.411,openings,'stone',FACING)
            for x,z,w,h in openings:
                if side<0:vestry_window(S,x,z,w,h,True)
                else:light(S,x,z,w,h)
            for x in (-2.82,2.783):
                cutting(S,x,-.094,42.412,.482,5.699)
            eaves(S,-3.18,3.185,.0,49.753,.871)
            gutter(S,2.161,-.131,42.761,49.799,ZINC,.092)
    box(S,33.521,33.931,centre-3.183,centre+3.183,42.115,50.1,'stone',.981)
    triangle(S,33.515,33.932,centre,6.374,49.706,53.121,3.645,'stone',FACING)
    roof(S,27.745,34.065,centre,49.706,3.415,3.645)
    ax=33.397;ay=-.343
    S.lathe(ax,ay,[(42.101,2.644,.638),(43.321,2.646,.799),(46.749,2.609,.991),
                   (48.565,2.567,.916),(48.723,2.617,.714),(48.811,2.622,.817)],
                   'stone',FACING,n=46)
    S.lathe(ax,ay,[(48.759,2.923,.613),(48.847,2.936,.866),(49.109,2.413,.928),
                   (49.427,2.001,.964),(51.393,.053,1.)],'slate',SLATE,n=46)
    for a in (-1.041,-.329,.346,1.038):
        with S.local(ax+cos(a)*2.517,ay+sin(a)*2.517,ang=pi*.5+a):
            cutting(S,0.,-.133,42.341,.499,5.114)
            if not S.low:
                for v in (43.641,44.787,46.547):
                    scar(S,rng,.454,-.053,v,.137,.29,.041,(.711,.514,.384))
    if not S.low:
        for a in span(-1.32,1.36,13):
            with S.local(ax+cos(a)*2.608,ay+sin(a)*2.608,ang=pi*.5+a):
                S.block(0,.01,48.651,.132,.284,.141,'stone',.71,.017)
    # Stepped lower roof linking the crossing and the southern sacristy.
    box(S,27.404,30.204,-7.551,-3.211,42.128,48.033,'stone',.995)
    with S.local(29.007,-5.529,ang=pi*.5):
        S.prism([(-1.517,49.694),(-1.517,49.862),(1.591,48.316),(1.591,48.177)],
                -2.332,2.408,'slate',SLATE,1)
    S.block(30.229,-6.387,44.119,.081,1.023,2.884,'oak',WOOD)
    S.block(30.261,-6.381,45.647,.182,1.531,.199,'oak',VERGE)
    S.section('01 · Église Saint-Laurent','Sacristie et rosiers du chevet')
    y0=-10.328
    for side in (-1,1):
        with S.local(30.537,y0+2.705*side,ang=pi if side>0 else 0.):
            holes=[(-1.781,44.136,.518,1.079)] if side<0 else []
            wall(S,-3.075,3.118,0.,42.133,46.037,.392,holes,'stone',.867)
            for x,z,w,h in holes:vestry_window(S,x,z,w,h)
            gutter(S,2.862,-.146,43.14,45.764,ZINC,.089)
    for side in (-1,1):
        x=30.537+side*3.128
        with S.local(x,y0,ang=side*pi*.5):
            holes=[(1.034,44.056,.467,.958)] if side>0 else []
            wall(S,-2.702,2.702,.0,42.091,46.016,.375,holes,'wash',.982)
            for u,z,w,h in holes:vestry_window(S,u,z,w,h)
            if side>0:
                wounds(S,rng,-2.687,.331,43.024,44.602,.79)
                wounds(S,rng,1.857,2.686,42.967,45.711,.74)
                S.block(.074,-.028,47.103,.264,.098,.413,'mineral',.231)
                S.block(.074,-.046,47.349,.376,.159,.097,'mineral',.929)
                if not S.low:
                    S.block(-1.653,-.039,45.624,.172,.106,.172,'mineral',.727)
                    S.block(.037,-.139,48.899,.475,.311,.332,'iron',0x606562,.022,2)
                    S.block(.038,-.308,48.916,.389,.036,.237,'glass',0x949C9F)
                for u in (-2.514,2.512):
                    box(S,u-.185,u+.18,-.045,.336,42.209,46.046,'stone',.939)
        triangle(S,x-.363 if side>0 else x,x if side>0 else x+.363,
                 y0,5.419,45.654,49.142,3.056,'wash',.981)
    roof(S,27.193,33.848,y0,45.654,3.488,3.056)
    if not S.low:
        for i in range(21):
            x=27.395+i*.297
            z=43.25-(x-27.4)*.041
            y=rng.uniform(-13.748,-13.159)
            h=rng.uniform(.25,.797)
            bough(S,rng,x,y,z-.137,.384,h+.236,(.931,.923,.713),8)
            for j in range(5):
                spray(S,rng,x+rng.uniform(-.24,.24),y+rng.uniform(-.179,.196),z+.132,h,
                      rng.choice((0xB62D53,0xA42B59,0xCC2D4D,0xD73554)))


def tourne(S,rng):
    S.section('02 · Rue des Culeveaux','Tourelle en moellons et cône d’ardoise')
    x,y=Q.TURRET
    S.lathe(x,y,[(45.33,1.482,.487),(46.528,1.47,.621),(47.01,1.469,.804),
                  (49.92,1.43,.893),(50.352,1.433,.682),(50.424,1.485,.691)],
                  'rubble',(.821,.796,.792),n=46)
    S.lathe(x,y,[(50.322,1.481,.621),(50.421,1.532,.84),(50.473,1.557,.923)],
            'mineral',(.772,.739,.653),n=38)
    S.lathe(x,y,[(50.43,1.697,.592),(50.52,1.713,.827),(50.735,1.514,.936),
                  (53.501,.072,.969),(53.575,.045,.969)],'slate',(.764,.748,.736),n=44)
    S.lathe(x,y,[(53.398,.107),(53.528,.063),(53.646,.146),(53.726,.128),
                  (53.852,.026)],'iron',0x474440,n=11)
    if S.low:return
    # The upper limewash has failed in patches, exposing the darker rubble.
    for i in range(15):
        z=46.629+i*.23
        n=rng.randrange(18,30)
        for j in range(n):
            angle=tau*(j+.45*(i%2)+rng.uniform(-.094,.083))/n
            if rng.random()<(.51 if i<9 else .26):continue
            r=1.469-.041*i/14.
            with S.local(x+cos(angle)*r,y+sin(angle)*r,ang=pi*.5+angle):
                tone=rng.choice(((.622,.584,.531),(.39,.362,.329),(.741,.714,.694),
                     (.592,.553,.501),(.279,.251,.223),(.756,.692,.613),(.512,.494,.482)))
                scar(S,rng,0.,.016,z+rng.uniform(-.039,.037),rng.uniform(.181,.397),
                     rng.uniform(.14,.267),rng.uniform(.023,.055),tone)
    S.section('02 · Rue des Culeveaux','Limitation à 30 devant la tour')
    with S.local(*Q.LIMIT30,ang=pi*.514):
        S.block(0,.0,47.376,.057,.086,2.528,'iron',0x999A8D,.005)
        z=48.269
        for dz in (-.185,.188):
            S.block(0,-.045,z+dz,.504,.058,.052,'iron',0x797D7D)
            S.block(0,.049,z+dz,.079,.045,.072,'iron',0x696B69)
        roundel(S,0.,-.077,z,.352,.055,'iron',0xB3B7AE,n=42)
        roundel(S,0.,-.105,z,.339,.014,'matte',0xE0E2DD,n=42)
        ring(S,0.,-.113,z,.289,.076,.013,'matte',0xB82232,42)
        ring(S,0.,-.118,z,.332,.008,.008,'matte',0x703535,42)
        sign(S,'30',0.,-.131,z-.116,.331,.236,0x1D2225,.156,gap=3.145)


def masonry(S,rng):
    S.section('02 · Rue des Culeveaux','Murs de clôture et chaperons moussus')
    for j,path in enumerate(Q.APPROACH):
        for a,b in zip(path,path[1:]):
            x,y,z=a;dx,dy,dz=b[0]-x,b[1]-y,b[2]-z
            length=math.hypot(dx,dy)
            with S.local(x,y,z,ang=math.atan2(dy,dx)):
                S.prism([(-.025,-4.331),(length+.029,dz-4.33),(length+.029,dz-.11),
                         (-.025,-.11)],-.186,.186,'wash',(.831,.817,.793) if j==0 else .912,
                        1,vary=lambda u,v,w:.463+.507*max(0.,min(1.,(w+4.34)/4.09)))
                S.beam((-.024,0.,-.121),(length+.029,0.,dz-.121),.467,'mineral',.716,.112)
                S.beam((-.022,0.,-.046),(length+.036,0.,dz-.046),.434,'stone',
                       (.693,.719,.542) if j else (.736,.733,.719),.098)
                if S.low:continue
                for u in span(.073,length-.07,max(2,round(length/.479))):
                    shade=rng.uniform(.463,.843)
                    v=rng.uniform(-.036,.025)
                    S.beam((u-.224,v,u*dz/length-.026),(u+.209,v,(u+.22)*dz/length-.021),
                           rng.uniform(.362,.468),'mineral',mod(MOSS,shade),rng.uniform(.066,.113))
                if j==1:
                    for k in range(round(length*2.15)):
                        u=rng.uniform(.046,length-.068)
                        v=lin(x,b[0],u/length)
                        if v<4.2 or v>22.26 or (v<12.14 and rng.random()<.529):continue
                        h=rng.uniform(.107,.353)
                        bough(S,rng,u,rng.uniform(.037,.193),dz*u/length-h*.674,
                              rng.uniform(.136,.323),h,MOSS,6)
                        if rng.random()<.42:
                            spray(S,rng,u,.131,dz*u/length-.039,.299,rng.choice((0x74994C,0x897449)))
    # Paired dressed piers and a gate looking north, towards the kerb.
    S.section('02 · Rue des Culeveaux','Portail à deux vantaux côté parc')
    with S.local(28.277,-8.591,ang=math.atan2(-.246,3.257)):
        for side in (-1,1):
            u=side*1.464
            S.block(u,0.,46.015,.549,.671,3.047,'stone',.854,.016)
            for z,w,h,c in [(46.837,.592,.142,.732),(47.422,.617,.171,.726),
                              (47.579,.796,.126,.943),(47.68,.67,.092,.744)]:
                S.block(u,0.,z,w,w+.053,h,'mineral',c,.018)
        S.block(0,.18,45.092,2.743,.623,.314,'stone',.78,.012)
        for side in (-1,1):
            x=.604*side
            S.block(x,0.,45.489,1.166,.118,.537,'paint',0x324636)
            for z in (45.226,45.728,46.566,47.066):
                S.block(x,.0,z,1.171,.071,.061,'iron',0x414436)
            if S.low:continue
            for u in span(-.567,.567,8):
                top=47.291-.199*(u+x)**2
                S.block(x+u,.0,(45.695+top)*.5,.027,.039,top-45.696,'iron',0x3D4537)
                S.lathe(x+u,.0,[(top-.043,.017),(top+.002,.039),(top+.106,.006)],'iron',0x474C3F,n=6)
            for u in (x-.548,x+.548):
                S.block(u,0.,46.162,.063,.071,1.986,'iron',0x313D33)
        box(S,1.848,2.393,.145,.339,44.538,46.197,'mineral',.836)
        box(S,1.79,2.433,.137,.391,46.195,46.289,'mineral',.926)
        S.block(2.121,.354,45.783,.364,.051,.157,'paint',0x999A88)
        S.block(2.122,.38,45.781,.272,.016,.027,'paint',0x4F5552)


def revetment(S,x,z,w,h,paint,style='closed',trim=LIGHT):
    """French folding shutters, nailed wood doors and carved keystones."""
    door=style in ('door','panel','glazed')
    wood=style in ('oak','panel','open')
    mat='oak' if wood else 'paint'
    with S.local(x,0,z):
        S.block(0,.248,h*.5,w+.08,.087,h+.069,'glass',0x27323B)
        S.block(0,.132,h*.5 if style not in ('glazed','open') else .378*h,
                w,.084,h-.016 if style not in ('glazed','open') else .743*h,mat,paint)
        if S.low:return
        for side in (-1,1):
            S.block(side*(w*.5+.105),.016,h*.5,.224,.141,h+.158,'mineral',trim,.014)
            S.block(side*(w*.5+.021),-.027,h*.5,.083,.086,h+.096,'mineral',mod(trim,.736),.009)
            S.block(side*(w*.5-.041),.108,h*.5,.068,.071,h,'paint' if not wood else 'oak',paint)
        if door:
            box(S,-w*.5-.082,w*.5+.083,-.368,.176,-.177,-.007,'stone',.738,.017)
            box(S,-w*.5-.117,w*.5+.117,-.643,-.312,-.407,-.18,'stone',.681,.018)
        else:
            S.block(0,-.074,-.073,w+.437,.248,.137,'mineral',mod(trim,.859),.014,0)
        if wood:
            S.block(0,-.019,h+.114,w+.532,.166,.231,'stone',trim,.013,0)
            for u in span(-w*.5+.078,w*.5-.078,max(2,round(w/.138))):
                S.block(u,.083,h*.5,.017,.024,h-.058,'oak',mod(paint,.576))
            S.block(0,.086,.165,w,.058,.111,'oak',mod(paint,.673))
        else:
            S.block(0,-.021,h+.091,w+.438,.132,.228,'mineral',trim,.021,0)
            S.prism([(-.102,h-.054),(-.147,h+.218),(.149,h+.218),(.102,h-.054)],-.116,-.054,'mineral',.834,1)
            for dx in (-.053,.0,.053):
                S.block(dx,-.117,h+.067,.019,.021,.173,'mineral',.632)
        if style=='closed':
            for j in range(4):
                x=(j-1.5)*w/4
                S.block(x,.071,.5*h,w*.25-.009,.048,h-.086,'paint',paint)
                for k in range(5):
                    S.block(x,.044,h-.147-k*.052,w*.185,.017,.031,'paint',mod(paint,.285))
            S.block(0,.029,.529*h,.027,.039,h-.109,'paint',mod(paint,.659))
        elif style in ('door','glazed'):
            for z0,d in ((.172,.484),(.857,.673)):
                S.block(0,.077,z0+d*.5,w*.724,.099,d,'paint',mod(paint,.889))
                for u in (-w*.357,w*.357):
                    S.block(u,.027,z0+d*.5,.058,.052,d+.047,'paint',paint)
                for v in (z0,z0+d):
                    S.block(0,.032,v,w*.741,.049,.048,'paint',paint)
            S.block(.347,.035,1.127,.059,.089,.139,'iron',0x776952)
            if style=='glazed':
                S.block(0,.089,h*.869,.047,.07,h*.253,'paint',paint)
                S.block(0,.084,h*.75,w,.089,.072,'paint',paint)
        elif style=='louver':
            for j in range(12):
                z=.127+j*(h-.25)/12
                S.block(0,.067,z,w-.151,.071,.065,'paint',mod(paint,.708))
            S.block(0,.042,h*.5,.068,.049,h-.036,'paint',paint)


def house208(S,rng):
    S.section('03 · Maisons des Culeveaux','Pignon de pierre et anciennes attaches · 328208')
    with S.local(5.35,2.96,ang=math.atan2(-.34,6.78)):
        cream=(.872,.814,.755)
        base=[(2.761,47.278,.796,1.169), (5.305,46.214,1.078,2.198)]
        wall(S,0.,6.787,.0,44.47,49.506,.371,base,'mineral',cream)
        for i,(x,z,w,h) in enumerate(base):
            revetment(S,x,z,w,h,WOOD,'panel' if i else 'oak',(.792,.748,.731))
        upper=(2.916,49.428,1.025,1.946)
        wall(S,.0,6.787,.002,49.506,51.714,.392,[upper],'rubble',LIGHT)
        revetment(S,*upper,(.316,.31,.262),'oak',(.866,.822,.749))
        S.prism([(0.,51.549),(.0,51.765),(3.531,54.937),(6.795,51.801),(6.795,51.549)],
                .044,10.971,'rubble',.993,1)
        # Chamfered west face and skewed rear of the cadastral footprint.
        S.prism([(0.,.345),(6.79,.344),(6.72,5.17),(6.5,11.38),(.92,10.54)],
                44.725,51.576,'rubble',.889)
        with S.local(3.478,-.089,ang=pi/2):
            roof(S,.0,11.416,.0,51.389,3.669,3.712,tiles=False)
        gutter(S,6.704,-.102,46.023,51.459,ZINC,.086)
        if S.low:return
        wounds(S,rng,.112,2.184,49.543,51.443,.671)
        wounds(S,rng,3.795,6.562,49.479,51.348,.739)
        for side in (-1,1):
            S.beam((6.432-.266*side,-.068,49.968),(6.432+.266*side,-.068,50.976),.053,'iron',WROUGHT,.052)
        with S.local(6.777,.714,ang=pi/2+.011):
            for side in (-1,1):
                S.beam((-.346*side,-.069,48.937),(.362*side,-.069,49.699),.052,'iron',WROUGHT,.049)
            S.block(-.099,-.064,50.605,.05,.083,.468,'iron',WROUGHT)
            S.block(-.019,-.064,50.812,.219,.074,.042,'iron',WROUGHT)
            S.block(-.177,-.064,50.378,.189,.074,.042,'iron',WROUGHT)
            S.block(-.199,-.073,48.968,.635,.106,.248,'paint',0x2A4D7B)
            for dz in (-.104,.108):
                S.block(-.199,-.132,48.972+dz,.593,.018,.011,'paint',0xE3E3D7)
            sign(S,'CULEVEAUX',-.199,-.139,48.923,.58,.075,0xF5EFE1,.097)
        roundel(S,5.587,.011,47.752,.171,.033,'paint',0xDFE1D8)
        roundel(S,5.587,-.011,47.752,.154,.027,'paint',0x364776)
        ring(S,5.587,-.028,47.752,.132,.024,.021,'paint',0x9E3C47)
        S.beam((5.499,-.044,47.857),(5.682,-.044,47.664),.022,'paint',0xA33642,.025)


def ashlar(S,x0,x1,floor,eave,pitch=.459):
    if S.low:return
    steps=round((eave-floor)/pitch)
    pitch=(eave-floor)/steps
    for side,x in ((1,x0),(-1,x1)):
        for j in range(steps):
            width=.369 if j%2==0 else .229
            S.block(x+side*width*.456,-.019,floor+(j+.5)*pitch,width,.134,pitch-.008,
                    'mineral',.952 if j%2 else .891,.009)


def chimney(S,x,y,z,col=.661,white=False):
    m='mineral' if white else 'brick'
    S.block(x,y,z-1.563,.552,1.011,3.148,m,col,.016)
    S.block(x,y,z-.189,.601,1.101,.118,'mineral',.814,.012)
    S.block(x,y,z-.038,.664,1.131,.111,m,col,.013)
    if S.low:return
    for v in (-.269,.259):
        S.lathe(x,y+v,[(z,.124),(z+.091,.105),(z+.186,.094),(z+.237,.131),
                       (z+.299,.124)],'terra',.84,n=8)


def house206(S):
    S.section('03 · Maisons des Culeveaux','Immeuble aux volets pliants · 328205 et 328206')
    with S.local(14.49,1.66,ang=math.atan2(1.76,8.66)):
        cream=(.943,.872,.828)
        openings=[(1.429,46.338,1.144,2.122,'closed'),(3.432,45.948,.953,2.394,'door'),
                   (4.866,46.338,1.161,2.122,'closed'),(1.429,49.254,1.159,1.826,'closed'),
                   (4.866,49.254,1.161,1.826,'closed')]
        wall(S,.0,6.089,0.,43.967,52.126,.367,openings,'mineral',cream)
        for x,z,w,h,kind in openings:
            revetment(S,x,z,w,h,0xD4D3CC,kind)
        ashlar(S,0.,6.089,45.658,51.677)
        cornice(S,.0,6.093,52.164)
        eaves(S,0.,6.134,-.008,49.079,.922,.166)
        S.prism([(.069,.357),(6.083,.354),(6.718,5.481),(1.057,5.883)],43.35,52.125,'mineral',cream)
        with S.local(3.403,2.691,ang=pi*.46):
            pitched(S,0.,0.,52.095,6.228,6.777,2.486,1.693,'slate',.877,.098)
        S.prism([(.897,4.997),(6.728,4.986),(7.716,11.572),(2.354,12.887)],
                43.05,49.32,'rubble',.891)
        with S.local(4.541,8.47,ang=pi*.439):
            pitched(S,0.,0.,49.306,8.352,6.51,3.121,2.116,'slate',.849,.087)
        chimney(S,.401,1.281,54.292,.853)
        chimney(S,5.882,1.921,54.196,.924)
        gutter(S,6.006,-.171,45.719,52.07,ZINC,.089)
        S.block(2.642,-.111,47.067,.501,.198,.345,'paint',0x80898C,.027)
        box(S,6.071,8.892,.317,3.219,43.663,49.171,'mineral',.912)
        box(S,6.597,8.292,3.162,5.459,43.763,49.254,'stone',.882)
        wall(S,6.076,8.911,.011,43.791,49.186,.371,
             [(7.018,45.674,.979,2.184),(7.019,48.209,.674,.645)],'mineral',.905)
        revetment(S,7.018,45.674,.978,2.184,0xD5D6CB,'glazed')
        revetment(S,7.019,48.21,.674,.645,0xD8D6CD,'louver')
        S.prism([(6.032,49.009),(6.032,50.196),(8.929,49.18),(8.929,49.009)],.0,3.209,'stone',.887,1)
        S.prism([(5.984,50.112),(5.984,50.252),(9.065,49.233),(9.065,49.096)],-.151,3.286,'slate',.972,1)
        S.prism([(6.459,49.174),(6.459,50.367),(8.53,49.318),(8.53,49.122)],3.142,5.617,'slate',.859,1)
        gutter(S,8.892,-.064,45.573,49.271,ZINC,.078)
        if not S.low:
            S.block(7.005,-.032,48.068,.474,.083,.162,'mineral',.853)
            for v in (48.617,48.692):
                S.block(3.079,-.102,v,6.215,.041,.029,'iron',0x4E4842)


def house209(S):
    S.section('03 · Maisons des Culeveaux','Maison d’angle et cheminée claire · 328209')
    with S.local(27.72,4.33,ang=math.atan2(1.54,7.51)):
        frame=0x9FA5A2;stone=(.989,.986,.96)
        holes=[(1.408,45.774,1.115,2.217,'closed'),(3.76,45.248,1.122,2.675,'glazed'),
               (6.164,45.254,1.142,2.658,'glazed')]
        holes.extend((x,49.047,1.134,2.216,'closed') for x in (1.408,3.76,6.164))
        wall(S,.0,7.671,.0,43.327,52.427,.409,holes,'mineral',stone)
        for x,z,w,h,kind in holes:
            revetment(S,x,z,w,h,frame,kind)
        ashlar(S,0.,7.669,44.662,52.112)
        eaves(S,.0,7.673,.0,48.899,.968)
        cornice(S,.0,7.671,52.501)
        S.block(0.,-.109,48.687,.112,.129,7.728,'iron',0x696963)
        gutter(S,7.623,-.167,45.118,52.353,ZINC,.091)
        S.prism([(.097,.365),(7.883,.366),(9.938,4.017),(7.324,4.906),
                 (4.249,5.983),(1.94,6.86)],43.429,52.463,'stone',stone)
        # The roof tapers into the adjoining masonry at the turn in the street.
        v=[(-.321,-.396,52.461),(7.928,-.385,52.461),(10.146,4.221,52.461),
           (1.818,7.181,52.461),(1.514,1.892,54.712),(7.865,1.863,54.769)]
        S.put(v,[(0,1,5,4),(1,2,5),(2,3,4,5),(3,0,4),(0,3,2,1)],'slate',.929)
        S.beam(v[4],v[5],.115,'iron',ZINC,sides=7)
        chimney(S,1.34,1.469,55.826,.964,True)
        with S.local(1.826,1.69,ang=-pi*.5):
            box(S,-.662,.611,-.099,1.519,52.572,53.819,'slate',.832)
            S.block(-.016,-.12,53.198,.843,.089,.967,'glass',0x313844)
            pitched(S,0.,.641,53.843,1.879,1.965,.542,.686,'slate',.826,.085)
        with S.local(8.765,1.954,ang=math.atan2(4.01,2.27)):
            for u in (-.489,):
                for z in (45.895,49.222):
                    S.block(u,-.055,z+1.009,1.282,.139,2.064,'mineral',.942)
                    S.block(u,-.147,z+1.003,1.033,.101,1.829,'paint',frame)
                    S.block(u,-.201,z+1.001,.039,.037,1.816,'iron',ZINC)
                    S.block(u,-.176,z+.042,1.435,.236,.127,'mineral',.82)
        S.prism([(4.248,5.973),(7.345,4.85),(9.942,9.481),(5.439,10.651)],43.083,47.572,'stone',.814)
        S.prism([(4.072,5.92),(7.415,4.67),(10.123,9.562),(5.314,10.831)],47.475,47.631,'slate',.822,skew=0.)
        S.prism([(5.3,47.531),(5.3,49.669),(10.616,47.631)],5.118,7.632,'slate',.864,0)


def build(low):
    S=Scene('saint_laurent',low)
    MATS['stone']=(MATS['stone'][0],6.906,*MATS['stone'][2:])
    MATS['rubble']=(MATS['rubble'][0],4.131,*MATS['rubble'][2:])
    rng=random.Random(4371037)
    with S.local(-ORIGIN[0],-ORIGIN[1],-ORIGIN[2]):
        with S.local(Q.LAURENT.x,Q.LAURENT.y,ang=Q.LAURENT.angle):
            nave(S,rng)
            chevet(S,rng)
        with S.local(Q.CULEVEAUX.x,Q.CULEVEAUX.y,ang=Q.CULEVEAUX.angle):
            tourne(S,rng)
            masonry(S,rng)
            house208(S,rng)
            house206(S)
            house209(S)
    return S.write({'nom':'Église Saint-Laurent · rue des Culeveaux','originLocalENU':ORIGIN,
         'yaw':0.,'axis_rad':Q.LAURENT.angle,'road_axis_rad':Q.CULEVEAUX.angle,
         'BD_TOPO_ids':['batiment.'+str(i) for i in (328329,328208,328205,328206,328209)],
         'gate_EN':Q.LAURENT.xy(.124,-.183),'turret_EN':Q.CULEVEAUX.xy(*Q.TURRET),
         'sign_EN':Q.CULEVEAUX.xy(*Q.LIMIT30),'peak_NGF':55.451,
         'estimates':'Small windows, closed shutters, lost stonework, ivy, shed and blind elevations'})


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--lod-only' not in args:build(False)
    if '--hero-only' not in args:build(True)
