"""Two split-level houses at opposite ends of the first bend.

The pair has a common section, reversed on the second plot. Absolute
façade extents, roof breaks and annexes have separate survey control.
"""
from pavillon import *

def shed(S):
    # Low, nearly flat wrap-around roof over a garden extension.
    x0=-.298;x1=6.112;y0=4.539;y1=8.678
    S.section('07 · Extension','Véranda du jardin · chéneau et montants')
    S.obstacle(x0,x1,y0,y1,-.529,3.951,'Véranda')
    S.block(2.907,6.607,.342,6.433,4.244,1.551,'crepi',0xf3ebd6)
    S.block(2.907,6.607,1.119,6.512,4.336,.106,'beton',.883)
    for a,b in [((x0,y0),(x0,y1)),((x0,y1),(x1,y1)),((x1,y1),(x1,y0))]:
        with S.edge(a,b) as length:
            n=round(length/.824)
            S.slab(length/2,0,2.273,length,2.234,0x4c6066,'glass',.54)
            S.block(length/2,0,3.365,length,.15,.115,'paint',0x727879)
            for i in range(n+1):
                S.block(length*i/n,0,2.237,.058,.11,2.231,'paint',0xb7bbb4)
    for i in range(10):
        x=x0-.066+i*.655
        S.quad((x,y0,4.023),(x+.65,y0,4.023),(x+.65,y1+.107,3.408),(x,y1+.107,3.408),'iron',0x747a75)
        S.beam((x,y0,4.02),(x,y1+.107,3.42),.047,'iron',0x55574e)
    for i in (x0,x1):
        S.prism([(y0,3.334),(y1,3.334),(y1,3.392),(y0,4.02)],i-.043,i+.038,'paint',ZINC,0)
    S.block(2.907,8.802,3.37,6.598,.151,.117,'iron',0x848786)

def entree(S,x,y,z):
    bay=(x,z,.971,2.154)
    S.door(bay,y,0x2b3134,False)
    if S.low:return
    # Crescent of frosted glass in the dark door leaf.
    for i in range(18):
        t=i/18;t1=(i+1)/18
        def arc(t,s):return (x+.285-(.422+s*.133)*sin(t*pi),y+.122,z+.273+t*1.64)
        band=[arc(t,0),arc(t,1),arc(t1,1),arc(t1,0)]
        S.panel3(band[1:] if i==0 else band[:3] if i==17 else band,'glass',0x939fa1)
        S.beam(arc(t,1.48),arc(t1,1.48),.013,'iron',0xa8aaa6)
    S.strip(x+.378,y+.051,z+1.116,.038,.851,0x999e9d,'iron',.051)

def cote(S,L,R,front,ridge,rear,high,low,split,west):
    S.section('06 · Pignons','Deux niveaux · travées de la rue')
    P=.705 if west else .704
    creme=0xfff9e3 if west else 0xf6f5eb
    A=(split,R) if west else (L,split)
    B=(L,split) if west else (split,R)
    f=front;b=rear
    S.obstacle(L,R,f,b,-.837,high,'Pavillon')
    for peak,(l,r),upper in [(high,A,True),(low,B,False)]:
        eave=peak-abs(f-ridge)*P
        back=peak-abs(b-ridge)*P
        x=(l+r)/2
        S.gables(l,r,f,b,-.843,min(eave,back)-.026,creme)
        if upper:
            bays=[(x+s*1.557,2.996 if west else 2.954,1.365,1.718) for s in (-1,1)]
            garage=(x+.756 if west else x-.339,.032 if west else -.047,2.61,2.186)
            S.envelope(l,r,f,-.811,eave-.024,bays+[garage],'crepi',creme)
            S.garage_section(garage,f,0xbec5c8 if west else 0xd7d8d1)
            for i,window in enumerate(bays):
                S.window(window,f,0x422f28,2,-1 if west else (1 if i==0 else .094),curtain=0xd7d0bc)
                S.volet(window,f,0xe3e1dc)
                if not S.low:
                    a,z,w,h=window
                    S.block(a,f-.026,z+.064,w+.041,.055,.047,'iron',0x342d2a)
                    S.block(a,f-.025,z+.197,w+.063,.038,.04,'iron',0x40342e)
            S.jardin_arriere(l,r,b,-.702,back-.032,
                [(-x-1.534,2.899,1.55,1.651),(-x+1.354,3.25,1.44,1.285),(-x+1.348,1.052,1.334,.606)],
                creme,0x675246,blind=.322)
        else:
            d=x+(1.966 if west else -1.96)
            wide=(x-1.326 if west else x+1.376,1.106,2.387,2.237)
            S.envelope(l,r,f,-.765,eave-.014,[wide,(d,1.143,.971,2.154)],'crepi',creme)
            S.window(wide,f,0x705646,3,-1 if west else .082,sill=False)
            if west:
                S.volet(wide,f,0xf4f3ea,False,False,True)
                for s in (-1,1):
                    S.strip(wide[0]+s*.597,f+.002,2.245,.014,2.19,0xadada5)
            entree(S,d,f,1.143)
            S.jardin_arriere(l,r,b,-.782,back-.034,[(-x-1.364,1.05,1.629,2.165),(-x+1.514,1.839,1.385,1.284)],creme,0x6a4840)
            S.block(d,f-.588,.428,2.033,1.272,1.413,'beton',.899)
            S.floor(rectangle(d-1.02,d+1.018,f-1.222,f),1.136)
            S.stair(d-.878,d+.878,f-2.309,f-1.221,.447,1.136,4,c=.795,foot=.337)
            for s in (-1,1):
                S.railing((d+s*.975,f-1.231),(d+s*.975,f),1.135,.895,0x454947)
        # One gable rises above the plane of the adjoining wing.
        S.saddle(l,r,f,ridge,b,peak,P,0xeac7aa if west else 0xead8ca,
                 edge=.107 if upper else .126,over=.435 if upper else .879,crest=0x985938)
        u=ridge-1.15
        S.ridgevent(x,u,peak-1.15*P,P)
        g=l+.09 if l==L else r-.09
        S.pipe(g,f,-.094,eave-(.435 if upper else .879)*P,.411 if upper else .884,0xada99f)
    if west:
        S.aerial(-6.238,-.074,7.103,1.393)
        S.flue(-5.788,.126,7.847,6.648,.664,.49,0xdecfbd,1)
    else:
        S.aerial(-6.703,.309,8.033,2.319)
        S.flue(4.713,-.147,8.408,5.888,.689,.583,0xdedbc3,2)
    S.section('06 · Pignons','Pignon percé · tableaux et descentes')
    side=L if west else R
    with S.local(side,ridge,0,-pi/2 if west else pi/2):
        for u in (-.937,.937):
            q=(u,4.448,1.098,1.467)
            # Secondary frame fitted over the gable return.
            S.slab(u,-.011,5.182,1.224,1.552,0x999890,'crepi')
            S.window(q,-.218,0x413730,2,-1,curtain=0xbeb9b5)
            S.frame(u,-.143,4.413,1.191,1.556,.046,.179,0xece6d5,'crepi')
            S.block(u,-.091,4.414,1.219,.263,.084,'beton',.904)
    if west and not S.low:
        # Gable-mounted circular antenna, brackets and cable.
        with S.local(L,5.51,0,-pi/2):
            S.beam((2.797,.012,4.193),(2.797,-.689,4.193),.048,'iron',ZINC,sides=8)
            S.beam((2.797,-.632,4.168),(2.797,-.632,4.751),.051,'iron',ZINC,sides=7)
            verts=[(2.797,-.562,4.739)]
            for j in range(24):
                t=tau*j/24
                verts.append((2.797+.43*cos(t),-.673+.172*cos(t)+.112*sin(t),4.739+.437*sin(t)))
            S.put(verts,[(0,i+1,(i+1)%24+1) for i in range(24)],'paint',0xa5aaa9,smooth=range(24))
            S.beam((2.797,-.689,4.329),(2.933,-1.082,4.606),.021,'iron',0x3e4343)
            S.block(2.944,-1.082,4.614,.082,.108,.078,'iron',0x353639)
            S.curve([(2.81,4.208),(3.262,4.046),(3.984,4.089),(4.743,4.142),(5.697,4.318),(5.73,6.955)],-.028,.017,0x37382f)

def jardin_ouest(S):
    S.section('08 · Angle Racan','Muret courbe · chemin et clôtures')
    curve=[(-18.929,-4.01),(-17.881,-7.156),(-16.009,-9.871),(-13.182,-11.451),(-10.716,-12.117),(-3.13,-12.417)]
    S.zone(curve+[(14.058,-12.957),(13.952,8.448),(-13.823,15.85)])
    # Close the thin wedge at the outer edge of the Racan footway.
    edge=[(-20.053,-4.101),(-18.702,-7.715),(-16.469,-10.567),(-13.389,-12.152),(-10.716,-12.877),(-3.13,-13.091)]
    for a,b,q,r in zip(curve,curve[1:],edge,edge[1:]):
        S.surface(q,r,b,a,'beton',.603,.018,dist=.242)
    S.frontage(curve,.053,.588,.605,0x848582)
    S.frontage([(-18.929,-4.01),(-16.518,5.541),(-14.073,15.633)],.141,.559,.606,0x85837b)
    S.frontage([(-1.844,-12.458),(3.896,-12.666)],-.025,.628,.606,0x858480)
    S.frontage([(7.013,-12.739),(14.038,-12.818)],-.117,.637,.624,0x888683)
    S.band_gate(-3.144,-1.835,-12.445,.121,1.097,0x7d7e79)
    # Large grey vehicle gate and capping, each picket individually cut.
    S.band_gate(3.886,7.004,-12.714,-.083,1.246,0x888884)
    S.block(-2.486,-12.489,.014,1.151,.434,.236,'beton',.837)
    S.floor(rectangle(-3.071,-1.895,-12.706,-12.29),.132)
    S.meter(1.539,-12.603,.184,.491,.529)
    S.meter(2.139,-12.628,.17,.502,.536)
    S.postbox(-1.517,-12.562,.557,0x89847a)
    S.surface((3.725,-13.084),(7.231,-13.139),(5.989,-4.767),(2.692,-4.767),'beton',.678,.052)
    S.walk((-2.534,-12.513),(-1.032,-8.746),1.091,c=.919,rise=.064)
    S.walk((-1.032,-8.745),(-.923,-7.026),1.23,c=.917,rise=.064)
    S.lawn(-10.48,2.85,-12.31,-4.813)
    S.lawn(7.401,13.933,-12.753,-4.724)
    S.lawn(-13.715,-6.11,-10.699,9.12)
    S.plaque(-13.376,-11.617,.097,-.397,'Allée','du Champ de la Motte',.652,.303)
    S.candela(-6.557,-12.574,.052,4.027)
    # End panel on the shared plot line, turning back into the garden.
    S.screen((14.039,-12.816),(14.169,-3.598),.001,1.37,0x446156,wire=True)
    S.screen((14.169,-3.598),(13.91,8.45),.148,1.435,0x47604c,wire=True)
    S.hedge((13.227,-6.28),(13.296,7.645),.143,1.826,1.248,0xc0c298)
    S.hedge((-18.077,-2.433),(-14.115,14.18),.231,1.673,1.22,0xc1dbaf)
    S.section('08 · Angle Racan','Cyprès, rosiers et troènes')
    for x,y,r,h,clr,shape in [
        (.171,-6.508,.539,5.688,0x99a982,2),(-2.11,-9.382,.612,3.088,(1.86,1.361,.237),2),
        (-7.611,-6.22,.574,5.143,0xa0ba91,2),(-3.694,-7.115,1.118,1.164,0xc2cc8e,1),
        (1.775,-9.621,1.226,2.173,0xd7de8e,1),(-6.879,-10.34,1.156,1.113,0xeed573,1),
        (-8.413,-10.724,1.31,1.532,0xcdbb5c,0),(-9.894,-10.113,1.064,1.201,0xdb8775,1),
        (-11.118,-9.819,1.233,1.086,0xc68364,1),(-14.403,-7.807,1.528,1.7,0xb29f71,0),
        (8.57,-5.43,1.047,1.737,0xb8c083,0),(11.724,-4.231,1.411,2.844,0xadc994,1),
        (-12.463,4.636,1.565,3.709,0x9dab71,1),(-8.013,3.235,.911,2.875,0xa7c194,2)]:
        S.shrub(x,y,S.terrain(x,y)-.052,r,h,clr,shape)
    for x,y,z in [(-6.014,-9.926,.182),(-4.023,-11.076,.248),(-.624,-11.38,.184)]:
        S.rose(x,y,z,1.731,0xe8dfce,.368)
    for i in range(5):S.rose(-8.61-.36*i,-8.831+.565*i,.221,1.009,0xb83633)
    S.shrub(-4.326,-10.005,.183,1.216,1.826,0xf4eeaf,1,True)
    S.shrub(-5.511,-10.865,.193,1.034,1.569,0xc0c771,1,True)
    S.tree(-10.71,7.139,.367,4.382,2.213)
    S.tree(-16.83,-1.83,.429,2.743,1.529)
    S.tree(10.731,3.289,.418,4.393,2.16)
    S.hedge((-5.831,-6.763),(-3.171,-6.786),.387,.782,.572,0xccdba4)
    for j in range(3):
        S.hedge((.201,-6.67-j*.718),(1.736,-6.657-j*.718),.211,1.186-j*.227,.566,0xd59859)

def west(S):
    with S.house([328647],121.9,-636.955,87.,28.927039):
        cote(S,-6.184,7.062,-4.858,-.245,4.143,8.255,7.364,.406,True)
        jardin_ouest(S)

def palmier(S,x,y,z,h=3.498):
    S.lathe(x,y,[(z,.253),(z+.21,.181),(z+h*.723,.163),(z+h*.89,.224),(z+h,.132)],'oak',0xbe926a,11)
    if S.low:
        S.lathe(x,y,[(z+h-.674,.861),(z+h-.066,1.37),(z+h+.876,.68),(z+h+1.153,.203)],'hedge',0xcddb8f,9)
        return
    for j in range(32):
        t=j*2.39996323
        u=cos(t);v=sin(t)
        k=j/31
        col=mix(0xc8ab59,0x617938,min(1,k*2.384))
        t1=h-.95+k*1.1;length=S.rng.uniform(.512,.9)
        rise=1.94*k-.653
        r0=.226
        a=(x+u*r0,y+v*r0,z+t1)
        b=(x+u*length,y+v*length,z+t1+rise*.572)
        S.beam(a,b,.037,'matte',mod(col,.864))
        # Pleated fan leaves. Width contracts near the tip of each leaflet.
        for i in range(-9,10):
            ang=i*.124
            r=S.rng.uniform(.667,1.)
            def pt(frac,offset):
                w=ang+offset
                U=cos(w);V=sin(w)
                step=r*frac
                dx=U*(1.-abs(rise)*.315)
                return (b[0]+step*(u*dx-v*V),b[1]+step*(v*dx+u*V),b[2]+step*(U*rise*.774+.092-.327*frac*frac))
            mid=pt(1,0)
            for s in (-1,1):
                k0=pt(.731,.062*s)
                S.panel3([b,k0,mid],'matte',mod(col,.79 if s<0 else 1.21))
    S.obstacle(x-.159,x+.159,y-.165,y+.165,z,z+h,'Palmier')

def epicea(S,x,y,z,h=9.318,r=1.664):
    S.lathe(x,y,[(z,.237),(z+.206,.162),(z+h*.596,.091),(z+h*.971,.023)],'oak',0x967451,9)
    S.obstacle(x-.139,x+.138,y-.142,y+.144,z,z+h*.7,'Épicéa')
    tone=(.46,.812,1.74)
    for k in range(15):
        t=k/15;u=h*(.113+.86*t);b=z+u
        a=r*(1.-t*.882)*(.872+.159*cos(k*2.7))
        S.lathe(x,y,[(b-.35*a,.25*a),(b-.18*a,.743*a),(b+.35*a,.453*a),(b+.77*a,.049*a)],'hedge',mod(tone,.76+t*.195),9)
        if S.low:continue
        for j in range(6):
            ang=j*.999+k*2.36
            l=a*S.rng.uniform(.843,1.169)
            X=x+cos(ang)*l;Y=y+sin(ang)*l
            c=b-l*.393
            S.beam((x,y,b),(X,Y,c),.025,'oak',0x735640)
            for i in range(6):
                m=.334+.136*i
                S.foliage(lin(x,X,m),lin(y,Y,m),lin(b,c,m)-.305,.642,.617,ang+.477*i,.188,mod(tone,.81+.223*m))
    S.foliage(x,y,z+h-.478,.396,.605,0,.032,tone)

def cote_milieu(S):
    S.section('07 · Extension','Épicéa · palmier et végétation de bordure')
    S.zone([(-9.784,-14.784),(.573,-13.328),(10.518,-12.493),(9.198,12.113),(-13.46,12.77)])
    epicea(S,3.319,-7.43,.271,9.366,1.504)
    palmier(S,4.527,-9.207,.126,3.586)
    S.tree(-7.081,-7.115,.218,6.476,2.184)
    S.tree(7.617,5.512,.237,5.58,2.413)
    S.hedge((-9.152,-13.948),(-5.973,-13.509),-.117,2.168,1.138,0xbbd985)
    S.hedge((-1.818,-13.062),(2.494,-12.522),-.134,2.433,1.04,0xc3e19a)
    S.hedge((4.351,-12.449),(9.911,-12.014),-.071,2.193,1.006,0xc8e39f)
    S.hedge((9.915,-12.133),(8.941,6.646),-.084,2.076,.995,0xd4e19a)
    S.screen((10.491,-12.483),(9.346,8.083),-.096,1.484,0x56614c,wire=True)
    for x,y,r,h,clr in [(-7.75,-5.27,1.196,2.296,0xa5cc6d),(.021,-7.711,1.161,1.875,0xa6c271),
                         (5.516,-5.96,.687,1.137,0xe6e895),(-1.009,-6.216,.749,1.622,0xbed585),
                         (8.05,-9.159,1.134,2.167,0xa1c575),(6.675,-2.628,1.154,2.293,0xc2cc93),
                         (-2.384,-11.815,.684,1.033,0x98b063)]:
        S.shrub(x,y,S.terrain(x,y)-.032,r,h,clr)
    S.section('07 · Extension','Portails graphite · muret de parement')
    color=0x465059
    def gate(p,q):
        with S.edge(p,q) as w:
            S.band_gate(0,w,0,-.074,1.372,color,'slat',False)
            for U in (0,w):
                S.gate_post(U,0,-.083,1.564,.295,0xece9db)
                if not S.low:
                    for i in range(1,10):
                        S.slab(U,-.151,i*.154-.074,.29,.008,0xb8b3a5)
                        S.slab(U+.044*(-1)**i,-.152,i*.154-.147,.009,.146,0xc5c3bb)
            if S.low:return
            n=1 if w<2.1 else 2
            for i in range(n):
                xx=.172+(i+.5)*(w-.346)/n;ww=(w-.346)/n
                for j in range(5):S.slab(xx,-.036,.205+j*.217,ww-.19,.015,0xadb0ae,'iron')
                S.block(xx+(.112-ww*.5)*(1 if i==1 or n==1 else -1),-.093,.798,.027,.039,.693,'iron',0xc6c7bf)
    gate((-5.742,-14.197),(-2.082,-13.745))
    gate((2.837,-13.195),(4.084,-13.089))
    for a,b in [((-9.726,-14.736),(-5.741,-14.198)),((-2.082,-13.745),(2.837,-13.195)),
                ((4.084,-13.089),(10.519,-12.526))]:
        S.frontage([a,b],-.113,.55,0.)
    S.postbox(2.437,-13.15,.867,0x494e4e)
    S.surface((-5.739,-14.444),(-1.999,-14.032),(-1.86,-4.47),(-5.631,-4.47),'beton',.681,.055)
    S.walk((3.409,-13.451),(1.052,-6.651),1.032,c=.663,rise=.059)
    S.lawn(-1.825,9.48,-12.52,-4.468)
    S.lawn(-9.776,-5.718,-13.992,-4.526)

def middle(S):
    with S.house([328691,328690],179.039928,-665.742542,86.8,15.370607):
        cote(S,-6.782,6.578,-4.501,.237,4.623,8.312,7.416,-.062,False)
        shed(S)
        cote_milieu(S)
