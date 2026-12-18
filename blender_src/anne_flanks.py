"""Langeais. Rue Anne-de-Bretagne and the first corner of place Pierre de Brosse.
The parcel seam profiles and roof breaks below use metres NGF. See docs/anne-flanks.md.
"""
import json
import math
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, rectangle, sin, cos, pi, mod, tint, lin

BAKU=json.loads(Path(__file__).with_name('baku').joinpath('anne_flanks.json').read_bytes())
# Exact game XZ rings, first edge left to right from the pavement. Origin Y
# includes the finished sidewalk lift. Never use the centre of the bank lot.
HOUSES={
    'marguerite':(327493,41.964,[(16.1,40.095),(20.5,33.795),(15.9,29.995),(15.1,31.195),
                                (14,32.795),(12.1,35.195),(7.6,30.495),(4.4,33.295),
                                (7.7,36.895),(9.5,38.595),(10.6,39.795),(13,36.795)]),
    'huit':(327489,42.082,[(10,48.795),(16.1,40.095),(13,36.795),(10.6,39.795),
                          (9.5,38.595),(5.7,43.395),(2,41.095),(-.3,36.195),
                          (-4.6,38.195),(-1.3,43.795),(.8,42.495)]),
    'huitbis':(327483,42.226,[(3.8,56.695),(10,48.795),(.8,42.495),(-1.3,43.795),
                              (-4.6,38.195),(-9.2,41.795)]),
    'quinzeBis':(327776,41.464,[(41.4,17.695),(34.9,26.795),(40.5,31.395),
                                (42.7,27.795),(48.4,32.195),(52.2,26.695)]),
    'quinze':(327780,40.871,[(60.4,43.895),(52.1,36.495),(49.3,39.795),(52.1,42.995),
                             (52.5,43.495),(57.5,47.295),(58.4,46.195)])
}
# LiDAR sections. Extra points along the boundary are (edge fraction, NGF).
EAVES={
    'marguerite':([49.454,49.454,49.58,49.52,49.46,49.32,47.25,49.08,48.83,48.44,49.,50.58],
                  {1:[(.084,50.65),(.55,51.64)],11:[(.305,51.61),(.89,50.67)]}),
    'huit':([49.212,49.212,51.18,51.1,50.3,49.38,49.77,49.51,52.46,49.5,48.76],
            {1:[(.774,51.8)],6:[(.625,51.39)],8:[(.445,51.35)],10:[(.71,51.61)]}),
    'huitbis':([49.558,49.558,47.17,47.87,52.8,52.77],
               {1:[(.054,50.83),(.328,51.58)],3:[(.165,49.96)],
                5:[(.336,49.62),(.56,50.34),(.782,51.71),(.969,50.83)]}),
    'quinzeBis':([49.552]*6,{}),
    'quinze':([46.568,46.568,46.5,46.4,46.36,46.22,46.25],
              {1:[(.333,47.59),(.663,46.54)],6:[(.586,47.61)]})
}
# The two abutting walls are already closed in anne.py. Clip each new
# return at the adjoining roof, including where two gable slopes cross.
PROFILES={
    ((20.5,33.795),(15.9,29.995)):[(0,49.372),(1,49.246)],
    ((15.9,29.995),(15.1,31.195)):[(0,49.246),(1,49.066)],
    ((34.9,26.795),(40.5,31.395)):[(0,48.42),(1,48.08)]
}
for k,(_,_,footprint) in HOUSES.items():
    heights,extra=EAVES[k]
    for i,(a,b) in enumerate(zip(footprint,footprint[1:]+footprint[:1])):
        points=[(0,heights[i]),*extra.get(i,()),(1,heights[(i+1)%len(heights)])]
        PROFILES[b,a]=[(1-t,h) for t,h in reversed(points)]

SLATE=(.87,.91,.94)
ZINC=0x74787b
PALE=0xf5ebd6
BORDEAUX=0x6d2c32
OAK=0x775335


def facade(S,key):
    for part in BAKU[key]:
        mat=part['mat']
        pts=list(zip(*[iter(part['verts'])]*3))
        col=tint(part['col'])
        if mat in ('mineral','stone','crepi'):
            col=mod(col,{'mineral':(1.41,1.58,1.87),'stone':(1.32,1.47,1.74),
                         'crepi':(1.18,1.21,1.28)}[mat])
        def shade(x,y,z):
            if mat=='glass':return .68+.55*((z+.1)%3)/3
            if mat=='lampes':return 1.
            foot=.73+.27*min(1,max(0,z*.92))
            reveal=1.-.39*min(1,max(0,y*3.1))
            return foot*reveal*(.976+.024*sin(7*x+1.6*sin(z*3.7)))
        S.put(pts,part['faces'],mat,col,vary=shade)


def skin(S,key,ring):
    _,datum,fp=HOUSES[key]
    heights,extra=EAVES[key]
    p=[(*a,h-datum) for a,h in zip(ring,heights)]
    def at(i,t,h):
        a,b=ring[i],ring[(i+1)%len(ring)]
        return (lin(a[0],b[0],t),lin(a[1],b[1],t),h-datum)
    q={i:[at(i,t,h) for t,h in pts] for i,pts in extra.items()}
    for i in range(1,len(fp)):
        if key=='quinzeBis' and i==5:continue
        edge=(fp[i],fp[(i+1)%len(fp)])
        other=PROFILES.get(edge,[(0,datum-2.23),(1,datum-2.23)])
        own=[(1-t,h) for t,h in reversed(PROFILES[edge[::-1]])]
        def height(profile,t):
            for (s,h),(u,k) in zip(profile,profile[1:]):
                if t<=u+1e-8:return lin(h,k,(t-s)/(u-s))
        cuts=sorted({t for t,_ in other+own})
        for a,b in zip(cuts,cuts[1:]):
            h,k=height(own,a),height(own,b)
            u,v=height(other,a),height(other,b)
            if h<=u and k<=v:continue
            if h<u or k<v:
                t=(h-u)/(h-u+v-k)
                peak=at(i,lin(a,b,t),lin(h,k,t))
                face=[at(i,a,u),peak,at(i,a,h)] if h>u else [peak,at(i,b,v),at(i,b,k)]
            else:
                face=[at(i,a,u),at(i,b,v)]
                if k>v+1e-5:face.append(at(i,b,k))
                if h>u+1e-5:face.append(at(i,a,h))
            S.panel3(face,'stone',.873)
    return p,q


def roof(S,key,ring):
    p,q=skin(S,key,ring)
    datum=HOUSES[key][1]
    stacks=[]
    def pt(x,y,h):return (x,y,h-datum)
    if key=='marguerite':
        l,a=q[11][1],q[11][0]
        r,b=q[1]
        faces=[[p[0],p[1],r,l],[l,r,b,a],[a,b,*p[2:6],p[11]],
               [p[11],p[5],p[10]],[p[10],p[5],p[9]],[p[9],p[5],p[8]],
               [p[8],p[5],p[6],p[7]]]
        ridges=[(a,b),(l,r)]
        stacks=[(7.389,3.012,53.01,.587,1.131)]
    elif key=='huit':
        a,b=q[10][0],q[1][0]
        c,d=q[6][0],q[8][0]
        faces=[[p[0],p[1],b,a],[a,b,p[2],p[3]],[a,p[3],p[4],p[5]],
               [a,p[5],p[6],p[10]],[p[6],c,d,p[9],p[10]],[c,p[7],p[8],d]]
        ridges=[(a,b),(c,d)]
    elif key=='huitbis':
        l,a=q[5][3],q[5][2]
        r,b=q[1]
        c,d=q[5][0],q[3][0]
        faces=[[p[0],p[1],r,l],[l,r,b,a],[a,b,p[2],q[5][1]],
               [q[5][1],p[2],p[3],d,c],[c,d,p[4],p[5]]]
        ridges=[(a,b),(l,r),(p[4],p[5])]
        stacks=[(.831,2.52,52.01,.518,.874)]
    elif key=='quinzeBis':
        # The three dormers sit in the steep lower slate apron. Start it
        # behind their glazing so the slate never cuts through a window.
        inner=[pt(.786,.716,52.54),pt(10.49,.716,52.56),pt(10.88,6.426,52.29),
               pt(6.719,6.158,52.31),pt(6.973,13.37,52.06),pt(1.719,13.27,52.32)]
        a,b,c=pt(3.13,3.15,53.88),pt(8.4,3.14,53.81),pt(3.42,10.2,53.88)
        i,j,k,l,m,n=inner
        faces=[[i,j,b,a],[j,k,b],[k,l,a,b],[l,m,c,a],[m,n,c],[n,i,a,c]]
        for index in range(1,6):
            nxt=(index+1)%6
            faces.append([p[index],p[nxt],inner[nxt],inner[index]])
        def lower(x):return (x,0,8.088)
        def upper(x):return (x,.716,lin(i[2],j[2],(x-i[0])/(j[0]-i[0])))
        v,t=p[0],i
        for x in [2.064,4.814,8.604]:
            r,s=x-.637,x+.637
            faces.append([v,lower(r),upper(r),t])
            # Keep the apron continuous inside the dormer cheeks. Its
            # first 24 cm run flat below the sill instead of masking it.
            left,right=(r,.24,8.088),(s,.24,8.088)
            faces.extend([[lower(r),lower(s),right,left],[left,right,upper(s),upper(r)]])
            v,t=lower(s),upper(s)
        faces.append([v,p[1],j,t])
        ridges=[(a,b),(a,c),*zip(inner,inner[1:]+inner[:1])]
        stacks=[(6.32,2.286,54.49,.718,1.261),(1.39,4.012,54.12,.789,1.429),
                (1.87,11.31,53.982,.726,1.202)]
    else:
        a,b=q[6][0],q[1][0]
        faces=[[p[0],p[1],b,a],[a,b,q[1][1],p[6]],[q[1][1],*p[2:7]]]
        ridges=[(a,b)]
    for face in faces:S.panel3(face,'slate',SLATE)
    for a,b in ridges:S.beam(a,b,.083,'iron',ZINC,sides=6)
    for x,y,top,w,d in stacks:
        z=top-datum
        S.block(x,y,z-1.719,w,d,2.931,'stone',.824)
        S.block(x,y,z-.317,w+.048,d+.058,.476,'paint',0x945844)
        if S.low:continue
        for dz in [-.54,-.162]:
            S.block(x,y,z+dz,w+.107,d+.127,.079,'mineral',.81)
        for t in [-.23,.23]:
            S.lathe(x,y+t*d,[(z-.103,.101),(z+.091,.094),(z+.107,.113),(z+.161,.111)],
                    'paint',0x874c39,n=9)

# Shared near/far ground contacts, including the raised stall risers.
CASES={
    'marguerite':(.226,7.541,-.421,3.535),
    'huit':(.272,6.632,-.218,3.184),
    'huitbis':(1.812,9.757,-.312,3.196)
}


def silhouette(S,key,w):
    h=EAVES[key][0][0]-HOUSES[key][1]
    S.stripwall(0,w,0,-.741,h,'crepi' if key!='huitbis' else 'stone')
    if key=='quinzeBis':
        for i,x in enumerate([2.064,4.814,8.604]):
            S.slab(x,-.013,1.764 if i==2 else 2.113,1.671 if i==2 else 1.31,
                   3.147 if i==2 else 2.109,0x362d2b if i==2 else 0xc3bba9)
            S.slab(x,-.016,5.758,1.315,2.411,0xc3bba9)
            S.block(x,.454,9.243,1.382,1.099,2.355,'mineral',.91)
            S.slab(x,-.101,9.07,1.046,1.737,0x454954)
        return
    if key=='quinze':
        S.slab(1.926,-.012,1.314,2.796,2.414,0x435644)
        S.slab(5.98,-.012,1.386,1.216,2.29,0x36554a)
        for x in [1.926,5.98,9.276]:S.slab(x,-.012,4.09,.93,1.28,0x454954)
        return
    a,b,y,z=CASES[key]
    S.slab((a+b)/2,-.019,1.487,b-a,2.614,0x41403c)
    if key=='marguerite':
        S.block(3.88,-.134,3.052,b-a,.287,.832,'paint',BORDEAUX)
        bays=[2.046,5.519]
    else:
        S.block((a+b)/2,-.663,z-.368,b-a,1.162,.167,'matte',0x497e76)
        if key=='huit':
            S.block(5.374,.623,7.978,1.372,1.359,1.759,'mineral',.887)
            S.slab(5.374,-.063,7.99,1.,1.42,0x454954)
            bays=[1.965,5.146,8.503]
        else:bays=[1.842,5.018,8.046]
    for x in bays:S.slab(x,-.018,5.035,1.145,2.053,0x414751)


def room(S,x,w,base,top,depth):
    # A finite reveal and five opaque faces behind each display pane.
    S.block(x,depth,(base+top)/2,w,.103,top-base,'piece',0x584336)
    for z,col in [(base,0x715741),(top,0x807261)]:
        S.block(x,depth/2,z,w,depth,.081,'piece',col)
    for s in [-1,1]:
        S.block(x+s*w/2,depth/2,(base+top)/2,.083,depth,top-base,'piece',0x99836b)


def vintage(S):
    S.sign_text('MARGUERITE',3.882,-.291,3.052,4.54,.297,PALE,'piece')
    room(S,3.873,6.917,.057,2.694,1.893)
    for x,y,z,w in [(2.405,.128,.39,3.97),(5.235,.397,.21,1.1),(6.558,.126,.39,1.51)]:
        S.slab(x,y,(2.671+z)/2,w,2.671-z,0x8c9da7,'vitrine')
    # Recessed mirror beyond the door and a narrow patterned runner.
    S.block(5.184,1.805,1.309,1.015,.113,2.184,'paint',OAK,ch=.035,axis=1)
    S.slab(5.184,1.743,1.309,.896,2.039,0x697a76,'glass',.54)
    for w,d,z,c in [(1.063,1.313,.103,0x77392b),(.945,1.195,.106,0xc7975c),
                    (.833,1.083,.109,0x764039)]:
        S.flat(5.184-w/2,5.184+w/2,1.084-d/2,1.084+d/2,z,'piece',c)
    # Wooden rails, coat hangers and individual pieces with flared hems.
    cloth=[0x9f4b39,0xd19340,0x587269,0x724955,0xc6aa78,0x566d85,0xb65a41]
    for x,w,n in [(2.383,3.121,9),(6.548,1.07,3)]:
        for s in [-1,1]:
            S.block(x+s*w/2,1.301,1.092,.047,.061,2.047,'paint',OAK)
        S.beam((x-w/2,1.301,2.087),(x+w/2,1.301,2.087),.038,'iron',0xb39263,sides=8)
        for j in range(n):
            u=x+w*((j+.5)/n-.5)
            with S.local(u,1.301,0,.643+.178*sin(j*4.2)):
                c=cloth[(j+int(x))%len(cloth)]
                b=.637+.282*sin(1.42*j)
                S.beam((0,0,2.097),(0,0,1.959),.013,'iron',ZINC,sides=5)
                for s in [-1,1]:
                    S.beam((0,0,1.961),(.212*s,0,1.836),.018,'paint',OAK,sides=5)
                S.prism([(-.236,b),(.236,b),(.144,1.467),(.179,1.575),(.239,1.491),
                         (.286,1.773),(.081,1.912),(0,1.861),(-.081,1.912),(-.286,1.773),
                         (-.239,1.491),(-.179,1.575),(-.144,1.467)],-.066,.066,'piece',c,1)
                S.block(0,-.071,1.416,.296,.024,.044,'piece',mod(c,.513))
    # A low table of folded knits and a felt hat in the near display.
    S.block(1.546,.664,.58,1.628,.556,.543,'paint',OAK,ch=.028)
    for j in range(3):
        for k in range(2+j%2):
            S.block(1.021+j*.518,.631,.903+k*.113,.464,.346,.109,'piece',cloth[j*2+k],ch=.032)
    S.lathe(3.431,.682,[(.083,.177),(.688,.066),(.71,.176),(.733,.189)],'paint',OAK,n=10)
    S.lathe(3.431,.682,[(.733,.296),(.759,.281),(.766,.159),(.955,.123)],
            'piece',0xc18a50,n=16)
    S.lathe(3.431,.682,[(.783,.16),(.834,.152)],'piece',BORDEAUX,n=16)
    for j in range(13):
        x=.689+.533*j
        z=2.552-.172*abs(sin(j*pi/6))
        if j:S.beam(prev,(x,.78,z),.009,'iron',0x46382b,sides=5)
        S.lathe(x,.78,[(z-.083,.029),(z-.046,.043),(z,.018)],'lampes',0xffd898,n=6)
        prev=(x,.78,z)


def epicerie(S,key):
    bis=key=='huitbis'
    x,w=(5.858,7.136) if bis else (3.459,6.192)
    room(S,x,w,.067,2.897,1.751)
    if bis:
        S.slab(5.472,.126,1.98,6.339,1.707,0x889da7,'vitrine')
        S.slab(9.033,.126,1.456,.687,2.71,0x889da7,'vitrine')
        # Mortar stays out of the three folded shutters.
        S.bossage(.04,9.984,0,3.288,6.906,[(u,4.016,1.136,2.061,0) for u in
                  [1.842,5.018,8.046]],pas=.393,lit=.009,ton=.72,large=.85)
    else:
        S.slab(2.667,.171,1.603,4.663,2.411,0x889da7,'vitrine')
        S.slab(5.76,.171,1.499,1.496,2.62,0x889da7,'vitrine')
        S.sign_text('8',8.562,-.111,2.842,.077,.107,PALE,'piece')
        S.sign_text('8',9.539,.101,1.698,.091,.132,PALE,'piece')
        for s in [-1,1]:
            with S.local(6.096+s*.07,-.482,3.52,s*pi/2):
                S.sign_text('DIDIER',0,0,.124,.483,.088,0x313530,'paint')
                S.sign_text("L’ÉPICIER",0,0,-.097,.617,.083,0x313530,'paint')
    for j in range(3):
        u=x+(j-1)*w*.291
        S.block(u,1.174,2.769,.823,.135,.047,'lampes',0xffeac8)
        S.block(u,1.381,.62,1.53,.614,1.095,'paint',0x68543f)
        for t in range(2):
            z=1.218+t*.489
            S.block(u,1.392,z,1.619,.571,.069,'paint',OAK)
            for k in range(7):
                a=u+.205*(k-3)
                c=[0x764035,0x7d8243,0x9e784b,0x375143][(j+t+k)%4]
                if (k+j)%3:
                    S.lathe(a,1.309,[(z+.034,.067),(z+.244,.067),(z+.27,.031),
                                    (z+.341,.026)],'glass',c,n=6)
                    S.lathe(a,1.309,[(z+.087,.069),(z+.177,.069)],'piece',0xc7ab75,n=6)
                else:S.block(a,1.322,z+.182,.14,.163,.294,'piece',c)


def build(low):
    S=Pierre('anne_flanks',[22.29,41.76,38.03],218,low)
    for key,(number,datum,footprint) in HOUSES.items():
        (x,z),(u,v)=footprint[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle))
                  for i,j in footprint]
            w=ring[1][0]
            street='Rue Anne de Bretagne' if key in CASES else 'Place Pierre de Brosse'
            S.section(street,key+' · Maçonnerie et ardoise')
            top={'marguerite':51.64,'huit':52.46,'huitbis':52.8,'quinzeBis':53.88,'quinze':47.61}[key]
            S.solid(ring,-2.23,top-datum,key)
            roof(S,key,ring)
            S.section(street,key+' · Façade')
            if low:silhouette(S,key,w)
            else:facade(S,key)
            if key=='quinzeBis':
                with S.edge(ring[-1],ring[0]) as length:
                    if low:S.stripwall(0,length,0,-.612,8.088)
                    else:facade(S,'retour')
                if not low:S.sign_text('15 bis',6.885,-.086,3.033,.172,.07,0x514839,'paint')
            if key in CASES:
                a,b,y,h=CASES[key]
                S.obstacle(a,b,y,.053,-.29,h,'Devanture · '+key)
                if key!='marguerite':
                    # Canvas between the roller and front rail, independent
                    # of the projecting stall riser (see store in Baku).
                    if key=='huitbis':
                        S.cover(rectangle(1.970,9.622,-1.162,-.135),2.326)
                    else:
                        S.cover(rectangle(.388,6.548,-1.279,-.135),2.535)
                if low:continue
                S.section(street,key+' · Vitrine et boutique')
                if key=='marguerite':vintage(S)
                else:epicerie(S,key)
    S.finish('Rue Anne-de-Bretagne, 6, 8 et 8 bis. Place Pierre de Brosse, 15 bis et 15. '
             'Parcelles IGN, profils LiDAR HD et seuils au niveau du trottoir. '
             'Boutiques, menuiseries et cour arrière interprétées.')


if __name__=='__main__':
    build(False)
    build(True)
