"""Pair of lucarnes, raised loggia and curved garden entry on the plateau.
The local coordinate frame is centred on the original building envelope.
No reference photograph is packed. All dimensions below are metres.
"""
from pavillon import *

def lucarne(S,x,blind):
    y=-4.303;z=5.784;top=7.961
    w=.674;face=7.228
    inner=(0,z+.049,1.016,1.385)
    with S.local(x,y,0):
        S.envelope(-w,w,0,5.55,face,[inner],'muret',.671,.159)
        S.window(inner,0,0x28272a,2,blind,curtain=0x987693,glass=0x493e5f)
        S.prism([(-w,face-.008),(w,face-.008),(0,top-.073)],0,.17,'muret',.677,1)
        S.block(0,-.149,z+.028,1.422,.358,.131,'muret',.681,ch=.011)
        for sign in (-1,1):
            # Slate cheeks with a small zinc apron following the roof slope.
            a=sign*w
            S.prism([(0,5.61),(2.106,7.208),(0,7.208)],a-.043,a+.043,'fibre',.81,0)
            S.beam((a,0,5.761),(a,2.139,7.249),.085,'iron',0x727272,depth=.104)
            u=sign*.83
            S.quad((0,-.191,top),(u,-.191,7.104),(u,2.15,7.104),(0,2.80,top),'fibre',.69)
            S.beam((0,-.186,top-.017),(u,-.186,7.074),.12,'paint',0x373536,depth=.108)
            S.beam((u,-.170,7.079),(u,2.16,7.079),.071,'iron',0x484645,depth=.094)
            if S.low:continue
            for j in range(4):
                S.block(sign*.705,.184+j*.51,7.066,.165,.074,.083,'paint',0x433d31)
            S.beam((a,-.012,5.72),(a,-.012,7.20),.059,'muret',.905)
        if not S.low:
            S.beam((0,-.206,top),(0,2.799,top),.076,'iron',0x4a4b49,sides=7)
            S.block(0,-.027,7.31,1.137,.098,.067,'beton',.835)
            S.block(0,-.032,7.449,.145,.038,.216,'muret',.72,ch=.017)
            S.block(0,-.054,7.449,.078,.033,.128,'crepi',.907,ch=.017)
            apron=[(-.745,-.36,5.709),(.745,-.36,5.709),(.686,-.083,5.862),(-.686,-.083,5.862)]
            S.panel3(apron,'iron',0x777a76)

def dish(S):
    if S.low:return
    # Satellite dish bracket on the blind west gable.
    for z in [7.03,7.31]:S.beam((-5.063,-.83,z),(-5.448,-.83,z),.053,'iron',GRIS,sides=8)
    S.beam((-5.45,-.83,6.98),(-5.45,-.83,7.57),.048,'iron',GRIS,sides=8)
    n=16;P=[];F=[]
    for i,r in enumerate([.008,.19,.348]):
        for j in range(n):
            t=tau*j/n
            P.append((-5.424+r*cos(t)*.83,-.924-r*cos(t)*.46-r*sin(t)*.29-.6*r*r,7.592+r*sin(t)*.98))
            if i:
                a=(i-1)*n+j;b=(i-1)*n+(j+1)%n
                F.append((a,b,b+n,a+n))
    S.put(P,F,'paint',0x999d9e,smooth=range(len(F)))
    S.beam((-5.49,-1.,7.31),(-5.64,-1.34,7.39),.035,'iron',ZINC)

def treillage(S,x):
    if S.low:return
    with S.local(x,-4.052,2.58):
        for s in (-1,1):
            for i in range(-1,9):
                z=.242*i
                a=max(-.286,-z)
                b=min(.286,1.862-z)
                if b-a>.061:S.beam((a*s,-.013*s,z+a),(b*s,-.013*s,z+b),.027,'paint',0x544d3d,depth=.035)
def volume(S):
    S.section('01 · Bâti','Pavillon aux lucarnes · élévations')
    left,right=-5.084,6.105;rear=4.213;front=-5.235
    S.solid([(left,front),(left+.25,front),(left+.25,-4.011),(.544,-4.011),
             (.544,front),(right,front),(right,rear),(left,rear)],-.45,8.42,'Pavillon')
    type_creme=0xf7eed4
    # Upper doors recessed into the sheltered part of the frontage.
    glass=(-2.59,2.225,2.189,2.213);door=(.002,2.223,.877,2.189)
    S.envelope(left,.547,-4.009,.61,4.998,[glass,door],'crepi',type_creme)
    S.window(glass,-4.009,0x2d2925,3,.066,curtain=0x777777,sill=False)
    S.door(door,-4.009,0x262625)
    rear_shutter=(3.636,3.187,1.524,1.367)
    garage=(3.726,-.101,2.531,2.096)
    S.envelope(.543,right,front,-.69,5.137,[rear_shutter,garage],'crepi',0xfff9e4)
    S.window(rear_shutter,front,0x443f39,2,.997)
    S.garage(garage,front)
    S.stripwall(-5.084,.559,front,-.82,2.179,'crepi',.887)
    S.block(-4.945,-4.55,3.485,.277,1.34,2.681,'crepi',0xfff6dc)
    S.block(.66,-4.593,3.495,.241,1.285,2.676,'crepi',0xfff5dd)
    S.block(-2.272,-4.662,4.811,5.689,1.911,.156,'crepi',.897)
    S.block(.501,-5.375,4.837,11.31,.371,.086,'paint',0xe8e5de)
    S.block(-2.292,-5.231,4.731,5.716,.121,.133,'crepi',.84)
    # Blind gables and garden elevation. Rear openings are inferred. The
    # raised rear terrace is supported by a band of ground-class returns.
    for x in (left+.102,right-.102):S.block(x,-.511,2.159,.204,9.424,5.97,'crepi',0xf3f0e2)
    with S.local(0,0,0,pi):
        garden=[(-4.426,3.04,1.298,1.393),(-2.25,3.54,.647,.836),(.42,2.222,1.897,2.16),(3.029,3.1,1.436,1.33)]
        S.envelope(-right,-left,-rear,-.698,5.133,garden,'crepi',0xf8f2de)
        for i,k in enumerate(garden):S.window(k,-rear,0x524c43,2 if i!=1 else 1,(.2,.0,.10,.9)[i])
        S.block(0,-5.607,2.09,8.844,2.813,.277,'beton',1.)
        S.railing((-4.34,-6.985),(3.037,-6.985),2.227,.973)
        S.railing((-4.346,-6.983),(-4.346,-rear),2.227,.981)
        S.stair(2.932,4.379,-9.285,-6.96,.777,2.227,8,foot=.16)
        S.floor(rectangle(-4.38,4.38,-7.006,-rear),2.223)
        for k in (-4.221,-.08,4.228):S.block(k,-6.813,.855,.266,.266,2.281,'beton',.874)
    for x in (-4.365,-.967):treillage(S,x)
    if not S.low:
        S.lathe(-2.23,-4.96,[(4.527,.036),(4.62,.072),(4.714,.022),(4.729,.082)],'iron',0x2d2c24,8)
        S.lathe(-2.23,-4.96,[(4.554,.045),(4.592,.071)],'lampes',0xdedbc0,8)
    S.section('02 · Couvertures','Ardoises · lucarnes et zinguerie')
    H,P=8.542,.7066
    locs=(-2.703,3.608)
    S.saddle(left,right,front,-.493,rear,H,P,0xe3dbce,edge=.121,over=.372,
             openings=[(x,1.79,1.288,3.89) for x in locs])
    for x,f in zip(locs,[.265,1.]):lucarne(S,x,f)
    S.pipe(left+.068,front,-.01,4.915,.36,0xc1bcb0)
    S.pipe(right-.087,front,-.22,4.915,.365,0xb6b8b2)
    S.flue(-.827,.486,9.469,7.248,1.014,.592,0xbfb9a6)
    S.aerial(-5.178,-.715,8.411,1.74)
    dish(S)
    if not S.low:
        for x,y in [(.94,-2.36),(1.389,-3.721)]:
            z=H-P*abs(y+.493)
            S.block(x,y,z+.016-P*y,.244,.24,.082,'iron',0x464344,skew=P)
        # Low roof light between the gables.
        with S.local(.91,-2.193,H-P*(2.193-.493)+.044):
            S.block(0,0,0,.566,.412,.092,'iron',0x353331,skew=P)
            S.block(0,0,.066,.474,.361,.048,'glass',0x65727c,skew=P)

def perron(S):
    S.section('03 · Perrons','Loggia · garde-corps et perron')
    S.block(-2.251,-5.280,2.088,5.761,2.713,.264,'beton',.904)
    S.block(-2.265,-5.955,.762,5.572,1.455,2.674,'crepi',0xebddbe)
    S.block(-2.265,-6.658,2.143,5.684,.135,.133,'beton',.929)
    S.floor(rectangle(-5.154,.664,-6.725,-3.824),2.223,name='Loggia')
    if not S.low:
        for i in np.arange(-5.,.53,.39):
            S.flat(i,i+.009,-6.658,-4.008,2.223,'beton',.61)
        for t in np.arange(-6.595,-4.015,.395):
            S.flat(-5.098,.514,t,t+.009,2.224,'beton',.65)
    S.obstacle(-5.13,-1.067,-6.664,-5.128,-.05,2.268,'Terrasse')
    S.obstacle(-5.16,-4.756,-6.66,-5.14,1.84,3.349,'Angle de terrasse')
    for x in (-4.948,-1.279):
        S.block(x,-6.50,2.585,.366,.377,1.067,'muret',1.,ch=.012)
        S.block(x,-6.50,3.106,.394,.409,.081,'beton',.936,ch=.01)
    S.railing((-4.987,-6.598),(-1.175,-6.598),2.21,.98,0x354037,.142)
    S.railing((-5.041,-6.56),(-5.041,-5.18),2.21,.98,0x344334,.128)
    S.block(-3.01,-6.584,3.193,4.217,.138,.101,'iron',0x22262a,ch=.018,axis=0)
    # Eight separate treads from the sloping path up to a raised landing.
    S.stair(-1.03,.522,-8.768,-6.638,.799,2.217,8,c=.665,foot=.545)
    for x in [-1.12,.624]:
        S.prism([(-8.865,.36),(-6.478,.36),(-6.478,3.147),(-8.865,1.704)],x-.096,x+.096,'muret',.998,0)
        S.beam((x,-8.86,1.704),(x,-6.456,3.16),.23,'beton',.925,.058)
        S.beam((x,-8.738,1.79),(x,-6.462,3.192),.073,'iron',FONTE,.074)
        S.obstacle(x-.098,x+.098,-8.835,-6.365,.197,3.026,'Escalier')
    S.block(.608,-5.913,2.44,.201,1.471,1.416,'muret',.994)
    S.block(.61,-5.917,3.169,.107,1.454,.073,'iron',FONTE)
    S.obstacle(.503,.72,-6.635,-5.136,1.16,3.19,'Muret')
    # A shallow S in plan joins the garden stair to the one at the boundary.
    S.stair(-2.203,-1.219,-12.50,-11.596,-.187,.384,3,c=.638,foot=.206)
    S.incline(-2.251,-1.179,-13.545,-12.47,-.218,-.169,'beton',.566,.139,True)
    # Grade the outside of each arc independently. A broad landing gives the
    # steps the rounded cheek visible from the street.
    sides=[(-2.19,-11.6,-1.225,-11.6),(-2.16,-11.208,-1.114,-11.565),
           (-2.02,-10.998,-.594,-11.531),(-1.785,-10.758,.043,-11.462),
           (-1.44,-10.56,.438,-11.164),(-1.172,-10.383,.629,-10.756),
           (-1.026,-10.193,.705,-10.344),(-1.015,-9.86,.712,-9.86),
           (-1.058,-8.744,.676,-8.744)]
    for i,(l,r) in enumerate(zip(sides,sides[1:])):
        p=[l[:2],l[2:],r[2:],r[:2]]
        k=.384-.15*(-11.6)
        S.prism(p,k-.166,k,'beton',.403,skew=.15)
        S.floor(p,k,0,.15)
        for a,b in [(l[:2],r[:2]),(l[2:],r[2:])]:
            S.beam((*a,k+.15*a[1]-.061),(*b,k+.15*b[1]-.061),.081,'beton',1.,.165)
    S.section('04 · Abords','Linteaux de sous-sol · soutènements du bateau')
    # The driveway flares to the diagonal opening in the front wall.
    q=[(2.07,-5.229),(5.457,-5.229),(5.88,-8.961),(7.096,-13.42),(3.998,-13.42),(2.12,-8.99)]
    # Piecewise ramps, kept above the road-side edge of the TIN.
    def height(y):return -.248+.0358*(y+13.42)
    for i in [0,1]:
        p=([q[5],q[2],q[1],q[0]] if not i else [q[4],q[3],q[2],q[5]])
        S.surface(*p,'beton',.446,.029,flat=lambda x,y:height(y),dist=.312)
        for a,b in zip(p,p[1:]+p[:1]):
            S.quad((*a[:2],height(a[1])-.125),(*b[:2],height(b[1])-.125),
                   (*b[:2],height(b[1])),(*a[:2],height(a[1])),'beton',.499)
        S.floor(p,height(0),0,.0358)
    for edge in [q[:1]+[q[5],q[4]],q[1:4]]:
        for p,r in zip(edge,edge[1:]):
            with S.edge(p,r) as w:
                h0=1.09+.097*(p[1]+5.22);h1=1.09+.097*(r[1]+5.22)
                S.prism([(0,-.441),(w,-.441),(w,h1),(0,h0)],-.073,.073,'muret',.818,1)
                S.beam((0,0,h0),(w,0,h1),.192,'beton',.74,.06)
                S.obstacle(0,w,-.087,.087,-.35,max(h0,h1),'Descente')
                if not S.low:
                    for h in (.18,.44,.69,.95):
                        if h>max(h0,h1)-.047:continue
                        a=min(w,w*(h0-h)/max(.001,h0-h1))
                        if a>.04:S.block(a/2,0,h,a,.154,.012,'matte',0x635f55)
    S.solid([(-5.11,-6.62),(-1.12,-6.62),(-1.12,-6.555),(-5.11,-6.555)],.6,3.15,'Balcon')

def jardin(S):
    S.section('04 · Abords','Terrassements · rampe souple et gazon')
    S.zone([(-9.24,10.38),(9.63,10.39),(9.506,-13.477),(-9.712,-13.255)])
    # The laser survey shows a raised garden either side of the ramp. The
    # centre is lower by the full height of the retaining wall.
    S.raised([(-8.736,-12.983),(-2.223,-12.983),(-2.187,-11.541),(-1.2,-11.541),
              (-1.197,-12.983),(3.929,-12.991),(2.101,-9.018),(2.057,-4.584),(-8.755,-4.573)],
              (1.524,.0,.101),0xfde5b5)
    S.raised([(7.157,-13.005),(9.607,-12.991),(9.61,-4.53),(5.465,-4.53),
              (5.827,-8.963)],(1.48,-.005,.096),0xefdfbd)
    S.section('04 · Abords','Clôture basse et portail en retrait')
    for l,r in [(-8.673,-2.36),(-1.095,3.862),(7.194,9.534)]:
        S.wall(l,r,-13.065,-.767,.396,.171,'muret',.793,False)
        if not S.low:
            S.block((l+r)/2,-13.078,.398,r-l,.173,.027,'muret',.819)
    for x,z in [(-2.36,-.195),(-1.086,-.195),(3.85,-.239),(7.17,-.277)]:
        S.gate_post(x,-13.063,z,1.367 if x<0 else 1.394,.283,0xdac9b3,True)
    S.gate(-1.235,-13.082,-.117,.958,1.313,-1.56,0xf5f2e7,hinge=-1)
    S.gate(4.024,-13.028,-.166,1.467,1.264,1.779,0xf8f8f2)
    S.gate(7.005,-13.041,-.202,1.464,1.29,-1.409,0xf8f8f2,hinge=-1)
    S.meter(.374,-13.121,-.011,.486,.507)
    S.meter(.901,-13.06,.02,.427,.437)
    S.postbox(-.729,-13.059,.464)
    S.candela(8.944,-13.573,-.312,4.114)
    S.section('05 · Végétation','Massifs · arbustes libres et port de l’arbre')
    S.tree(7.325,-9.305,.559,7.65,3.191,0)
    S.tree(-7.74,-7.569,.684,2.877,1.431,0)
    S.shrub(-5.464,-6.096,.744,1.102,2.087,0xd2dc9d,1)
    S.shrub(-5.926,-5.75,.829,1.09,2.04,0xc0c199)
    S.shrub(-3.23,-7.325,.712,.659,.65,0xe3e49a)
    S.shrub(-1.73,-7.476,.748,.815,.9,0xcfc288)
    S.shrub(1.942,-6.714,.628,1.375,2.864,(.343,.138,.222),3,full=2.16)
    S.shrub(2.241,-6.268,.634,.972,2.189,(.46,.092,.271),1)
    S.shrub(5.711,-6.087,.51,.788,1.616,0x9ca74e)
    S.shrub(8.98,-8.19,.51,1.125,2.194,0xe4dd9e,1)
    if S.low:return
    # Pollarded street-side trunk and short lateral spurs.
    S.lathe(-8.03,-11.14,[(.193,.235),(1.05,.16),(2.07,.154),(2.37,.237)],'oak',.772,11)
    for j in range(10):
        u=j*2.3999
        r=S.rng.uniform(.25,.62)
        tip=(-8.03+cos(u)*r,-11.14+sin(u)*r,S.rng.uniform(2.43,2.892))
        S.beam((-8.03,-11.14,2.136),tip,.155,'oak',.796,sides=7)
        for k in range(3):
            a=u-1.+k
            S.beam(tip,(tip[0]+.16*cos(a),tip[1]+.125*sin(a),tip[2]+.174),.076,'oak',.92,sides=6)
            S.foliage(*tip,.326,.385,u,.14,.996)
    for i in range(350):
        x=S.rng.uniform(-8.53,9.394);y=S.rng.uniform(-12.982,-5.783)
        if -2.39<x<.8 or x>1.91 and x<7.36 or -5.52<x<-1.18 and y>-6.7:continue
        v=1.533+.101*y
        if -5.47<x<-1.2 and y>-6.881:continue
        for j in range(4):
            a=S.rng.uniform(0,tau)
            u=.044*cos(a);w=.044*sin(a)
            col=S.rng.choice((0x8c8d41,0x737c3e,0x9a9042,0xa49758))
            S.panel3([(x-u*.104,y-w*.104,v-.016),(x+u*.104,y+w*.104,v-.016),(x+w*.57,y-u*.57,v+S.rng.uniform(.019,.086))],'matte',col)
    for i in range(17):
        x=S.rng.uniform(-1.086,-.551);z=S.rng.uniform(-.135,.497)
        S.foliage(x,-13.236,z,.193,.215,S.rng.uniform(-.21,.21),.09,0xbfd485)

def build(S):
    # The survey station is the centre of the minimum bounding rectangle.
    # Gable returns are displaced from the plan by about 0.48 m ENU.
    with S.house([328638,328639],142.02583,-648.11923,87.,27.5582174):
        volume(S)
        perron(S)
        jardin(S)
