"""Langeais · pignon du 37 ter, virage de Racan et cour à l'arrière du 18.

Survey metres, first edge left to right from the street. See docs/boyer-ouest.md
for the party-wall adjustment and the distinction between the hotel and its court.
"""
from pathlib import Path
import math
import sys
import json

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, rectangle, mod, tint, sin, cos, pi

HOUSES={
    'atelier':(328853,46.2097,[(167,-270.105),(166.1,-277.005),(152.6,-275.105),
        (152.7,-273.705),(152.9,-272.805),(153.1,-270.605),(153.2,-269.605),
        (153.3,-268.305),(161.3,-269.305)]),
    'fougeray':(328854,47.4998,[(166.3,-277.905),(173.7,-278.205),(173.3,-284.405),
        (166.9,-284.405),(165,-284.305),(165.1,-283.205),(155.6,-282.805),
        (156,-279.705),(154.1,-279.505),(154.4,-276.605)]),
    'racan':(328855,45.968,[(177.2,-279.705),(175.7,-289.205),(175,-291.605),
        (166.1,-292.505),(166.9,-284.405),(173.3,-284.405),(173.7,-278.205),
        (176.1,-278.305)]),
    # Leave the pre-existing hotel sill and straightened return in place.
    'cour':(25205356,45.7543,[(232.2,-264.005),(226.46,-262.95267),(227.2,-258.92333),
        (228.9,-259.305),(230.2,-251.605),(236.5,-252.705),(235.8,-256.705),
        (233.5,-257.905)])
}
BAKU=json.loads(Path(__file__).with_name('baku').joinpath('boyer_ouest.json').read_bytes())
EAVES={'atelier':4.52,'fougeray':8.29,'racan':12.176,'cour':2.824}
PEAK={'atelier':9.57,'fougeray':10.41,'racan':14.58,'cour':4.124}
BASE={'atelier':-.58,'fougeray':-1.82,'racan':-.62,'cour':-1.65}
SLATE=(.87,.88,.935)
INK=0x2a292c
PAPER=0xf6edd8
TEAL=0x314f53
OAK=0x917156


def facade(S,key):
    """Preserve the recalc_normals winding and apply metric material patina."""
    for part in BAKU[key]:
        mat=part['mat']
        pts=list(zip(*[iter(part['verts'])]*3))
        col=tint(part['col'])
        if mat in ('mineral','stone','crepi'):
            col=mod(col,{'mineral':(1.41,1.58,1.87),'stone':(1.32,1.47,1.74),
                         'crepi':(1.16,1.19,1.26)}[mat])
        def shade(x,y,z):
            if mat=='lampes':return 1.
            if mat=='glass':return .71+.51*((z+.17)%3)/3
            reveal=1.-.38*min(1,max(0,y*3.1))
            fleck=.976+.024*sin(7*x+1.6*sin(z*3.7))
            foot=.73+.27*min(1,max(0,(z+.13)*.75))
            return foot*fleck*reveal
        S.put(pts,part['faces'],mat,col,vary=shade)
    S.part.finish(preserve_winding=True)


def skin(S,a,b,base,c=.92):
    S.quad((*a[:2],base),(*b[:2],base),b,a,'stone',[mod(c,.57),mod(c,.57),tint(c),tint(c)])


def stack(S,x,y,top,w,d):
    S.block(x,y,top-1.841,w,d,3.254,'stone',.738)
    S.block(x,y,top-.283,w+.073,d+.077,.163,'paint',0x925941)
    S.block(x,y,top-.199,w+.133,d+.116,.059,'mineral',.89)
    if S.low:return
    for s in (-1,1):
        S.lathe(x+s*w*.221,y,[(top-.18,.108),(top-.064,.094),(top-.051,.112),(top,.11)],
                'paint',0x965c42,n=9)


def roof(S,key,ring):
    """Ruled slate planes and stepped wings through the LiDAR sections."""
    h=EAVES[key]
    base=BASE[key]
    def points(heights):return [(*a,k) for a,k in zip(ring,heights)]
    def close(path,bottom=base):
        for a,b in zip(path,path[1:]):skin(S,a,b,bottom)
    def split(a,b,t,z):
        return (a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z)
    if key=='atelier':
        p=points([h,h,4.54,6.716,8.143,7.891,6.364,4.475,4.49])
        a=(3.55,0,9.57)
        b=split(p[4],p[5],.46,9.58)
        close([p[1],*p[2:5],b,*p[5:],p[0]])
        faces=[[p[0],a,b,*p[5:]],[a,*p[1:5],b]]
        # Small shed dormer on the southern pitch, above the alley.
        with S.local(.265,9.112,4.734,-pi/2):
            S.prism([(0,0),(1.651,1.903),(1.651,2.302),(0,1.877)],-.671,.671,'slate',.86,0)
            S.prism([(-.18,1.765),(1.841,2.286),(1.841,2.393),(-.18,1.872)],-.782,.782,'slate',.964,0)
            S.block(0,.027,1.054,1.31,.104,1.628,'mineral',.915)
            S.vitrage(0,-.076,.465,.913,1.117,cols=2,rows=2)
        stacks=[(4.62,3.54,9.107,.523,.577)]
    elif key=='fougeray':
        p=points([3.29,h,8.551,5.963,5.714,6.098,7.251,5.272,5.26,4.154])
        l=(2.052,0,h)
        r=split(p[3],p[2],.143,8.383)
        a=(1.919,3.14,10.384)
        b=split(p[1],p[2],.562,10.41)
        m=(*l[:2],3.29)
        n=(*r[:2],5.963)
        valley=(-3.407,2.784,4.19)
        join=(-3.309,5.348,6.023)
        foot=split(p[9],p[0],.737,3.29)
        # Shared walls are closed by Racan. Only model the exposed gable
        # and a recessed upper return above the low western outbuilding.
        close([n,*p[3:],foot,p[0]])
        S.panel3([m,l,a,r,n],'stone',.901)
        S.panel3([(r[0],r[1]-.027,5.936),(p[2][0],p[2][1]-.027,5.936),
                  (p[2][0],p[2][1]-.027,8.551),(r[0],r[1]-.027,8.383)],'stone',.866)
        faces=[[l,p[1],b,a],[a,b,p[2],r],[p[0],m,n,p[3],p[4],p[5],join,valley,foot],
               [foot,valley,p[7],p[8],p[9]],[valley,join,p[6],p[7]]]
        stacks=[(-3.26,3.91,8.421,.533,.87),(-7.321,.389,6.81,.719,.481)]
    elif key=='racan':
        p=points([h,h,12.41,7.148,7.15,13.63,13.31,12.102])
        a=(-.318,2.12,14.58)
        b=(9.604,1.997,14.46)
        q=split(p[2],p[3],.527,12.097)
        t=split(p[4],p[5],.585,12.04)
        u=(*q[:2],8.467)
        v=(*t[:2],8.32)
        close([p[1],p[2],q])
        close([u,p[3],p[4],v])
        close([t,p[5],p[6],p[7],p[0]])
        S.panel3([q,t,v,u],'stone',.87)
        faces=[[p[0],p[1],b,a],[p[1],p[2],b],[p[2],q,b],[q,t,p[5],p[6],a,b],
               [p[6],p[7],a],[p[7],p[0],a],[u,p[3],p[4],v]]
        stacks=[(.837,3.026,15.843,1.209,.719),(10.744,4.408,14.58,1.093,.611)]
    else:
        p=points([h,h,2.398,2.393,1.561,2.624,2.64,3.056])
        a=split(p[7],p[0],.727,4.124)
        b=split(p[1],p[2],.425,4.063)
        shoulder=split(p[7],p[0],.312,2.171)
        l=split(p[3],p[4],.157,2.691)
        r=split(p[6],p[7],.349,3.571)
        lm=(*l[:2],1.561)
        rm=(*r[:2],2.543)
        close([p[1],b,p[2],p[3],l])
        close([lm,*p[4:7],rm])
        close([r,p[7],shoulder,a,p[0]])
        S.panel3([l,r,rm,lm],'stone',.796)
        faces=[[p[0],p[1],b,a],[a,b,p[2],p[3],shoulder],[shoulder,p[3],l,r,p[7]],
               [lm,p[4],p[5],p[6],rm]]
        stacks=[(-1.35,7.837,4.287,.893,.64)]
    for face in faces:S.panel3(face,'slate',SLATE)
    S.beam(a,b,.083,'iron',0x727379,sides=7)
    for args in stacks:stack(S,*args)


def silhouette(S,key,w):
    h=EAVES[key]
    if key=='fougeray':
        S.stripwall(0,2.052,0,-.62,3.29,'stone')
        S.stripwall(2.052,w,0,BASE[key],h,'stone')
        for x in (3.398,5.98):
            for z in (.86,3.823,6.794):S.slab(x,-.018,z,1.171,1.834,0x414446)
        S.block(5.98,-.337,2.79,1.956,.863,.179,'mineral',.85)
        return
    S.stripwall(0,w,0,BASE[key],h,'stone')
    if key=='racan':
        for x,z in [(3.796,2.725),(3.796,6.123),(3.796,9.94),(7.31,4.931),(7.31,8.26)]:
            S.slab(x,-.018,z,1.156,1.806,0x374245)
        return
    if key=='atelier':
        S.prism([(0,h),(w,h),(3.55,9.57)],0,.311,'crepi',.967,1)
        S.slab(3.55,-.019,5.227,.849,1.38,0x635c51)
        S.block(3.55,-.069,3.791,4.43,.166,.91,'paint',0x967965)
        S.slab(3.55,-.175,3.791,4.239,.761,0xead8bd)
        S.slab(3.55,-.025,1.887,4.144,2.23,0x514539)
    else:
        S.block(2.828,-.141,2.446,4.611,.311,.464,'paint',0x787e8b)
        S.slab(2.828,-.041,1.123,4.14,2.151,0x474440)


def room(S,atelier):
    """Single-sided glazing with an opaque five-sided room behind it."""
    x,b,h=(3.55,.76,2.25) if atelier else (2.828,.043,2.154)
    w=4.14
    half=2.108 if atelier else 2.31
    S.obstacle(x-half,x+half,-.201,.021,b-.182,b+h+.131,'Devanture')
    if S.low:return
    S.section('Place Léon Boyer','Salle · Vitrage')
    for s in [-1,0,1]:
        low=.37 if s else .11
        S.slab(x+s*1.288,.018,b+(h+low)/2,1.552 if s else .994,h-low,0x778893,'vitrine')
    S.part.finish(preserve_winding=True)
    S.section('Place Léon Boyer','Salle · Tables et appliques' if atelier else 'Cour · Comptoir')
    # Keep the rear face within 2.7 m of the glazing. PracticalSurvey uses it
    # to distinguish the outward directions of these separate rooms.
    S.block(x,2.731,b+h/2,w+.198,.152,h+.15,'piece',0x574639 if atelier else 0x71624a)
    S.block(x,1.417,b-.047,w+.176,2.883,.102,'piece',0x846650)
    S.block(x,1.412,b+h+.022,w+.187,2.862,.105,'piece',0x373437)
    for s in [-1,1]:
        S.block(x+s*2.114,1.405,b+h/2,.095,2.861,h+.064,'piece',0xbea588)
        for v in (.743,2.174):
            u=x+s*1.984
            S.block(u,v,b+1.93,.208,.089,.092,'iron',INK)
            S.lathe(u-s*.094,v,[(b+1.746,.028),(b+1.797,.063),(b+1.861,.043),(b+1.902,.022)],
                    'lampes',0xffda94,n=8)
        u=x+s*1.271
        S.block(u,1.014,b+.784,.963,.732,.057,'piece',0xcda879,ch=.014)
        S.block(u,1.014,b+.392,.088,.106,.768,'iron',INK)
        for t in [-1,1]:
            S.block(u+t*.244,1.016,b+.823,.191,.29,.014,'matte',0xe8c642 if atelier else PAPER)
            S.lathe(u+t*.234,1.232,[(b+.814,.047),(b+.929,.052)],'glass',0x889296,n=7)
            S.block(u+t*.598,1.011,b+.458,.379,.402,.036,'paint',INK)
            S.block(u+t*.753,1.011,b+.671,.052,.401,.451,'paint',INK,ch=.017)
            for k in [-1,1]:
                for j in [-1,1]:
                    S.block(u+t*.598+.148*j,1.011+.154*k,b+.223,.035,.034,.446,'iron',INK)
        S.block(u,1.05,b+h-.044,.139,.144,.028,'lampes',PAPER)
    # Backbar, bottles with contrasting labels and a pass shelf.
    S.block(x,2.426,b+.521,3.988,.454,1.051,'piece',0x503b30)
    S.block(x,2.404,b+1.051,4.019,.498,.056,'piece',0x9c7854)
    for j in (range(9,13) if atelier else range(13)):
        u=x+(j-6)*.253
        col=[0x3c452b,0x784231,0x682f29,0x463321][j%4]
        z=b+1.283+.032*(j%3)
        S.lathe(u,2.421,[(b+1.076,.054),(z,.054),(z+.051,.023),(z+.141,.021)],'glass',col,n=7)
        S.lathe(u,2.421,[(b+1.124,.056),(b+1.203,.056)],'piece',0xcda471,n=7)
    if atelier:
        # Black tiled ceiling, kitchen pass and the coffee machine visible
        # in the operator's photographs of the compact dining room.
        for i in range(-3,4):
            S.block(x+i*.58,1.458,b+h-.039,.016,2.733,.018,'paint',0x777776)
        for i in range(1,5):
            S.block(x,i*.597,b+h-.042,4.137,.019,.016,'paint',0x777776)
        S.block(x-1.159,2.619,b+1.623,1.358,.085,.737,'piece',0x95774e)
        S.block(x-1.159,2.491,b+1.235,1.436,.326,.059,'paint',OAK)
        S.block(x,2.489,b+1.405,.612,.386,.664,'paint',INK,ch=.034)
        S.block(x,2.282,b+1.551,.512,.061,.151,'iron',0x8e8982)
        S.block(x,2.244,b+1.542,.226,.022,.087,'paint',TEAL)
        for s in (-1,1):
            S.lathe(x+s*.134,2.235,[(b+1.083,.058),(b+1.181,.071)],'piece',PAPER,n=9)
            S.block(x+s*.134,2.268,b+1.389,.035,.038,.129,'iron',0xb6b0a7)
        for u in (2.483,4.616):
            S.beam((u,0,4.319),(u,-.425,4.393),.021,'iron',INK)
            S.block(u,-.429,4.363,.294,.147,.079,'iron',INK)
            S.block(u,-.417,4.316,.223,.094,.018,'lampes',0xffda94)
        S.sign_text("L'Atelier Gourmand",3.904,-.172,3.87,3.169,.335,0x522f2b,'paint',shear=.196)
        S.sign_text('CRÊPERIE  ·  RESTAURANT',3.905,-.173,3.568,2.411,.114,TEAL,'paint')
    else:
        S.block(x,2.627,b+1.747,1.71,.067,.577,'paint',TEAL)
        S.sign_text('MENU',x,2.585,b+1.867,.525,.122,PAPER,'piece')
        for s in (-1,1):
            for j in range(3):
                S.slab(x+s*.393,2.586,b+1.719-j*.076,.624-.068*j,.015,PAPER,'piece')
        S.sign_text('Bar du Marché',2.828,-.305,2.427,2.636,.202,PAPER,'piece',shear=.112)


def terrace(S):
    S.section('Place Léon Boyer','Terrasse · Platelage, tables et parasol')
    # Replace the auto-detected fence across the staircase with the rail.
    S.zone(rectangle(.93,6.927,-3.589,.12))
    z=.75
    if S.low:
        S.block(3.413,-1.719,z-.108,4.852,3.401,.215,'paint',OAK)
        S.block(3.413,-3.393,1.22,4.83,.125,.869,'matte',TEAL)
        S.lathe(3.413,-2.271,[(2.856,1.664),(3.044,1.664),(3.263,.115)],'matte',0x447862,n=16,phase=pi/8)
        S.block(3.413,-2.271,2.01,.077,.077,2.56,'iron',INK)
    else:
        facade(S,'terrasse')
        S.section('Place Léon Boyer','Terrasse · Carte et escalier')
        S.sign_text('Les plats de saison',2.228,-3.477,1.498,2.11,.146,TEAL,'paint')
        S.sign_text("Toute l'année",4.651,-3.477,1.498,1.638,.146,TEAL,'paint')
        for i,line in enumerate(('LES MOULES','LES RACLETTES','GALETTES ET CRÊPES','GRATINS ET SALADES')):
            S.sign_text(line,2.231 if i<2 else 4.634,-3.483,1.201-.212*(i%2),
                        1.503 if i<2 else 2.013,.131,PAPER,'paint',shear=.093)
    S.floor(rectangle(.987,5.841,-3.428,.025),z,name='Terrasse')
    S.obstacle(.987,1.125,-3.42,-.04,-.31,1.681,'Garde-corps')
    S.obstacle(.987,5.86,-3.492,-3.267,-.32,1.681,'Carte')
    S.obstacle(5.699,5.839,-3.392,-1.721,-.21,1.681,'Garde-corps')
    for x in [2.089,4.736]:
        for y in [-1.277,-2.712]:
            S.obstacle(x-.932,x+.932,y-.356,y+.356,.697,1.607,'Couverts')
    S.obstacle(3.37,3.456,-2.315,-2.227,.691,3.343,'Mât du parasol')
    S.cover(rectangle(2.237,4.589,-3.447,-1.095),2.856)
    # Clear the uphill edge of the finished bank, then step down
    # 157 mm from the landing onto the timber deck.
    for y0,y1,top in [(-2.95,-.35,.907),(-3.57,-2.95,.791),
                      (-4.11,-3.57,.683),(-4.394,-4.11,.572)]:
        S.floor(rectangle(5.841,6.729,y0,y1),top,name='Marches')
        S.block(6.285,(y0+y1)/2,top-.317,.878,y1-y0,.634,'stone',.753)
        S.block(6.285,(y0+y1)/2,top-.032,.888,y1-y0+.018,.067,'mineral',.848)
    rail=[(-4.337,.572),(-2.904,.907),(-.421,.907)]
    for y,h in rail:
        S.block(6.707,y,h+.458,.049,.048,.934,'iron',INK)
    for (a,b),(c,d) in zip(rail,rail[1:]):
        S.beam((6.707,a,b+.918),(6.707,c,d+.918),.032,'iron',INK)
    S.obstacle(6.675,6.739,-4.368,-.39,.218,1.857,'Rampe')


def details(S,key,ring):
    if key=='atelier':
        room(S,True)
        terrace(S)
    elif key=='cour':
        room(S,False)
        S.floor(rectangle(2.162,3.494,-.57,0),-.116,name='Seuil')
        S.block(2.828,-.285,-.354,1.332,.57,.476,'mineral',.809)
    elif key=='fougeray':
        S.floor(rectangle(2.796,4,-.491,0),-.272,name='Seuil')
        S.block(3.398,-.249,-.679,1.204,.494,.814,'mineral',.809)
        S.obstacle(2.796,4,-.491,0,-1.086,-.272,'Perron')
        if not S.low:
            S.block(3.399,.598,3.776,2.465,.162,8.274,'stone',.755)
            S.block(5.98,.598,3.663,2.662,.162,8.524,'stone',.716)
    else:
        if not S.low:
            S.block(4.753,.534,6.008,9.326,.187,11.914,'stone',.756)
            S.block(3.796,-.043,4.282,.246,.089,.142,'paint',TEAL)
            S.sign_text('1',3.796,-.094,4.281,.061,.092,PAPER,'paint')
        # Continue the staggered window rows over the kink and the clipped
        # corner rather than extending a straight front beyond the parcel.
        for i in [1,6,7]:
            with S.edge(ring[i],ring[(i+1)%len(ring)]) as w:
                S.course(w/2,0,11.853,w-.094,[(.092,.078,.86),(.169,.071,.96),(.208,.083,.9)])
                S.block(w/2,-.088,12.119,w,.212,.077,'iron',0x737677)
                for b in ([3.44,6.832] if i==1 else [4.57,8.201]):
                    S.course(w/2,0,b,w-.091,[(.053,.066,.829),(.103,.057,.978)])
                for z in ([2.039,4.074,7.37] if i==1 else [1.167,5.134,8.919]):
                    height=(.72 if i==1 else 2.592) if z<3 else (1.759 if i==1 else 2.013)
                    mid=w*.5
                    S.vitrage(mid,-.072,z,1.054,height,cols=2,rows=3,c=0x354039,f=TEAL)
                    S.block(mid,-.074,z-.079,1.238,.201,.136,'mineral',.88)
                    if i==6 and z>4:
                        S.block(mid,-.243,z-.057,1.559,.543,.124,'mineral',.88)
                        S.block(mid,-.478,z+.766,1.529,.041,.046,'iron',INK)
                        if not S.low:
                            for k in range(12):S.block(mid+(k-5.5)*.136,-.478,z+.38,.022,.023,.765,'iron',INK)
                            for s in (-1,1):
                                S.block(mid+s*.751,-.26,z+.766,.039,.461,.046,'iron',INK)
                                S.block(mid+s*.525,-.149,z-.202,.19,.295,.282,'mineral',.881)


def build(low):
    S=Pierre('boyer_ouest',[193.,46.,-273.],217,low)
    for key,(number,datum,footprint) in HOUSES.items():
        (x,z),(u,v)=footprint[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle))
                  for i,j in footprint]
            S.section('Place Léon Boyer',key+' · Maçonnerie et ardoise')
            S.solid(ring,BASE[key],PEAK[key],key)
            roof(S,key,ring)
            S.section('Place Léon Boyer',key+' · Façade')
            if low:silhouette(S,key,ring[1][0])
            else:
                facade(S,key)
                S.section('Place Léon Boyer',key+' · Retours et seuils')
            details(S,key,ring)
    S.finish("L’Atelier Gourmand, logis de Racan et Fougeray, cour derrière le 18. "
             "Pignons et hauteurs sur relevé IGN. Décor, salles et cour interprétés.")


if __name__=='__main__':
    build(False)
    build(True)
