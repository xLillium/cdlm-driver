"""Bridge abutments, storm-worn walls, fluted guardrails and Piste du pont.

Geometry is created from measured stations. This module is also imported by the
bridge generator for the facing stones and railings that meet the span itself.
The game supplies terrain, road decks, trail surfaces, lamps and direction signs.
"""
import math,sys,random
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import landmarks_approach_site as A
from landmark_lib import *
from landmark_site import height

WALL=(.812,.821,.806)
BANK=(.669,.698,.702)
QUOIN=(.836,.841,.846)
TOE=(.417,.439,.434)
DIVIDER=(.729,.699,.689)
HAND=0x46525B
SHADE=0x333C46
HEAD=0x525E62
ALU=0x989B94
OXIDE=0x544839


def distances(path):
    return [0.]+np.cumsum([math.dist(a[:2],b[:2])for a,b in zip(path,path[1:])]).tolist()


def joins(path):
    tangents=np.diff(np.asarray(path)[:,:2],axis=0)
    tangents/=np.linalg.norm(tangents,axis=1)[:,None]
    normals=np.c_[-tangents[:,1],tangents[:,0]]
    out=[normals[0]]
    for n0,n1 in zip(normals,normals[1:]):
        out.append((n0+n1)/max(.651,1.+np.dot(n0,n1)))
    out.append(normals[-1])
    return out


def swept(S,path,profile,mat,col):
    """Sweep a convex cross-section along a graded polyline with mitred joints.

    Profile entries are signed offset, vertical offset below the local crest and
    linear tint. UVs retain a consistent course height and longitudinal pitch.
    """
    pts=[];faces=[];c=[];uv=[]
    mm=len(profile)
    along=distances(path)
    pitch=MATS[mat][1]
    for j,((x,y,z),d) in enumerate(zip(path,joins(path))):
        for off,h,fade in profile:
            pts.append((x+d[0]*off,y+d[1]*off,z+h))
            c.append(mod(col,fade))
        if not j:continue
        for k in range(mm):
            a=(j-1)*mm+k;b=(j-1)*mm+(k+1)%mm
            faces.append((a,b,b+mm,a+mm))
            if abs(profile[k][1]-profile[(k+1)%mm][1])>.01:
                uv.append([(along[t]/pitch,pts[l][2]/pitch) for t,l in
                            ((j-1,a),(j-1,b),(j,b+mm),(j,a+mm))])
            else:uv.append(None)
    faces.append(tuple(range(mm-1,-1,-1)));uv.append(None)
    faces.append(tuple(range(len(pts)-mm,len(pts))));uv.append(None)
    S.put(pts,faces,mat,c,uv)


def piecewise(path,at):
    d=np.asarray(distances(path))
    return np.array([np.interp(at,d,q) for q in np.asarray(path).T])


def trim_segment(path,a,b):
    s=distances(path)
    return [piecewise(path,a)]+[p for p,t in zip(path,s)if a+.004<t<b-.004]+[piecewise(path,b)]


def parapet(S,path,width=.523,depth=3.276,cap=.159,tone=WALL,kind='stone'):
    r=width*.5
    swept(S,path,[(-r-.036,-depth,.371),(-r,-.174,.851),(-r,-.09,.721),
                  (r,-.09,.826),(r+.033,-depth,.389)],kind,tone)
    if S.low:
        swept(S,path,[(-r-.051,-cap,.78),(-r-.051,0.,.865),(r+.051,0.,1.),
                      (r+.051,-cap,.769)],'mineral',QUOIN)
        return
    swept(S,path,[(-r-.052,-cap-.038,.566),(-r-.052,-cap+.049,.671),(r+.051,-cap+.049,.842),
                  (r+.051,-cap-.038,.723)],'mineral',tone)
    length=distances(path)[-1];count=round(length/.937)
    rng=random.Random(137*count)
    for k in range(count):
        d0=length*k/count;d1=length*(k+1)/count
        part=trim_segment(path,d0+.007,d1-.007)
        v=rng.uniform(-.015,.009)
        # Each coping block is a separately weathered, chamfered sandstone.
        swept(S,part,[(-r-.075,-cap,.837),(-r-.075,v-.027,.741),(-r-.047,v,.931),
                      (r+.046,v,1.),(r+.077,v-.027,.812),(r+.077,-cap,.916)],
              'mineral',mod(QUOIN,rng.uniform(.813,1.128)))


def fence(S,path,colour=HAND,h=1.038):
    """Flat pickets with double horizontal bars and the rectangular fret.
    The main posts have an individual foot, ferrule and raised acorn finial.
    """
    if len(path)<2:return
    for v,w,d,c in ((.049,.039,.037,SHADE),(h-.188,.033,.026,colour),(h,.061,.044,colour)):
        swept(S,path,[(-w*.5,v-d*.5,.763),(-w*.5,v+d*.5,.971),
                     (w*.5,v+d*.5,.946),(w*.5,v-d*.5,.757)],'paint',c)
    dmax=distances(path)[-1]
    count=max(1,round(dmax/(2.618 if S.low else 1.809)))
    for i in range(count+1):
        p=piecewise(path,dmax*i/count)
        x,y,z=p
        S.block(x,y,z+.503*h,.055,.055,h+.049,'paint',colour)
        if S.low:continue
        S.block(x,y,z+.018,.161,.128,.037,'paint',SHADE,.009)
        S.lathe(x,y,[(z+.034,.05),(z+.069,.05),(z+.108,.036),(z+.161,.035)],'paint',colour,n=7)
        if i in (0,count):
            S.lathe(x,y,[(z+h-.063,.047),(z+h+.036,.049),(z+h+.05,.031),
                         (z+h+.089,.052),(z+h+.122,.037),(z+h+.138,.009)],'paint',HEAD,n=8)
        if i==count:continue
        a=dmax*i/count;b=dmax*(i+1)/count
        n=max(6,round((b-a)/.153))
        for k in range(1,n):
            u,v,w=piecewise(path,lin(a,b,k/n))
            S.block(u,v,w+h*.444,.017,.024,h*.792,'paint',colour)
        for k in range(0,n-2,3):
            p0=piecewise(path,lin(a,b,k/n));p1=piecewise(path,lin(a,b,min(k+3,n)/n))
            for zq in (.139,h-.295):
                S.beam(p0+[.0,.0,zq],p1+[.0,.0,zq],.023,'paint',colour,.023)


def bridge_bearing(S,bank):
    """Details of both seats, called in the bridge GLB's local coordinates.

    Here positive Y goes away from the span, positive Z is absolute NGF.
    Lower towpath grade, ledge slope, coping and top transition are measured.
    """
    south=bank=='south'
    z=46.2101 if south else 46.2436
    grade=.031 if south else .033
    q=39.38 if south else 39.61
    # Buried back mass with separate bearing seat and the stone avalanche slope.
    S.prism([(-.004,34.41),(-.004,z-.437),(1.802,z-.419),
             (11.347,z-.43-11.347*grade),(11.347,34.41)],-5.156,5.156,'stone',BANK,axis=0)
    S.block(0,.723,z-.697,10.472,1.787,.721,'stone',WALL,.118)
    S.prism([(-.023,z-.435),(-.023,z-.053),(11.372,z-.053-11.372*grade),
             (11.372,z-.438-11.372*grade)],-4.292,4.292,'mineral',BANK,axis=0)
    for side in (-1,1):
        # The lower revetment flares around the outer faces of each seat.
        w=8.242 if south else 7.717
        xp=sorted((4.83*side,w*side))
        bench=43.397 if south else 43.653 if side<0 else 43.563
        S.prism([(-.238,q-1.719),(-.238,q-.092),(4.089,bench),(11.58,bench),
                 (11.58,q-1.71)],xp[0],xp[1],'rubble',TOE,axis=0,
                 vary=lambda x,y,h:.67+.31*min(1.,(h-q+.2)/3.7))
        S.beam((xp[0],4.102,bench),(xp[1],4.102,bench),.336,'stone',BANK,.171)
        S.block(side*4.878,6.419,bench+.016,.813,10.641,.213,'mineral',BANK,.026)
        if not S.low:
            # Rubble pitching follows the slope, with a herringbone joint offset.
            r=random.Random(1881+(1 if south else 379)+(1 if side>0 else 0))
            for k in range(15):
                f=k/15.
                f1=f+.97/15
                y0,y1=lin(-.239,4.09,f),lin(-.239,4.09,f1)
                z0,z1=lin(q-.083,bench,f),lin(q-.083,bench,f1)
                for u in np.arange(xp[0]+.178+.077*(k%2),xp[1]-.093,.342):
                    if r.random()<.473:continue
                    S.beam((u,y0,z0),(u+r.uniform(-.054,.05),y1,z1),.316,
                           'stone',mod(BANK,r.uniform(.597,.841)),r.uniform(.021,.071))
            S.block(side*5.137,6.047,z-1.708,.19,9.862,.243,'stone',.738,.027)
            # Inspection drains and recessed mounting plates below the sill.
            for u in (1.491,3.892):
                S.block(side*u,-.014,z-2.311,.392,.089,.568,'mineral',.379,.022,1)
                S.beam((side*u,-.271,z-2.198),(side*u,.024,z-2.198),.109,'iron',OXIDE,sides=8)
                S.beam((side*u,-.283,z-2.198),(side*u,-.269,z-2.198),.078,'matte',0x1D2323,sides=8)
            S.block(side*3.646,-.131,z-.529,.975,.271,.351,'paint',SHADE,.025)
            for u in (-.359,.35):
                S.beam((side*3.637+u,-.306,z-.524),(side*3.637+u,-.198,z-.524),
                       .069,'iron',ALU,sides=7)
        path=[(side*4.026,.0,z+.118),(side*4.026,11.507,z+.118-11.507*grade)]
        fence(S,path)
    if not south:return
    S.section('C0 • Rive gauche','Murs en aile et grille de la route de Lignières')
    for line in A.RAILS_S:
        side=1 if line[0][0]>0 else -1
        fence(S,line)
        swept(S,line,[(-.207*side,-.291,.686),(-.207*side,0.,1.),(1.04*side,.0,.898),
                      (1.04*side,-.291,.672)],'mineral',.771)
        wing=[(side*4.881,11.331,45.945),(side*4.64,16.073,45.783),
              (side*4.677,19.927,45.681)]
        parapet(S,wing,.529,2.626,.135,BANK)


def pier_access(S,sign):
    """Riveted inspection balcony underneath the first and last span."""
    # The deck is the local zero. Positive sign is downstation.
    if S.low:return
    y=sign*2.731
    S.block(.0,y,-2.698,10.274,1.277,.109,'paint',SHADE)
    for side in (-1,1):
        S.block(.0,y+side*.639,-2.627,10.353,.076,.24,'paint',HAND)
    for u in span(-4.996,4.996,8):
        S.block(u,y,-2.79,.084,1.495,.087,'paint',HAND)
        for j in (-1,1):
            v=y+.612*j
            S.block(u,v,-2.046,.047,.058,1.321,'paint',HEAD)
            if abs(u)>4.69:
                S.beam((u,v,-2.613),(u-math.copysign(.49,u),v,-.79),.053,'paint',HAND)
    for j in (-1,1):
        for h in (-1.463,-1.944,-2.402):
            S.block(0,y+j*.634,h,10.113,.043,.039,'paint',HEAD)
        for x in (-5.008,5.008):
            S.block(x,y,-1.463,.063,1.243,.046,'paint',HEAD)
    x=4.702
    for a in (-1,1):
        S.block(x+a*.277,y,-.927,.056,.053,3.443,'paint',HAND)
    for z in span(-2.39,.721,11):
        S.block(x,y,z,.551,.04,.034,'paint',HEAD)


def banks(S):
    S.section('01 · Rive droite','Mur de la terrasse basse')
    parapet(S,A.WEST_LOWER,.573,3.722,.174,(.723,.733,.715))
    S.section('01 · Rive droite','Maçonnerie en courbe et garde-corps')
    parapet(S,A.WEST_UPPER,.547,3.214,.172,(.803,.832,.823))
    for j,path in enumerate(A.RAILS_N):
        fence(S,path)
        if j==0:
            # Thin pavement kerb beneath the ironwork and tapering around the curve.
            swept(S,path,[(-.411,-.43,.687),(-.411,-.052,.833),(-.368,-.006,.937),
                          (.171,-.006,.981),(.17,-.431,.694)],'mineral',QUOIN)
        else:
            parapet(S,path,.317,2.053,.091)
    # A scalloped nosing follows the radius of the visible side of the eastern seat.
    wall=[(4.835,.34,46.116),(5.317,4.35,46.011),(5.421,7.757,45.938),
          (5.52,10.761,45.828),(5.995,12.746,45.682),(7.389,14.038,45.613)]
    parapet(S,wall,.381,3.349,.118,WALL)
    S.section('02 · Levée','Couronnement de pierre et perré amont')
    parapet(S,A.QUAI,.481,2.431,.134,(.769,.772,.737))
    if S.low:return
    # Short fieldstones at the lower end where the first wall returns to the grass.
    r=random.Random(1376)
    for k in range(52):
        x=r.uniform(-35.19,-24.278)
        y=r.uniform(7.896,8.446)
        z=41.715+r.uniform(-.384,.578)
        S.lathe(x,y,[(z-.207,.12,.527),(z-.084,.273,.776),(z+.091,.188,.678),
                     (z+.143,.091,.957)],'stone',BANK,n=6,aspect=.731,soft=False)


def divider(S):
    S.section('03 · Giratoire D 952','Séparateur en béton érodé')
    path=A.ROAD_DIVIDER
    profile=[(-.259,-1.647,.617),(-.263,-.513,.706),(-.197,-.349,.88),
             (-.123,-.289,.819),(-.099,-.059,.827),(-.059,-.012,.937),
             (.086,-.01,.908),(.126,-.08,.891),(.158,-.7,.679),(.17,-1.67,.517)]
    if S.low:
        swept(S,path,[(-.231,-1.513,.527),(-.087,0.,.947),(.122,0.,.782),
                      (.158,-1.491,.811)],'mineral',DIVIDER)
        return
    rng=random.Random(172)
    # Visible pour joints, bleached upper edges and cracks match the road photos.
    length=distances(path)[-1]
    count=int(length/3.66)
    for j in range(count):
        a,b=length*j/count,length*(j+1)/count
        part=trim_segment(path,a+.013,b-.013)
        swept(S,part,profile,'mineral',mod(DIVIDER,rng.uniform(.867,1.076)))
        if j:
            # Dark concrete recessed a few mm behind each joint.
            seam=trim_segment(path,a-.03,a+.03)
            swept(S,seam,[(u*.923,v-.018,h*.554)for u,v,h in profile],'mineral',DIVIDER)
        if j in (2,4,8,10,11,13):
            mid=rng.uniform(a+.577,b-.724)
            p0,p1=piecewise(path,mid-.094),piecewise(path,mid+.095)
            theta=math.atan2(p1[1]-p0[1],p1[0]-p0[0])
            p=piecewise(path,mid)
            with S.local(*p,ang=theta):
                # Small diagonal fractures in the canted road-facing edge.
                line=[(0.,-.111,-.071),(.024,-.115,-.15),(-.021,-.131,-.236),
                      (-.064,-.145,-.304),(-.208,-.201,-.343),(-.249,-.239,-.447),
                      (-.336,-.278,-.503),(-.387,-.278,-.571)]
                for u,v in zip(line,line[1:]):
                    S.beam(u,v,.013,'matte',0x5E544C,.018)


def bent_rail(S,points,d,c=ALU):
    for a,b in zip(points,points[1:]):
        S.beam(a,b,d,'iron',c,sides=8)


def hoop(S,x,y,w,z,h=.878):
    y0=y-w*.5;y1=y+w*.5
    r=.16
    pts=[(x,y0,z-.316)]
    n=2 if S.low else 9
    for a in span(0.,pi*.5,n):
        pts.append((x,y0+r-r*cos(a),z+h-r+r*sin(a)))
    for a in span(0.,pi*.5,n):
        pts.append((x,y1-r+r*sin(a),z+h-r+r*cos(a)))
    pts.append((x,y1,z-.316))
    bent_rail(S,pts,.065)
    S.beam((x,y0,z+.46),(x,y1,z+.46),.055,'iron',ALU,sides=8)
    if S.low:return
    for side in (-1,1):
        v=y+side*w*.5
        S.block(x,v,z+.013,.164,.186,.033,'iron',SHADE,.014)
        S.lathe(x,v,[(z+.022,.048),(z+.051,.048),(z+.07,.033)],'iron',ALU,n=8)
        S.lathe(x,v,[(z+.529,.034),(z+.657,.034)],'paint',0xA45247,n=8)


def staircase(S):
    S.section('04 · Sous la voie ferrée','Retenue du passage et mur du lacet cyclable')
    parapet(S,A.CYCLE_WALL,.422,2.44,.138,(.87,.849,.796),'mineral')
    stair=A.STAIR
    with S.local(19.387,55.203,ang=stair.angle-A.N.angle):
        parapet(S,A.TOP_RETAINING,.484,5.472,.157,(.758,.782,.807),'mineral')
        x0,x1=A.FIRST,A.LAST
        lo,hi=A.LO,A.HI
        y0,y1=A.Y0,A.Y1
        z=lambda u:height(A.STAIR_PLANE,u,0.)
        S.section('04 · Sous la voie ferrée','Volée et paliers en pierre')
        # A continuous chamfered edge hides the terrain cut on either side.
        for side,y in ((-1,y0),(1,y1)):
            sidepath=[(-1.767,y,hi+.094),(x0,y,hi+.091),(x1,y,lo+.091),(8.131,y,lo+.094)]
            parapet(S,sidepath,.137,.987,.081,QUOIN,'mineral')
        w=y1-y0
        for a,b,h in [(-1.771,x0+.009,hi),(x1-.011,8.131,lo)]:
            S.block((a+b)*.5,(y0+y1)*.5,h-.432,b-a,w+.103,.853,'mineral',.724)
            S.block((a+b)*.5,(y0+y1)*.5,h-.069,b-a,w+.103,.147,'mineral',.91,.013)
        for k in range(A.STEPS):
            a=lin(x0,x1,k/A.STEPS);b=lin(x0,x1,(k+1)/A.STEPS)
            h=z(a)
            S.block((a+b)*.5,(y0+y1)*.5,h-.447,b-a+.002,w,.878,'mineral',.721)
            if S.low:continue
            S.block((a+b)*.5+.011,(y0+y1)*.5,h-.022,b-a+.027,w-.011,.055,
                    'mineral',.889 if k%4 else .928,.008,1)
            S.block(b-.015,(y0+y1)*.5,h+.006,.036,w-.212,.009,'mineral',.663)
        S.section('04 · Sous la voie ferrée','Mains courantes et ralentisseurs en U')
        for side,y in ((-1,y0+.033),(1,y1-.066)):
            # Bent returns meet the first and last posts with a smooth radius.
            p=[(x0-.282,y,hi+.144),(x0-.282,y,hi+.946),
               (x0,y,hi+.946),(x1,y,lo+.947),(x1+.283,y,lo+.947),(x1+.283,y,lo+.144)]
            bent_rail(S,p,.058)
            if S.low:continue
            for u in span(x0+.143,x1-.14,5):
                S.block(u,y,z(u)+.517,.048,.048,.88,'iron',ALU)
                S.block(u,y,z(u)+.092,.119,.108,.061,'iron',HAND)
            if side<0:
                bent_rail(S,[(x0,y,hi+.408),(x1,y,lo+.408)],.042)
                for u in span(x0+.091,x1-.097,43):
                    S.block(u,y,z(u)+.515,.019,.019,.799,'iron',ALU)
        for x,y,w in A.CYCLE_BLOCKS:
            hoop(S,x,y,w,44.563)
        # Exposed forming holes on the concrete retaining wall beside the flight.
        if S.low:return
        tx,ty,tz=np.asarray(A.TOP_RETAINING).T
        def wall_y(x,z):
            face=np.interp(x,tx,ty)-.242
            taper=max(0.,np.interp(x,tx,tz)-.174-z)
            return face-.036*taper/5.298
        for x in span(.48,10.289,7):
            h0=max(z(x),lo)
            for h in (41.221,42.279,43.377,44.304):
                if h<=h0+.073:continue
                y=wall_y(x,h)
                S.beam((x,y-.003,h),(x,y+.012,h),.041,'mineral',.389,sides=8)
                S.beam((x,y-.005,h),(x,y+.002,h),.024,'matte',0x635C51,sides=8)
        for x in (2.483,5.341,8.723):
            a=max(z(x)+.052,40.86);b=44.659
            S.beam((x,wall_y(x,a),a),(x,wall_y(x,b),b),.012,'mineral',.417,.016)


def build(low):
    S=Scene('approach',low)
    with S.local(0.,0.,-A.NORTH[2],ang=A.N.angle):
        banks(S)
        divider(S)
        staircase(S)
    return S.write({'nom':'Culée nord · Levée de la Loire · Piste du pont',
            'originLocalENU':A.NORTH,'yaw':0.,'axis_rad':A.N.angle,
            'stair_EN':[A.STAIR.xy(A.FIRST,-.641),A.STAIR.xy(A.LAST,-.641)],
            'stair_NGF':[A.HI,A.LO],'stairSurveyUpper_NGF':A.SURVEY_HI,
            'steps':A.STEPS,'eastParapet_EN':[A.N.xy(*p[:2])for p in (A.QUAI[0],A.QUAI[-1])],
            'estimates':'Step count, coping dimensions, concealed bank foundations, railing section and wear'})


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--lod-only' not in args:build(False)
    if '--hero-only' not in args:build(True)
