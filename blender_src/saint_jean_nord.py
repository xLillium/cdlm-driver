"""Langeais, Place Saint-Jean and Rue Charles VIII. See docs/saint-jean-nord.md."""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, rectangle, mod, tint, lin, cos, sin, pi

# IGN BD TOPO X east, Z south. First street vertex at the left of the
# elevation. Datum in NGF from the wide grade grid. Do not straighten
# the shop's two party edges or close the Impasse du Moulin Rouge.
HOUSES={
    'sept':(327693,43.128,[(18,-148.305),(8.5,-141.905),(12.3,-137.505),(21.9,-143.205)]),
    'bis':(327694,43.188,[(25.7,-153.205),(18,-148.305),(21.9,-143.205),(26.9,-146.305),
                         (28.1,-147.105),(29.3,-147.805)]),
    'hotel':(327695,43.146,[(35.5,-159.105),(25.7,-153.205),(29.3,-147.805),(30.7,-145.605),(38.5,-150.805)]),
    'angle':(327734,43.623,[(64.2,-188.905),(50.5,-184.405),(52.3,-177.705),(66.1,-182.105)]),
    'eve':(327657,43.056,[(-12.4,-134.705),(-15.6,-141.905),(-24.9,-138.305),(-22.1,-130.605),(-21.7,-129.705)]),
    'porche':(327650,42.343,[(6.4,-89.305),(1.6,-102.705),(-7,-99.105),(-4.9,-92.905),
                            (-13.6,-90.005),(-11.4,-85.705),(-7.3,-87.405),(-5.8,-84.005)]),
    'quatre':(327640,42.682,[(.5,-118.305),(5.1,-107.005),(13.4,-110.505),(9.7,-119.105),
                            (10.5,-119.505),(9.3,-122.105),(5.6,-120.405)])
}
BAKU=json.loads(Path(__file__).with_name('baku').joinpath('saint_jean_nord.json').read_bytes())
SLATE=(.856,.873,.934)
MILK=0xf5ebd6
IRON=0x343338
BLUE=0x596573
PLINTH=-2.56  # The bank under the castle-side wing falls to 40.2 NGF.

# Local roof breaks simplified from the LiDAR HD planes. Eave and pot
# heights remain absolute, including on the river side of nos. 5 and 1.
EDGES={
    'sept':[47.447,47.447,48.14,47.85],
    'bis':[47.546,47.546,47.93,47.891,47.86,47.83],
    'hotel':[51.174,46.98,47.89,52.32,52.47],
    'angle':[53.32,53.32,53.13,53.15],
    'eve':[48.678,48.678,49.52,49.29,49.44],
    'porche':[46.43,48.945,49.78,49.71,48.13,47.18,51.75,45.98],
    'quatre':[49.093,49.093,49.44,50.10,49.25,49.34,50.12]
}
STACKS={
    'sept':[(.714,3.319,51.12)],'bis':[(8.476,3.118,50.935)],
    'hotel':[(9.123,5.022,55.75),(10.135,1.606,50.788)],
    'angle':[(3.702,4.43,56.847),(13.824,3.241,57.073)],
    'eve':[(.477,2.638,53.42)],'porche':[(7.801,5.12,54.9),(6.843,16.59,49.81),(4.221,.564,54.71)],
    'quatre':[(8.27,8.35,51.472),(.492,4.585,54.15)]
}


def facade(S,key):
    for part in BAKU[key]:
        mat=part['mat']
        pts=list(zip(*[iter(part['verts'])]*3))
        c=tint(part['col'])
        if mat in ('mineral','stone','crepi'):
            c=mod(c,(1.41,1.58,1.87) if mat=='mineral' else (1.32,1.47,1.74))
        def shade(x,y,z):
            if mat=='glass':return .71+.56*((z+.1)%3)/3
            dirt=.69+.31*min(1,max(0,z*.96))
            reveal=1.-.33*min(1,max(0,y*3.1))
            return dirt*reveal*(.97+.03*sin(x*5.87+1.6*sin(z*3.71)))
        S.put(pts,part['faces'],mat,c,vary=shade)


def stack(S,x,y,h,broad):
    a=1.169 if broad else .708
    S.block(x,y,h-1.837,a,.533,3.157,'stone',.817)
    S.block(x,y,h-.786,a+.019,.556,1.097,'paint',0x9d5740)
    if S.low:return
    for t in [-.537,-.303]:S.block(x,y,h+t,a+.129,.664,.089,'mineral',.868)
    for s in [-1,1]:
        S.lathe(x+s*a*.25,y,[(h-.279,.117),(h-.069,.093),(h-.056,.109),(h,.102)],
                'paint',0x9b513b,n=9)
        S.lathe(x+s*a*.25,y,[(h-.012,.079),(h+.002,.077)],'matte',IRON,n=9)


def roof(S,key,ring,datum):
    pts=[(*p,h-datum) for p,h in zip(ring,EDGES[key])]
    split={}
    extra=[]
    def point(x,y,h):
        pts.append((x,y,h-datum))
        return len(pts)-1
    def edge(i,t,h):
        a,b=ring[i],ring[(i+1)%len(ring)]
        k=point(lin(a[0],b[0],t),lin(a[1],b[1],t),h)
        split.setdefault(i,[]).append((t,k))
        return k
    if key=='sept':
        a,b=edge(3,.412,50.52),edge(1,.589,50.52)
        c,d=edge(3,.783,48.24),edge(1,.166,48.18)
        faces=[(0,1,d,c),(c,d,b,a),(a,b,2,3)]
    elif key=='bis':
        a,b=edge(5,.416,50.28),edge(1,.588,50.32)
        c,d=edge(5,.849,47.74),edge(1,.153,47.81)
        faces=[(0,1,d,c),(c,d,b,a),(a,b,2,3,4,5)]
    elif key=='hotel':
        # The narrow right bay drops to the ridge of 5 bis. A tall
        # triangular party gable rises from its ridge to the main ridge.
        a,b=edge(4,.402,55.32),point(9.65,5.36,55.35)
        c,d=point(9.65,0,51.174),point(9.65,0,46.98)
        e,f=point(9.65,3.825,50.35),edge(1,.572,50.23)
        g,j=point(9.65,8.15,53.06),edge(2,.64,53.05)
        k,l=point(9.65,8.15,46.8),point(*pts[j][:2],46.45)
        faces=[(0,c,b,a),(a,b,g,j,3,4),(d,1,f,e),(e,f,2,l,k)]
        for row in [(d,c,b,g,k,e),(k,g,j,l)]:
            S.panel3([pts[n] for n in row],'stone',.873)
        # One vertical step on the rear edge. The wall under the higher
        # eave begins immediately after the lower one.
        split[2].insert(0,(.64,l))
        extra.append((e,f))
    elif key=='angle':
        a,b=edge(3,.505,56.27),edge(1,.485,56.25)
        faces=[(0,1,b,a),(a,b,2,3)]
    elif key=='eve':
        a,b=edge(4,.734,52.37),edge(1,.322,52.25)
        faces=[(0,1,b,a),(a,b,2,3,4)]
    elif key=='porche':
        # The gable facing the castle crosses the street roof at the valley.
        a,b=point(4.65,4.12,53.86),edge(1,.46,53.71)
        c,d=point(4.83,0,53.92),point(7.779,0,48.945)
        e,f=point(4.20,13.3,53.85),edge(3,.08,49.13)
        g,j=point(6.14,12.79,50.46),edge(4,.36,50.28)
        k=edge(5,.964,47.28)
        faces=[(0,c,a,e,6,7),(c,d,a),(d,1,b,a),(a,b,2,3,f),
               (a,f,4,j,g,e),(g,j,5,k),(k,6,e,g)]
        extra.extend([(c,a),(a,e),(g,j)])
        castle_gable(S,pts[c],pts[d])
    else:
        a,b=edge(6,.115,53.8),point(8.66,5.05,53.76)
        c=edge(1,.06,49.43)
        d=edge(2,.053,50.05)
        faces=[(0,1,c,b,a),(b,c,2,d),(a,b,d,3,4,5,6)]
    for face in faces:S.panel3([pts[k] for k in face],'slate',SLATE)
    # Recess the round ridge caps at skew end cuts. Only the slate
    # planes themselves extend all the way to the common party line.
    for j,k in [(a,b),*extra]:
        p,q=pts[j],pts[k]
        f=.024/math.dist(p,q)
        start=tuple(lin(u,v,f) for u,v in zip(p,q))
        end=tuple(lin(u,v,1-f) for u,v in zip(p,q))
        S.beam(start,end,.088,'iron',0x73767a,sides=7)
    for i in range(1,len(ring)):
        indices=[i]+[k for t,k in sorted(split.get(i,[]),key=lambda obj:obj[0])]+[(i+1)%len(ring)]
        row=[pts[k] for k in indices]
        with S.edge(row[0],row[-1]) as w:
            side(S,key,i,w,[(math.dist(row[0][:2],p[:2]),p[2]) for p in row])
    for i,(x,y,cap) in enumerate(STACKS[key]):
        stack(S,x,y,cap-datum,key=='hotel' and i==0)


def castle_gable(S,peak,right):
    # The street elevation is split at the gatehouse. The left slope
    # crosses its eave height at x0. Keep just one face on the diagonal.
    h=right[2]
    stone=mod(0xd8c9b0,(1.32,1.47,1.74))
    x0=peak[0]*(h-4.087)/(peak[2]-4.087)
    x1=right[0]
    S.panel3([(0,0,4.087),(x0,0,4.087),(x0,0,h)],'stone',stone)
    bay=(5.663,4.389,1.278,1.623)
    if S.low:
        S.stripwall(x0,x1,0,4.087,h,'stone')
        S.slab(5.663,-.027,5.201,1.278,1.623,0x867d74)
    else:
        S.envelope(x0,x1,0,4.087,h,[bay],'stone',stone)
        S.window(bay,0,blind=0xc6b8a4,sill=False)
        S.block(5.663,-.027,4.347,1.422,.235,.087,'mineral',.89)
    S.panel3([(x0,0,h),right,peak],'stone',stone)
    for z in [7.529,9.041]:
        S.slab(4.829,-.017,z,.346,.464,0x423e37)
        if not S.low:S.frame(4.829,-.025,z-.294,.516,.588,.088,.112,.749,'mineral')
    for p in [(0,0,4.087),right]:S.beam(p,peak,.094,'slate',SLATE)


def lucarne(S,x,h):
    S.block(x,.777,h+.542,1.337,1.614,1.279,'slate',SLATE)
    S.prism([(x-.691,h+1.156),(x+.691,h+1.156),(x,h+1.69)],-.046,1.65,'mineral',.896,1)
    for s in [-1,1]:
        S.beam((x+s*.746,.785,h+1.133),(x,.785,h+1.739),1.879,'slate',SLATE,depth=.084)
    if not S.low:
        S.vitrage(x,-.128,h+.074,1.026,1.02,rows=3)
        S.frame(x,-.116,h+.014,1.312,1.157,.102,.136,.888,'mineral')
    else:S.slab(x,-.082,h+.572,1.022,1.037,0x44484c)


# Secondary elevations. Only the returns visible from the street, garden
# and river get bays. Uninterrupted party walls stay blind.
def returns(key,i):
    if (key,i)==('eve',1):
        return [(4.604,.866,.761,1.042),(6.37,.439,.974,2.273),(8.64,.961,1.18,1.749),
                (8.64,3.719,1.153,1.628)]
    if (key,i)==('angle',1):
        return [(x,z,1.169,h) for x in (1.916,5.047) for z,h in [(1.722,1.752),(4.321,1.965),(7.235,1.589)]]
    if (key,i)==('angle',2):
        return [(x,z,1.16,1.584) for x in (1.913,5.46,9.212,12.875) for z in (1.783,4.49,7.237)]
    if (key,i)==('hotel',4):
        return [(5.897,1.097,1.206,1.871),(5.897,4.439,1.242,2.157)]
    if (key,i)==('hotel',3):
        return [(x,z,1.208,1.86) for x in [1.617,4.62,7.741] for z in [-.645,2.81,6.141]]
    if (key,i)==('porche',7):
        return [(x,.153,1.177,1.594) for x in [2.645,5.641,9.638]]
    if (key,i)==('quatre',1):
        return [(x,z,1.357,1.665) for x in [2.696,5.776] for z in [.569,3.935]]
    if (key,i)==('quatre',2):
        return [(x,z,1.218,1.623) for x in [1.516,4.637,7.817] for z in [.799,3.917]]
    if (key,i)==('sept',1):return [(1.657,.736,1.039,1.712),(4.018,.684,.953,1.63)]
    if (key,i)==('sept',2):return [(x,.057,1.049,1.638) for x in [1.651,4.476,7.316,9.667]]
    if (key,i)==('bis',2):return [(x,-.241,1.117,1.637) for x in [1.472,4.379]]
    return []


def side(S,key,i,w,profile):
    bays=returns(key,i)
    mat='crepi' if key in ('quatre','eve','sept','bis') else 'stone'
    h=min(z for _,z in profile)-.108 if bays else PLINTH
    for (a,z),(b,t) in zip(profile,profile[1:]):
        if b-a<.0001:continue
        S.quad((a,0,h),(b,0,h),(b,0,t),(a,0,z),mat,
               [tint(.55 if not bays else .873)]*2+[tint(.901)]*2)
    if not bays:return
    if S.low:
        S.stripwall(0,w,0,PLINTH,h,mat,.917)
        for x,z,a,t in bays:S.slab(x,-.026,z+t/2,a,t,0x4c4946)
    else:
        S.envelope(0,w,0,PLINTH,h,bays,mat,.936)
        for x,z,a,t in bays:
            if key=='eve' and x>8:
                S.block(x,.128,z+t/2,a+.014,.16,t+.012,'paint',BLUE)
                for j in range(1,11):S.slab(x+a*(j/11-.5),.041,z+t/2,.014,t-.012,IRON)
                S.block(x,-.038,z-.041,a+.147,.186,.101,'mineral',.862)
            else:
                S.window((x,z,a,t),0,frame=0xe6ded0,shutter=.19 if key=='quatre' else .04,sill=False,lights=key!='eve')
                S.block(x,-.027,z-.042,a+.177,.223,.087,'mineral',.89)
            if key in ('angle','hotel','quatre'):
                S.frame(x,-.012,z-.089,a+.245,t+.244,.119,.092,.929,'mineral')
        if (key,i)==('eve',1):
            S.block(8.64,-.064,3.129,1.973,.142,.555,'paint',0x474850,ch=.084,axis=1)
            S.sign_text('Eve Conduite',8.64,-.142,3.204,1.288,.191,MILK,'piece',shear=.148)
            S.sign_text('AUTO  ÉCOLE',8.64,-.142,3.009,.832,.083,MILK,'piece')
            for j in range(4):S.block(4.373+j*.152,.017,1.377,.022,.031,1.051,'iron',IRON)
        if (key,i)==('angle',1):
            for z in [3.918,6.795,9.184]:S.block(w/2,-.051,z+.046,w,.174,.118,'mineral',.954)
            S.slab(w/2,-.024,10.204,.552,.827,0x373534)
            S.frame(w/2,-.041,9.748,.722,1.006,.095,.104,.92,'mineral')
            plaque(S,.736,3.539,'PLACE','SAINT-JEAN')
    if (key,i)==('quatre',1):lucarne(S,4.818,6.744)
    if (key,i)==('angle',2):
        for x in (9.917,13.409):lucarne(S,x,9.532)
    if (key,i)==('porche',7):
        for x in (3.133,9.546):lucarne(S,x,4.017)


def plaque(S,x,z,top,bottom):
    S.block(x,-.045,z,.816,.109,.389,'paint',0xe8dbc4,ch=.029,axis=1)
    S.frame(x,-.104,z-.167,.774,.334,.012,.014,0x7d6853)
    S.sign_text(top,x,-.116,z+.073,.299,.073,IRON,'paint')
    S.sign_text(bottom,x,-.116,z-.063,.663,.099,IRON,'paint')


def agency(S):
    # The two pieces of glass sit at different depths in the timber case.
    S.slab(3.361,.156,1.529,.952,2.073,0x8997a2,'vitrine')
    S.slab(5.617,.022,1.671,1.827,1.783,0x819199,'vitrine')
    S.sign_text('École de Conduite',4.693,-.252,2.921,2.699,.321,MILK,'paint',shear=.134)
    plaque(S,7.435,3.537,'RUE','CHARLES VIII')
    # Folded-paper notices, window transfers and crossed flags.
    for x,z,w,h in [(4.957,2.024,.211,.617),(6.285,1.916,.239,.868),(3.341,1.438,.267,.392)]:
        S.slab(x,-.008,z,w,h,0xe3dccb,'piece')
        for j in range(7):
            S.slab(x,-.012,z+h*(.38-j*.101),w*(.81 if j%3 else .65),.011,IRON,'piece')
    S.sign_text('Eve Conduite',5.617,-.024,2.021,.934,.141,MILK,'piece',shear=.144)
    S.sign_text('CODE  •  PERMIS',5.617,-.023,1.298,.71,.065,MILK,'piece')
    for s in [-1,1]:
        S.beam((5.617-s*.126,-.019,1.449),(5.617+s*.158,-.019,1.873),.012,'piece',MILK)
        for i in range(5):
            for j in range(4):
                x=5.617+s*(.162+i*.048-j*.017)
                S.slab(x,-.026,1.847-j*.048-.027*sin(i*1.5),.05,.049,
                       MILK if (i+j)%2 else IRON,'piece')
    # Short reception room within the lot, desk, monitor and code manuals.
    S.block(4.734,2.564,1.522,4.981,.136,3.081,'piece',0x957965)
    S.block(4.734,1.407,.176,4.925,2.593,.102,'piece',0x684d3f)
    S.block(4.734,1.408,2.743,4.928,2.586,.123,'piece',0x594637)
    for x in [2.277,7.12]:S.block(x,1.437,1.414,.12,2.551,2.711,'piece',0xb2987d)
    S.block(5.503,1.44,.647,1.731,.579,.888,'piece',0x4d4647)
    S.block(5.503,1.412,1.099,1.893,.716,.096,'piece',0xb98d5c,ch=.027)
    S.block(5.823,1.414,1.283,.078,.115,.284,'piece',IRON)
    S.block(5.823,1.428,1.553,.559,.086,.374,'piece',0x302d30,ch=.018,axis=1)
    for j in range(8):
        S.block(4.905+j*.049,1.257,1.286,.046,.169,.269,'piece',[0xb74c39,0xd3c4a4,0x435865][j%3])
    S.block(3.463,2.417,1.432,1.034,.112,1.081,'paint',0x373d40)
    S.slab(3.463,2.351,1.432,.944,.986,0xdbbc8b,'piece')
    S.sign_text('30',3.463,2.336,1.448,.418,.359,IRON,'piece')


def perron(S):
    # Grade under the bottom nose is 43.007 to 43.057. Three treads
    # reach the door at 43.442 NGF. The cheek faces the church approach.
    for j,z in enumerate([.043,.178,.314]):
        y=-.957+j*.319
        # The Baku threshold supplies the last 101 mm under the door.
        depth=.218 if j==2 else .319
        S.block(5.847,y+depth/2,(z-.196)/2,1.522,depth,z+.196,'mineral',.821)
        if j==2:
            for side in (-1,1):S.block(5.847+side*.690,-.0505,.059,.142,.101,.51,'mineral',.821)
        S.floor(rectangle(5.086,6.608,y,y+.319),z,name='Perron du 7')
    S.obstacle(5.016,5.141,-.97,-.001,-.209,1.121,'Joue du perron')
    S.prism([(-.97,-.23),(0,-.23),(0,1.121),(-.49,1.121),(-.97,.691)],5.016,5.141,'crepi',.967,0)
    S.beam((5.078,-.97,.7),(5.078,-.49,1.127),.172,'mineral',.924,depth=.065)
    S.block(5.078,-.244,1.127,.172,.507,.067,'mineral',.924)


def lantern(S):
    # Wrought bracket and the pointed lantern beside the carriage gate.
    for z in [4.328,4.606]:S.beam((7.701,0,z),(7.701,-.975,z),.045,'iron',IRON)
    S.beam((7.701,-.136,4.33),(7.701,-.661,4.603),.048,'iron',IRON)
    S.lathe(7.701,-.912,[(4.548,.092),(4.627,.152),(4.976,.219)],'glass',0x94826b,n=4,phase=pi/4)
    S.lathe(7.701,-.912,[(4.96,.276),(5.014,.263),(5.189,.048),(5.278,.037)],'iron',IRON,n=4,phase=pi/4)
    for s in [-1,1]:
        for t in [-1,1]:
            S.beam((7.701+s*.1,-.912+t*.1,4.592),(7.701+s*.155,-.912+t*.155,4.976),.018,'iron',IRON)


# Openings expressed as rows of equal height for the distant, opaque pass.
BAYS={
    'sept':[(1.174,1.619,1.021,[1.451,3.737,7.898,10.06]),(.314,2.542,1.169,[5.847])],
    'bis':[(.901,1.767,1.103,[1.622,6.902]),(.117,2.407,1.041,[3.684])],
    'hotel':[(4.484,2.291,1.351,[1.56,4.596,7.694]),(1.012,2.089,1.31,[1.56,7.694]),
             (.201,3.016,1.411,[4.596]),(.167,2.246,1.043,[10.557])],
    'angle':[(7.235,1.589,1.158,[1.994,5.459,8.95,12.638]),(4.321,1.965,1.279,[1.994,5.459,8.95,12.638]),
             (.243,2.715,2.448,[1.994]),(1.124,2.662,1.261,[12.638]),(1.54,1.82,1.217,[5.459,8.95])],
    'eve':[(3.567,1.517,1.203,[1.761,5.804]),(.167,2.411,.957,[1.071]),(.224,2.392,4.911,[4.693])],
    'porche':[(.493,1.524,1.129,[2.135,5.663]),(.151,2.917,2.134,[9.846]),(4.202,1.735,1.267,[9.75,12.493])],
    'quatre':[(3.945,1.662,1.369,[3.244,6.476,9.424]),(.592,1.818,1.381,[6.476,9.424]),(.082,2.386,1.259,[3.244])]
}
NUMBERS={
    'sept':(6.817,2.262,'7'),'bis':(4.581,2.314,'5 bis'),'hotel':(5.883,2.809,'5'),
    'angle':(11.714,3.243,'1'),'eve':(1.829,2.268,'11 bis'),'porche':(9.846,3.537,'1'),'quatre':(3.244,2.589,'4')
}


def street(S,key,w,datum):
    h=EDGES[key][0]-datum
    if key=='sept':perron(S)
    if key=='eve':
        S.obstacle(2.203,2.856,-.229,-.001,-.093,2.617,'Menuiserie')
        S.obstacle(3.865,7.179,-.221,-.001,-.093,2.617,'Vitrine Eve conduite')
    if S.low:
        width={'hotel':9.65,'porche':7.779}.get(key,w)
        S.stripwall(0,width,0,-.532,h,'stone')
        if width<w:S.stripwall(width,w,0,-.532,EDGES[key][1]-datum,'stone')
        for z,t,a,xs in BAYS[key]:
            for x in xs:S.slab(x,-.032,z+t/2,a,t,0x48494b)
        if key=='eve':S.block(4.693,-.105,2.928,5.119,.292,.658,'paint',0x47474e)
        for x in {'hotel':[1.345,4.475,7.599],'porche':[9.75,12.493],'quatre':[3.481,6.551,9.254]}.get(key,[]):
            lucarne(S,x,6.602 if key=='porche' else h)
        return
    facade(S,key)
    if key=='hotel':
        with S.local(9.65,0,0):facade(S,'wicket')
        S.bossage(.381,9.294,0,.448,3.697,[(x,.187 if x==4.596 else .941,1.751,2.992,0)
                   for x in (1.56,4.596,7.694)],pas=.387)
        for x in [1.56,4.596,7.694]:
            for j in [-1,0,1]:
                S.fleur(x+j*.415,-.156,4.875 if x==4.596 else 4.798,.105,6,.86)
    if key=='porche':lantern(S)
    if key=='eve':agency(S)
    x,z,label=NUMBERS[key]
    y={'porche':-.308,'quatre':-.068}.get(key,-.084)
    a=.221 if len(label)==1 else .347
    S.block(x,y,z,a,.063,.168,'paint',0x2d4556,ch=.012,axis=1)
    S.sign_text(label,x,y-.038,z,a-.116 if len(label)>1 else .064,.094,MILK,'paint')


def lamps(S,road,key):
    # Recalculating normals on disconnected, open quads is ambiguous.
    # Preserve the explicit -Y winding of just these one-sided panels.
    S.section(road,key+' · Éclairage')
    if key=='eve':
        for x in [2.695,3.99,5.369,6.682]:S.slab(x,-.471,3.318,.134,.045,0xffe6bc,'lampes')
        for x in [3.361,5.617]:S.slab(x,2.44,2.278,.789,.114,0xffdc9d,'lampes')
    elif key=='porche':S.slab(7.701,-1.064,4.766,.173,.219,0xffda97,'lampes')
    else:S.slab(3.244,-.119,2.915,.133,.119,0xffdb94,'lampes')
    S.part.finish(preserve_winding=True)


def build(low):
    S=Pierre('saint_jean_nord',[16.79,41.72,-138.92],218,low)
    for key,(number,datum,footprint) in HOUSES.items():
        (x,z),(u,v)=footprint[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle))
                  for i,j in footprint]
            road='Rue Charles VIII' if key in ('porche','eve','quatre') else 'Place Saint-Jean'
            S.section(road,key+' · Maçonnerie et ardoise')
            S.solid(ring,PLINTH,max(h for _,_,h in STACKS[key])-datum,key)
            roof(S,key,ring,datum)
            S.section(road,key+' · Façade')
            street(S,key,ring[1][0],datum)
            if not low and key in ('eve','porche','quatre'):lamps(S,road,key)
    S.finish("Place Saint-Jean et rue Charles VIII. Sept emprises IGN, porche, immeubles sur cour "
             "et école de conduite. Détails et intérieurs interprétés.")


if __name__=='__main__':
    build(False)
    build(True)
