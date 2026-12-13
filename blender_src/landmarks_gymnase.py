"""COSEC des Mistrais. Exterior, track and municipal courts.

The paired ridge heights, roof offsets, field outlines and sports equipment
were measured independently from the IGN LiDAR and orthophotos. The ground-
floor colour layout, glazing and signage are interpretive where unseen.
"""
from landmarks_school import *

STEEL=0x657785
CYAN=0x427B86
FOREST=0x436258
CLAY=0xAC664B
NAVY=0x314F61
MULLION=0xB4BDB9
GLUELAM=(1.,.839,.689)
EAVES=0x7F8F9D
ZINC=0x939FA7
GLASS=(0x738687,0x80939B,0x647D85,0x516E78)
LIGHT=0xBBAB82


def roofline(S,a,b,x0,x1,thickness=.183,tone=.766,ridge=False):
    """Folded roof sheet with a dark soffit, flashing and ridge return."""
    y0,z0=a;y1,z1=b
    p=((y0,z0),(y1,z1),(y1,z1-thickness),(y0,z0-thickness))
    S.prism(p,x0,x1,'tray',tone,0)
    if S.low:return
    for x in (x0,x1):
        S.beam((x,y0,z0-.107),(x,y1,z1-.107),.096,'iron',EAVES,.282)
    for y,z in (a,b):
        S.block((x0+x1)*.5,y,z-.077,x1-x0+.12,.133,.233,'iron',ZINC)
    if ridge:
        S.block((x0+x1)*.5,y1,z1+.021,x1-x0+.084,.509,.071,'iron',STEEL)
    # Sheet seams on broad roofs and a recessed gutter.
    if abs(y1-y0)>9:
        for xx in span(x0+.08,x1-.08,max(1,round((x1-x0)/4.626))):
            S.beam((xx,y0,z0+.005),(xx,y1,z1+.005),.025,'paint',0x909BA3,.021)


def hall(S,north):
    if north:
        S.section('01 · Salles','Tennis couvert · deux courts')
        center=(20.361,130.493);angle=.013;w=42.856;d=38.419
        ends=((-.5*d-.875,92.832),(0.,98.305),(d*.5+.731,92.891))
        z0=87.468
        wallslope=(92.957,93.029); eave=(92.871,92.901)
    else:
        S.section('01 · Salles','Grande salle du COSEC · bandeau vitré en faîtage')
        center=(27.023,86.565);angle=.0141;w=40.783;d=25.362
        ends=((-13.637,93.139),(1.088,98.241),(1.814,96.084),(13.403,92.598))
        z0=87.211
        wallslope=(93.265,92.704); eave=(93.143,92.626)
    with S.local(*center,ang=angle):
        x0=-w*.5;x1=w*.5;y0=-d*.5;y1=d*.5
        # The sloping upper walls finish at the two ends of the hall.
        cross=[(y0,z0-1.11),(y1,z0-1.11),(y1,wallslope[1])]
        cross.extend(reversed([(y,z-.158) for y,z in ends[1:-1]]))
        cross.append((y0,wallslope[0]))
        S.prism(cross,x0,x1,'panel',(.842,.875,.91),0)
        box(S,x0-.042,x1+.042,y0-.044,y1+.043,z0-.951,z0+.627,'mineral',(.772,.791,.852))
        box(S,x0-.052,x1+.056,y0-.061,y1+.06,z0+.629,z0+1.109,'paint',STEEL)
        for i,(a,b) in enumerate(zip(ends,ends[1:])):
            if not north and i==1:
                # The south hall has a 2.16 m vertical skylight between the two slopes.
                S.prism([(a[0],a[1]-.12),(b[0]+.08,b[1]),(b[0],b[1]-.2),(a[0]-.07,a[1]-.1)],
                        x0-.314,x1+.333,'glass',0x728E97,0)
                if not S.low:
                    for xx in span(x0-.309,x1+.312,40):
                        S.beam((xx,a[0]+.065,a[1]),(xx,b[0]+.068,b[1]),.086,'paint',MULLION,.095)
                continue
            roofline(S,a,b,x0-.528,x1+.531,tone=.807 if north else .536 if i==0 else .374,ridge=i==0)
            if S.low:continue
            for xx in span(x0+.742,x1-.744,7):
                if north:
                    ymid=lin(a[0],b[0],.351 if i==0 else .67)
                    for dy in (0.,7.53 if i==0 else -7.53):
                        y=ymid+dy;slope=(b[1]-a[1])/(b[0]-a[0])
                        h=a[1]+(y-a[0])*slope+.06
                        S.block(xx,y,h-y*slope,3.151,1.58,.081,'glass',0xAEB4B3,skew=slope)
                        S.block(xx,y,h+.064-y*slope,.054,1.632,.045,'iron',ZINC,skew=slope)
            if north and not i:
                for xx in (-10.79,14.31):
                    S.block(xx,-.211,98.363,1.357,2.52,.598,'paint',IVORY)
                    S.block(xx,-.211,98.717,1.52,2.689,.144,'iron',ALU)
        # Sloped side glazing and laminated wood structure from the town's
        # interior photographs. The longest of the two bands faces the school.
        for side in (-1,1):
            with S.local(0.,d*.5*side,ang=0. if side<0 else pi):
                crown=eave[side>0]
                bays=8 if north else 7
                interval=(w-.716)/bays
                lintel=crown-.426
                sill=z0+(3.436 if not north else 3.124)
                for j in range(bays):
                    xx=(j+.5)*interval-(w-.716)*.5
                    ribbon(S,xx,sill,interval-.243,lintel-sill,4,MULLION,tints=GLASS)
                    if S.low:continue
                    S.block(xx,-.134,lin(sill,lintel,.491),interval-.124,.144,.082,'paint',MULLION)
                    S.block(xx,-.101,sill-.233,interval-.137,.148,.315,'tray',(.622,.721,.759))
                for u in span(-w*.5+.353,w*.5-.353,bays):
                    S.block(u,-.108,(z0+crown)*.5-.06,.241,.287,crown-z0+.109,'paint',STEEL)
                    if not S.low:
                        S.beam((u,-.118,sill-.285),(u,-.637,crown-.114),.182,'oak',GLUELAM,.254)
                        S.block(u,-.47,crown-.311,.288,.759,.204,'paint',ZINC)
                if not S.low:
                    S.block(0.,-.691,crown-.162,w+1.189,.251,.259,'iron',ZINC)
                    for xx in (-w*.5+.3,-w*.251,w*.251,w*.5-.3):
                        gutter(S,xx,-.275,z0+.251,crown-.214,EAVES,.127)
                if (north and side>0) or (not north and side<0):
                    for u in (-15.043,15.064):
                        ribbon(S,u,z0+.062,2.461,2.246,2,STEEL,doors=True)
        for side in (-1,1):
            with S.local(side*w*.5,0,ang=side*pi*.5):
                S.block(0,-.071,z0+2.031,d-.057,.094,1.918,'tray',(.744,.789,.803))
                for u in (-d*.5+2.997,d*.5-2.997):
                    ribbon(S,u,z0+.042,2.219,2.462,2,STEEL,doors=True)
                if north:
                    ribbon(S,.0,z0+3.839,19.236,1.583,12,MULLION,tints=GLASS)
                else:
                    for xx in (-4.882,4.882):
                        ribbon(S,xx,z0+3.446,6.678,1.169,5,MULLION,tints=GLASS)
                if S.low:continue
                for xx in span(-d*.5+.298,d*.5-.298,8 if north else 6):
                    a=xx*side
                    for (ya,za),(yb,zb) in zip(ends,ends[1:]):
                        if ya<=a<yb:
                            top=za+(a-ya)/(yb-ya)*(zb-za)-.319
                            box(S,xx-.069,xx+.069,-.177,-.003,z0+.108,top,'paint',EAVES)
                            break
                for xx in (-d*.5+5.432,d*.5-5.432):
                    S.block(xx,-.252,z0+2.804,.231,.245,.173,'paint',SOOT)
                    S.block(xx,-.371,z0+2.793,.193,.038,.127,'glass',IVORY)


def joinery(S):
    S.section('02 · Accueil','Galerie de liaison entre les deux salles')
    roofbox(S,7.931,27.343,99.111,110.952,86.412,90.897,'panel',.873,roof=.224)
    for x,ang in ((7.931,-pi*.5),(27.343,pi*.5)):
        with S.local(x,104.831,ang=ang):
            ribbon(S,0,87.389,9.878,2.686,8,STEEL,doors=True,tints=GLASS)
            S.block(0,-.396,90.271,10.839,.897,.139,'iron',EAVES)
            gutter(S,-5.371,-.149,87.63,90.769)
    roofbox(S,3.523,7.542,61.996,73.249,86.391,89.886,'panel',.95,roof=.189)
    roofbox(S,7.523,46.881,69.879,73.996,86.129,90.089,'panel',.923,roof=.186)
    roofbox(S,32.142,36.911,65.012,70.902,86.124,90.038,'panel',.929,roof=.118)
    roofbox(S,46.871,50.482,79.788,84.282,86.146,90.008,'panel',.79)
    with S.local(50.482,82.04,ang=pi*.5):
        ribbon(S,0.,87.309,2.787,2.166,2,STEEL,doors=True)
    S.section('02 · Accueil','Vestiaires et entrée du COSEC')
    cross=[(64.438,86.426),(70.151,86.426),(70.151,92.174),(64.438,90.021)]
    S.prism(cross,7.41,32.182,'panel',.921,0)
    roofline(S,(63.791,89.969),(70.315,92.271),7.214,32.364,.164,.671,True)
    with S.local(19.553,64.438):
        for x in (-7.888,-3.901):
            ribbon(S,x,88.653,2.567,.821,3,MULLION)
        ribbon(S,1.093,87.343,5.63,2.314,5,NAVY,True)
        ribbon(S,8.52,87.392,3.34,2.262,3,NAVY,True)
        box(S,-2.631,4.908,-1.647,.11,89.803,89.977,'paint',NAVY)
        sign(S,'COSEC DES MISTRAIS',1.148,-1.709,89.847,6.301,.248,IVORY,.118,gap=2.77)
        S.block(1.148,-1.61,89.97,7.577,.091,.423,'paint',NAVY)
        for x in D.COSEC_COLS:
            S.block(x,-1.397,88.626,.13,.129,2.563,'iron',STEEL)
            if not S.low:
                S.beam((x,-1.389,89.051),(x,-.357,89.836),.071,'iron',STEEL)
                S.block(x,-1.383,87.486,.25,.256,.373,'mineral',.849)
        if not S.low:
            S.block(5.369,-.131,88.976,1.836,.136,1.142,'paint',MULLION)
            for i,col in enumerate((0xE2DFD1,0xD4D5C9,0xBCC5C7)):
                S.block(4.936+i*.456,-.211,89.063,.397,.018,.579,'matte',col)
            for u in (-11.484,11.31):gutter(S,u,-.181,87.481,90.018)
    # Hipped west pavilion.
    S.section('02 · Accueil','Pavillon ouest et marquise latérale')
    box(S,-.839,14.249,47.469,63.121,86.289,90.319,'panel',.974)
    for x,y,a,w in ((6.706,47.469,0.,15.08),(-.839,55.25,-pi/2,15.643),(14.249,55.25,pi/2,15.643)):
        with S.local(x,y,ang=a):
            for i,u in enumerate((-5.347,-1.804,1.804,5.347)):
                ribbon(S,u,87.465 if i==2 and a>0 else 88.252,2.986,2.251 if i==2 and a>0 else 1.352,
                       3,MULLION,doors=i==2 and a>0,tints=GLASS)
            S.block(0,-.154,90.081,w+.689,.43,.232,'paint',EAVES)
            for u in (-6.989,6.989):gutter(S,u,-.211,87.584,90.196)
    xy=Q.rect(-.982,47.128,15.492,63.277)
    verts=[(*p,90.332) for p in xy]+[(7.347,55.226,92.692)]
    S.put(verts,[(k,(k+1)%4,4) for k in range(4)]+[(3,2,1,0)],'tray',.287)
    for p in xy:S.beam((*p,90.353),verts[4],.138,'iron',STEEL,.093)
    box(S,-1.929,-.797,47.54,62.964,89.079,89.291,'paint',EAVES)
    if not S.low:
        for y in D.PAVILION_COLS:
            S.block(-1.741,y,88.128,.134,.119,2.211,'paint',STEEL)
    # High mono-pitch annex, its upper glazing and the three large rooflights.
    S.section('02 · Accueil','Salle à sheds orientée vers la rue')
    shape=[(55.441,86.582),(69.452,86.582),(69.452,90.588),(55.441,95.689)]
    S.prism(shape,36.261,56.966,'panel',.911,0)
    roofline(S,(55.036,95.919),(69.974,90.658),35.998,57.379,.22,.293)
    for xq in (42.272,46.398,50.531):
        slope=-.3522;z=95.976+(60.361-55.036)*slope
        S.block(xq,60.361,z-60.361*slope,2.261,4.769,.203,'iron',STEEL,skew=slope)
        S.block(xq,60.361,z+.087-60.361*slope,2.061,4.591,.172,'glass',0x69757A,skew=slope)
        if not S.low:
            for y in (58.651,59.728,60.815,61.942):
                S.block(xq,y,z+.183+(y-60.361)*slope,2.145,.048,.045,'iron',STEEL)
    with S.local(46.624,55.441):
        S.block(0,-.007,88.016,20.734,.118,1.029,'mineral',.619)
        for i,u in enumerate((-7.426,-2.478,2.478,7.426)):
            ribbon(S,u,90.041,4.212,4.512,4,STEEL,tints=GLASS)
            if not S.low:
                for h in (91.674,93.242):S.block(u,-.149,h,4.191,.125,.101,'paint',STEEL)
            if i==0:ribbon(S,u,87.389,2.557,2.194,2,STEEL,True)
        for u in (-9.963,9.963):gutter(S,u,-.226,87.586,95.654)
    for x,a in ((36.261,-pi/2),(56.966,pi/2)):
        with S.local(x,62.313,ang=a):
            ribbon(S,0,88.491,10.67,1.534,7,MULLION,tints=GLASS)
            ribbon(S,-a*2.822,91.721,3.895,1.848,3,MULLION,tints=GLASS)
    # Outbuilding beside the tree-lined entrance avenue.
    S.section('02 · Accueil','Local associatif près de la rue')
    with S.local(33.035,37.222,ang=pi/2):
        box(S,-5.486,5.485,-4.01,4.012,86.647,90.521,'panel',.879)
        S.prism([(-4.11,90.423),(4.108,90.423),(0.,93.168)],-5.507,5.504,'panel',.94,0)
        for side in (-1,1):
            roofline(S,(side*4.631,90.344),(0.,93.167),-5.956,5.963,.218,.323,side==1)
            with S.local(side*5.485,0.,ang=side*pi/2):
                ribbon(S,-1.791,87.357,1.911,2.356,2,STEEL,True)
                ribbon(S,1.474,88.298,2.448,1.386,2,MULLION,tints=GLASS)
                S.block(0,-.069,91.566,1.516,.15,.511,'paint',SOOT)
                if not S.low:
                    for dy in span(91.352,91.762,5):S.block(0,-.149,dy,1.443,.101,.031,'iron',ALU)
            with S.local(0,side*4.006,ang=pi if side>0 else 0):
                for xx in (-3.46,0.,3.46):ribbon(S,xx,88.27,2.366,1.381,2,MULLION,tints=GLASS)
                gutter(S,-5.177,-.171,87.602,90.396)


def goal(S,x,y,z,heading,width=3.0,height=2.,depth=.791,net=True):
    """Portable goal with an open front facing local +Y."""
    with S.local(x,y,z,ang=heading):
        w=width*.5
        for side in (-1,1):
            u=w*side
            S.beam((u,0,-.076),(u,0,height),.088,'paint',CHALK,sides=8)
            S.beam((u,-depth,.035),(u,0,.035),.069,'paint',CHALK,sides=6)
            S.beam((u,-depth,0),(u,-depth*.69,height-.08),.049,'paint',CHALK,sides=6)
            S.beam((u,-depth*.69,height-.08),(u,0,height),.049,'paint',CHALK,sides=6)
        S.beam((-w-.036,0,height),(w+.036,0,height),.093,'paint',CHALK,sides=8)
        S.beam((-w,-depth,.033),(w,-depth,.033),.065,'paint',CHALK,sides=6)
        if S.low or not net:return
        for dx in span(-w,w,max(12,round(width/.156))):
            S.beam((dx,-depth,.048),(dx,-depth*.69,height-.093),.009,'matte',0xB9B8AC)
        for h in span(.168,height-.076,11):
            v=depth*(-1+.31*h/height)
            S.beam((-w,v,h),(w,v,h),.009,'matte',0xB9B8AC)
            for u in (-w,w):S.beam((u,0,h),(u,v,h),.009,'matte',0xB9B8AC)


def basket(S,x,y,z,heading,cage=False):
    with S.local(x,y,z,heading):
        reach=.846 if cage else 1.917
        if not cage:
            S.block(0,0,1.58,.166,.155,3.376,'paint',STEEL)
            S.block(0,reach*.5,3.31,.153,reach+.124,.166,'paint',STEEL)
            S.block(0,0,.168,.333,.319,.414,'mineral',.78)
            S.beam((0,.027,2.411),(0,reach-.516,3.281),.098,'paint',STEEL)
        else:
            S.block(0,reach*.5,3.31,.145,reach+.137,.155,'paint',FOREST)
        S.block(0,reach,3.371,1.713,.094,1.093,'paint',IVORY)
        S.block(0,reach+.206,3.036,.154,.392,.071,'paint',CLAY)
        if S.low:return
        for x in (-.286,.286):
            S.block(x,reach+.056,3.256,.039,.023,.467,'paint',CLAY)
            S.beam((0,reach*.593,3.315),(x*2,reach-.102,3.37),.064,'paint',STEEL)
        for h in (3.031,3.472):S.block(0,reach+.057,h,.607,.022,.041,'paint',CLAY)
        for i in range(14):
            a=i*tau/14;b=a+tau/14
            p=(.232*cos(a),reach+.362+.232*sin(a),3.051)
            q=(.232*cos(b),reach+.362+.232*sin(b),3.051)
            S.beam(p,q,.024,'paint',0xB84531,sides=6)
            if i%2==0:
                S.beam(p,(.142*cos(b),reach+.362+.142*sin(b),2.732),.008,'matte',CHALK)


def markloop(S,pts,h,w=.075,col=CHALK):
    for a,b in zip(pts,pts[1:]+pts[:1]):line(S,a,b,h,w,col)


def circle(S,x,y,r,h,col):
    markloop(S,[(x+r*cos(a),y+r*sin(a)) for a in span(0,tau,28,False)],h,.066,col)


def courts(S):
    S.section('03 · Plateau sportif','Paniers et buts · enrobé patiné')
    slab(S,D.BASKET,D.COURT,.297,'sport',(.873,.892,.957))
    for x,y,d in D.COURT_BASKETS:
        basket(S,x,y,Q.height(D.COURT,x,y)+.053,0. if d>0 else pi)
    for x,y,d in D.COURT_GOALS:
        goal(S,x,y,Q.height(D.COURT,x,y)+.055,-pi/2 if d>0 else pi/2)
    if not S.low:
        # Faint court paint. The aerial shows both layouts on a single pad.
        muted=0x9E9B91
        markloop(S,Q.rect(-64.44,26.326,-24.584,46.283),D.COURT,.071,0x939390)
        line(S,(-44.472,26.326),(-44.472,46.283),D.COURT,.064,0xA6A497)
        for x in (-57.36,-31.37):
            markloop(S,Q.rect(x-7.221,22.992,x+7.221,49.859),D.COURT,.079,muted)
            line(S,(x-7.221,36.332),(x+7.221,36.332),D.COURT,.076,muted)
            circle(S,x,36.332,1.804,D.COURT,muted)
            for y,dy in ((22.992,1),(49.859,-1)):
                markloop(S,Q.rect(x-2.332,y+.028*dy,x+2.332,y+dy*5.792),D.COURT,.081,muted)
                circle(S,x,y+dy*5.792,1.82,D.COURT,muted)
        for x in (-49.87,-40.388,-44.469):
            line(S,(x,23.901),(x,48.923),D.COURT,.076,0x8B8A88,.071)
    S.section('03 · Plateau sportif','City stade · palissades et filets')
    slab(S,D.CAGE,D.SKATE,.269,'sport',1.389)
    slab(S,D.CAGE_WALL,D.SKATE,.053,'sport',(.745,1.158,1.013),.061)
    for i,((x,y),(a,b)) in enumerate(zip(D.CAGE_WALL,D.CAGE_WALL[1:]+D.CAGE_WALL[:1])):
        if i in (0,4):continue
        side=i in (3,7)
        w=math.hypot(a-x,b-y)
        z=Q.height(D.SKATE,(x+a)*.5,(y+b)*.5)
        with S.local(x,y,z,ang=math.atan2(b-y,a-x)):
            for h in (.172,1.089):
                S.block(w*.5,0,h,w+.012,.097,.097,'paint',FOREST)
            if side:
                S.block(w*.5,0,3.742,w+.06,.106,.106,'paint',FOREST)
                S.block(w*.5,0,2.263,w,.097,.091,'paint',FOREST)
            for t in span(0.,w,4 if side else max(2,round(w/1.94))):
                S.block(t,0,1.87 if side else .636,.109,.128,3.827 if side else 1.224,'paint',FOREST)
            if S.low:continue
            for t in span(.11,w-.109,round((w-.22)/.17)):
                if not side or abs(t-w*.5)>1.517:
                    S.block(t,0,.639,.081,.055,.884,'paint',FOREST)
                if side:
                    S.block(t,0.,2.955,.018,.022,1.417,'paint',FOREST)
            if side:
                for h in span(2.385,3.644,7):
                    S.block(w*.5,-.014,h,w,.023,.024,'paint',FOREST)
    for x,d in D.CAGE_GOALS:
        z=Q.height(D.SKATE,x,63.96)
        heading=-pi/2 if d==1 else pi/2
        goal(S,x,63.96,z+.065,heading,depth=1.096)
        basket(S,x,63.96,z+.065,heading,True)
    if not S.low:
        z=(D.SKATE[0],D.SKATE[1],D.SKATE[2]+.012)
        circle(S,-48.41,63.946,1.753,z,0xBAC4AE)
        line(S,(-48.41,57.984),(-48.41,69.80),z,.073,0xB1C1B1)
        for x,d in D.CAGE_GOALS:
            markloop(S,Q.rect(x+.117*d,61.798,x+4.003*d,66.124),z,.076,0xB1BBAB)


def field(S):
    S.section('04 · Athlétisme','Piste, ligne droite et terrain central')
    with S.local(-46.46,130.23,ang=.017):
        radius=23.911
        n=22 if S.low else 52
        outer=D.track(n=n)
        inner=D.track(radius,n=n)
        slab(S,outer,D.FIELD,.34,'sport',1.502)
        slab(S,inner,D.FIELD,.135,'meadow',(1.062,.952,.84),.066)
        extension=[(25.179,-26.964),(25.814,-44.902),(30.514,-44.902),(30.514,10.48),
                   (27.13,10.623)]
        slab(S,extension,D.FIELD,.302,'sport',1.431,.06)
        if not S.low:
            for a,b in zip(inner,inner[1:]+inner[:1]):line(S,a,b,D.FIELD,.092,0xBAB6A5,.071)
            markloop(S,D.track(D.RADIUS-.083,n=n),D.FIELD,.064,0xB7B7AA)
            for r in (25.142,26.491):
                markloop(S,D.track(r,n=n),D.FIELD,.058,0xA8A79E)
            for x in (28.313,29.484):
                line(S,(x,-44.873),(x,10.204),D.FIELD,.073,0xB4B1A2,.074)
            for y in (-40.293,-36.007,-30.274):
                line(S,(25.923,y),(30.427,y),D.FIELD,.092,0xBDBAB3,.073)
    for x,y,d in D.TRACK_GOALS:
        u,v=D.T.uv(*F.xy(x,y))
        goal(S,x,y,Q.height(D.FIELD,u,v)+.066,.017 if d>0 else pi+.017,width=6.01,depth=.852)
    S.section('04 · Athlétisme','Accès aux salles depuis les Mistrais')
    slab(S,D.WALK,D.GATEWAY,.346,'sport',1.062)
    if not S.low:
        for x,y in D.GYM_BOLLARDS:
            S.block(x,y,Q.height(D.GATEWAY,x,y)+.099,.28,.28,.337,'mineral',.761)
        for x,y in D.GYM_LIGHTS:
            shade_post(S,x,y,Q.height(D.GATEWAY,x,y),4.841)
        # Cycle stands between the pavilion and the covered entry.
        for u in D.CYCLES:
            z=Q.height(D.GATEWAY,u,61.074)
            for v in (60.676,61.502):
                S.beam((u,v,z-.061),(u,v,z+.787),.056,'iron',ALU,sides=8)
            S.beam((u,60.676,z+.774),(u,61.502,z+.774),.056,'iron',ALU,sides=8)


def model(S):
    hall(S,False)
    hall(S,True)
    joinery(S)
    courts(S)
    field(S)
