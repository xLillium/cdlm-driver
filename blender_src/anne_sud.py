"""Lower rue Anne-de-Bretagne, Langeais. See docs/anne-sud.md for control points."""
import json
import math
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, cos, sin, lin, mod, tint

BAKU=json.loads(Path(__file__).with_name('baku').joinpath('anne_sud.json').read_bytes())

# BD TOPO game XZ rings in street order. Datum is the finished pavement at
# vertex 0, including the small rise over the grade.npy terrain surface.
HOUSES={
    'dix':(327478,42.355,[(-3.8,67.395),(4,59.195),(-2.3,51.895),(-3.8,52.995),
                          (-6.5,49.895),(-6.8,50.195),(-11.7,43.895),(-21,51.195),
                          (-18.3,54.995),(-20,56.795),(-16.2,60.995),(-9,69.295),(-5.9,65.995)]),
    'douze':(327479,42.391,[(-6.8,71.495),(-3.8,67.395),(-5.9,65.995),(-9,69.295)]),
    'axa':(327484,42.457,[(-11.9,78.195),(-8.2,73.195),(-17.4,65.095),
                          (-19.6,67.095),(-21.8,66.695),(-21.4,68.195)]),
    'vingtDeux':(327481,42.518,[(-16.1,82.695),(-11.9,78.195),(-21.4,68.195),(-25.6,72.195)]),
    'vingtSix':(327482,42.609,[(-22.5,89.095),(-16.1,82.695),(-25.6,72.195),(-26.1,72.895),
                                (-29.6,76.295),(-24.2,82.995),(-26.3,85.195)]),
    'onze':(327623,42.152,[(10.3,59.995),(5.2,67.495),(9.4,71.595),(16.2,77.795),
                           (22.2,71.095),(14.9,64.295)]),
    'quinze':(327624,42.279,[(5.2,67.495),(.8,73.595),(8.6,79.695),(8.1,80.195),
                             (13,84.495),(13.9,85.395),(15.7,83.195),(12.7,80.395),
                             (13.3,79.595),(7.2,74.095),(9.4,71.595)]),
    'dixNeuf':(327627,42.346,[(.8,73.595),(-2.4,77.695),(-2.1,78.795),
                              (4.4,84.495),(8.1,80.195),(8.6,79.695)])
}

# Roof sections in metres NGF. Each intermediate vertex belongs to the
# perimeter, measured as a fraction of the corresponding edge.
EAVES={
    'dix':([47.68,51.72,52.23,53.42,51.26,51.96,53.35,52.84,50.64,48.59,48.87,48.19,48.14],
           {5:[(.316,48.08)]}),
    'douze':([47.68,47.68,48.14,48.19],{}),
    'axa':([49.43,49.43,48.29,52.77,51.95,50.25],
           {1:[(.059,51.072),(.481,50.94)],5:[(.496,54.45),(.719,51.76),(.946,51.24)]}),
    'vingtDeux':([49.33,49.33,49.24,50.14],
                 {1:[(.053,50.97),(.511,54.41)],2:[(.66,53.46)],3:[(.399,51.35),(.946,50.93)]}),
    'vingtSix':([48.68,48.68,50.21,49.73,49.61,48.86,49.05],
                {3:[(.519,52.3)],6:[(.464,51.47)]}),
    'onze':([49.444,49.444,49.29,49.54,49.48,49.83],{}),
    'quinze':([49.51,49.51,52.28,52.84,53.14,53.24,50.99,50.71,49.92,52.46,52.25],
              {1:[(.132,51.67),(.389,53.74),(.571,52.28)],10:[(.314,53.73),(.77,51.83)]}),
    'dixNeuf':([49.45,49.45,50.98,51.02,50.34,48.48],
               {2:[(.274,52.57),(.561,50.97)],5:[(.383,50.94),(.676,52.8),(.878,51.43)]})
}

ZINC=0x747678
IVORY=0xf5edda
INK=0x163467
SLATE=(.87,.91,.94)
PROFILES={}
for key,(_,_,fp) in HOUSES.items():
    heights,extra=EAVES[key]
    for i,(a,b) in enumerate(zip(fp,fp[1:]+fp[:1])):
        PROFILES[a,b]=[(0,heights[i]),*extra.get(i,()),(1,heights[(i+1)%len(fp)])]

# The short return roofs over the offset between 10 and 8 bis. Its back
# corner lies 38% along the measured side wall of 327483 in anne_flanks.py.
JOIN_FRONT=(3.8,56.695)
JOIN_BACK=tuple(lin(a,b,.38) for a,b in zip(JOIN_FRONT,(-9.2,41.795)))
JOIN_EAVES=(49.558,50.34)
PROFILES[(-2.3,51.895),(4,59.195)]=[(0,JOIN_EAVES[1]),(1,JOIN_EAVES[0])]


def height(profile,t):
    for (a,h),(b,k) in zip(profile,profile[1:]):
        if t<=b+1e-8:return lin(h,k,(t-a)/(b-a))


def returns(S,key,ring):
    """Clip the exposed portion of each party wall at the neighbouring slate."""
    _,datum,fp=HOUSES[key]
    heights,extra=EAVES[key]
    def at(i,t,h):
        a,b=ring[i],ring[(i+1)%len(fp)]
        return (lin(a[0],b[0],t),lin(a[1],b[1],t),h-datum)
    p=[(*a,h-datum) for a,h in zip(ring,heights)]
    q={i:[at(i,t,h) for t,h in pts] for i,pts in extra.items()}
    for i in range(1,len(fp)):
        a,b=fp[i],fp[(i+1)%len(fp)]
        own=PROFILES[a,b]
        other=[(1-t,h) for t,h in reversed(PROFILES.get((b,a),[(0,datum-1.42),(1,datum-1.42)]))]
        cuts=sorted({t for t,_ in other+own})
        for l,r in zip(cuts,cuts[1:]):
            h,k=height(own,l),height(own,r)
            u,v=height(other,l),height(other,r)
            if h<=u and k<=v:continue
            if h<u or k<v:
                f=(h-u)/(h-u+v-k)
                peak=at(i,lin(l,r,f),lin(h,k,f))
                face=[at(i,l,u),peak,at(i,l,h)] if h>u else [peak,at(i,r,v),at(i,r,k)]
            else:
                face=[at(i,l,u),at(i,r,v)]
                if k>v+1e-6:face.append(at(i,r,k))
                if h>u+1e-6:face.append(at(i,l,h))
            S.panel3(face,'stone',.854)
    return p,q


def roof(S,key,ring):
    p,q=returns(S,key,ring)
    datum=HOUSES[key][1]
    stacks=[]
    def pt(x,y,h):return (x,y,h-datum)
    ridges=[]
    if key=='dix':
        # The low wing shares two edges of the lean-to at 12. Close the
        # vertical step at the left of the steep Renaissance gable.
        l,t=pt(3.852,0,47.68),pt(3.852,3.051,48.2)
        a,b=pt(3.852,0,51.72),pt(3.852,3.051,52.49)
        c,d=pt(7.959,0,56.48),pt(8.58,7.83,56.5)
        e,f=pt(-1.2,5.08,51.8),pt(.86,18.05,50.86)
        g,j=pt(7.23,9.6,56.63),pt(7.01,14.61,56.92)
        u,v=pt(4.92,16.56,52.44),q[5][0]
        m,n=pt(1.532,5.04,49.15),pt(-.078,16.23,51.58)
        S.panel3([l,t,b,a],'stone',.846)
        S.panel3([t,m,b],'stone',.826)
        faces=[[p[0],l,t,p[12]],[p[12],t,m,e,p[11]],[a,c,d,b],[c,p[1],p[2],d],
               [p[2],p[3],g,d],[b,d,g,m],[m,g,j,u,f],[u,j,v],[v,j,g,p[3],p[4],p[5]],
               [u,v,p[6],p[7],f],[p[11],e,n,p[10]],[e,m,f,n],[n,f,p[7],p[8]],
               [p[10],n,p[8],p[9]]]
        ridges=[(c,d),(d,g),(g,j),(e,n)]
    elif key=='douze':
        faces=[p]
    elif key=='axa':
        l,k,r=q[5]
        s,t=q[1]
        a,b=pt(3.05,2.14,53.16),pt(3.25,5.09,53.12)
        c,d=pt(3.97,6.36,54.43),pt(3.46,8.15,53.49)
        faces=[[p[0],p[1],s,r],[r,s,a],[s,t,b,a],[a,b,k,r],[k,b,c,l],[b,t,c],
               [c,t,p[2],p[3],d],[c,d,p[5],l],[d,p[3],p[4],p[5]]]
        ridges=[(r,s),(a,b),(b,c),(l,c),(c,d)]
    elif key=='vingtDeux':
        s,t=q[1]
        l,r=q[3]
        a,b,c=pt(3.06,2.88,53.46),pt(3.1,7.16,54.46),pt(3.11,8.51,53.42)
        d=q[2][0]
        faces=[[p[0],p[1],s,r],[r,s,a],[s,t,b,a],[r,a,b,l],[l,b,c,d,p[3]],
               [b,t,p[2],d,c]]
        ridges=[(r,s),(a,b),(b,t),(b,c),(c,d)]
        stacks=[(6.169,10.15,55.48,.624,1.396)]
    elif key=='vingtSix':
        a,b=q[6][0],pt(5.26,2.81,51.4)
        c,d=pt(5.91,1.98,52.17),q[3][0]
        e=pt(5.91,0,52.17)
        S.panel3([pt(2.79,0,48.68),p[1],e],'stone',.921)
        l=pt(2.79,0,48.68)
        faces=[[p[0],l,b,a],[a,b,p[5],p[6]],[l,e,c,b],[e,p[1],p[2],p[3],d,c],
               [c,d,p[4],p[5],b]]
        ridges=[(a,b),(e,c),(c,d)]
        stacks=[(2.931,2.971,53.39,.433,.882),(9.091,11.947,53.91,.54,1.132)]
    elif key=='onze':
        a,b=pt(4.57,3.01,52.75),pt(6.52,13.55,52.74)
        faces=[[p[0],p[1],a],[p[1],p[2],p[3],b,a],[p[3],p[4],b],[p[4],p[5],p[0],a,b]]
        ridges=[(a,b),(p[0],a),(p[1],a),(p[3],b),(p[4],b)]
        stacks=[(9.286,4.049,53.497,.617,1.174)]
    elif key=='quinze':
        a,b,c=q[1]
        d,e=q[10]
        faces=[[p[0],p[1],a,e],[e,a,b,d],[d,b,c,p[9],p[10]],[c,p[2],p[3],p[8],p[9]],
               [p[3],p[4],p[5],p[6],p[7],p[8]]]
        ridges=[(a,e),(b,d),(p[3],p[5])]
        stacks=[(6.21,4.17,54.52,1.373,.516)]
    else:
        a,b=q[2]
        c,d,e=q[5]
        t=pt(2.76,5.88,51.07)
        faces=[[p[0],p[1],p[2],e],[e,p[2],a,d],[d,a,b,t,c],[c,t,p[4],p[5]],[t,b,p[3],p[4]]]
        ridges=[(e,p[2]),(a,d),(c,t),(t,b)]
        stacks=[(1.253,3.892,55.18,.805,.783)]
    for face in faces:S.panel3(face,'slate',SLATE)
    for a,b in ridges:S.beam(a,b,.079,'iron',ZINC,sides=6)
    for x,y,h,w,d in stacks:
        z=h-datum
        S.block(x,y,z-2.966,w,d,5.543,'stone',.762)
        S.block(x,y,z-.341,w+.069,d+.079,.436,'paint',0x935842)
        if S.low:continue
        for dz in [-.554,-.147]:
            S.block(x,y,z+dz,w+.129,d+.124,.081,'mineral',.837)
        for t in [-.213,.213]:
            S.lathe(x+(w>d)*t*w,y+(d>=w)*t*d,[(z-.124,.109),(z+.086,.093),(z+.1,.112),
                    (z+.153,.113)],'paint',0x884735,n=9)


def facade(S,key):
    for part in BAKU[key]:
        mat=part['mat']
        pts=list(zip(*[iter(part['verts'])]*3))
        col=tint(part['col'])
        if mat in ('mineral','stone','crepi'):
            col=mod(col,{'mineral':(1.41,1.58,1.87),'stone':(1.32,1.47,1.74),
                         'crepi':(1.18,1.21,1.28)}[mat])
        def shade(x,y,z):
            if mat=='glass':return .79+.48*((z+.1)%3)/3
            reveal=1.-.33*min(1,max(0,y*3.1))
            foot=.73+.27*min(1,max(0,z*.92))
            return foot*reveal*(.976+.024*sin(7*x+1.6*sin(z*3.7)))
        S.put(pts,part['faces'],mat,col,vary=shade)


# Compact silhouettes preserve the double height break, shutters, cornice
# and individual dormers. At distance all surfaces share a single draw.
BAYS={
    'dix':([1.098,2.968],4.132,[]),
    'douze':([2.99],4.122,[]),
    'axa':([1.639,4.581],4.981,[1.639,4.581]),
    'vingtDeux':([1.698,4.444],4.836,[1.698,4.444]),
    'vingtSix':([1.15,3.714,5.776,7.989],4.267,[1.878]),
    'onze':([1.481,4.611,7.683],5.131,[]),
    'quinze':([1.365,3.79,6.17],4.975,[1.759,5.316]),
    'dixNeuf':([1.329,3.713],4.929,[2.178])
}
DOORS={'dix':[(1.456,1.614)],'vingtSix':[(1.006,1.053),(5.704,1.116)],
       'onze':[(5.775,2.321)],'quinze':[(1.346,2.067),(6.17,1.252)],'dixNeuf':[(1.329,1.239)]}


def silhouette(S,key,w):
    h=EAVES[key][0][0]-HOUSES[key][1]
    xs,z,dormers=BAYS[key]
    end=3.852 if key=='dix' else w
    S.stripwall(0,end,0,-.55,h,'crepi')
    if key=='dix':
        S.stripwall(end,w,0,-.51,9.365,'stone')
        S.panel3([(end,0,9.365),(w,0,9.365),(7.959,0,14.125)],'stone',.98)
        for x,t,a,b in [(7.14,2.211,2.59,2.79),(10.038,1.472,1.184,2.94),(5.2,5.2,.842,2.13),
                        (8.487,5.2,1.41,2.13),(6.36,7.952,1.56,1.97),(8.664,7.952,1.56,1.97),
                        (7.402,10.72,.566,1.21),(8.506,10.72,.566,1.21)]:
            S.slab(x,-.018,t,a,b,0x414242)
    elif key=='axa':
        S.slab(3.11,-.016,1.546,4.95,2.94,0x42546a)
        S.slab(1.002,-.09,3.331,.63,.63,INK)
    elif key=='vingtDeux':
        S.slab(3.177,-.022,1.379,4.86,2.65,0x653039)
        S.block(3.126,-.32,3.421,5.54,.668,.089,'matte',0xccb694)
    elif key=='douze':S.slab(2.993,-.016,1.579,3.26,2.28,0x34616a)
    for x,a in DOORS.get(key,()):S.slab(x,-.018,1.418,a,2.652,0x535348)
    for x in xs:S.slab(x,-.017,z,1.088,1.307 if h<6 else 1.923,0x424a53)
    for x in dormers:
        S.block(x,.728,h+.758,1.256,1.568,1.611,'mineral',.914)
        S.slab(x,-.063,h+.74,.901,1.32,0x404552)


def agency(S):
    # Closed, stepped bronze-and-glass entry. The far Piece face is also
    # the runtime orientation reference for the two separated shop lights.
    S.block(3.11,2.16,1.533,5.044,.092,2.998,'piece',0xb7af9f)
    for z,col in [(.063,0x827665),(3.021,IVORY)]:
        S.block(3.11,1.08,z,4.979,2.194,.047,'piece',col)
    for x in [.609,5.611]:
        S.block(x,1.087,1.52,.059,2.193,2.971,'piece',0xcbc5b7)
    for x in [1.357,2.636,3.914,5.194]:
        S.block(x,.872,2.916,.323,.119,.084,'iron',ZINC)
    # Reception desk, a desktop monitor, folders and the blue partition.
    S.block(2.136,1.537,.544,2.771,.712,.914,'piece',0xd1c4ad,ch=.026)
    S.block(2.136,1.51,1.012,2.874,.832,.079,'piece',0x89654b,ch=.017)
    S.block(2.136,1.179,.759,2.634,.028,.267,'piece',INK)
    S.block(2.129,1.689,1.214,.064,.112,.336,'iron',0x3c3937)
    S.block(2.129,1.649,1.422,.622,.08,.389,'piece',0x393834,ch=.024,axis=1)
    S.block(1.12,2.069,1.525,.916,.112,2.887,'piece',INK)
    for j in range(8):
        S.block(2.966+j*.106,1.367,1.224,.1,.237,.342,'piece',
                [0xbd4243,INK,IVORY][j%3])
    S.block(4.531,1.667,.533,.721,.724,.168,'piece',0x354977,ch=.044)
    S.block(4.531,1.943,.834,.711,.123,.674,'piece',0x354977,ch=.048)
    for a in [-1,1]:
        for b in [-1,1]:
            S.block(4.531+.281*a,1.667+.243*b,.276,.042,.044,.381,'iron',ZINC)
    # Small suspended office posters, brochures and fascia type.
    for i,(x,z) in enumerate([(1.451,1.856),(3.318,1.856)]):
        for s in [-1,1]:S.block(x+.327*s,.293,1.535,.007,.008,2.807,'iron',ZINC)
        S.block(x,.267,z,.706,.031,.952,'piece',IVORY)
        S.slab(x,.246,z+.119,.648,.47,0x5c829b if i else 0x7d9eae,'piece')
        # Small paper illustrations of a house and car. No raster signage.
        with S.local(x,.235,z+.094):
            if i:
                S.prism([(-.251,-.097),(.263,-.097),(.243,.001),(.147,.05),
                         (.063,.139),(-.113,.139),(-.198,.028),(-.259,.012)],0,.007,'piece',INK,1)
                for a in [-.154,.154]:
                    S.beam((a,.01,-.092),(a,-.012,-.092),.093,'piece',IVORY,sides=10)
                S.slab(-.013,-.009,.087,.164,.061,IVORY,'piece')
            else:
                S.slab(0,0,-.017,.317,.231,IVORY,'piece')
                S.prism([(-.221,.067),(.221,.067),(.041,.197)],-.014,-.006,'piece',0xb84439,1)
                S.slab(.066,-.009,-.058,.083,.15,INK,'piece')
                S.slab(-.082,-.009,-.01,.082,.084,INK,'piece')
        S.slab(x,.242,z-.177,.598,.055,INK,'piece')
        S.slab(x-.121,.24,z-.308,.358,.031,0xbd4243,'piece')
        for j in range(3):S.slab(x,.24,z-.232-.019*j,.564,.009,0x666875,'piece')
        S.sign_text('AXA',x-.193,.239,z+.411,.174,.064,INK,'piece')
    S.slab(4.806,.321,1.693,.373,.486,IVORY,'piece')
    S.sign_text('AXA',4.806,.315,1.789,.241,.081,INK,'piece')
    for j in range(4):S.slab(4.806,.315,1.682-.049*j,.229,.013,INK,'piece')
    S.sign_text('AXA',1.002,-.195,3.226,.558,.204,0xffffff,'paint')
    S.sign_text('Assurances et Banque',3.44,-.15,3.364,3.205,.218,INK,'paint')
    S.sign_text('Assurances et Placements',2.338,.083,.383,2.066,.118,IVORY,'piece')
    # The panels are intentionally one-sided. Keep their local -Y normals
    # even when this particular quarter's origin lies across the street.
    S.section('Rue Anne de Bretagne','AXA · Vitrage et éclairage')
    S.slab(2.376,.134,1.537,3.404,2.837,0x879ca8,'vitrine')
    S.slab(4.806,.398,1.537,1.357,2.837,0x879ca8,'vitrine')
    for x in [1.357,2.636,3.914,5.194]:S.slab(x,.808,2.916,.289,.059,0xffe6bc,'lampes')
    S.part.finish(preserve_winding=True)


def joins(S,key,ring):
    def local(point):
        x0,z0=HOUSES[key][2][0]
        dx,dz=point[0]-x0,z0-point[1]
        return (dx*S.c+dz*S.s,dz*S.c-dx*S.s)
    if key=='dix':
        # The two BD TOPO polygons stop 2.508 m apart at street level.
        # Turn the tuffeau into 8 bis using its exact front corner and line.
        corner,back=local(JOIN_FRONT),local(JOIN_BACK)
        a,b=ring[1:3]
        top,rise=(h-HOUSES[key][1] for h in JOIN_EAVES)
        S.solid([a,corner,back,b],-.604,rise,'Retour vers le 8 bis')
        S.panel3([(*a,top),(*corner,top),(*back,rise),(*b,rise)],'slate',SLATE)
        S.panel3([(*back,-.604),(*b,-.604),(*b,rise),(*back,rise)],'stone',.832)
        with S.edge(a,corner) as w:
            S.panel3([(0,0,-.43),(w,0,-.43),(w,0,top),(0,0,top)],'stone',.976)
            S.bossage(.012,w-.012,0,.252,top-.161,pas=.394,ton=.797)
            S.course(w/2,0,top-.204,w-.217,[(.087,.091,.891),(.136,.117,1.)])
    elif key=='axa':
        # A low barred gate closes the recess between the zinc roof and 20.
        corner=local(HOUSES['douze'][2][0])
        with S.edge(ring[1],corner) as w:
            S.obstacle(.02,w-.02,.144,.239,-.33,1.912,'Grille de la cour')
            S.block(w/2,.196,.449,w-.02,.093,1.217,'paint',0xb1b5ab)
            S.block(w/2,.05,-.094,w+.023,.342,.102,'mineral',.826)
            for x in [.05,w-.05]:S.block(x,.196,.93,.068,.084,2.036,'iron',0xa3a79c)
            for z in [1.056,1.901]:S.block(w/2,.196,z,w,.087,.058,'iron',0xbfc4b7)
            if not S.low:
                for j in range(1,18):
                    S.block(w*j/18,.196,1.481,.027,.039,.873,'iron',0xa3a79c)
    elif key=='dixNeuf':
        # Narrow side street visible past the clipped corner. Keep its
        # lower masonry flush against the surveyed wall next to the road.
        with S.edge(ring[2],ring[3]) as w:
            S.bossage(.021,w-.02,0,.098,3.192,pas=.429,ton=.68,large=1.189)
            for x in [1.972,5.868]:
                S.slab(x,-.022,4.789,1.103,1.85,0x776b59)
                if S.low:continue
                for s in [-1,1]:S.block(x+s*.612,-.036,4.789,.121,.113,2.141,'mineral',.944)
                S.block(x,-.066,3.811,1.398,.195,.121,'mineral',.792)
                S.block(x,-.037,5.787,1.347,.143,.152,'mineral',.841)
                for j in range(9):S.slab(x-.497+.124*j,-.027,4.78,.106,1.82,0x887d66)


PLATES={'dix':('14',10.922,2.489),'douze':('12',.859,2.591),'axa':('20',5.848,3.124),
        'vingtDeux':('22',5.824,2.697),'vingtSix':('26',1.867,2.354),
        'onze':('11',4.071,3.127),'quinze':('15',5.126,2.356),'dixNeuf':('19',.381,2.382)}


def details(S,key,w):
    n,x,z=PLATES[key]
    S.block(x,-.041,z,.219,.038,.165,'paint',0x2a435a,ch=.018,axis=1)
    S.sign_text(n,x,-.065,z,.128,.096,IVORY,'paint')
    if key=='dix':
        S.block(.407,-.041,2.553,.219,.038,.165,'paint',0x2a435a,ch=.018,axis=1)
        S.sign_text('10',.407,-.065,2.553,.128,.096,IVORY,'paint')
        S.bossage(3.873,w-.022,0,.391,9.118,
            [(7.14,.875,2.594,1.625,1.174),(10.038,.011,1.193,2.429,.598),
             (10.038,3.335,.396,.433,.216),(5.201,4.173,.842,2.131,0),
             (8.487,4.173,1.41,2.131,0),(6.36,6.968,1.568,1.972,0),
             (8.664,6.968,1.567,1.972,0)],pas=.376,lit=.008,ton=.867,large=.914)
    if key=='vingtDeux':
        S.sign_text('Le Charles VIII',3.177,-.226,3.099,3.213,.311,0x35312c,'paint',shear=.138)
    if key=='axa':
        S.bossage(.022,w-.022,0,.302,6.558,[(3.11,.066,4.958,2.936,0),
                   (1.639,3.783,1.446,2.431,0),(4.581,3.783,1.446,2.431,0)],pas=.434,large=0)
        agency(S)


def build(low):
    S=Pierre('anne_sud',[-6.34,42.27,72.16],218,low)
    tops={'dix':57.12,'douze':48.19,'axa':54.45,'vingtDeux':54.46,
          'vingtSix':52.3,'onze':52.75,'quinze':53.74,'dixNeuf':52.8}
    for key,(number,datum,fp) in HOUSES.items():
        (x,z),(u,v)=fp[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle))
                  for i,j in fp]
            w=ring[1][0]
            S.section('Rue Anne de Bretagne',key+' · Maçonnerie et ardoise')
            S.solid(ring,-1.42,tops[key]-datum,key)
            roof(S,key,ring)
            joins(S,key,ring)
            S.section('Rue Anne de Bretagne',key+' · Façade')
            if low:silhouette(S,key,w)
            else:
                facade(S,key)
                details(S,key,w)
    S.finish('Rue Anne-de-Bretagne, partie basse. Huit emprises IGN, profils LiDAR HD et seuils '
             'sur le trottoir. Décors du pignon, combles, cour et agence AXA interprétés.')


if __name__=='__main__':
    build(False)
    build(True)
