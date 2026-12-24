"""Pont suspendu de Langeais, D57, looking from La Chapelle-aux-Naux.

Length and 70 hangers per side follow the Baudin Châteauneuf elevation.
Portal and grade measurements use IGN LiDAR HD (see docs/landmarks.md).
The game supplies the surface and continuous tyre contact plane at deck(s).
"""
import sys, math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from landmark_lib import *
from landmark_approach import bridge_bearing,pier_access


P = (0.,44.893,134.958,224.978,315.068,359.961)
L = P[-1]
SOUTH = (-35.3853,-736.5387,46.2101)
NORTH = (-201.65865,-417.28144,46.2436)
SHAFT = (.744,.778,.840)
GALLERY = (.672,.710,.772)
LIMESTONE = (.916,.944,.976)
VOUSSOIR = (.842,.861,.895)
OCHRE = (.793,.552,.293)
OXIDE = 0x453A33
STEEL = 0x455362
FLANGE = 0x566776
GUSSET = 0x35404B
CABLE = 0x343B44
# Clamp castings weather paler than the strands they grip.
CLAMP = 0x647A7C
CLAMP_BED = 0x4D6063
# Linear pigment of the weathered blue-green suspension paint.
HANGER = (.247,.326,.321)
FORGING = 0x526669
COLLAR = 0x718687


def deck(s):
    """Local metres. Least-squares fit to 5 m asphalt medians, plus the ramps."""
    if s<0:
        return -.031*abs(s)
    if s>L:
        return .0335-.033*(s-L)
    t=s/L
    return 2.6722*t-2.6387*t*t


def hanger_stations(i):
    n=(8,18,18,18,8)[i]
    offset=(6.047,5.9325,5.91,5.945,6.646)[i]
    return [P[i]+offset+j*4.6 for j in range(n)]


def pile(S):
    # Original masonry foundations. Broad lozenge with rounded cutwaters.
    n=6 if S.low else 12
    plan=[(-4.73+1.93*cos(a),1.93*sin(a)) for a in span(pi*.5,pi*1.5,n)] + [
        (4.73+1.93*cos(a),1.93*sin(a)) for a in span(pi*1.5,pi*2.5,n)]
    for z0,z1,scale,shade in ((-14.8,-10.65,1.08,.24),(-10.65,-9.6,1.025,.32),(-9.6,-1.02,1.0,.62),(-1.02,-.88,1.022,.51)):
        S.prism([(x*scale,y*scale) for x,y in plan],z0,z1,'stone',mod(SHAFT,shade),
                vary=lambda x,y,z:.77+.11*math.sin(5.2*x)+.13*math.cos(3*y)+.19*min(1.,(z+9.6)*.14))
    for side in (-1,1):
        x=side*5.55
        S.lathe(x,0,[(-3.02,.37,.45),(-1.07,1.76,.49),(-.78,1.76,.76),(-.64,1.58,.65)],'stone',SHAFT,28)
        if not S.low:
            for i in range(6):
                r=.51+i*.213
                z=-2.86+i*.324
                S.lathe(x,0,[(z,r*.93,.47),(z+.068,r,.72),(z+.278,r,.8),(z+.314,r*.97,.74)],'mineral',SHAFT,28)


def head(S,x):
    # Annular stair turret. Slots are actual openings, including the saddle recesses.
    side=1 if x>0 else -1
    with S.local(x,0):
        S.lathe(0,0,[(12.38,1.658,.78),(12.47,1.697,.72),(12.67,1.663,.66),(12.86,1.65,.88)],'mineral',GALLERY,40)
        if S.low:
            S.lathe(0,0,[(12.81,1.64,.8),(15.92,1.64,.73)],'stone',SHAFT,32)
        else:
            # Narrow slits on the outward half, larger rectangular cable pockets inward.
            angles=[(-2.01,.35),(-1.225,.112),(-.61,.111),(0,.109),(.61,.111),(1.225,.112),(2.01,.35)]
            if side<0: angles=sorted((pi-a,b) for a,b in angles)
            for i,(center,half) in enumerate(angles):
                end=angles[(i+1)%len(angles)][0]-angles[(i+1)%len(angles)][1]
                start=center+half
                if end<start: end+=tau
                n=max(1,math.ceil((end-start)*7))
                fan=span(start,end,n)
                plan=[(1.65*cos(a),1.65*sin(a)) for a in fan]+[(1.295*cos(a),1.295*sin(a)) for a in fan[::-1]]
                S.prism(plan,12.855,15.947,'stone',SHAFT,vary=lambda x,y,z:.82 if z>15 else .96)
                # Drip edge over slot, spandrel and exposed sill.
                fan=span(center-half,center+half,6 if half>.2 else 2)
                plan=[(1.65*cos(a),1.65*sin(a)) for a in fan]+[(1.30*cos(a),1.30*sin(a)) for a in fan[::-1]]
                S.prism(plan,12.865,13.07 if half>.2 else 13.249,'stone',mod(SHAFT,.83))
                S.prism(plan,15.276 if half>.2 else 14.994,15.949,'stone',mod(SHAFT,.78))
            S.lathe(0,0,[(12.82,1.285),(15.912,1.285)],'matte',0x12191E,32)
            for flip in [-1,1]:
                S.block(-side*.799,flip*1.263,14.064,1.033,.438,2.095,'iron',0x292E33,.025)
                S.block(-side*.817,flip*1.478,14.75,1.072,.09,.75,'iron',0x202A33,.012)
                for u in (-.351,-.117,.117,.351):
                    S.beam((-side*.807+u,flip*1.502,14.787),(-side*.827+u,flip*1.642,14.76),
                           .143,'iron',GUSSET,sides=8)
        S.lathe(0,0,[(15.91,1.608,.4),(15.95,1.773,.51),(15.997,1.814,.69),(16.247,1.814,.84),
                     (16.338,1.773,.91),(17.242,.108,.82),(17.27,.045,.93)],'mineral',
                mix(SHAFT,OCHRE,.62),40,vary=lambda u,v,z:.81+.12*math.sin(14*u+z)+.12*math.cos(8*v-7*z))


def pylon(S,j,s):
    root='P%d • Portique'%j
    with S.local(0,s,deck(s)):
        S.section(root,'Pile et avant-becs')
        pile(S)
        if j in (1,4):
            S.section(root,'Coursive de visite sous le tablier')
            pier_access(S,-1 if j==1 else 1)
        S.section(root,'Fûts et ceintures')
        for side in (-1,1):
            x=side*5.55
            S.lathe(x,0,[(-.894,1.694,.55),(-.072,1.69,.55),(.072,1.676,.61),(.516,1.633,.69),
                        (1.36,1.635,.84),(2.77,1.636,.96),(5.5,1.629,.995),(9.05,1.625,.98),
                        (10.77,1.629,.94),(11.91,1.632,.8),(12.374,1.636,.5)],
                    'stone',SHAFT,48,vary=lambda a,b,z:1-.095*math.sin(9*a+3*b+.14*z))
            S.lathe(x,0,[(.991,1.65,.58),(1.094,1.777,.74),(1.259,1.778,.69),(1.343,1.632,.83)],
                    'mineral',mix(SHAFT,OCHRE,.39),40)
            S.lathe(x,0,[(12.035,1.617,.57),(12.145,1.718,.61),(12.184,1.775,.7),
                        (12.437,1.785,.92),(12.504,1.644,.98)],'mineral',mix(SHAFT,OCHRE,.49),40,
                        vary=lambda a,b,z:.93+.14*math.cos(13*a+11*b))
        S.section(root,'Grande ogive • archivolte')
        # Gothic soffit, with a pronounced spring-line and keyed arch stones.
        pointed_wall(S,0,0,-.477,10.994,7.901,4.582,10.616,12.719,1.91,'stone',SHAFT,18,
                     lambda x,y,z:(.56 if z>11.89 else .92) if z>2.5 else .7)
        for side in (-1,1):
            if not S.low:
                archivolt(S,0,side*.973,4.105,7.89,6.034,.444,.087,'mineral',VOUSSOIR,16,.009)
                # Follow the line of the tapered soffit with its recessed pale band.
                archivolt(S,0,side*.941,4.117,7.858,6.005,.074,.115,'mineral',mod(VOUSSOIR,.68),16)
        S.section(root,'Galerie • sept baies')
        S.block(0,0,12.289,10.85,2.242,.306,'mineral',mix(SHAFT,OCHRE,.49),.042,0)
        S.block(0,0,12.576,10.718,1.921,.319,'mineral',mix(GALLERY,OCHRE,.62),.031,0)
        S.block(0,0,12.705,10.692,1.871,.159,'mineral',mix(GALLERY,OCHRE,.7),.018,0)
        for k in range(-3,4):
            pointed_wall(S,k*1.161,0,12.779,1.161,.716,1.151,1.839,2.448,1.64,'stone',GALLERY,5,
                         lambda x,y,z: .705 if z>15.05 else .952)
        S.block(0,0,15.404,10.681,1.941,.425,'mineral',mod(GALLERY,.76),.05,0)
        S.block(0,0,15.62,10.706,2.06,.105,'mineral',mix(OCHRE,GALLERY,.52),.014,0)
        for side in (-1,1):
            S.section(root,'Couronnement '+('aval' if side<0 else 'amont'))
            head(S,side*5.55)


def graded(S,x,a,b,z,dx,dz,mat,col,ch=0.,axis=1):
    mid=(a+b)*.5
    h0,h1=deck(a),deck(b)
    with S.local(0,mid,(h0+h1)*.5):
        S.block(x,0,z,dx,b-a,dz,mat,col,ch,axis,(h1-h0)/(b-a))


def deck_span(S,i):
    a,b=P[i:i+2]
    name='T%d • Tablier'%(i+1)
    S.section(name,'Hourdis et longerons')
    ys=hanger_stations(i)
    supports=[a]+ys+[b]
    segments=span(a,b,3 if S.low else (10 if i in (0,4) else 20))
    dark=0x343D45
    for low,high in zip(segments,segments[1:]):
        # The asphalt belongs to the single playable road mesh. Its underside is
        # several cm below the driving plane so no part flickers through the surface.
        graded(S,0,low,high,-.228,8.27,.335,'mineral',(.49,.51,.547))
        if not S.low:
            for x in (-2.366,0,2.366):
                graded(S,x,low,high,-.578,.143,.424,'paint',dark)
                graded(S,x,low,high,-.786,.334,.055,'paint',GUSSET)
    if not S.low:
        for s in ys:
            S.block(0,s,deck(s)-.684,8.87,.167,.657,'paint',dark)
            S.block(0,s,deck(s)-1.007,8.85,.255,.06,'paint',GUSSET)
    for side in [-1,1]:
        h=side
        S.section(name,'Rives et bordure '+str(side))
        for low,high in zip(segments,segments[1:]):
            graded(S,h*3.59,low,high,.015,1.176,.252,'mineral',(.725,.676,.699),.016)
            graded(S,h*4.231,low,high,1.119,.177,.314,'paint',STEEL)
            graded(S,h*4.252,low,high,-.756,.158,.434,'paint',GUSSET)
            if not S.low:
                graded(S,h*3.028,low,high,.043,.074,.208,'paint',0x695445,.012)
                graded(S,h*3.088,low,high,.14,.036,.009,'mineral',.386)
                graded(S,h*4.212,low,high,1.277,.342,.042,'paint',FLANGE,.011)
                graded(S,h*4.211,low,high,.959,.267,.044,'paint',GUSSET)
                graded(S,h*4.236,low,high,-.965,.357,.084,'paint',FLANGE)
                graded(S,h*4.239,low,high,-.539,.314,.048,'paint',STEEL)
                graded(S,h*4.048,low,high,.931,.039,.037,'paint',0x64727B)
                graded(S,h*4.055,low,high,.219,.041,.046,'paint',STEEL)
        S.section(name,'Poutre Warren '+str(side))
        x=h*4.252
        for idx,(u,v) in enumerate(zip(supports,supports[1:])):
            half=(u+v)/2
            z=deck(half)
            S.beam((x,u,deck(u)-.563),(x,half,z+1.011),.126,'paint',FLANGE,.14)
            S.beam((x,v,deck(v)-.563),(x,half,z+1.011),.126,'paint',STEEL,.14)
            if not S.low:
                for off in (-.065,.065):
                    S.beam((x+h*off,u,deck(u)-.563),(x+h*off,half,z+1.011),.027,'paint',STEEL,.19)
                    S.beam((x+h*off,v,deck(v)-.563),(x+h*off,half,z+1.011),.027,'paint',GUSSET,.19)
            S.block(x,u,deck(u)+.236,.176,.153,1.827,'paint',STEEL)
            if not S.low:
                S.block(h*4.122,u,deck(u)+.745,.106,.086,1.121,'paint',FLANGE)
                S.block(h*4.312,u,deck(u)-.779,.418,.278,.456,'paint',STEEL)
                S.block(h*4.27,u,deck(u)+1.126,.236,.395,.276,'paint',STEEL)
                # Drain covers at regular intervals, recessed against the steel toe.
                if idx%3==1:
                    S.block(h*3.24,u,deck(u)+.145,.248,.347,.015,'paint',0x675E54)
                    for j in range(-3,4):
                        S.block(h*3.24,u+j*.041,deck(u)+.154,.193,.018,.006,'paint',0x2F3031)
        if not S.low:
            S.section(name,'Garde-corps à barreaux '+str(side))
            # Real pickets read at grazing angles, cast shadows and show the Loire.
            for u,v in zip(supports,supports[1:]):
                n=max(1,round((v-u)/.142))
                for k in range(1,n):
                    y=lin(u,v,k/n)
                    z=deck(y)
                    S.beam((h*4.055,y,z+.214),(h*4.055,y,z+.942),.017,'paint',STEEL,.023,caps=False)
                # The upper Warren node spreads the diagonal loads into the
                # inside face of the chord. Expose both rows of rivet heads.
                mid=(u+v)*.5
                with S.local(h*4.116,mid,deck(mid)):
                    cheek=[(-.36,1.243),(-.36,.975),(-.145,.823),(.145,.823),(.36,.975),(.36,1.243)]
                    S.prism(cheek,-.037,.037,'paint',FORGING,axis=0)
                    for j in (-1,1):
                        for z in (1.024,1.183):
                            S.beam((-h*.034,j*.254,z),(-h*.064,j*.254,z),.052,'iron',COLLAR,sides=6)


def cable_height(i,s):
    # Profile in local road-relative metres, fitted to overhead returns.
    a,b=P[i:i+2]
    f=(s-a)/(b-a)
    if i==0: return 1.623+12.61*f*f
    if i==4: return 1.623+12.61*(1-f)**2
    h=1.829 if i==2 else 1.902
    return h+(14.194-h)*(2*f-1)**2


def suspension(S,i):
    a,b=P[i:i+2]
    name='T%d • Suspension'%(i+1)
    stations=hanger_stations(i)
    S.section(name,'Faisceaux et câbles de tête')
    low,high=a,b
    if i==0: low=-11.507
    if i==4: high+=11.507
    for side in (-1,1):
        # Four lower carrying strands / three upper head strands per side.
        # The end spans have four retaining strands that continue into the abutments.
        hanger_offset=4.555
        lower_offsets=(0.,) if S.low else (-.245,-.08167,.08167,.245)
        upper_offsets=(0.,) if S.low else ((-.27,-.09,.09,.27) if i in (0,4) else (-.216,0,.216))
        samples=[a]+stations+[b]
        for j,offset in enumerate(lower_offsets):
            for u,v in zip(samples,samples[1:]):
                def pt(y):
                    d=min(abs(y-a),abs(y-b))
                    x = hanger_offset + .123*max(0,1.-d/11.)
                    return (side*(x+offset),y,deck(y)+cable_height(i,y))
                # Four separate silhouettes against the sky, including at the saddles.
                S.beam(pt(u),pt(v),.138 if S.low else .064,'paint',CABLE,sides=6,caps=False,ref=(0,0,1))
        for offset in upper_offsets:
            if i in (0,4):
                start,finish=(a,b) if i==0 else (b,a)
                S.beam((side*(4.747+offset),start,deck(start)+1.53),
                       (side*(4.757+offset),finish,deck(finish)+14.927),.118 if S.low else .059,
                       'paint',CABLE,sides=6,caps=False)
            else:
                ts=span(a,b,2 if S.low else 9)
                def headc(y):
                    return (side*(4.757+offset),y,lin(deck(a),deck(b),(y-a)/(b-a))+14.932-.131*sin(pi*(y-a)/(b-a)))
                for u,v in zip(ts,ts[1:]):
                    S.beam(headc(u),headc(v),.137 if S.low else .059,'paint',CABLE,sides=6,caps=False)
    S.section(name,'Suspentes et étriers')
    for side in (-1,1):
        x=side*4.555
        for j,s in enumerate(stations):
            h=deck(s)
            high=h+cable_height(i,s)
            dia=.070 if j<2 or j>=len(stations)-2 else .055
            # Keep the tension line straight. Vary paint age and exposed
            # thread length independently of the surveyed cable stations.
            tone=mod(HANGER,.966+.069*sin(2.73*s+side))
            S.beam((x,s,h-.905),(x,s,high+.124),dia,'paint',tone,sides=10)
            cx=side*(4.555+.123*max(0,1-min(s-a,b-s)/11))
            if S.low:
                S.block(cx,s,high,.640,.128,.106,'paint',CLAMP)
                continue
            # Forged split saddle across all four strands. A pitched bed
            # follows the local cable tangent, even on the steep end bays.
            grade=(cable_height(i,s+.5)-cable_height(i,s-.5))+deck(s+.5)-deck(s-.5)
            with S.local(cx,s,high):
                S.block(0,0,.045,.640,.128,.054,'paint',CLAMP,.014,0,grade)
                S.block(0,0,-.045,.636,.122,.050,'paint',CLAMP_BED,.012,0,grade)
                for k in (-1,1):
                    S.beam((k*.292,0,-.088),(k*.292,0,.094),.036,'iron',COLLAR,sides=6)
            S.lathe(x,s,[(high-.168,.035),(high-.116,.051),(high-.066,.051)],
                    'paint',CLAMP,8)
            S.lathe(x,s,[(high+.070,.046),(high+.112,.046)],'iron',COLLAR,6,soft=False)
            # Forged adjustment barrel above the parapet, under twice the rod
            # diameter, with hex lock nuts and two exposed thread crests.
            r=dia*.5
            top=min(high-.18,h+1.56+.023*cos(s*3.1+side))
            S.lathe(x,s,[(h+1.17,r+.020,.62),(h+1.226,r+.020),(h+1.247,r+.013),
                         (top-.058,r+.013),(top-.036,r+.004,.71)],'paint',FORGING,8)
            S.lathe(x,s,[(top-.080,r+.019),(top-.042,r+.019)],'iron',COLLAR,6,soft=False)
            for z in (top-.028,top-.012):
                S.lathe(x,s,[(z,r+.004),(z+.008,r+.004)],'iron',FORGING,6)
            S.block(x,s,h-.512,.169,.145,.66,'paint',STEEL,.015)
            S.block(side*4.465,s,h-.886,.385,.263,.173,'paint',GUSSET)


def abutment(S,north):
    a=L if north else 0
    sign=1 if north else -1
    name='C5 • Rive droite' if north else 'C0 • Rive gauche'
    S.section(name,'Massif et garde-corps')
    with S.local(0.,a,-SOUTH[2],ang=0. if north else pi):
        bridge_bearing(S,'north' if north else 'south')
    S.section(name,'Selles et câbles de retenue')
    for side in (-1,1):
        lo,hi=sorted((a,a+sign*11.507))
        graded(S,side*3.671,lo,hi,-.232,1.342,.748,'mineral',(.721,.684,.699),.034)
        graded(S,side*4.733,lo,hi,-.313,.839,.645,'stone',mod(SHAFT,.78),.065)
        S.block(side*4.657,a,deck(a)+.857,1.017,.465,1.877,'paint',GUSSET,.071)
        S.block(side*4.632,a-sign*.102,deck(a)+1.652,1.261,.694,.377,'iron',0x3B434A,.038)
        for offset in ((0,) if S.low else (-.315,-.105,.105,.315)):
            u=(side*(4.747+offset),a,deck(a)+1.61)
            v=(side*(4.747+offset),a+sign*4.227,deck(a+sign*4.227)-.324)
            S.beam(u,v,.138 if S.low else .102,'iron',CABLE,sides=6)
            if not S.low:
                S.beam((u[0],u[1]+sign*.301,u[2]-.137),(u[0],u[1]+sign*.919,u[2]-.451),
                       .183,'paint',STEEL,sides=6)


def warning(S):
    # Roundabout advance warning, upstream rail on the northbound approach.
    y=P[3]-6.2
    with S.local(3.964,y,deck(y)+2.697):
        S.block(0,0,-.984,.048,.077,2.0,'paint',0xA8B0AE)
        for d,c,shift in ((.498,0xCECFCD,0),(.483,0xB32A27,-.011),(.396,0xF5F5EA,-.022)):
            tri=[(-d,-.58*d),(d,-.58*d),(0,1.152*d)]
            S.prism(tri,shift-.017,shift+.006,'paint',c,1)
        if not S.low:
            for a in (.06,2*pi/3+.06,4*pi/3+.06):
                for j in range(6):
                    def pt(t):
                        th=a+t*1.516
                        return (.138*cos(th),-.046,.138*sin(th))
                    S.beam(pt(j/6),pt((j+1)/6),.027,'matte',0x171C1F,.009,ref=(0,1,0))
                angle=a+1.548
                def arrow(u,v):
                    return ((.138+u)*cos(angle)-v*sin(angle),(.138+u)*sin(angle)+v*cos(angle))
                S.prism([arrow(-.043,-.043),arrow(.043,-.043),arrow(0,.044)],-.055,-.042,'matte',0x171C1F,1)


def build(low):
    S=Scene('bridge',low)
    for j,s in enumerate(P[1:-1],1):
        pylon(S,j,s)
    for i in range(5):
        deck_span(S,i)
        suspension(S,i)
    abutment(S,False)
    abutment(S,True)
    S.section('Signalisation','Carrefour giratoire')
    warning(S)
    assert sum(len(hanger_stations(i)) for i in range(5))==70
    return S.write({
        'nom':'Pont suspendu de Langeais',
        'originLocalENU':SOUTH,
        'northLocalENU':NORTH,
        'axis':'Blender +Y to the north abutment. glTF -Z along the same vector.',
        'stations_m':P,
        'curb_offset_m':3.,'guard_offset_m':4.,
        'deck_local_Z':'2.6722*t - 2.6387*t*t, t=s/359.961',
        'hangers_per_side':70,
        'road_mesh_in_game':True})


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--lod-only' not in args: build(False)
    if '--hero-only' not in args: build(True)
