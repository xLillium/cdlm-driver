"""Pichard-Goujon and Rivery Santerre, surveyed football and rugby grounds.

Called by landmarks_sports.py. The main and practice pitches use the same
divider positions. The rugby pitch and the building by the levee are rotated
separately, according to their respective point clouds and orthophotos.
"""
import math
from math import sin,cos,pi,tau
import landmarks_sports_site as D
from landmarks_sports_site import Q
from landmark_lib import lin,mix,span,mod
from landmarks_sports import weave,enclosure,bench,box,slab,ribbon,gutter,ALU,SOOT,WHITE,IVORY,CHALK,FRAME,ZINC,MARINE,VINE

GALV=0x9B9F98
PIPE=0xE2DFD1
TEAL=0x4D6758
POST=0xD5D4C5
COVER=0xEBE8D8
CANVAS=(.977,.964,.927)


def strip(S,plane,rows,kind=0):
    """Stitched mowing bands in the plane of the actual playing surface.

    Rows are pairs of end points and follow the rail jogs. Vertex tint adds
    large-scale differences in condition to the fine seamless turf texture.
    There are no baked images or downloaded ground photographs on the turf.
    """
    base=((.636,.861,.971),(.738,.861,.949),(.854,.838,.817))[kind]
    if S.low:
        for (a,b),(c,d) in zip(rows,rows[1:]):
            pts=[(*p,Q.height(plane,*p))for p in (a,b,d,c)]
            S.put(pts,[(0,1,2,3)],'meadow',base)
        return
    n=max(1,int(round(math.dist(*rows[0])/1.361)))
    vertices=[];colors=[];faces=[]
    def add(a,b):
        for i in range(n+1):
            t=i/n
            x=lin(a[0],b[0],t)
            y=lin(a[1],b[1],t)
            z=Q.height(plane,x,y)
            vertices.append((x,y,z))
            # The central pitch is mown. The river-side rugby ground is
            # patchier, especially on the western half of its playing area.
            bands=cos((x if kind==0 else y)*.858)
            moisture=.054*sin(x*.245+sin(y*.174)*2.1)+.038*sin(y*.375-x*.16)
            patina=.038*cos(y*.741+x*.443)+.037*sin(x*.734-y*1.711)
            exposure=.099*bands+moisture+patina
            wear=min(1.,.04+.16*abs(patina)*12)
            if kind==2:
                wear+=.59*max(0.,min(1.,.318-x*.022+moisture*1.91))
            if kind==0:
                wear+=.46*math.exp(-((abs(x+.345)-52.58)**2*.124+(y-1.6)**2*.061))
            u=mod(base,max(.651,1.+exposure))
            colors.append(mix(u,(1.,.839,.78),min(.86,wear)))
    add(*rows[0])
    for (a,b),(c,d) in zip(rows,rows[1:]):
        m=max(1,round(max(math.dist(a,c),math.dist(b,d))/1.357))
        for k in range(1,m+1):
            t=k/m
            start=len(vertices)-n-1
            add(tuple(lin(i,j,t)for i,j in zip(a,c)),tuple(lin(i,j,t)for i,j in zip(b,d)))
            faces.extend((j,j+1,j+n+2,j+n+1) for j in range(start,start+n))
    # Bend the UV grid continuously over several metres. Straight repetitions
    # of the small grass swatch are too visible from the hill and the stand.
    uv=[((x*.959-y*.285+.37*sin(x*.516+y*.37)+.33*sin(y*.684))/5.5,
         (x*.285+y*.959+.389*cos(y*.517-x*.314)+.26*sin(x*.618))/5.5)for x,y,z in vertices]
    S.put(vertices,faces,'meadow',colors,[[uv[k]for k in q]for q in faces])


def earth_edge(S,ring,plane):
    if S.low:return
    for a,b in zip(ring,ring[1:]+ring[:1]):
        p=Q.height(plane,*a);q=Q.height(plane,*b)
        S.put([(*a,p-.291),(*b,q-.291),(*b,q),(*a,p)],[(0,1,2,3)],'meadow',(.641,.492,.546))


def football_land(S):
    S.section('Pichard-Goujon · installations','Terrain d’honneur et décrochements de la main courante')
    a,b,c,d,e,f=D.WEST
    g,h,i,j,k,l=D.EAST
    strip(S,D.MAIN,[(a,g),(b,h),(e,k),(f,l)])
    strip(S,D.MAIN,[(c,b),(d,e)])
    strip(S,D.MAIN,[(h,i),(k,j)])
    earth_edge(S,D.PITCH,D.MAIN)
    S.section('Pichard-Goujon · installations','Entraînement et plateau stabilisé')
    # Link the two unequal pitch outlines along the same surveyed rail.
    m,n=D.HAB[:2]
    r,s,t,u,v=D.HAB[-5:]
    strip(S,D.TRAIN,[(m,n),((-122.14,a[1]),a),((-122.14,b[1]),b)],1)
    strip(S,D.TRAIN,[((-122.14,c[1]),c),((-122.14,d[1]),d)],1)
    strip(S,D.TRAIN,[((-122.14,e[1]),e),((-122.14,f[1]),f),((-122.14,r[1]),r)],1)
    head=[(-122.14,r[1]),r,s,t,u,v]
    S.put([(*p,Q.height(D.TRAIN,*p))for p in head],[tuple(range(len(head)))],'meadow',(.731,.826,.906))
    earth_edge(S,D.HAB,D.TRAIN)
    # No legible stripes or equipment on this western patch in the ortho.
    slab(S,D.CLAY,D.BALL,.346,'mineral',(.761,.406,.293),above=0.)


def rugby_land(S):
    S.section('Rivery Santerre','Terrain de rugby')
    a,b,c,d,e,f,g,h=D.BALL_PARK
    def left(y):return lin(a[0],h[0],(y-a[1])/(h[1]-a[1])),y
    strip(S,D.RUGBY,[(a,b),(left(c[1]),c),(left(f[1]),f),(h,g)],2)
    strip(S,D.RUGBY,[(c,d),(f,e)],2)
    earth_edge(S,D.BALL_PARK,D.RUGBY)


def football_goal(S,w,h,d):
    """Curved roof, two sleeves, loose back mesh and white side ties."""
    color=0xEEE9D9
    half=w*.5+.054
    for x in (-half,half):
        S.beam((x,0,-.076),(x,0,h+.053),.117,'paint',color,sides=10)
        if not S.low:
            S.lathe(x,0,[(-.037,.091),(.015,.091),(.047,.063),(.18,.062)],'paint',0xBBB6A3,n=8)
            S.beam((x,-d,.048),(x,0,.048),.054,'paint',PIPE,sides=6)
    S.beam((-half-.046,0,h+.049),(half+.046,0,h+.049),.113,'paint',color,sides=10)
    if S.low:return
    frame=((.031,h+.013),(.332*d,h-.098),(.723*d,h-.218),(.884*d,h-.43),(d,.082))
    for x in (-half,half):
        # Sagging football nets are tied to the rear support cords.
        for (v,z),(q,t) in zip(frame,frame[1:]):
            S.beam((x,-v,z),(x,-q,t),.021,'paint',0xD3D0C2,sides=6)
            if q==d:
                S.beam((x,-d,.047),(x,-d,h+.328),.044,'paint',0x687D7D,sides=8)
                S.beam((x,-.723*d,h-.218),(x,-d,h-.181),.026,'iron',0x778776)
            # End nets, parameterised in their own YZ plane.
            weave(S,[(x,-v,.049),(x,-q,.049),(x,-q,t),(x,-v,z)],
                  [(v,0),(q,0),(q,t),(v,z)],0xC2BFB4,.106)
    S.beam((-half,-d,.047),(half,-d,.047),.048,'paint',GALV,sides=6)
    # One continuous sag from left sleeve to right, with a second low wave
    # like the loose goal net in the club photo.
    steps=span(-half,half,16)
    def pt(x,v,z):
        bow=max(0.,1.-(x/half)**2)
        sag=(.108+.109*cos(2.62*x))*bow*(v/d)
        return (x,-v+.097*bow*(1-z/(h+.09)),z-sag*z/h)
    along=0.
    for (v,z),(q,t) in zip(frame,frame[1:]):
        prev=along
        along+=math.hypot(q-v,t-z)
        for x,u in zip(steps,steps[1:]):
            a,b,c,e=pt(x,v,z),pt(u,v,z),pt(u,q,t),pt(x,q,t)
            weave(S,[a,b,c,e],[(x,prev),(u,prev),(u,along),(x,along)],0xDCD8CA,.113)
            if q!=d:S.beam(e,c,.013,'matte',PIPE)
    for x in span(-half+.071,half-.1,16):
        S.beam((x,0,h+.009),(x,-.239,h-.025),.018,'iron',0xA7A193)


def rugby_frame(S,x,y,crossbar):
    grade=Q.height(D.RUGBY,x,y)
    with S.local(x,y,0.,ang=D.H_YAW):
        for u in (-2.8,2.8):
            S.lathe(u,0,[(grade-.221,.082),(crossbar+.03,.075),
                    (crossbar+5.25,.056)],'paint',PIPE,n=10)
            if S.low:continue
            # Neutral sleeves. Field photography does not establish a sponsor.
            for i,(lo,hi) in enumerate(((.042,.305),(.305,1.52),(1.52,1.645))):
                S.block(u,0,grade+(lo+hi)*.5,.293,.312,hi-lo,'matte',TEAL if i==1 else IVORY,.044)
            for h in (.33,1.485):
                S.block(u,0,grade+h,.301,.325,.043,'paint',0x283D36,.047)
            S.lathe(u,0,[(crossbar-.137,.084),(crossbar+.126,.084)],'paint',WHITE,n=8)
            S.lathe(u,0,[(crossbar+5.237,.066),(crossbar+5.271,.066),(crossbar+5.296,.035)],'paint',PIPE,n=8)
        S.beam((-2.79,0,crossbar),(2.79,0,crossbar),.112,'paint',WHITE,sides=10)


def floodlight(S,x,y,z,yaw):
    """Two rectangular luminaires, set on a tapered galvanised mast."""
    top=55.468
    with S.local(x,y,0.,ang=yaw):
        if S.low:
            S.beam((0,0,z-.27),(0,0,top),.144,'iron',ZINC)
            S.block(0,.026,top+.128,1.411,.36,.526,'iron',ALU);return
        S.lathe(0,0,[(z-.312,.229,.69),(z+.142,.229,.86),
                    (z+.294,.154),(z+3.46,.133),(z+10.163,.101),
                    (top,.066)],'iron',ZINC,n=10)
        S.lathe(0,0,[(z+.167,.156),(z+.196,.179),(z+.249,.167)],'iron',GALV,n=10)
        S.block(0,-.131,z+1.137,.179,.104,.482,'iron',0x717B75,.024)
        S.block(0,-.192,z+1.137,.142,.037,.431,'iron',0xB4B5AF,.021)
        S.block(0,0,top-.182,1.439,.107,.081,'iron',SOOT)
        for side in (-1,1):
            u=.452*side
            S.beam((0,0,top-.682),(u,0,top-.213),.047,'iron',GALV)
            with S.local(u,0,top,ang=-side*.31):
                for a in (-.292,.292):
                    S.block(a,0,.081,.043,.082,.528,'iron',ZINC)
                    S.beam((a-.035,0,.107),(a+.035,0,.107),.088,'iron',SOOT,sides=6)
                S.prism([(-.207,.229),(-.172,.437),(.162,.44),(.31,.336),(.141,-.086),
                         (-.033,-.074)],-.28,.28,'iron',0x89928E,axis=0)
                S.prism([(.116,-.097),(.151,-.111),(.337,.335),(.292,.353)],
                        -.279,.279,'glass',0xE9E8D8,axis=0)
                for x in (-.18,0,.18):
                    S.beam((x,.145,-.113),(x,.334,.335),.013,'iron',ZINC)


def shelter(S,w):
    """Bowed team shelter on the touchline. Front edge at local y=0."""
    path=[(-1.486,.025),(-1.461,.545),(-1.362,.943),(-1.195,1.215),
          (-.981,1.418),(-.715,1.553),(-.411,1.616),(-.084,1.635)]
    if S.low:path=path[::3]+[path[-1]]
    else:
        # Cut each corner twice to round the thermoformed panels.
        for repeat in range(2):
            path=[path[0]]+[(lin(a[0],b[0],t),lin(a[1],b[1],t))
                for a,b in zip(path,path[1:]) for t in (.26,.74)]+[path[-1]]
    count=len(path)
    verts=[(x,y+.018*side,z-.018*side) for side in (-1,1)
           for y,z in path for x in (-w*.5,w*.5)]
    colors=[mod(TEAL,.814+.172*sin(z+.14))for x,y,z in verts]
    faces=[(i,i+1,i+3,i+2) for start in (0,2*count)
           for i in range(start,start+2*count-2,2)]
    soft=len(faces)
    for k in (0,1):
        faces.extend((i,i+2,i+2+count*2,i+count*2)for i in range(k,k+2*count-2,2))
    for i in (0,count*2-2):faces.append((i,i+1,i+1+count*2,i+count*2))
    S.put(verts,faces,'paint',colors,smooth=range(soft))
    S.block(0,-.072,1.631,w+.06,.106,.066,'paint',IVORY)
    if S.low:return
    for x in span(-w*.5,w*.5,math.ceil(w/1.76)):
        pipe=path[::2]+[path[-1]]
        for (v,z),(u,h) in zip(pipe,pipe[1:]):
            # Keep the outer flange clear of the bowed skin at mid-chord.
            S.beam((x,v-.012,z+.012),(x,u-.012,h+.012),.069,'paint',IVORY,sides=6)
        S.beam((x,-1.486,.031),(x,-.221,.031),.067,'paint',IVORY,sides=6)
        S.beam((x,-.221,.031),(x,-.079,1.623),.063,'paint',IVORY,sides=6)
        S.beam((x,-1.414,.687),(x,-.168,.687),.041,'paint',IVORY)
    for y,h in ((-.635,.487),(-.979,.487),(-1.09,.697),(-1.134,.851)):
        S.block(0,y,h,w-.058,.16 if h<.5 else .077,.072 if h<.5 else .134,'paint',0xD9D3BD,.019,axis=0)
    S.block(0,-.807,.487,w-.058,.162,.072,'paint',0xD4D0BD,.019,axis=0)
    for x in (-w*.345,w*.345):
        S.beam((x,-.943,.018),(x,-.951,.473),.056,'paint',GALV)
        S.beam((x,-.647,.473),(x,-1.326,.473),.057,'paint',GALV)
    # The footing meets the lower of the terrace and pitch grades.
    S.block(0,-.824,-.069,w+.121,1.56,.302,'mineral',.691)


# Interpolated crest and valley lines at the two fabric peaks of each bay.
# Each row is local Y, elevation at the post, elevation at mid span.
SHELL=[(-41.943,43.745,44.035),(-41.578,43.813,44.066),
       (-41.181,43.897,44.112),(-40.853,43.942,44.264),
       (-40.542,43.995,44.486),(-40.247,44.043,44.729),
       (-39.936,44.093,44.706),(-39.476,44.123,44.622),
       (-39.082,44.163,44.557),(-38.747,44.19,44.543),
       (-38.443,44.224,44.578),(-38.04,44.262,44.663),
       (-37.615,44.296,44.841),(-37.296,44.331,44.984),
       (-36.999,44.377,45.034),(-36.672,44.391,44.902),
       (-36.269,44.381,44.744),(-35.898,44.413,44.587),
       (-35.549,44.441,44.512),(-35.128,44.477,44.543)]


def canopy(S):
    S.section('Pichard-Goujon · tribune','Couverture textile à cinq travées')
    posts=D.STAND_UPRIGHTS
    edges=[-13.497,*posts,12.171]
    # Side wings are the partial bays past the first and last supports.
    for i,(left,right) in enumerate(zip(edges,edges[1:])):
        center=posts[0]-4.448 if i==0 else left
        w=right-left if 1<=i<=5 else 4.448
        xs=span(left,right,4 if S.low else (14 if 1<=i<=5 else 6))
        rows=SHELL if not S.low else [SHELL[i] for i in (0,5,9,14,19)]
        verts=[];faces=[];colors=[]
        n=len(xs);m=len(rows)
        def point(x,j):
            y,lo,hi=rows[j]
            f=(x-center)/w
            a=max(0.,math.sin(math.pi*f))
            shape=a**1.322
            # Leading edge is scalloped in plan as well as in elevation.
            v=y-.331*shape*(j/(m-1))**4+.17*shape*(1-j/(m-1))**3
            return x,v,lin(lo,hi,shape)
        for k in range(2):
            for j in range(m):
                for a,x in enumerate(xs):
                    x,y,z=point(x,j)
                    verts.append((x,y,z-.047*k))
                    f=abs(sin(pi*(x-center)/w))
                    colors.append(mod(COVER,(1.-.137*k)*(.913+.084*f)*(.913 if j==0 else 1.)))
                if not j:continue
                for a in range(n-1):
                    q=k*n*m+(j-1)*n+a
                    faces.append((q,q+1,q+n+1,q+n))
        soft=len(faces)
        border=list(range(n))+[a*n+n-1 for a in range(1,m)]+list(range(n*m-2,n*(m-1)-1,-1))+[a*n for a in range(m-2,0,-1)]
        for a,b in zip(border,border[1:]+border[:1]):
            faces.append((a,b,b+n*m,a+n*m))
        S.put(verts,faces,'matte',colors,smooth=range(soft))
        if S.low:continue
        for j in (0,5,14,m-1):
            for a,b in zip(xs,xs[1:]):
                x,y,z=point(a,j);u,v,h=point(b,j)
                S.beam((x,y,z-.041),(u,v,h-.041),.051,'paint',IVORY,.073)
    S.section('Pichard-Goujon · tribune','Six consoles métalliques, contreventement et attaches')
    for k,x in enumerate(posts):
        y=-40.341
        S.block(x,y,42.559,.131,.163,2.911,'paint',PIPE,.014)
        S.beam((x,-41.977,43.681),(x,-35.162,44.372),.126,'paint',PIPE,.152)
        if S.low:continue
        S.block(x,y,41.374,.28,.284,.111,'iron',GALV,.026)
        S.block(x,y,41.602,.17,.177,.341,'paint',PIPE,.019)
        S.block(x,y,43.739,.15,.187,.348,'iron',GALV,.018)
        for u in (-1,1):
            S.beam((x,y,43.077),(x,-40.34+u*1.231,43.829+.121*u),.064,'paint',PIPE,.076)
            S.beam((x,y,43.358),(x+.619*u,y,43.904),.055,'paint',PIPE,.063)
        if k:
            l=posts[k-1]
            S.beam((l,y,43.928),(x,y,43.928),.083,'paint',IVORY,.104)
            if k in (1,5):
                S.beam((l,y,41.572),(x,y,43.726),.017,'iron',0x82877E)
                S.beam((l,y,43.726),(x,y,41.572),.017,'iron',0x82877E)
        for v in (-40.27,-37.003):
            S.lathe(x,v,[(43.944+.106*(v+40.27),.102),(44.037+.106*(v+40.27),.092)],'iron',ZINC,n=8)


def stand(S):
    S.section('Pichard-Goujon · tribune','Socle et gradins en béton')
    slab(S,D.TERRACE,D.TERRACE_Z,.231,'mineral',(.772,.794,.758),above=0.)
    a,b,c,d=D.STAND_X
    u,v=D.STAND_Y
    top,bottom=D.STAND_Z
    # A continuous ramp for contacts runs under two flights of ten risers.
    # The central five deeper rows have broad concrete seating surfaces.
    steps=5
    for i in range(steps):
        y0,y1=lin(v,u,(i+1)/steps),lin(v,u,i/steps)
        # Sample each tread at its centre so the smooth contact plane stays
        # within half a rise on both sides of the exposed step edge.
        z=lin(bottom,top,(i+.5)/steps)
        box(S,b,c,y0,y1,39.263,z-.049,'mineral',(.732,.763,.774),.024)
        S.block((b+c)*.5,(y0+y1)*.5+.019,z-.028,c-b+.064,y1-y0+.071,.074,'mineral',(.851,.873,.878),.018,axis=0)
        if S.low:continue
        S.block((b+c)*.5,y1+.012,z-.108,c-b,.036,.081,'matte',0x766F62)
        for x in D.STAND_UPRIGHTS[1:-1]:
            S.block(x,(y0+y1)*.5+.019,z+.011,.019,y1-y0+.077,.011,'matte',0x858073)
            S.block(x,y1+.021,z-.238,.019,.032,.277,'matte',0x89857C)
        for dx in (b+.155,c-.155):
            S.block(dx,y1+.008,z+.013,.142,.054,.008,'paint',IVORY)
    S.section('Pichard-Goujon · tribune','Emmarchements latéraux et mur de dossier')
    for edge,inside in ((a,b),(d,c)):
        steep=10 if not S.low else 5
        for i in range(steep):
            y0,y1=lin(v,u,(i+1)/steep),lin(v,u,i/steep)
            z=lin(bottom,top,(i+.5)/steep)
            box(S,min(edge,inside),max(edge,inside),y0,y1,39.274,z,'mineral',(.924,.913,.904))
            if not S.low:
                S.block((edge+inside)*.5,y1+.024,z-.027,abs(edge-inside),.071,.065,'paint',IVORY,.012,axis=0)
        S.prism([(u,39.241),(v,39.241),(v,bottom+.294),(u,top+.248)],
                edge-.067,edge+.067,'panel',(.843,.857,.84),axis=0)
        if S.low:continue
        S.beam((edge,u,top+.273),(edge,v,bottom+.314),.152,'paint',CHALK,.069)
    box(S,a,d,u-.121,u+.044,39.266,top+.26,'panel',(.813,.845,.805))
    S.block((a+d)*.5,u-.045,top+.279,d-a+.162,.221,.078,'paint',CHALK)
    canopy(S)


def field_house(S):
    # The roof is aligned to the historic building, not the nearby pitch.
    # The north side lies some two metres below the south bank.
    S.section('Maison des terrains','Corps de bâtiment et soubassement')
    body=[(-6.092,43.791),(6.098,43.791),(6.098,48.238),
          (.041,51.391),(-6.092,48.253)]
    S.prism(body,-12.583,12.568,'wash',(.982,.96,.877),axis=0)
    box(S,-12.649,12.619,-6.119,6.163,40.641,43.867,'mineral',(.738,.716,.701))
    box(S,-12.703,12.667,-6.188,6.256,43.824,43.985,'stone',.927)
    for x in (-12.462,12.423):
        for y in (-5.984,5.984):
            S.block(x,y,46.116,.462,.428,4.355,'stone',.983,.029)
    S.section('Maison des terrains','Ardoises, rives, gouttières et souches')
    for s,y in ((1,6.658),(-1,-6.676)):
        ridge=51.461
        h=ridge-.497*abs(y)
        S.prism([(0.,ridge-.134),(y,h-.134),(y,h),(0.,ridge)],-13.271,12.911,'slate',1.,axis=0)
        S.block(-.178,y,h-.051,26.217,.143,.117,'iron',0x888C87)
        if S.low:continue
        for x in (-13.243,12.913):
            S.beam((x,0.,ridge-.078),(x,y,h-.078),.138,'iron',ZINC,.194)
        for x in (-12.063,11.927):
            gutter(S,x,6.315*s,41.486 if s>0 else 43.547,h-.217,ZINC,.11)
            S.beam((x,6.315*s,h-.365),(x,y,h-.071),.11,'iron',ALU,sides=8)
        for x in span(-12.369,12.182,28):
            S.beam((x,6.031*s,48.016),(x,6.514*s,48.072),.077,'paint',0x5E5F57,.118)
    S.beam((-13.287,.014,51.445),(12.963,.014,51.445),.184,'iron',ZINC,sides=8)
    if not S.low:
        for x,y in ((-9.16,2.679),(-1.97,.944),(2.433,1.755)):
            z=51.45-abs(y)*.49
            S.lathe(x,y,[(z-.257,.193),(z+.092,.193),(z+.15,.129),(z+.427,.129),
                      (z+.446,.179),(z+.52,.177),(z+.562,.086)],'iron',ZINC,n=8)
    S.section('Maison des terrains','Trames de façade et ouvertures côté levée')
    for s in (-1,1):
        with S.local(0.,s*6.112,ang=pi if s>0 else 0.):
            for x in (-10.883,-7.882,-5.113,-2.059,2.059,5.113,7.882,10.883):
                ribbon(S,x,45.431,1.513,1.748,2,FRAME,louver=True,
                       tints=(0x485656,0x354449,0x526266),reveal=.18)
                if S.low:continue
                S.block(x,-.143,45.344,1.798,.32,.161,'stone',.921,.022,axis=0)
                S.block(x,-.127,47.253,1.788,.249,.178,'stone',.977,.016,axis=0)
                S.block(x,-.124,46.649,1.478,.071,.062,'paint',IVORY)
            if s<0:ribbon(S,0,43.696,1.839,2.712,3,MARINE,doors=True)
            else:ribbon(S,0,45.38,1.914,1.815,3,IVORY)
        S.block(-.022,s*6.191,47.974,25.338,.193,.18,'stone',.943,.018,axis=0)
    with S.local(0.,6.15,ang=pi):
        for x in (-9.977,9.977):
            ribbon(S,x,41.641,2.316,1.991,2,VINE,doors=True)
            S.prism([(-1.172,43.62),(-1.172,43.714),(-.003,44.158),(-.003,44.068)],
                    x-2.536,x+2.536,'slate',.833,axis=0)
            if S.low:continue
            for u in (x-2.213,x-1.44,x+1.44,x+2.213):
                S.beam((u,-.117,43.113),(u,-.972,43.675),.067,'paint',VINE,.089)
        ribbon(S,.387,41.613,2.533,2.33,4,MARINE,doors=True)
        S.prism([(-1.878,44.126),(-1.878,44.28),(-.011,44.647),(-.011,44.507)],
                -1.53,2.191,'slate',.831,axis=0)
        for x in (-1.347,2.008):
            S.beam((x,-.144,43.458),(x,-1.647,44.173),.081,'paint',VINE,.108)
        for x in (-5.368,-2.774,3.719,6.217):
            ribbon(S,x,42.693,1.543,.786,3,IVORY)
    for x,ang in ((-12.587,-pi/2),(12.572,pi/2)):
        with S.local(x,0.,ang=ang):
            for a in (-3.504,3.447):
                ribbon(S,a,45.263,1.432,1.761,2,IVORY)
            ribbon(S,.032,48.179,1.224,1.318,2,IVORY)
            if not S.low:
                for h in span(48.279,49.435,9):
                    S.block(.032,-.137,h,1.221,.083,.061,'paint',0x8B8C81)
    S.section('Maison des terrains','Annexe de service de la rive ouest')
    box(S,-15.369,-12.391,-2.745,2.399,40.863,45.789,'wash',.791)
    S.block(-14.023,-.226,45.988,3.118,5.553,.236,'slate',.963,.021)
    with S.local(-15.377,0.,ang=-pi/2):
        ribbon(S,-.342,42.598,1.87,2.558,2,SOOT,doors=True)


def riverside(S):
    with S.local(D.P.x,D.P.y,0.,ang=D.P.angle):
        football_land(S)
        stand(S)
        for i,(plane,x,y,a,w,h,d) in enumerate(D.GOALS):
            S.section('Pichard-Goujon · buts','But '+str(i+1)+' · '+('honneur'if i<2 else 'entraînement'))
            with S.local(x,y,Q.height(plane,x,y),ang=a):
                football_goal(S,w,h,d)
    with S.local(D.R.x,D.R.y,0.,ang=D.R.angle):
        rugby_land(S)
        S.section('Rivery Santerre','Poteaux et protections')
        for q in D.H_POSTS:rugby_frame(S,*q)
        for x,y in D.R_BENCHES:bench(S,x,y,Q.height(D.RUGBY,x,y),pi/2 if x<0 else -pi/2)
    for frame,group in ((D.P,'Pichard-Goujon · installations'),(D.R,'Rivery Santerre')):
        with S.local(frame.x,frame.y,0.,ang=frame.angle):
            S.section(group,'Projecteurs sur mâts galvanisés')
            for f,plane,x,y,a in D.MASTS:
                if f is frame:floodlight(S,x,y,Q.height(plane,x,y),a)
            S.section(group,'Bancs de touche et abris')
            for f,plane,x,y,a,w in D.SHELTERS:
                if f is frame:
                    with S.local(x,y,Q.height(plane,x,y)-.032,ang=a):
                        shelter(S,w)
            S.section(group,'Main courante et clôtures grillagées')
            for f,plane,path in D.RAILS:
                if f is frame:enclosure(S,path,plane,h=1.021,col=PIPE,top=True)
    with S.local(D.V.x,D.V.y,0.,ang=D.V.angle):
        field_house(S)
