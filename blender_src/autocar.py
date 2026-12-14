"""Interurban coach at the westbound Mistrais stop.

The white shell and livery, fittings, windows and tyre profiles are authored
here. Vehicle dimensions and the side graphics are estimates from external
views. This is a parked scene prop, independent of the driving rig.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from pavillon import *
from landmarks_school_site import A

IVORY=0xf5f4ec
GREY=0xa7adb1
SLATE=0x293337
RUBBER=0x161b1f
MIDNIGHT=0x263e85
CYAN=0x52aee9
SKY=0xb4e4e6
MINT=0x9eca50
STRAW=0xffefb7
FRONT=-4.021
REAR=3.022
W=1.272

class Autocar(Quartier):
    def fit(self):
        # Estimate a rigid pitch and roll through all four contact patches.
        sample=[(x,y,self.terrain(x,y)) for x in (FRONT,REAR) for y in (-1.071,1.071)]
        a,b,z=np.linalg.lstsq([(x,y,1.) for x,y,_ in sample],[p[2] for p in sample],rcond=None)[0]
        residual=max(abs(h-a*x-b*y-z) for x,y,h in sample)
        print('Four tyres, max warp',round(residual,4),'grade',a,b,z)
        assert residual<.028
        self.plane=(a,b,z)
        self.x0,self.y0,self.u,self.v=self.X,self.Y,self.c,self.s
        self.obstacle(-6.457,6.45,-1.257,1.257,z-.08,z+3.335,'Autocar')
    def put(self, verts, *args, **kw):
        a,b,h=self.plane
        def grade(x,y,z):
            X,Y,_=self.world(x,y,0.)
            u=X-self.x0;v=Y-self.y0
            return x,y,z+h+a*(self.u*u+self.v*v)+b*(self.u*v-self.v*u)
        super().put([grade(*p) for p in verts],*args,**kw)
    def disc(self,x,y,z,rad,col,mat='paint',n=20,ry=1.):
        p=[(x+cos(t)*rad,y,z+sin(t)*rad*ry) for t in span(0,tau,9 if self.low else n,False)]
        self.put(p,[tuple(range(len(p)))],mat,col)
    def arc(self,x,y,z,r0,r1,c,lo=0.,hi=tau,n=28,mat='paint'):
        pts=[];faces=[]
        for t in span(lo,hi,n if not self.low else 9):
            pts.extend((x+cos(t)*r,y,z+sin(t)*r) for r in (r0,r1))
            i=len(pts)-4
            if i>=0:faces.append((i,i+1,i+3,i+2))
        self.put(pts,faces,mat,c)
    def cubic(self,ctrl,depth,col):
        # Two cubic Bezier curves define an adjustable ribbon.
        p=[];f=[]
        for t in span(0.,1.,7 if self.low else 25):
            for path in ctrl:
                x,y=np.array([(1-t)**3,3*t*(1-t)**2,3*t*t*(1-t),t**3])@path
                p.append((x,depth,y))
            k=len(p)-4
            if k>=0:f.append((k,k+2,k+3,k+1))
        if (p[2][0]-p[0][0])*(p[1][2]-p[0][2])<0:f=[face[::-1] for face in f]
        self.put(p,f,'paint',col)

def roue(S,x):
    """Hub, tread shoulders, recessed outlines, alternating lugs and vents."""
    R=.498
    with S.local(x,0.,R):
        n=14 if S.low else 36
        if S.low:
            S.disc(0,-1.254,0,R,RUBBER)
            S.disc(0,-1.26,0,.307,GREY)
            return
        profile=[(.928,.312),(.928,.452),(.946,.488),(.981,.5),(1.142,.5),
                 (1.194,.491),(1.218,.444),(1.222,.359),(1.21,.317),(1.17,.302)]
        p=[];f=[]
        for j,(d,r) in enumerate(profile):
            for i,t in enumerate(span(0,tau,n,False)):
                p.append((cos(t)*r,-d,max(-.498,sin(t)*r)))
                if not j:continue
                a=(j-1)*n+i;b=(j-1)*n+(i+1)%n
                f.append((a,b,b+n,a+n))
        S.put(p,f,'matte',0x272a28,smooth=range(len(f)))
        for d in (.991,1.041,1.09,1.134):
            S.beam((0,-d,0),(0,-d-.009,0),1.002,'matte',0x151819,sides=28)
        S.arc(0,-1.225,0,.421,.427,0x35373a)
        S.arc(0,-1.225,0,.353,.36,0x121414)
        S.beam((0,-1.15,0),(0,-1.219,0),.642,'iron',0x908b80,sides=26)
        S.arc(0,-1.23,0,.282,.313,0xc0beba)
        S.arc(0,-1.231,0,.271,.286,0x4c4945)
        S.disc(0,-1.231,0,.273,0x8c8981)
        S.beam((0,-1.21,0),(0,-1.263,0),.32,'iron',0xbbbaba,sides=20)
        S.disc(0,-1.265,0,.101,0x8e8d85)
        for t in span(0,tau,10,False):
            S.disc(.231*cos(t),-1.239,.231*sin(t),.036,0x292a28,'matte',8)
            a=t+.31;u=.127*cos(a);v=.127*sin(a)
            S.beam((u,-1.261,v),(u,-1.281,v),.036,'iron',0x474647,sides=6)
        S.block(.608,-1.046,-.249,.055,.384,.261,'matte',RUBBER)

def band(S,x0,x1,y,z,w,c,mat='paint'):
    S.slab((x0+x1)/2,y,z,x1-x0,w,c,mat)

def flanc(S,side):
    # Local -Y is the side of the coach that faces the viewer. Reflect the
    # wheel and luggage positions through the transverse plane on the east.
    axles=sorted([side*FRONT,side*REAR])
    for x in axles:
        roue(S,x)
        S.disc(x,-.94,.498,.585,RUBBER)
        S.arc(x,-1.284,.498,.574,.615,IVORY,0,pi)
        S.arc(x,-1.29,.498,.556,.576,0x343838,0,pi)
    p=[(-6.393,.29)]
    for x in axles:
        p.append((x-.565,.296))
        p.extend((x-.564*cos(t),.498+.564*sin(t)) for t in span(0,pi,9 if S.low else 24))
        p.append((x+.565,.296))
        # Mudguards follow the returns to the dark wheel housing.
        arc=[(x-.557*cos(t),.498+.557*sin(t)) for t in span(0,pi,9 if S.low else 24)]
        shell=[(u,d,z) for u,z in arc for d in (-1.274,-.907)]
        faces=[(i,i+2,i+3,i+1) for i in range(0,len(shell)-2,2)]
        S.put(shell,faces,'matte',0x181b1c,smooth=range(len(faces)))
    p.extend(((6.351,.296),(6.366,1.811),(-6.393,1.811)))
    S.prism(p,-W,-.916,'paint',IVORY,1)
    # Broad dark salon band with separate pressure gaskets and curtain pairs.
    cuts=[-6.306,-5.414,-3.267,-1.357,.241,2.073,3.874,6.294]
    if side<0:cuts=[-6.308,-3.868,-2.015,-.411,.771,2.613,4.533,5.295,6.3]
    S.block(0.,-1.214,2.398,12.729,.117,1.237,'matte',RUBBER)
    for i,(l,r) in enumerate(zip(cuts,cuts[1:])):
        q=(l+r)/2
        S.slab(q,-1.284,2.395,r-l-.058,1.151,0x445661,'glass',.225+.042*(i%3))
        if S.low:continue
        S.slab(q,-1.285,2.779,r-l-.057,.334,0x49555d,'glass',.596)
        band(S,l+.028,r-.028,-1.287,1.917,.172,0x263333,'glass')
        # Dim seat silhouettes inside tinted glass. The top edges are
        # deliberately staggered on either side of the aisle.
        count=max(1,round((r-l)/.705))
        for j in range(count):
            u=l+(j+.53)*(r-l)/count
            S.block(u,-1.288,2.003,.407,.013,.272,'glass',0x213036,.075,1)
        if i not in (0,len(cuts)-2):
            for k in (-1,1):
                x=l+.029 if k==1 else r-.029
                for m in range(4):
                    w=.026+.034*m
                    S.curve([(x+w*k,1.827),(x+w*k*.25,2.139),(x+w*k*.31,2.438),
                             (x+w*1.142*k,2.925)],-1.304-m*.002,.031,
                             (0x25384a,0x33485c,0x415767,0x2d3b51)[m])
        if r-l>2.05:
            for z in (2.919,2.694):band(S,l+.043,r-.043,-1.305,z,.024,RUBBER)
            S.slab(q,-1.305,2.812,.033,.25,RUBBER)
    band(S,-6.339,6.335,-1.289,3.019,.044,RUBBER)
    band(S,-6.376,6.376,-1.276,3.094,.109,IVORY)
    if side>0:
        S.slab(-5.877,-1.281,1.563,.875,.598,0x273c44,'glass')
        S.slab(-5.871,-1.286,1.384,.638,.127,0x354849,'glass')
    else:
        for x,w in [(5.793,.946),(.178,1.095)]:
            S.block(x,-1.288,1.604,w,.051,2.64,'matte',RUBBER,.048,1)
            for k in (-1,1):
                u=x+k*w*.234
                S.slab(u,-1.329,2.136,w*.411,1.421,0x39464d,'glass',.364)
                S.slab(u,-1.329,.921,w*.419,.822,0x293334,'glass')
                S.slab(u,-1.337,1.324,.102,.056,0xe6bf51)
            S.slab(x,-1.344,.356,w-.025,.083,GREY)
    band(S,-6.325,6.291,-1.294,1.177,.011,SLATE)
    if S.low:return
    for v in (-5.256,-4.612,-3.412,-1.494,-1.283,.304,2.068,2.356,3.756,4.867):
        u=v*side
        if side==-1 and (u>5.24 or -.393<u<.738):continue
        S.slab(u,-1.294,.746,.011,.828,0x585852)
    for v in (-5.309,-2.155,-1.888,-.48,1.127,2.297,4.517,5.987):
        if side==-1 and (v< -5.21 or -.737<v<.398):continue
        u=v*side
        S.block(u,-1.31,.687,.157,.041,.092,'iron',0x464747,.021,1)
        S.slab(u,-1.337,.709,.129,.036,0xd18d42)
    # Horizontal engine intake and lower rear vents.
    u=side*5.515
    for z,h in ((.785,.629),(1.293,.174)):
        S.slab(u,-1.306,z,1.31,h,SLATE)
        for h0 in span(z-h*.455,z+h*.456,round(h/.055)):
            S.block(u,-1.321,h0,1.282,.041,.024,'paint',0xc7c8be)
        for q in (-.658,.658):S.block(u+q,-1.311,z,.032,.044,h+.027,'paint',IVORY)


def nom(S,x,y,z,w):
    if S.low:return
    k=w/1.49
    S.lettering('Ré',x-.367*k,y,z,.729*k,.437*k,MIDNIGHT)
    S.lettering('mi',x+.376*k,y,z-.038*k,.726*k,.362*k,CYAN)
    S.disc(x+.672*k,y-.003,z+.096*k,.046*k,STRAW,n=10)
    # Colored accent above the text and small transport stops below it.
    S.curve([(x-.148*k,z+.137*k),(x+.019*k,z+.216*k)],y-.004,.046*k,MINT)
    band(S,x-w*.453,x+w*.486,y-.004,z-.274*k,.021*k,MIDNIGHT)
    for u in (-.517,.161,.466):
        S.disc(x+u*k,y-.006,z-.274*k,.041*k,MIDNIGHT,n=10)

def livree(S):
    # The long cyan and indigo sweep ends at the rear wheels. Nest the
    # lower ribbons around the mudguard and leave the grille unobstructed.
    S.cubic([[(1.81,1.767),(2.12,1.228),(4.242,1.259),(4.311,.308)],
             [(2.64,1.769),(2.904,1.421),(4.795,1.321),(4.822,.308)]],-1.278,MIDNIGHT)
    S.cubic([[(2.186,1.777),(2.592,1.338),(3.957,1.402),(4.77,1.073)],
             [(3.961,1.771),(4.016,1.443),(4.723,1.469),(5.476,1.318)]],-1.28,CYAN)
    S.cubic([[(3.591,1.772),(3.762,1.491),(4.175,1.358),(4.822,1.295)],
             [(3.937,1.772),(4.233,1.542),(4.331,1.678),(4.835,1.457)]],-1.282,MIDNIGHT)
    S.cubic([[(4.112,1.745),(4.38,1.536),(4.965,1.596),(5.091,1.31)],
             [(6.33,1.76),(6.37,1.593),(6.378,1.473),(6.394,1.371)]],-1.278,STRAW)
    S.cubic([[(3.763,.953),(4.156,.687),(4.317,.341),(4.437,.321)],
             [(5.106,.866),(5.718,.668),(5.919,.509),(5.856,.347)]],-1.283,MINT)
    S.cubic([[(1.882,.793),(2.516,1.563),(4.577,1.124),(6.301,1.362)],
             [(1.863,.907),(2.867,1.82),(4.643,1.097),(6.291,1.511)]],-1.29,SKY)
    S.cubic([[(1.529,.837),(2.249,1.69),(4.367,1.212),(5.584,1.264)],
             [(1.531,.878),(2.259,1.751),(4.352,1.236),(5.574,1.307)]],-1.293,IVORY)
    # Two cut arcs over the steering axle. The large cream field ends
    # above the tyre, leaving the deep wheel cut-out exposed.
    S.cubic([[(-5.306,.75),(-5.607,1.675),(-4.451,1.857),(-4.241,1.126)],
             [(-5.104,.832),(-5.027,1.466),(-4.741,1.615),(-4.454,1.043)]],-1.281,STRAW)
    S.cubic([[(-5.277,.742),(-5.942,1.664),(-4.031,2.218),(-4.154,1.122)],
             [(-5.093,.736),(-5.819,1.587),(-4.223,2.038),(-4.276,1.158)]],-1.286,MIDNIGHT)
    S.cubic([[(-6.375,1.234),(-6.291,.769),(-5.814,.706),(-5.702,.304)],
             [(-5.537,1.236),(-5.438,.792),(-5.206,.536),(-5.001,.316)]],-1.278,CYAN)
    S.cubic([[(-6.344,.454),(-5.877,.771),(-5.217,.343),(-4.641,.328)],
             [(-6.341,.603),(-5.865,.901),(-5.193,.529),(-4.637,.427)]],-1.285,SKY)
    if S.low:return
    nom(S,-1.769,-1.295,1.493,1.546)
    S.lettering('Centre-Val de Loire',-.489,-1.295,1.322,.683,.065,SLATE)
    S.curve([(-.564,1.441),(-.713,1.672),(-.657,1.723),(-.552,1.712),
             (-.504,1.663),(-.391,1.719),(-.336,1.679),(-.363,1.588),
             (-.567,1.442)],-1.303,.029,MIDNIGHT)
    S.curve([(-.84,1.565),(-.554,1.607),(-.21,1.549)],-1.31,.039,0x86c8ac)
    S.lettering('RÉSEAU DE MOBILITÉ INTERURBAINE',-.533,-1.297,1.088,1.514,.071,SLATE)
    S.slab(-5.496,-1.312,1.274,.171,.229,0xf3be46)
    S.slab(-5.496,-1.315,1.328,.138,.049,0xb32c26)
    S.slab(-5.496,-1.317,1.237,.121,.052,RUBBER)
    S.cubic([[(1.613,3.043),(1.744,3.069),(1.781,3.107),(1.823,3.149)],
             [(3.916,3.043),(3.854,3.101),(3.823,3.137),(3.793,3.149)]],-1.292,MIDNIGHT)
    band(S,2.359,3.677,-1.295,3.095,.097,CYAN)

def safety(S,x,y,z):
    if S.low:return
    S.slab(x,y,z,.356,.354,0xf8bb31)
    for u,scale in [(-.053,1.),(.06,.68)]:
        def pos(a,b):return x+u+scale*a,z-.109+scale*b
        a,b=pos(0,.219)
        S.disc(a,y-.008,b,.027*scale,0x272623,n=9)
        for q in [[(.042,.068),(.009,.17),(-.05,.112)],[(.016,.163),(-.023,.08),(.043,0)],
                  [(-.023,.085),(-.068,.022)]]:
            S.curve([pos(*p) for p in q],y-.008,.021*scale,0x272623)

def face(S):
    # Nose. A shallow wraparound windscreen and two wiper arms sit above
    # the removable front panel. Local -Y points along the bus route.
    S.block(0,.123,.739,2.532,.381,.926,'paint',IVORY,.118)
    S.block(0,.026,.467,2.524,.294,.311,'paint',0xededdf,.057)
    S.block(0,.142,2.183,2.533,.335,1.986,'matte',RUBBER,.081)
    S.block(0,.136,3.156,2.501,.358,.098,'paint',IVORY,.035,1)
    n=5 if S.low else 22
    p=[];f=[];sh=[]
    for j,(z,t,m) in enumerate([(1.188,.0,0x253337),(1.66,.018,0x1d2c2d),(2.317,.064,0x37484e),
                                 (2.845,.11,0x424e52),(3.047,.138,0x243236)]):
        for i,x in enumerate(span(-1.183,1.183,n)):
            p.append((x,-.184+.081*(x/1.183)**4+t,z))
            sh.append(mod(m,1-.261*(x/1.183)**2))
            if not j or not i:continue
            u=j*(n+1)+i
            f.append((u-n-2,u-n-1,u,u-1))
    S.put(p,f,'glass',sh,smooth=range(len(f)))
    for s in (-1,1):
        S.block(s*.91,-.085,.715,.525,.116,.171,'iron',0x555859,.03,1)
        for i in range(3):
            x=s*(.757+i*.153)
            S.disc(x,-.151,.724,.061,0xc5c8bb if i!=2 else 0xc89249,'glass',12)
        S.block(s*.943,-.146,.412,.192,.041,.093,'glass',0xa3a5a1,.036,1)
    if S.low:return
    S.block(0,-.116,.438,.511,.03,.118,'paint',0xe8eae2,.013,1)
    S.block(0,-.138,.444,.34,.026,.076,'paint',0x555a59,.009,1)
    nom(S,0,-.105,1.009,.584)
    for z in (.581,.646,.729):S.slab(0,-.084,z,1.285,.022,0x646869)
    S.disc(0,-.111,.697,.103,RUBBER)
    S.arc(0,-.119,.697,.084,.093,GREY)
    for t in (0,2.094,4.189):S.curve([(0,.698),(.083*sin(t),.698+.083*cos(t))],-.128,.012,0xbbc5c6)
    S.slab(.159,-.089,.539,.409,.022,0xb3b6b5)
    for s in (-1,1):
        S.curve([(.964*s,1.212),(.431*s,1.372),(.294*s,1.408)],-.201,.024,RUBBER)
        S.curve([(.096*s,1.461),(.527*s,1.391),(.928*s,1.298)],-.211,.031,RUBBER)
        S.beam((1.162*s,.037,2.977),(1.484*s,-.191,2.964),.069,'iron',RUBBER,sides=8)
        S.beam((1.484*s,-.191,2.964),(1.53*s,-.281,2.483),.05,'iron',SLATE,sides=7)
        S.block(1.525*s,-.285,2.355,.23,.166,.452,'paint',0x303736,.041,1)
        S.block(1.525*s,-.189,2.382,.194,.042,.382,'glass',0x535f63,.039,1)
        S.block(1.525*s,-.193,2.113,.194,.047,.118,'glass',0x6d7575,.025,1)
    safety(S,-.891,-.205,1.69)
    S.slab(.101,-.095,2.888,1.581,.224,0x202c2f)
    S.lettering('SCOLAIRE',.109,-.106,2.888,1.04,.101,0x958363)


def rear(S):
    S.block(0,.163,1.752,2.52,.411,2.857,'paint',IVORY,.101)
    S.block(0,-.013,.467,2.501,.233,.294,'paint',IVORY,.077)
    S.block(0,-.041,2.633,2.311,.092,1.077,'glass',0x2b383c,.077,1)
    S.slab(0,-.092,2.708,2.257,.804,0x40525b,'glass',.398)
    for s in (-1,1):
        S.block(1.133*s,-.073,1.093,.165,.112,.724,'paint',0x931c18,.054,1)
        if not S.low:
            for i,c in enumerate([0x98231c,0xaab3b4,0xa01e17,0xe68b3d]):
                S.slab(s*1.133,-.139,.876+i*.147,.134,.119,c,'glass')
    if S.low:return
    S.slab(0,-.064,1.229,2.127,.019,GREY)
    S.slab(.08,-.064,1.606,2.183,.017,GREY)
    for i in range(7):S.slab(0,-.068,.937+i*.026,.817,.013,0x3c4748,'iron')
    for s in (-1,1):
        S.cubic([[(-1.053*s,1.499),(-.794*s,1.991),(-.961*s,2.031),(-.833*s,2.101)],
                 [(-.749*s,1.478),(-.654*s,1.711),(-.68*s,1.917),(-.623*s,2.09)]],-.067,MIDNIGHT)
    S.cubic([[(-1.03,.973),(-.711,1.12),(-.453,1.32),(-.183,1.601)],
             [(-1.052,1.241),(-.686,1.637),(-.381,1.69),(-.289,1.771)]],-.071,CYAN)
    S.cubic([[(.345,.604),(.479,.896),(.743,.881),(1.032,1.04)],
             [(.436,.609),(.694,.728),(.991,.82),(1.036,.915)]],-.083,CYAN)
    S.slab(-.518,-.078,.697,.476,.106,0x777d7e)
    nom(S,.284,-.085,1.369,.545)
    safety(S,.762,-.133,2.509)
    S.slab(0,-.123,3.054,.441,.047,0x952423)

def build(low):
    u=-19.397;v=23.018
    a,b=A.xy(u,v)
    S=Autocar('autocar',[a,86.6,-b],157,low)
    with S.local(z=-86.6,ang=A.angle+.012):
        S.fit()
        S.section('01 · Caisse','Soutes, longerons et toiture')
        S.block(0,0,.608,12.531,1.764,.568,'matte',SLATE,.058)
        S.block(0,0,1.873,12.707,1.834,1.998,'paint',0x42494c,.057)
        S.block(.018,0,3.085,12.772,2.519,.247,'paint',0xe8e8e1,.086,0)
        S.block(.225,0,3.256,2.652,1.826,.207,'paint',0xb7b9b1,.096,1)
        S.block(.229,0,3.362,2.158,1.644,.027,'tray',.567,.021)
        if not S.low:
            for i in (-.602,.191,.996):
                S.lathe(i,0,[(3.383,.312),(3.39,.327),(3.416,.295)],'iron',SLATE,16)
                for k in range(6):
                    a=tau*k/6
                    S.beam((i,0,3.421),(i+.271*cos(a),.271*sin(a),3.421),.057,'iron',GREY,depth=.009)
            for x in (-3.384,4.323):
                S.block(x,0,3.212,.881,1.128,.074,'paint',0xc7c9c2,.061)
                S.block(x,0,3.261,.734,.966,.048,'glass',0x677579,.065)
        S.section('02 · Flancs','Côté gauche · livrée du réseau régional')
        flanc(S,1)
        livree(S)
        S.section('02 · Flancs','Portes et marches du côté de la bordure')
        with S.local(ang=pi):
            flanc(S,-1)
            nom(S,2.518,-1.327,1.46,1.445)
            S.cubic([[(-4.451,1.76),(-4.382,1.361),(-3.951,.576),(-3.916,.333)],
                     [(-4.091,1.771),(-4.077,1.279),(-3.781,.583),(-3.668,.328)]],-1.305,CYAN)
        S.section('03 · Carrosserie','Pare-brise, rétroviseurs et feux')
        with S.local(-6.31,0,ang=-pi/2):face(S)
        with S.local(6.39,0,ang=pi/2):rear(S)
    S.finish("Autocar régional à l’arrêt. Emplacement, dimensions, livrée et détails interprétés. Géométrie et graphisme créés pour la scène, sans texture photographique.")

if __name__=='__main__':
    build(False)
    build(True)
