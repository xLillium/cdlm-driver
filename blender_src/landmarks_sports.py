"""Langeais sports grounds. Blender 5.3.1 headless generator.

Run after landmark_materials.py. Select --sports or --stade after Blender's --
to rebuild one independently streamable site. Each build writes a native scene
and a pair of glTF files, positioned identically in both levels of detail.
"""
import math,sys
from math import cos,sin,pi,tau
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import landmarks_sports_site as D
from landmarks_sports_site import Q
from landmark_lib import Scene,span,mod,lin,mix
from landmarks_school import box,ribbon,gutter,sign,GLYPHS,line,slab,glare,ALU,SOOT,CHALK,FRAME,IVORY

GLYPHS.update({'J':[[[.14,2.31],[.67,.88],[1.84,.156],[3.1,0],[4.54,.337],[5.41,1.34],[5.68,2.79],[5.68,10]],[[2.1,10],[6.701,10]]]})
GLYPHS['B']=[[[0,0],[0,10],[4.53,10],[6.16,9.3],[6.695,7.616],[6.16,5.84],[4.53,5.182],
              [0,5.182]],[[4.53,5.182],[6.06,4.509],[6.783,2.785],[6.16,.975],[4.53,0],[0,0]]]
VINE=0x354F47
ZINC=0xA9B2B0
WHITE=0xEDECE2
DARK=0x273333
MARINE=0x415F66
PATINA=(.81,.843,.836)


def weave(S,pts,uv,tone,square=0.):
    """Four-corner wire sheet with real-world UVs, no opaque fill in the LOD.

    The authored 96 cm swatch contains twelve diagonal repeats. Coordinates
    entered in the local panel's own unfolded metric frame stay continuous
    along a fence that bends or follows a non-level field.
    """
    if S.low:return
    if square:
        uv=[((u+v)/(24*square),(v-u)/(24*square)) for u,v in uv]
    else:uv=[(u/.96,v/.96) for u,v in uv]
    S.put(pts,[(0,1,2,3)],'wire',tone,[uv])


def enclosure(S,path,plane,h=2.899,col=VINE,top=False):
    """Chain-link fence at the courts, or the powder-coated waist-high pitch rail."""
    diameter=.049 if top else .059
    space=2.941 if top else 2.45
    texture_origin=0.
    for i,((x,y),(u,v)) in enumerate(zip(path,path[1:])):
        z=Q.height(plane,x,y)
        t=Q.height(plane,u,v)
        w=math.hypot(u-x,v-y)
        n=max(1,math.ceil(w/space))
        for k in range(0 if i==0 else 1,n+1):
            if S.low and k not in (0,n) and (k%3 if top else k%2):continue
            a,b,c=lin(x,u,k/n),lin(y,v,k/n),lin(z,t,k/n)
            end=(k==n) or (k==0)
            d=(diameter+.036 if end and not top else diameter)
            if S.low:
                S.beam((a,b,c-.068),(a,b,c+h),d,'paint',col);continue
            S.beam((a,b,c-.064),(a,b,c+h+.014),d,'paint',col,sides=6,caps=True)
            if top:
                if end:S.block(a,b,c+.034,.139,.139,.076,'mineral',.89,.016)
            else:
                S.lathe(a,b,[(c+h-.018,d*.62),(c+h+.012,d*.62),(c+h+.047,d*.333)],'paint',col,n=6,soft=False)
                S.lathe(a,b,[(c-.031,.106,.47),(c+.092,.103,.89),(c+.121,.081,1.)],'mineral',.763,n=8)
        S.beam((x,y,z+h),(u,v,t+h),.064 if top else .052,'paint',col,sides=8)
        if S.low:continue
        color=0xB4B5A7 if top else 0x4C645B
        p=texture_origin;q=p+w
        weave(S,[(x,y,z+.088),(u,v,t+.088),(u,v,t+h-.035),(x,y,z+h-.035)],
              [(p,.088),(q,.088),(q,h-.035),(p,h-.035)],color)
        texture_origin=q
        for a in ((.091,) if top else (.093,.941,1.842)):
            S.beam((x,y,z+a),(u,v,t+a),.012 if top else .018,'paint',col)
        if not top and w>6.:
            for a,b in [(0,1/n),(1,1-1/n)]:
                S.beam((lin(x,u,a),lin(y,v,a),lin(z,t,a)+h-.517),
                       (lin(x,u,b),lin(y,v,b),lin(z,t,b)+.139),.046,'paint',col,sides=6)
                for k in (.614,1.611,h-.248):
                    S.beam((lin(x,u,a),lin(y,v,a),lin(z,t,a)+k),
                           (lin(x,u,a),lin(y,v,a),lin(z,t,a)+k+.038),.112,'iron',0x839087,sides=6)


def bench(S,x,y,z,yaw,w=1.84):
    if S.low:return
    with S.local(x,y,z,ang=yaw):
        for x in (-w*.361,w*.361):
            S.prism([(-.188,-.12),(.219,-.12),(.172,.114),(.137,.352),
                    (.199,.44),(-.174,.44),(-.143,.291)],x-.061,x+.061,'mineral',.77,axis=0)
            S.beam((x,.124,.23),(x,.278,.823),.047,'paint',0x9FA49E,.056)
        for t in range(4):S.block(0,.15-.1*t,.46,w,.091,.053,'paint',IVORY,.012,axis=0)
        for t in range(2):
            S.block(0,.181+.033*t,.672+.116*t,w,.051,.103,'paint',WHITE,.011,axis=0)
            for x in (-w*.361,w*.361):
                S.beam((x,.144+.033*t,.673+.116*t),(x,.173+.033*t,.673+.116*t),.021,'iron',ALU,sides=6)


def net(S,x,y):
    with S.local(x,y,D.TENNIS_Z):
        for u in (-6.398,6.398):
            if S.low:
                S.block(u,0,.546,.082,.082,1.12,'paint',VINE);continue
            S.lathe(u,0,[(0,.073),(.046,.073),(.053,.046),(1.078,.046),
                      (1.094,.056),(1.12,.054),(1.135,.024)],'paint',VINE,n=10)
        if not S.low:
            S.beam((6.397,0,.683),(6.522,0,.683),.137,'iron',ALU,sides=10)
            S.block(6.53,0,.731,.022,.035,.152,'iron',ZINC)
            S.block(6.563,0,.795,.069,.032,.031,'paint',DARK)
            S.beam((6.448,0,.686),(6.448,0,1.073),.017,'iron',ALU)
            S.block(0.,-.011,.458,.043,.022,.918,'paint',CHALK)
        # Strap at 0.914 m, ends at 1.07 m. Net sags toward the centre.
        def sag(t):return .914+.156*abs(t/6.398)**1.39
        points=span(-6.398,6.398,4 if S.low else 22)
        for a,b in zip(points,points[1:]):
            p,q=sag(a),sag(b)
            S.beam((a,0,p-.021),(b,0,q-.021),.024,'paint',WHITE,.056)
            if S.low:continue
            weave(S,[(a,0,.033),(b,0,.033),(b,0,q-.044),(a,0,p-.044)],
                    [(a,.033),(b,.033),(b,q-.044),(a,p-.044)],DARK,.043)
        if not S.low:S.block(0,0,.037,12.722,.014,.021,'matte',DARK)


def tennis(S):
    S.section('Tennis · Clos Christophe','Plateau bicolore et marquage des doubles')
    with S.local(D.T.x,D.T.y,0.,ang=D.T.angle):
        z=D.TENNIS_Z
        slab(S,D.TENNIS,z,.23,'mineral',(.387,.588,.54),above=0.)
        slab(S,D.TENNIS_LINK,D.LINK_GRADE,.22,'mineral',.89,above=0.)
        for k,(x,y) in enumerate(D.NETS):
            def mark(a,b,w=.055,h=.0052):
                line(S,(x+a[0],y+a[1]),(x+b[0],y+b[1]),z,w,0xF5EFE1,h)
            # The two courts differ visibly in age on the 20 cm aerial.
            tone=(.684,.351,.348) if k else (.636,.389,.395)
            verts=[(x+u,y+v,z+.0028)for u,v in Q.rect(-5.482,-11.876,5.482,11.876)]
            S.put(verts,[(0,1,2,3)],'mineral',tone)
            for s in (-1,1):
                mark((-5.49,s*11.885),(5.49,s*11.885),.093)
                mark((s*5.485,-11.875),(s*5.485,11.875))
                if not S.low:
                    mark((s*4.115,-11.879),(s*4.115,11.879),.052)
                    mark((-4.094,s*6.4),(4.094,s*6.4),.05)
                    mark((0,s*11.86),(0,s*11.713),.052)
            if not S.low:mark((0,-6.406),(0,6.406),.05)
        S.section('Tennis · Clos Christophe','Poteaux, tendeurs, bandes et filets')
        for x,y in D.NETS:net(S,x,y)
        S.section('Tennis · Clos Christophe','Clôture et ses deux portillons côté salle')
        for path in D.TENNIS_FENCES:enclosure(S,path,z)
        if not S.low:
            for x,y in D.TENNIS_BENCHES:bench(S,x,y,z,pi/2)
            for a,b in ((-2.67,-1.159),(.981,2.618)):
                for x in (a,b):
                    S.block(x,-18.295,z+1.437,.086,.093,2.954,'paint',VINE,.008)
                for h in (2.37,2.891):
                    S.block((a+b)*.5,-18.295,z+h,b-a,.066,.059,'paint',VINE)
                weave(S,[(a,-18.295,z+2.39),(b,-18.295,z+2.39),(b,-18.295,z+2.89),(a,-18.295,z+2.89)],
                      [(a,2.39),(b,2.39),(b,2.89),(a,2.89)],VINE)
                S.block(a,-18.28,z+1.021,.067,.152,.147,'iron',ZINC)
                S.block((a+b)*.5,-18.294,z+.013,b-a,.145,.045,'mineral',.761)
        for (x,y),(u,v) in zip(D.TENNIS,D.TENNIS[1:]+D.TENNIS[:1]):
            S.beam((x,y,z-.025),(u,v,z-.025),.113,'mineral',.745,.089)


def annex(S):
    S.section('Tennis · Clos Christophe','Annexe technique et auvent')
    with S.local(D.B.x,D.B.y,0.,ang=D.B.angle):
        box(S,26.498,33.782,13.473,17.549,88.446,91.637,'panel',(.88,.841,.74))
        roof=Q.rect(26.25,12.223,34.044,17.446)
        slab(S,roof,D.HUT_ROOF,.152,'sport',.51,above=0.)
        if S.low:return
        for a,b in zip(roof,roof[1:]+roof[:1]):
            S.beam((*a,Q.height(D.HUT_ROOF,*a)),(*b,Q.height(D.HUT_ROOF,*b)),.052,'iron',SOOT,.113)
        for x in (26.621,33.614):S.block(x,12.484,90.236,.106,.106,2.726,'paint',VINE)
        with S.local(30.125,17.546,ang=pi):
            ribbon(S,1.26,89.224,3.126,1.973,3,VINE,doors=True)
            ribbon(S,-1.959,90.221,1.761,.713,2,VINE)
        with S.local(30.125,13.469):
            ribbon(S,1.387,89.152,2.235,2.106,2,IVORY,doors=True)
            ribbon(S,-1.897,90.236,2.16,.727,3,IVORY)
        for x in (29.35,32.029):
            y=15.879
            z=Q.height(D.HUT_ROOF,x,y)
            S.block(x,y,z+.045,.639,.755,.201,'iron',ZINC)
            S.block(x,y,z+.165,.515,.627,.097,'glass',0xCCC5B3,.051)


def entry_canopy(S):
    # The perpendicularly pitched dormer is apparent in the scan. Its long
    # valley dies into the main roof at the intersection of the two pitches.
    profile=[(7.43,91.91),(9.011,93.198),(10.619,91.91)]
    S.prism([(7.43,91.71),(10.619,91.71),*profile[::-1]],-10.644,-5.071,'tray',.843,axis=1)
    for (x,z),(u,h) in zip(profile,profile[1:]):
        S.prism([(x,z-.127),(u,h-.127),(u,h+.027),(x,z+.027)],-10.981,-4.731,'tray',.976,axis=1)
        if not S.low:S.beam((x,-11.003,z-.048),(u,-11.003,h-.048),.061,'paint',IVORY,.134)
    with S.local(9.026,-10.203):
        ribbon(S,0,89.204,2.351,2.223,4,MARINE,doors=True)
        if S.low:return
        for x in (-1.467,1.467):
            S.block(x,-.29,90.529,.176,.627,2.817,'panel',.784,.045)
            S.block(x,-.291,89.284,.221,.687,.318,'mineral',.613,.042)
        S.block(0,-.489,91.656,3.138,.29,.444,'paint',VINE,.041,axis=1)
        sign(S,'LA JOYEUSE',0,-.647,91.517,2.749,.255,WHITE,thick=.099,gap=2.11)
        S.block(0,-.33,89.168,2.71,.594,.086,'mineral',.765,.026)
        S.block(1.919,-.031,90.376,.409,.084,.524,'paint',MARINE,.01)
        S.block(1.919,-.077,90.376,.319,.023,.417,'matte',IVORY,.01)
        sign(S,'BOULE',1.919,-.094,90.469,.236,.054,VINE,thick=.127)
        sign(S,'DE FORT',1.919,-.094,90.406,.24,.046,VINE,thick=.117)
        # A stylised double ring cut into the enamel notice.
        for rad,dx in [(.072,-.018),(.057,.014)]:
            pts=[(1.919+dx+rad*cos(t),-.094,90.283+.068*sin(t)) for t in span(0.,tau,16)]
            for a,b in zip(pts,pts[1:]):S.beam(a,b,.0067,'matte',VINE)


def joyeuse(S):
    with S.local(D.H.x,D.H.y,0.,ang=D.H.angle):
        S.section('La Joyeuse','Soubassement et pignons')
        slab(S,D.APRON,D.ENTRY,.26,'mineral',.827,above=0.)
        box(S,-24.19,24.223,-10.186,10.258,87.686,90.043,'panel',(.891,.876,.797))
        S.prism([(-10.173,90.009),(10.246,90.009),(10.246,91.992),(-.024,94.08),(-10.173,92.038)],
                -24.171,24.211,'tray',(.858,.883,.928),axis=0)
        # True dual pitch and offset eaves. Use a simple continuous section
        # through each half of the steel deck for correct glancing highlights.
        S.section('La Joyeuse','Bac acier, lanterneaux et ventilations')
        peak=94.164
        for side,y in ((-1,-10.68),(1,10.55)):
            h=peak-.19977*abs(y)
            S.prism([(0,peak-.146),(y,h-.146),(y,h),(0,peak)],
                    -24.773,24.465,'tray',.993,axis=0)
            S.block(-.155,y,h-.051,49.34,.173,.172,'iron',ZINC)
            if S.low:continue
            for x in (-24.798,24.481):
                S.beam((x,0,peak-.067),(x,y,h-.067),.058,'paint',IVORY,.192)
            # Closed seam at the tops of the roof sheets.
            for x in span(-24.671,24.212,37):
                if side<0 and 7.23<x<10.85:continue
                S.beam((x,0,peak+.013),(x,y,h+.013),.028,'iron',ZINC,.028)
            for x in (-15.479,14.125):
                t=5.373*side
                z=peak-.19977*abs(t)
                for dx,dy,dz,off,mat,col in [(1.739,1.806,.151,.02,'iron',ZINC),(1.341,1.473,.11,.142,'glass',0xB8BDBB)]:
                    S.block(x,t,z+off+.19977*abs(t),dx,dy,dz,mat,col,.04,skew=-side*.19977)
                S.beam((x-.013,t-.73,z+.23+.146*side),(x-.013,t+.73,z+.23-.146*side),.054,'iron',ZINC)
        S.block(-.157,0.,peak-.021,49.271,.398,.126,'iron',0xBFC4BD,.026,axis=0)
        S.block(4.055,-.81,94.417,1.223,1.099,1.212,'iron',ZINC,.074)
        S.block(4.055,-.81,95.069,1.483,1.397,.151,'paint',0xCACECB,.073)
        if not S.low:
            for i in range(4):
                S.block(4.055,-.81,94.529+.115*i,1.273,1.162,.063,'iron',SOOT)
            for x in (11.,16.12,22.03):
                y=1.37
                z=peak-.19977*abs(y)
                S.lathe(x,y,[(z-.101,.213),(z+.086,.213),(z+.101,.162),
                            (z+.361,.162),(z+.378,.235),(z+.432,.233),(z+.509,.071)],'iron',SOOT,n=10)
        S.section('La Joyeuse','Portail et marquise')
        entry_canopy(S)
        S.section('La Joyeuse','Longs pans, accès de service et descentes')
        for side in (-1,1):
            y=-10.182 if side<0 else 10.256
            with S.local(0.,y,ang=pi if side>0 else 0.):
                S.block(0.,-.033,90.036,48.399,.136,.083,'iron',ZINC)
                for x in ((-19.289,-14.316,-6.741,16.554)if side<0 else(-18.672,1.971,15.132)):
                    ribbon(S,x,90.683,3.147,.844,4,IVORY,louver=True)
                if side>0:ribbon(S,-8.924,89.164,1.817,2.093,2,MARINE,doors=True)
                if S.low:continue
                for x in (-23.921,-10.492,6.642,23.857):
                    gutter(S,x,-.113,88.954,91.954,ZINC,.129)
                    d=-.371 if side<0 else -.252
                    S.beam((x,-.114,91.74),(x,d,91.981),.129,'iron',ZINC,sides=6)
                for x in span(-23.66,23.67,12):
                    if side<0 and abs(x-9)<1.9:continue
                    S.block(x,-.028,89.503,.026,.033,1.014,'matte',0x918E7F)
        for x,yaw in ((-24.198,-pi/2),(24.223,pi/2)):
            with S.local(x,0.,ang=yaw):
                for a in (-6.771,6.759):ribbon(S,a,90.415,3.002,.995,4,IVORY,louver=True)
                if x>0:ribbon(S,-.509,89.183,2.521,2.375,4,MARINE,doors=True)
                for t in (-10.163,10.163):
                    S.block(t,-.027,91.068,.152,.092,2.097,'paint',IVORY)
                if S.low:continue
                S.block(0,-.019,92.544,1.129,.129,.639,'matte',SOOT)
                for h in span(92.28,92.835,6):S.block(0,-.103,h,1.142,.092,.043,'iron',ALU)
                S.block(0,-.014,90.046,20.428,.106,.075,'iron',ALU)


def build(label,low):
    anchor=D.ANCHORS[label]
    S=Scene(label,low)
    with S.local(-anchor[0],-anchor[1],-anchor[2]):
        if label=='sports':
            joyeuse(S)
            annex(S)
            tennis(S)
        else:
            from landmarks_stade import riverside
            riverside(S)
    return S.write({'local_origin_ENU':anchor,'BD_TOPO_ids':['batiment.'+str(i) for i in D.COVERED[label]],
        'name':'Société La Joyeuse et courts du Clos Christophe' if label=='sports' else 'Stades Pichard-Goujon et Rivery Santerre',
        'orientation':'Blender X east, Y north, Z up, metres',
        'sources':'BD TOPO, LiDAR HD 2023-02-08, orthophotography, municipal inventory and sports club photographs',
        'estimates':'Fenestration outside photographs, colours, signage size, detail hardware, net curvature, gate openings, obscured fixtures and markings'})


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for label in ('sports','stade'):
        if any(a in args for a in ('--sports','--stade')) and '--'+label not in args:continue
        for low in (False,True):
            if low and '--hero-only' in args:continue
            if not low and '--lod-only' in args:continue
            build(label,low)
