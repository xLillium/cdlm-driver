"""Saint-Jean-Baptiste de Langeais from the 2023 IGN LiDAR HD survey.

Measured octagonal stone fleche, ashlar belfry and asymmetric plan. The
patterns of the archivolts, rose tracery, red bands and roofing are inferred
from photographs of the north transept, nave and west portal.
"""
import sys,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from landmark_arch import *

ORIGIN=(13.,167.,43.6)
ROT=math.atan2(4.,8.5)
C=(.764,.757,.727)
FACE=(.931,.911,.865)
TRIM=(.995,.973,.923)
BASE=(.617,.611,.587)
STRIPE=0x9E6347
ZINC=0x545A5E
LEAD=0x393834
GLASS=0x2E2932
SHADOW=0x19171C


def patina(x,y,z):
    t=.5+.5*math.sin(1.59*x-3.1*y+4.31*math.sin(1.57*x+y*1.21)+z*.59)
    if z<.45:return .457+.17*t
    if z<1.6:return .671+.193*t
    if z<4:return .852+.13*t
    return .895+.103*t


def roundel(S,x,y,z,r,depth,mat,col,n=24):
    if S.low:n=max(8,n//2)
    circle=[(x+r*cos(a),z+r*sin(a)) for a in span(0,tau,n,False)]
    S.prism(circle,y-depth*.5,y+depth*.5,mat,col,1)


def ring(S,x,y,z,r,w,depth,mat,col,n=24):
    """Closed moulding, hollow through both faces. Radius is measured at centre."""
    if S.low:n=max(8,n//2)
    points=span(0,tau,n,False)
    verts=[]; faces=[]
    for off,radius in ((-depth*.5,r-w/2),(-depth*.5,r+w/2),(depth*.5,r+w/2),(depth*.5,r-w/2)):
        verts.extend((x+radius*cos(a),y+off,z+radius*sin(a)) for a in points)
    for k in range(4):
        for i in range(n):
            j=(i+1)%n; a=k*n; b=(k+1)%4*n
            faces.append((a+i,a+j,b+j,b+i))
    S.put(verts,faces,mat,col)


def rose(S,x,y,z,r,large):
    """Eight lights surrounding the central oculus in the transept ends."""
    n=48 if large else 24
    roundel(S,x,y-.048,z,r,.108,'mineral' if large else 'glass',TRIM if large else GLASS,n)
    ring(S,x,y-.117,z,r*1.02,r*.134,.193,'mineral',TRIM,n)
    if not S.low:
        ring(S,x,y-.059,z,r*1.119,r*.092,.145,'mineral',C,n)
        ring(S,x,y-.147,z,r*.941,r*.049,.103,'mineral',BASE,n)
    if large:
        for i in range(9):
            a=tau*i/8
            px=x if i==8 else x+cos(a)*r*.654
            pz=z if i==8 else z+sin(a)*r*.654
            R=r*(.315 if i==8 else .177)
            roundel(S,px,y-.12,pz,R,.041,'glass',GLASS,16)
            if S.low:continue
            ring(S,px,y-.146,pz,R*1.037,.091,.106,'mineral',FACE,16)
            ring(S,px,y-.144,pz,R*1.236,.051,.056,'mineral',BASE,16)
            ring(S,px,y-.148,pz,R*.893,.042,.049,'paint',LEAD,16)
            for k in range(4):
                t=k*pi/4
                A,B=R*cos(t),R*sin(t)
                S.beam((px-A,y-.15,pz-B),(px+A,y-.15,pz+B),.018,'iron',LEAD)
            roundel(S,px,y-.169,pz,.114,.019,'glass',0x584139,10)
            if i!=8:
                px=x+r*.876*cos(a+pi/8); pz=z+r*.876*sin(a+pi/8)
                roundel(S,px,y-.138,pz,.111,.023,'glass',0x483A3A,12)
                ring(S,px,y-.16,pz,.119,.052,.082,'mineral',FACE,12)
    elif not S.low:
        # Rounded petals separated by iron cames.
        for i in range(8):
            a=tau*i/8
            px=x+r*.613*cos(a); pz=z+r*.613*sin(a)
            roundel(S,px,y-.113,pz,r*.243,.041,'glass',0x332D35,14)
            ring(S,px,y-.139,pz,r*.244,.025,.054,'iron',LEAD,12)
            S.beam((px,y-.148,pz),(x,y-.148,z),.021,'iron',LEAD)
        ring(S,x,y-.145,z,.218*r,.019,.032,'iron',LEAD,12)


def orders(S,x,y,spring,w,rise,base,width,depth,n=7,c=TRIM):
    for side in (-1,1):
        S.block(x+side*(w+width)*.5,y,(spring+base)*.5,width,depth,spring-base,'mineral',c,.018)
    archivolt(S,x,y,spring,w,rise,width,depth,'mineral',c,n,.007)


def surround(S,x,y,z,w,h,top):
    steps=4 if S.low else 9
    path=[(x-w/2,z)]+[(x+dx,z+h+dz) for dx,dz in lancet(w*.5,top,steps)]+[(x+w/2,z)]
    S.prism(path,y-.074,y+.026,'glass',GLASS,1)
    if S.low:return
    orders(S,x,y-.091,z+h,w,top,z,.141,.174)
    for j in np.arange(.36,h,.47):
        S.block(x,y-.092,z+j,w,.038,.029,'iron',LEAD)
    S.block(x,y-.091,z+h*.5,.027,.039,h,'iron',LEAD)
    S.block(x,y-.059,z-.064,w+.37,.221,.127,'mineral',C,.014,0)


def belfry(S):
    # Western tower. The upper tower axis is offset north of the one-metre grid.
    S.section('01 · Clocher','Tour | Soubassement et contreforts')
    S.block(0,.01,8.177,7.88,7.616,21.671,'stone',C,.067,vary=patina)
    for axis in range(4):
        with S.local(ang=axis*pi/2):
            line=-3.807 if axis%2==0 else -3.942
            for side in (-1.,1.):
                x=side*3.377
                shape=[(line+.27,-2.),(line-.731,-2.),(line-.731,11.971),
                       (line-.527,12.41),(line-.527,17.713),(line-.331,18.271),
                       (line-.331,24.501),(line-.012,25.79),(line+.27,25.796)]
                S.prism(shape,x-.51,x+.51,'stone',mod(C,.97),0,vary=patina)
                S.block(x,line-.316,.421,1.101,1.092,2.4,'stone',BASE,.036,vary=patina)
                if S.low:continue
                for level,d in ((1.681,.877),(12.052,.76),(17.855,.584)):
                    h=level
                    S.prism([(line-d,h-.18),(line-d,h+.046),(line-d+.289,h+.307),
                             (line+.068,h+.307),(line+.068,h-.18)],x-.558,x+.558,'mineral',C,0)
                for i in range(6):
                    S.block(x,line-(.739 if i<4 else .535),3.37+2.457*i,.104,.026,.162,'matte',0x544B41)
            # Pairs of pierced round-headed arches in each of two belfry stages.
            for idx,(z0,z1) in enumerate(((18.93,23.68),(23.68,27.979))):
                width=7.682 if axis%2==0 else 7.476
                y=line+.074
                t=.823
                sill=z0+.203
                spring=z1-1.833
                opening=1.145
                for side in (-1.,1.):
                    cx=side*1.522
                    span_w=width*.5
                    mid=side*span_w*.5
                    S.block(mid,y+t*.5,(sill+z0)*.5,span_w,t,sill-z0,'stone',FACE)
                    # Slightly offset blind sections centre the opening between the piers.
                    length=2.991
                    edge=(width*.5)-(abs(cx)+length*.5)
                    inner=abs(cx)-length*.5
                    S.block(side*(width-edge)*.5,y+t*.5,(z1+sill)*.5,edge,t,z1-sill,'stone',C)
                    S.block(side*inner*.5,y+t*.5,(z1+sill)*.5,inner,t,z1-sill,'stone',C)
                    pointed_wall(S,cx,y+t*.5,sill,length,opening,spring-sill,spring-sill+opening*.5,z1-sill,t,'stone',FACE,8)
                    S.block(cx,y+t+.228,(spring+sill+.67)*.5,1.76,.112,spring-sill+.727,'matte',SHADOW)
                    if S.low:continue
                    for j,(offset,radius,thick,c) in enumerate(((.042,.0,.166,C),(-.066,.194,.176,TRIM),(-.124,.391,.114,FACE))):
                        orders(S,cx,y+offset,spring,opening+2*radius,opening*.5+radius,
                               sill+.013,thick,.186,7,c)
                    for dx in (-.834,.834):
                        S.block(cx+dx,y-.134,spring-.08,.37,.354,.143,'mineral',FACE,.025)
                        S.block(cx+dx,y-.127,sill+.11,.394,.337,.191,'mineral',C,.021)
                    for j in range(6):
                        S.block(cx,y+.536,lin(sill+.237,spring,j/5),1.136,.174,.075,'paint',0x403A36)
                S.block(0,y-.042,z0+.026,width+.081,.444,.2,'mineral',mod(FACE,.85),.023,0)
                if S.low:continue
                for x in span(-2.648,2.648,10):
                    S.block(x,y-.047,z0-.169,.151,.239,.21,'mineral',C,.016)
            S.block(0,line-.032,28.048,8.278,.667,.322,'mineral',C,.022,0)
            if not S.low:
                for x in span(-3.719,3.719,14):
                    S.block(x,line-.11,27.783,.197,.364,.26,'mineral',BASE,.024)
    S.block(0,0,28.146,8.121,8.023,.261,'stone',C,.05)
    # The stair drum is embedded in the southwest corner of the tower.
    S.lathe(-2.,-4.103,[(-1.781,1.588,.52),(1.142,1.58,.72),(10.97,1.51),
                      (11.94,1.455),(15.58,1.404),(15.81,1.286),(16.994,1.073),(18.871,.113)],
            'stone',C,24,vary=patina)
    if not S.low:
        for k in range(7):
            a=-.3+1.339*k
            r=1.556-.021*k
            with S.local(-2+r*sin(a),-4.103-r*cos(a),4.65+1.75*k,a):
                S.block(0,-.013,0,.113,.063,.563,'matte',SHADOW,.013)
    S.section('01 · Clocher','Portail | Linteau, réseau et vantaux')
    # West face, two-panel oak door within a recessed pointed archivolt.
    with S.local(-3.936,-.234,0.,-pi/2):
        shape=[(-1.579,-.448)]+[(a,3.119+b) for a,b in lancet(1.579,2.321,10)]+[(1.579,-.448)]
        S.prism(shape,-.113,.016,'glass',GLASS,1)
        for side in (-1.,1.):
            S.block(side*.682,-.158,1.361,1.359,.128,3.034,'oak',.237,.023,1)
        orders(S,0,-.181,3.119,3.132,2.31,-.224,.204,.188,9,C)
        if not S.low:
            orders(S,0,-.269,3.119,3.576,2.541,-.224,.116,.221,9,FACE)
            orders(S,0,-.224,3.119,3.846,2.673,-.224,.089,.129,11,BASE)
            for i in range(14):
                S.block((i-6.5)*.188,-.23,1.379,.171,.025,2.851,'oak',.173+.045*(i%3))
            for side in (-1.,1.):
                for i in (0.326,1.346,2.731):
                    S.block(side*.666,-.257,i,1.296,.035,.092,'iron',0x251F1F)
                S.block(side*.113,-.277,1.311,.038,.074,.357,'bronze',0x898273)
            S.block(0,-.225,2.955,3.269,.259,.219,'mineral',TRIM,.023,0)
            for i in (-1,0,1):
                orders(S,i*.955,-.156,3.806,.815,.514,3.031,.071,.093,5,TRIM)
            for dx in (-.626,.626):
                S.beam((dx,-.165,4.237),(0,-.165,5.327),.094,'mineral',TRIM,.122)
            S.block(0,-.304,-.065,3.609,.74,.195,'mineral',C,.024)
            for x in (-1.84,1.84):
                S.block(x,-.183,4.233,.178,.164,2.304,'mineral',C,.021)
            for x in (-1.,1.):
                S.beam((0,-.179,6.044),(x*1.843,-.179,4.811),.146,'mineral',C,.197)
            for side in (-1.,1.):
                S.block(side*2.35,-.054,1.644,.405,.101,.63,'bronze',0x86563E,.011)
                for level in range(5):
                    S.block(side*2.35,-.116,1.84-.087*level,.292,.012,.014,'matte',0xC2B28B)
    S.section('01 · Clocher','Flèche | Octogone en pierre et lanternons')
    # IGN section fit. The octagon is 7.18 m across flats at z=28.24 m.
    a,b=28.239,54.32
    S.lathe(0,0,[(a-.12,3.921),(a+.148,3.858),(b-.316,.083),(b,.045)],
            'stone',(.594,.576,.54),16 if S.low else 8,pi/8,soft=False)
    for k in range(4):
        with S.local(ang=k*pi/2+pi/4):
            path=[(-.481,28.142),(-.481,31.624),(0,32.392),(.481,31.624),(.481,28.142)]
            S.prism(path,-4.334,-3.371,'stone',FACE,1)
            S.block(0,-3.858,30.217,1.143,1.078,.179,'mineral',C,.017)
            for side in (-1,1):
                S.beam((side*.564,-3.86,31.616),(0,-3.86,32.413),1.192,'mineral',C,.128)
        if S.low:continue
        with S.local(ang=k*pi/2):
            S.block(0,-.971,46.67,.473,.218,.861,'matte',SHADOW)
            for side in (-1,1):
                S.beam((side*.316,-1.05,47.02),(0,-1.035,47.58),.148,'mineral',FACE,.16)
    if not S.low:
        for i in range(8):
            t=pi/8+i*pi/4
            S.beam((3.905*cos(t),3.905*sin(t),a),(.058*cos(t),.058*sin(t),b),.072,'mineral',FACE,.093)
        for z in np.arange(a+.248,b-1.2,.356):
            r=(b-z)*.149
            S.lathe(0,0,[(z-.083,r+.025),(z-.012,r+.039),(z+.083,r-.006)],'mineral',BASE,8,pi/8,soft=False)
    S.lathe(0,0,[(54.,.131),(54.168,.233),(54.372,.241),(54.532,.078)],'bronze',0x618273,12)
    spire_cross(S,0,0,54.438,2.837,0x443E33)


def flying(S,x,y,w,z1,depth):
    """Stepped travées with canted offsets and worn stone tablet caps."""
    stops=[(-1.6,1.),(1.47,1.),(1.774,.912),(.529*z1,.912),(.55*z1,.742),
           (.825*z1,.742),(.864*z1,.531),(.957*z1,.531),(z1,.102)]
    shape=[(y+.19,-1.6)]+[(y-d*depth,z) for z,d in stops]+[(y+.19,z1)]
    S.prism(shape,x-w/2,x+w/2,'stone',FACE,0,vary=patina)
    if S.low:return
    for i in (1,3,5,7):
        z,d=stops[i]; zh,dh=stops[i+1]
        z-=.075
        S.prism([(y-depth*d-.067,z-.086),(y-depth*d-.067,z+.041),
                 (y-depth*dh-.028,zh+.079),(y-depth*dh+.053,zh+.079),
                 (y-depth*dh+.053,z-.086)],x-w*.559,x+w*.559,'mineral',BASE,0)


def gable(S,width,y,eave,rise,end=True):
    """Transept elevations between the two flank chapels."""
    half=width*.5
    S.block(0,y+.378,eave*.5-1.153,width,.758,eave+2.309,'stone',mod(C,.94),vary=patina)
    S.prism([(-half,eave-.019),(half,eave-.019),(0,eave+rise)],y-.037,y+.68,'stone',C,1)
    for side in (-1,1):
        flying(S,side*(half-.463),y,.89,eave+.041,1.35)
        with S.local(side*half,y+.466,ang=pi*.5*side):
            flying(S,0,0,.777,eave+.041,1.18)
        S.beam((side*(half+.08),y+.061,eave-.072),(0,y+.061,eave+rise+.12),.475,'mineral',TRIM,.203)
        if S.low:continue
        for j in range(1,5):
            f=j/5
            px=side*half*f; pz=eave+rise*(1-f)-.422
            S.block(px,y-.069,pz,.106,.114,.48,'iron',0x584743,.009)
            S.beam((px-.193,y-.139,pz),(px+.193,y-.139,pz),.073,'iron',0x494447)
            S.block(px,y-.148,pz,.153,.083,.167,'bronze',0x595353,.013)
        for k in range(10):
            S.block(side*(half-.083),y-.157,1.432+k*1.193,.961,.126,.305,'mineral',C)
    eaves(S,-half,half,y-.049,eave-.091,FACE,.317)
    S.block(0,y-.078,4.417,width-.135,.297,.318,'mineral',BASE,.029,0)
    S.block(0,y-.017,4.703,width-.135,.049,.169,'matte',STRIPE)
    S.block(0,y-.016,11.948,width-.313,.047,.13,'matte',STRIPE)
    if not S.low:
        for x in span(-3.113,3.113,4):
            S.block(x,y-.024,2.489,.229,.072,3.586,'mineral',FACE)
        S.block(0,y-.04,.515,width,.202,.327,'mineral',BASE,.046,0)
        # Gently pointed stone hood mould above the rose.
        orders(S,0,y-.032,8.802,7.36,4.145,4.747,.183,.182,12,FACE)
        for x in (-.446,.446):
            surround(S,x,y-.048,14.,.632,1.899,.349)
        orders(S,0,y-.052,15.858,1.942,1.011,13.933,.151,.148,7,FACE)
    rose(S,0,y,8.748,3.102,True)
    spire_cross(S,0,y+.151,eave+rise+.02,.849,0x646360)


def transept(S):
    S.section('02 · Croisée','Transept | Charpente, croisillons et rosaces')
    x0=.253
    with S.local(x0,.278):
        hw=5.287
        z=13.637
        S.block(0,0,(z-2.37)*.5,hw*2,22.047,z+2.37,'stone',C,.038,vary=patina)
        with S.local(ang=pi/2):
            pitched(S,0,0,z,23.041,11.394,5.386,0.,'slate',.866)
        for side in (-1,1):
            with S.local(ang=0. if side<0 else pi):
                gable(S,hw*2,-11.578,z,5.765,side<0)
            with S.local(ang=side*pi*.5):
                for i in (-1,1):
                    xx=i*7.307
                    for j in (-1,1):
                        surround(S,xx+.731*j,-hw,6.228,1.067,2.566,.534)
                    rose(S,xx,-hw,10.994,1.463,False)
                    flying(S,i*5.168,-hw,.583,12.681,.69)
                S.block(0,-hw-.043,12.822,22.383,.115,.129,'matte',STRIPE)
                eaves(S,-11.465,11.465,-hw,13.569,TRIM,.34)
                if S.low:continue
                for xx in [-9.912,9.912]:
                    S.block(xx,-hw-.192,6.539,.091,.092,13.163,'paint',ZINC)
                for j in range(41):
                    px=(j-20)*.534
                    S.block(px,-hw-.103,13.131,.166,.22,.282,'mineral',FACE,.021)
                    if abs(px)>3.7:
                        roundel(S,px+.265,-hw-.034,13.034,.159,.059,'mineral',BASE,8)


def aisle(S,x0,x1,y0,y1,base,peak,col=FACE):
    """Single-sloped roof, outer face toward -Y."""
    S.block((x0+x1)*.5,(y0+y1)*.5,(base-2.331)*.5,x1-x0,y1-y0,base+2.331,'stone',col,vary=patina)
    S.prism([(y0,base-.045),(y1,base-.045),(y1,peak)],x0,x1,'stone',C,0)
    # Local slope in Y. Supply roof UVs so the courses run along the façade.
    x0-=.11;x1+=.11;y0-=.157
    slope=(peak-base)/(y1-y0)
    S.block((x0+x1)*.5,(y0+y1)*.5,base-y0*slope,x1-x0,y1-y0,.174,'slate',.769,skew=slope)
    eaves(S,x0,x1,y0+.061,base-.046,TRIM,.241)
    S.block((x0+x1)*.5,y0+.193,base-.612,x1-x0,.156,.121,'matte',STRIPE)


def nave(S):
    S.section('03 · Nef','Nef | Ardoises, bas-côtés et collatéraux')
    for side in (-1,1):
        x0=min(side*4.449,side*14.432)
        x1=max(side*4.449,side*14.432)
        cx=.5*(x0+x1)
        S.block(cx,1.,4.358,x1-x0,5.698,11.633,'stone',C,.033,vary=patina)
        pitched(S,cx,1.,10.121,x1-x0+.271,6.347,2.917,.017,'slate',.948)
        for dy in (-1,1):
            with S.local(cx,1.,ang=pi if dy>0 else 0):
                eaves(S,-5.,5.,-2.849,10.05,FACE,.266)
                for x in (-2.192,2.192):
                    for inset in (-.629,.629):
                        surround(S,x+inset,-2.849,7.969,.821,.931,.412)
                    if not S.low:
                        S.block(x,-2.897,9.457,1.827,.125,.085,'matte',STRIPE)
                S.block(0,-2.863,9.548,9.981,.048,.118,'matte',STRIPE)
        y0,y1=(-5.869,7.291) if side<0 else (-6.159,7.474)
        aisle(S,x0,x1,y0,-1.791,5.593,7.763)
        with S.local(ang=pi):
            aisle(S,-x1,-x0,-y1,-3.803,5.285,7.147)
        for dy in (-1,1):
            with S.local(cx,y0 if dy<0 else y1,ang=pi if dy>0 else 0.):
                for x in (-2.,2.):
                    if (side,dy)==(-1,-1) and x>0:
                        roundel(S,x,-.087,3.183,.799,.147,'glass',GLASS)
                        ring(S,x,-.149,3.183,.867,.137,.147,'mineral',TRIM)
                        if S.low:continue
                        for j in (-.269,.269):
                            S.block(x+j,-.183,3.183,.034,.033,1.497,'iron',LEAD)
                            S.block(x,-.183,3.183+j,1.497,.033,.034,'iron',LEAD)
                    else:
                        surround(S,x,0,1.726,1.155,1.921,.612)
                for x in (-4.365,0.,4.44):
                    flying(S,x,0,.493,5.024,.67)
    # Low, rounded annex attached to the southwest corner of the west portal.
    S.block(-19.932,-4.731,1.019,4.325,2.953,5.862,'stone',BASE,.078,vary=patina)
    with S.local(-19.855,-4.703,ang=pi/2):
        pitched(S,0,0,3.876,3.126,4.682,1.444,0.,'slate',.681)
        S.prism([(-2.212,3.847),(2.212,3.847),(0,5.314)],-1.493,-1.185,'stone',C,0)
        surround(S,0,-1.515,.102,2.204,1.681,1.227)
    S.block(-21.237,5.4,2.417,1.377,3.328,8.82,'stone',C,.062,vary=patina)
    S.block(-7.659,8.601,1.812,3.149,5.282,6.507,'stone',C,vary=patina)
    S.block(-7.659,8.601,5.169,3.301,5.442,.163,'paint',ZINC)
    with S.local(-7.631,11.237,ang=pi):
        for x in (-.557,.557):
            surround(S,x,0,2.065,.759,1.565,.386)


def apse(S,x,y,r,eave,rise,extent,n):
    angles=span(-extent,extent,n)
    edge=r*math.cos(extent/n)
    S.prism([(x+r*math.cos(a),y+r*math.sin(a)) for a in angles],-1.963,eave,'stone',C,2,vary=patina)
    S.lathe(x,y,[(eave-.102,r+.207),(eave+.127,r+.137),(eave+rise,.053)],
            'slate',.897,max(8,int(round(pi*n/extent))),-extent,soft=False)
    for k in range(n):
        t=(angles[k]+angles[k+1])*.5
        with S.local(x+edge*math.cos(t),y+edge*math.sin(t),ang=t+pi*.5):
            dim=r*math.sin(extent/n)
            eaves(S,-dim-.014,dim+.014,0.,eave-.083,FACE)
            if k%2==0:
                surround(S,0.,0.,2.221,.957,2.726,.494)
            if S.low:continue
            for px in (-dim*.635,0,dim*.635):
                S.block(px,-.079,eave-.503,.164,.223,.261,'mineral',TRIM,.019)


def choir(S):
    S.section('04 · Chevet','Absidioles | Déambulatoire et chœur')
    S.block(15.91,.54,3.667,4.292,8.56,10.986,'stone',C,.037,vary=patina)
    # East apse and smaller offset absidioles.
    apse(S,19.442,.637,4.397,7.293,4.91,pi*.756,7)
    apse(S,17.274,-3.746,3.728,7.139,3.226,pi*.848,8)
    apse(S,17.583,4.761,3.66,7.17,3.286,pi*.848,8)
    S.block(14.407,.728,5.051,.473,6.55,11.147,'stone',FACE,.032)
    S.prism([(-2.582,10.475),(4.047,10.475),(.743,13.852)],14.128,14.712,'stone',C,0)
    for side in (-1,1):
        S.beam((14.431,.742+3.377*side,10.486),(14.431,.742,13.945),.671,'mineral',FACE,.166)
    S.section('04 · Chevet','Annexe nord | Pignon, sacristie et contreforts')
    S.block(12.459,10.099,2.548,4.649,6.662,7.14,'stone',C,vary=patina)
    S.block(12.459,10.099,6.206,4.839,6.971,.154,'paint',ZINC)
    with S.local(12.487,13.447,ang=pi):
        for x in (-1.354,-.489,.38,1.249):
            surround(S,x,0.,2.634,.578,2.154,.328)
        eaves(S,-2.273,2.264,0.,6.114,FACE)
    # Tall gabled room with one high lancet, two windows on the east wall.
    with S.local(17.91,9.531,ang=pi/2):
        S.block(0,0,3.031,9.337,6.94,8.557,'stone',C,.036,vary=patina)
        S.prism([(-3.47,7.292),(3.47,7.292),(0,12.14)],-4.681,4.675,'stone',C,0)
        pitched(S,0,0,7.247,9.629,7.352,4.93,0.,'slate',.744)
        for x in (-2.815,1.608):
            surround(S,x,-3.462,3.198,1.331,2.103,.685)
        surround(S,-.526,-3.469,1.264,.806,1.574,.412)
        with S.local(4.683,0.,ang=pi/2):
            surround(S,0,0,3.266,1.436,2.041,.743)
            surround(S,0,0,7.551,.617,1.583,.315)
            for x in (-3.265,3.265):
                flying(S,x,0,.521,7.437,.693)


def build(low):
    MATS['stone']=(MATS['stone'][0],6.692,*MATS['stone'][2:])
    S=Scene('eglise',low)
    with S.local(ang=ROT):
        with S.local(-18.454,1.074):
            belfry(S)
        nave(S)
        transept(S)
        choir(S)
    return S.write({'nom':'Église Saint-Jean-Baptiste','originLocalENU':ORIGIN,
                    'yaw':0.,'facade_angle_rad':ROT,'spire_foot_EN':[-4.15,160.11],
                    'spire_stone_top_NGF':97.92,'finial_top_NGF_estimate':100.875})


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--lod-only' not in args: build(False)
    if '--hero-only' not in args: build(True)
