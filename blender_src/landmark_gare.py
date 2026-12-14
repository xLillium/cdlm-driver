"""Langeais passenger station, Place Joseph-Martin, and memorial van.

The pavilion extents, roof pitches, marquise and van placement follow IGN
LiDAR HD. The forecourt elevations and van details follow local photographs.
Each component, including all lettering, is built from geometry here.
"""
import sys,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from landmark_arch import *

ORIGIN=(354.5,-62.3,43.85)
ROT=math.atan2(11.7,26.5)
WAGON=(-25.753,-3.002,.147)
FACE=(.96,.955,.934)
BAND=(.939,.948,.966)
TRIM=(.984,.998,.998)
SILL=(.693,.711,.742)
FRAME=0xE2DFD7
SHUTTER=0xa8b8ba
DARK=0x363D45
ZINC=0x737C7E
BLUE=0x1B395C
GLAZING=0x344048
BLACK=0x343032


def fade(x,y,z):
    t=.5+.5*math.sin(1.59*x-3.1*y+4.31*math.sin(1.57*x+y*1.21)+z*.59)
    if z<.11:return .401+.153*t
    if z<.818:return .63+.133*t
    if z<1.6:return .862+.083*t
    return .936+.064*t


# Stroke lettering, in a 7 × 10 unit grid. Hand-cut capitals for this building.
GLYPHS={
 'A':[[[0,0],[3.5,10],[7,0]],[[1.31,3.8],[5.69,3.8]]],
 'C':[[[7,8.7],[5.7,9.85],[3.5,10],[1.8,9.42],[.4,7.9],[0,5],[.4,2.1],[1.8,.58],[3.5,0],[5.7,.15],[7,1.3]]],
 'D':[[[0,0],[0,10],[2.5,10],[4.56,9.72],[6.19,8.46],[7,6.14],[7,3.86],[6.19,1.54],[4.56,.28],[2.5,0],[0,0]]],
 'E':[[[6,10],[0,10],[0,0],[6,0]],[[0,5],[4.92,5]]],
 'F':[[[6.1,10],[0,10],[0,0]],[[0,5.25],[5.08,5.25]]],
 'G':[[[7.06,8.77],[5.9,9.65],[3.98,10],[1.99,9.424],[.57,7.91],[0,5],[.57,2.09],[1.99,.576],[3.98,0],[5.9,.35],[7.06,1.23],[7.42,3.71],[4.5,3.71]]],
 'I':[[[0,0],[0,10]]],
 'L':[[[0,10],[0,0],[5.67,0]]],
 'N':[[[0,0],[0,10],[7,0],[7,10]]],
 'O':[[[3.5,10],[1.54,9.43],[.37,7.94],[0,5],[.37,2.06],[1.54,.57],[3.5,0],[5.46,.57],[6.63,2.06],[7,5],[6.63,7.94],[5.46,9.43],[3.5,10]]],
 'R':[[[0,0],[0,10],[4.35,10],[6.04,9.34],[6.66,7.67],[6.04,5.72],[4.35,5.07],[0,5.07]],[[3.47,5.07],[6.93,0]]],
 'S':[[[6.5,8.77],[5.17,9.76],[3.19,10],[1.49,9.77],[.36,8.62],[.25,7.41],[.75,6.23],[2.61,5.3],[5.08,4.52],[6.4,3.46],[6.67,2.04],[5.94,.732],[4.07,0],[1.69,.2],[0,1.41]]],
 'T':[[[0,10],[7.24,10]],[[3.62,10],[3.62,0]]],
 'U':[[[0,10],[0,2.78],[.52,1.07],[1.86,.13],[3.5,0],[5.14,.13],[6.48,1.07],[7,2.78],[7,10]]],
 '0':[[[3.11,10],[1.327,9.416],[.31,8.3],[0,5],[.31,1.7],[1.327,.584],[3.11,0],[4.88,.584],[5.9,1.7],[6.21,5],[5.9,8.3],[4.88,9.416],[3.11,10]]],
 '1':[[[0,8.05],[2.23,10],[2.23,0]]],
 '2':[[[0,8.6],[1.345,9.659],[3.096,10],[5.116,9.54],[6.12,8.37],[6.037,6.51],[0,0],[6.59,0]]],
 '4':[[[5.07,0],[5.07,10],[0,3.38],[6.507,3.38]]],
 '5':[[[6.084,10],[.452,10],[.229,5.46],[2.85,5.8],[5.27,5.164],[6.21,3.74],[6.06,1.56],[4.93,.412],[2.9,0],[1.363,.294],[0,1.076]]],
 '6':[[[5.9,10],[4.08,9.67],[1.443,7.345],[.143,4.45],[0,2.252],[1.01,.636],[2.743,0],[4.919,.364],[6.226,1.92],[6.201,4.017],[4.68,5.48],[2.651,5.613],[.37,4.4]]],
 '7':[[[0,10],[6.213,10],[1.865,0]]],
 '9':[[[.52,0],[2.29,.34],[4.801,2.83],[6.105,5.74],[6.28,7.92],[5.17,9.41],[3.431,10],[1.399,9.676],[0,8.104],[0,6.12],[1.33,4.676],[3.512,4.386],[5.96,5.744]]],
}


def sign(S,text,x,y,z,width,height,col,thick=.084,slant=0.,gap=2.664):
    """Letters in the XZ plane, reading from the negative Y side."""
    if S.low:return
    pts=[]
    length=0.
    for ch in text:
        if ch==' ':
            length+=4.5
            continue
        paths=GLYPHS[ch]
        pts.extend([[(a+length+b*slant,b) for a,b in path] for path in paths])
        length+=max(p[0] for path in paths for p in path)+gap
    length-=gap
    for path in pts:
        path=[(x+width*(a/length-.5),y,z+height*b*.1) for a,b in path]
        for (u,y,v),(m,_,n) in zip(path,path[1:]):
            px,py=(m-u),(n-v)
            seg=math.hypot(px,py)
            dx,dy=px/seg*height*thick*.314,py/seg*height*thick*.314
            S.beam((u-dx,y,v-dy),(m+dx,y,n+dy),height*thick,'matte',col,height*thick*.837,ref=(0,1,0))


def lintel(S,x,y,z,w,h,top,frame,door=False,front=False,sliding=False):
    """Cut stone opening and a recessed frame with a round-headed fanlight."""
    spring=z+h
    if top:
        outline=[(x-w*.5,z)]+[(x+a,spring+b) for a,b in lancet(w*.5,top,6 if S.low else 11)]+[(x+w*.5,z)]
        S.prism(outline,y+.154,y+.22,'glass',mod(GLAZING,.674 if door else .775),1)
    else:
        S.block(x,y+.194,z+h*.5,w+.094,.093,h+.042,'glass',GLAZING)
    if S.low: return
    reveal=.123
    if top and front and not door:
        # Pale timber aprons and slightly lowered shutters are visible
        # through two of the wing arches on the Place Joseph Martin side.
        S.block(x,y+.135,z+.381,w-.073,.093,.613,'paint',0xb7c4c5,.013)
        if x>6:
            for j in range(13):
                S.block(x,y+.082,spring-.092-j*.078,w-.144,.028,.074,
                        'paint',0xa3b4b8 if j%2 else 0xb0bec0,.006)
        else:
            S.block(x,y+.084,spring-.212,w-.082,.086,.37,'paint',0xa2b4b9)
    if top:
        for i in range(2 if front else 1):
            iw=w+.167*i
            archivolt(S,x,y-(.026+.045*i),spring,iw,top+.084*i,.066,.094,'mineral',BAND,9,.008)
        for side in (-1,1):
            S.block(x+side*(w+.127)*.5,y+.101,z+h*.5,.136,.293,h,'mineral',BAND,.011)
            S.block(x+side*(w-.094)*.5,y+reveal,z+h*.5,.078,.115,h,'paint',frame)
        S.block(x,y+reveal,spring-.048,w+.042,.134,.112,'paint',frame)
        S.block(x,y+reveal,z+.121,w+.033,.106,.253,'paint',frame)
        if sliding:
            S.block(x,y+.054,spring-.22,w-.032,.233,.434,'paint',FRAME,.017)
            for dx in [-.421,.421]:
                S.block(x+dx*w*.5,y+.089,z+h*.5,.036,.093,h,'paint',FRAME)
            if front:
                # The outer panes have a warm dark reveal at the ticket hall.
                S.block(x,y+.147,z+h*.437,w-.106,.009,h*.838,'glass',0x453e30)
                S.block(x,y+.052,z+.787,.049,.052,1.492,'paint',FRAME)
                for side in (-1,1):
                    S.block(x+side*.716,y+.036,z+1.211,.073,.053,.364,'paint',0xbcaa49)
            for dh in (.925,1.587):
                S.block(x,y+.057,z+dh,w-.054,.026,.072,'matte',0xBBBFC7)
                for dx in span(x-w*.431,x+w*.431,8):
                    S.block(dx,y+.037,z+dh,.032,.011,.036,'matte',0x735553)
            S.block(x,y-.029,spring-.345,.212,.12,.07,'paint',DARK,.01)
        else:
            S.block(x,y+reveal,z+h*.49,.067,.129,h*.963,'paint',frame)
            for j in ((.912,1.429,1.963,2.496) if door and front else (.956,) if door else (.617,1.142,1.681,2.22)):
                S.block(x,y+reveal,z+j,w,.086,.055,'paint',frame)
            if door and front:
                S.block(x,y+.091,z+.477,w-.023,.126,.913,'paint',0xd5d4cb,.014)
                for k in (-1,1):
                    S.block(x+k*w*.245,y+.025,z+.461,.648,.036,.687,'paint',FRAME,.017)
                S.block(x,y+.047,spring-.145,w-.074,.079,.267,'paint',FRAME,.012)
            if door:
                S.block(x+.071,y+.047,z+1.273,.035,.086,.327,'bronze',0x858073)
        if not door:
            S.block(x,y+.141,z+.38,w,.051,.591,'paint',mod(frame,.885))
    else:
        for side in (-1,1):
            S.block(x+side*(w+.113)*.5,y+.046,z+h*.5,.112,.129,h+.081,'mineral',TRIM,.013)
        S.block(x,y+.061,z+h+.047,w+.343,.166,.127,'mineral',TRIM,.014,0)
        S.block(x,y-.027,z-.071,w+.297,.34,.134,'mineral',SILL,.023,0)
        if front:
            # Tall pairs with three transoms. Narrow shutter leaves fold
            # into the reveals, exposing the centre mullion of each bay.
            for s in (-1,1):
                u=x+s*(w*.5-.056)
                S.block(u,y+.064,z+h*.5,.087,.159,h-.026,'paint',0x909e9f,.008)
                for k in range(3):
                    S.block(u-s*.014,y+.003,z+lin(.23,h-.23,k*.5),.041,.048,.095,'iron',ZINC)
                S.block(x+w*s*.231,y+.135,z+h*.5,w*.384,.016,h-.098,'glass',0x72818a)
            S.block(x,y+.086,z+h*.5,.083,.101,h,'paint',0x59666e)
            for k in range(5):
                S.block(x,y+.091,z+lin(.041,h-.041,k*.25),w-.126,.078,.042,'paint',0x69757c)
        else:
            S.block(x,y+reveal,z+h*.5,.071,.089,h,'paint',FRAME)
            for j in span(.073,h-.071,3):
                S.block(x,y+reveal,z+j,w,.086,.061,'paint',FRAME)
            for dx in (-.484,.484):
                S.block(x+dx*w,y+reveal,z+h*.5,.065,.09,h,'paint',FRAME)


def elevation(S,lo,hi,y,main,front):
    # All measured in local façade coordinates, centre of window to sill.
    centre=.5*(lo+hi); width=hi-lo
    top=9.248 if main else 5.409
    bays=[centre+v for v in ((-2.944,0.,2.944) if main else (-2.977,0.,2.977))]
    doorw=1.69 if main else 1.627
    holes=[(x,.304,doorw,2.893,.845 if main else .815) for x in bays]
    upper=[(x,5.998,1.164,2.207,0.) for x in bays] if main else []
    # Real semicircular soffits. Build each bay in three layers.
    for i,(x,z,w,h,tip) in enumerate(holes):
        x0=lo if i==0 else .5*(bays[i-1]+x)
        x1=hi if i==len(bays)-1 else .5*(bays[i+1]+x)
        end=4.564
        S.block((x0+x1)*.5,y+.208,(z-1.621)*.5,x1-x0,.416,z+1.621,'stone',CBASE,vary=fade)
        pw=min(x-x0,x1-x)*2-.011
        pointed_wall(S,x,y+.208,z,pw,w,h,h+tip,end-z,.416,'stone',FACE,9,fade)
        for a,b in ((x0,x-pw*.5),(x+pw*.5,x1)):
            if b-a>.0002:
                S.block(.5*(a+b),y+.208,.5*(end+z),b-a,.416,end-z,'stone',FACE,vary=fade)
        lintel(S,x,y,z,w,h,tip,FRAME if main else SHUTTER,main,front,main and i==1)
        if S.low:continue
        for a,b in ((x0,x-w*.5-.006),(x+w*.5+.006,x1)):
            for offset,dep,dz in ((0.,.157,.081),(-.093,.092,.109),(-.209,.151,.044)):
                S.block(.5*(a+b),y-.015,z+h+offset,b-a,dep,dz,'mineral',SILL if offset<-.088 else BAND,.008,0)
            S.block(.5*(a+b),y-.004,.523,b-a,.123,.594,'mineral',SILL,.011,0,vary=fade)
    wall(S,lo,hi,y,4.564,top,.416,upper,'stone',FACE,fade)
    for x,z,w,h,tip in upper:
        lintel(S,x,y,z,w,h,tip,FRAME,front=front)
    for side in (-1,1):
        p=centre+side*(width*.5-.353)
        S.block(p,y-.027,(top-1.611)*.5,.712,.234,top+1.611,'stone',BAND,.032,vary=fade)
    for level,w,d,thick,c in ((5.064,.02,.169,.059,.92),(5.482,.253,.465,.141,.87)):
        S.block(centre,y-.032,level,width+w,d,thick,'mineral',mod(BAND,c),.017,0)
    if main:
        S.block(0,y-.062,5.575,width+.307,.524,.043,'paint',ZINC)
        eaves(S,lo-.082,hi+.082,y,9.199,BAND,.414)
        if not S.low:
            for p in span(lo+.15,hi-.15,45):
                S.block(p,y-.118,9.039,.078,.267,.123,'mineral',TRIM,.011)
    if S.low:return
    for x in (lo+.076,hi-.076):
        S.beam((x,y-.181,.03),(x,y-.181,5.447),.073,'paint',ZINC,sides=8)
        for z in (.825,2.655,4.727):
            S.block(x,y-.11,z,.091,.219,.034,'paint',DARK)


CBASE=(.617,.629,.601)


def notice(S,x,y,z,w,h):
    S.block(x,y,z,w,.135,h,'paint',BLUE,.019,1)
    S.block(x,y-.072,z+.013,w-.122,.026,h-.147,'matte',0xD5D5C9)
    for dx in (-.21,.21):
        S.block(x+w*dx,y-.096,z+h*.367,w*.354,.008,.036,'paint',0x703C40)
        for j in range(10):
            S.block(x+w*dx,y-.096,z+h*(.286-.064*j),w*(.337-.067*(j%3)),.008,.009,'paint',0x797977)


def pavilion(S):
    S.section('01 · Bâtiment voyageurs','Corps central | Baies et pilastres')
    for s in (-1.,1.):
        with S.local(ang=0. if s<0 else pi):
            elevation(S,-5.063,5.063,-4.29,True,s>0)
        with S.local(ang=s*pi/2):
            cols=[(-1.986,6.074,1.12,2.079,0.),(1.986,6.074,1.12,2.079,0.)]
            wall(S,-4.213,4.213,-5.028,-1.611,9.253,.319,cols,'stone',FACE)
            for x,z,w,h,tip in cols:
                lintel(S,x,-5.028,z,w,h,tip,FRAME)
            eaves(S,-4.253,4.253,-5.044,9.23,BAND,.434)
            if not S.low:
                for p in span(-4.171,4.171,39):
                    S.block(p,-5.163,9.027,.073,.291,.128,'mineral',TRIM,.012)
    S.block(0,0,9.224,10.392,8.836,.187,'mineral',CBASE,.021)
    pitched(S,.116,-.098,9.417,11.459,10.122,1.942,5.672,'slate',.785,.139)
    S.section('01 · Bâtiment voyageurs','Ailes basses | Frontons néoclassiques')
    for side in (-1,1):
        with S.local(ang=0. if side>0 else pi):
            elevation(S,5.019,14.479,-4.083,False,side<0)
            with S.local(ang=pi):
                elevation(S,-14.479,-5.019,-4.083,False,side>0)
            with S.local(14.408,0,ang=pi/2):
                windows=[(u,.69,1.378,2.493,.71) for u in (-2.131,2.131)]
                wall(S,-4.051,4.051,0.,-1.622,5.499,.319,
                     [(u,v,w,h+t) for u,v,w,h,t in windows],'stone',FACE)
                for u,v,w,h,t in windows:
                    lintel(S,u,0.,v,w,h,t,SHUTTER)
                    # Two spandrels above the opening are built separately below.
                    for k in (-1,1):
                        half=[(u+k*w*.5,v+h+t)]+[(u+k*a,v+h+b) for a,b in lancet(w*.5,t,8) if a>-.0001]
                        S.prism(half,0.,.317,'stone',FACE,1)
                S.prism([(-4.082,5.439),(4.082,5.439),(0,7.189)],-.021,.314,'stone',FACE,1)
                S.block(0,-.013,5.553,8.489,.254,.123,'mineral',BAND,.011,0)
                for ds in (-1,1):
                    S.beam((ds*4.169,-.064,5.523),(0,-.064,7.168),.247,'mineral',BAND,.111)
                    S.block(ds*3.721,-.02,2.104,.597,.237,6.766,'stone',TRIM,.023,vary=fade)
                outline=[(a,5.759+b) for a,b in lancet(.818,.818,9)]
                S.prism(outline,-.054,.031,'glass',GLAZING,1)
                if not S.low:
                    archivolt(S,0,-.082,5.759,1.636,.818,.125,.184,'mineral',TRIM,8,.01)
                    S.block(0,-.08,5.716,2.035,.181,.088,'mineral',SILL,.01,0)
                    for dx in (-.56,0,.56):
                        S.beam((0,-.071,5.764),(dx,-.071,5.764+sqrt(.818**2-dx**2)),.039,'paint',FRAME)
            pitched(S,9.838,0.,5.517,9.994,9.354,1.724,0.,'slate',.748,.113)
            for dy in (-4.658,4.658):
                S.beam((4.934,dy,5.481),(14.858,dy,5.481),.126,'paint',ZINC,sides=8)
    S.section('02 · Parvis','Enseigne | Lettres découpées et affichage')
    with S.local(ang=pi):
        if S.low:
            S.block(2.07,-4.4,4.637,.858,.147,.46,'paint',0x9C2842)
        else:
            sign(S,'GARE DE LANGEAIS',-.787,-4.524,4.421,3.662,.279,0x26323C,.112)
            for x in (-2.551,-1.445,-.311,.834,2.382):
                S.block(x,-4.427,4.341,.047,.294,.046,'paint',ZINC)
            S.block(-.036,-4.536,4.368,5.242,.046,.039,'paint',ZINC)
            S.prism([(1.697,4.411),(2.496,4.411),(2.6,4.721),(2.383,4.807),(2.069,4.866),(1.697,4.875)],
                    -4.559,-4.413,'paint',0xA4314A,1)
            sign(S,'SNCF',2.106,-4.576,4.493,.673,.208,0xF5ECDD,.123,.116)
            notice(S,-1.442,-4.432,2.021,.846,1.177)
            notice(S,1.302,-4.433,1.934,.334,.487)
            # Original notices. The signage shapes serve as a cue from
            # the road without importing a photograph or timetable.
            S.block(-1.442,-4.481,2.033,.623,.008,.964,'matte',0xdad7ca)
            S.block(-1.443,-4.488,2.118,.567,.009,.686,'matte',0x5d788f)
            S.block(-1.453,-4.496,1.99,.321,.009,.331,'matte',0xb73d41)
            S.block(-4.304,-4.363,2.053,.469,.071,1.037,'iron',0xaca697)
            S.block(-4.304,-4.405,2.048,.428,.016,.987,'matte',0xe8e5d4)
            S.block(-4.307,-4.421,1.697,.433,.016,.254,'paint',0xd88436)
            S.block(-5.586,-4.218,1.305,.371,.256,.603,'paint',0xa0a69e,.037)
            notice(S,-8.174,-4.179,1.536,.724,1.163)
        # Three shallow risers visible in the forecourt photograph.
        for j in range(3):
            y=-6.358+.334*j
            z=.069+j*.128
            S.block(0,(y-4.19)*.5,z-.294,10.456,-4.19-y,.585,'mineral',SILL,.022,0)
            S.block(0,(y-4.19)*.5,z,10.498,-4.19-y,.049,'mineral',BAND,.012,0)
        for side in (-1.,1.):
            for j in range(2):
                S.block(side*9.711,-4.436+.124*j,.016+.144*j,8.783,.863-.229*j,.335,'mineral',SILL,.021,0)


def canopy(S):
    S.section('03 · Quai nord','Marquise | Fermes métalliques et descentes')
    # The canopy falls gently toward the façade. Outer edge at local y=-8.0.
    S.block(0,-6.094,4.026,27.773,3.98,.128,'paint',0x909897,.011,0,skew=-.108)
    S.block(0,-8.029,4.841,27.877,.187,.246,'paint',0xDAE0DF,.018,0)
    S.block(0,-4.448,4.442,27.814,.207,.158,'paint',ZINC,.021,0)
    for px in span(-13.558,13.558,8):
        S.block(px,-6.153,3.958,.157,3.884,.194,'paint',ZINC,.021,0,skew=-.108)
        S.beam((px,-4.123,3.51),(px,-7.643,4.719),.093,'paint',DARK,.127)
        if S.low:continue
        S.block(px,-4.214,3.932,.278,.268,1.169,'paint',DARK,.024)
        for j in range(5):
            y=lin(-4.537,-6.892,j/4)
            lower=3.506+.343*(-y-4.123)
            upper=3.961-y*.108
            S.beam((px,y,lower),(px,y-.398,upper+.014),.049,'paint',ZINC)
    for side in (-1,1):
        cx=9.702*side
        S.block(cx,-4.265,4.002,3.181,.194,.62,'paint',BLUE,.025,1)
        sign(S,'LANGEAIS',cx,-4.379,3.868,2.185,.259,0xF5F4EB,.121)
        if S.low:continue
        for j in range(3):
            S.block(cx-3.482+j*3.47,-6.421,4.376,1.967,.193,.112,'paint',0xCECEC7,.022)
        S.beam((side*12.834,-4.279,.2),(side*12.834,-4.279,4.442),.117,'paint',ZINC,sides=8)
        # Platform bench in stained ash with folded metal supports.
        x=6.386*side
        for i in range(4):
            S.block(x,-5.226+.106*i,.784,1.617,.091,.047,'oak',.832,.008,0)
            S.block(x,-4.831+.014*i,.951+.096*i,1.617,.041,.086,'oak',.732,.007,0)
        for dp in (-.622,.622):
            S.block(x+dp,-5.022,.728,.087,.518,.064,'iron',DARK,.01)
            S.block(x+dp,-5.022,.401,.083,.194,.61,'iron',DARK,.011)
            S.block(x+dp,-4.784,1.007,.078,.073,.556,'iron',DARK,.011)
    if S.low:return
    for px in span(-13.766,13.766,62):
        S.block(px,-6.093,4.111,.036,3.976,.037,'paint',0x677175,skew=-.108)


def wagon(S):
    """Fixed memorial west of the station. The plaque is deliberately understated."""
    S.section('04 · Monument','Wagon-souvenir | Voie courte et châssis')
    steel=0x332D2B
    iron=0x484441
    board=(.879,.199,.196)
    oxide=0x913C33
    oxlight=0xAC493E
    offwhite=0xD5CCC0
    S.block(0,0,-.162,10.122,3.283,.38,'mineral',(.34,.336,.335),.037)
    for x in span(-4.732,4.732,14):
        S.block(x,0,.045,.244,2.411,.089,'oak',.313,.018)
    for side in (-1,1):
        y=side*.7175
        S.block(0,y,.126,10.166,.139,.106,'iron',iron,.011,0)
        S.block(0,y,.184,10.166,.061,.041,'iron',steel,.007,0)
        S.block(0,side*.973,1.008,7.77,.164,.239,'iron',iron,.023,0)
        S.block(0,side*1.194,1.161,7.851,.163,.224,'iron',steel,.017,0)
        for x in (-2.32,2.32):
            # Two axles set on 1,435 mm track.
            r=.401
            S.beam((x,y-.068,.601),(x,y+.068,.601),2*r,'iron',steel,sides=24)
            if S.low:continue
            S.beam((x,side*.665,.601),(x,side*.644,.601),.857,'iron',iron,sides=28)
            S.beam((x,side*.776,.601),(x,side*.814,.601),.563,'matte',0x262525,sides=20)
            for k in range(8):
                t=k*pi/4
                S.beam((x,side*.828,.601),(x+.327*cos(t),side*.828,.601+.327*sin(t)),.073,'iron',iron,.066)
            S.beam((x,0,.601),(x,side*1.216,.601),.185,'iron',iron,sides=16)
            S.block(x,side*1.012,.681,.314,.32,.396,'iron',steel,.033,1)
            S.block(x,side*1.121,.712,.196,.181,.218,'iron',iron,.016)
            for k in range(3):
                w=.888-.124*k
                for d in (-1,1):
                    S.beam((x+d*w,side*1.029,.891+.034*k),(x,side*1.029,.775+.034*k),.096,'iron',steel,.032)
        if not S.low:
            for dy in (-.944,.944):
                S.beam((side*3.879,dy,1.087),(side*4.417,dy,1.087),.173,'iron',steel,sides=12)
                S.beam((side*4.429,dy,1.087),(side*4.511,dy,1.087),.383,'iron',iron,sides=16)
            S.block(side*3.961,0,1.09,.176,2.662,.284,'iron',steel,.017)
            S.beam((side*4.023,0,1.038),(side*4.266,0,.619),.064,'iron',steel)
            S.beam((side*4.266,0,.619),(side*4.431,0,.813),.064,'iron',steel)
            for dx in (-.631,.631):
                S.beam((dx,side*1.133,1.058),(dx,side*1.472,.728),.038,'iron',iron)
            S.block(0,side*1.507,.737,1.809,.269,.061,'oak',.427,.012,0)
    S.section('04 · Monument','Wagon-souvenir | Caisse, persiennes et plaques')
    S.block(0,0,2.33,7.672,2.594,2.257,'oak',board,.037)
    ridge=[(u,3.689-.115*u*u) for u in span(-1.486,1.486,14)]
    S.prism([(-1.486,3.299)]+ridge+[(1.486,3.299)],-3.959,3.959,'paint',0x554040,0)
    for side in (-1.,1.):
        with S.local(ang=0. if side<0 else pi):
            S.block(0,-1.322,2.312,1.855,.136,2.193,'oak',mod(board,.938),.017,1)
            for dx in (-3.82,-2.61,-1.433,-.911,.911,1.433,2.61,3.82):
                S.block(dx,-1.336,2.312,.091,.11,2.193,'paint',oxide,.011)
            for x in (-3.2,-2.017,2.017,3.2):
                S.block(x,-1.368,3.039,.924,.144,.614,'paint',0x4D4B47,.013,1)
                if S.low:continue
                for dx in (-.412,.412):
                    S.beam((x-dx,-1.464,2.801),(x+dx,-1.464,3.273),.034,'paint',steel)
                S.block(x,-1.437,2.722,1.005,.074,.061,'paint',steel)
                S.beam((x-.167,-1.417,2.692),(x,-1.406,2.459),.016,'iron',steel)
                S.beam((x+.167,-1.417,2.692),(x,-1.406,2.459),.016,'iron',steel)
                S.beam((x,-1.406,2.459),(x,-1.406,1.898),.016,'iron',steel)
                S.block(x,-1.42,1.923,.083,.051,.041,'iron',BLACK)
            S.block(0,-1.392,3.368,7.913,.117,.146,'paint',oxide,.017)
            S.block(0,-1.372,1.248,7.807,.148,.096,'paint',oxide,.014)
            for dx in (-1.133,0,1.133):
                S.block(3.841,dx,2.312,.083,.096,2.207,'paint',oxide,.014)
            if S.low:continue
            for z in span(1.425,3.301,10):
                for ux in (-2.347,2.347):
                    S.block(ux,-1.303,z,2.842,.021,.014,'paint',0x67281F)
                S.block(0,-1.392,z,1.764,.019,.016,'paint',0x67281F)
                S.block(3.838,0,z,.021,2.571,.012,'paint',0x6E302A)
            for dx in (-.842,.842):
                S.block(dx,-1.432,2.339,.047,.061,2.096,'paint',oxlight)
            S.block(.59,-1.447,2.162,.24,.064,.125,'iron',iron,.012)
            S.block(.59,-1.485,2.169,.062,.047,.271,'iron',offwhite,.013)
            S.block(0,-1.493,1.182,1.88,.083,.061,'iron',steel)
            S.block(-3.013,-1.405,2.062,.521,.067,.494,'matte',0xB39372,.012)
            S.block(-3.013,-1.446,2.057,.487,.029,.443,'bronze',0x585453)
            sign(S,'SNCF',-3.512,-1.336,2.219,.364,.103,offwhite,.114)
            sign(S,'212015',-3.491,-1.336,1.965,.412,.082,offwhite,.128)
            sign(S,'6 ET 7 AOUT',-3.01,-1.465,2.176,.408,.043,offwhite,.132)
            sign(S,'1944',-3.01,-1.465,2.095,.236,.05,offwhite,.132)
            for k in range(3):
                S.block(-3.011,-1.467,2.041-.05*k,.317-.024*k,.007,.012,'matte',offwhite)
            for dx in (-3.819,-1.433,.912,3.819):
                for z in (1.408,1.79,2.175,2.578,2.84,3.286):
                    S.beam((dx,-1.389,z),(dx,-1.405,z),.027,'paint',oxlight,sides=6)


def build(low):
    MATS['stone']=(MATS['stone'][0],6.114,*MATS['stone'][2:])
    S=Scene('gare',low)
    with S.local(ang=ROT):
        pavilion(S)
        canopy(S)
        with S.local(*WAGON):
            wagon(S)
    return S.write({'nom':'Gare de Langeais','originLocalENU':ORIGIN,
                    'yaw':0.,'facade_angle_rad':ROT,'wagon_offset':WAGON,
                    'wagon_footprint_EN':[[328.45,-78.81],[336.97,-75.04],[335.67,-72.08],[327.14,-75.84]]})


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--lod-only' not in args: build(False)
    if '--hero-only' not in args: build(True)
