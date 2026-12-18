"""Langeais. Place Pierre de Brosse, from Le Pont Levis to the two gables.
BD TOPO in game XZ, NGF heights in metres. See docs/brosse-coeur.md.
"""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, rectangle, mod, tint, lin, cos, sin, pi

BAKU=json.loads(Path(__file__).with_name('baku').joinpath('brosse_coeur.json').read_bytes())
# Clockwise in game XZ, counterclockwise in Blender. First edge faces the
# street (or court), from the left jamb to the right as seen from outside.
HOUSES={
    'levis':(327718,42.703,[(22.5,-66.505),(30.6,-60.005),(34.1,-64.905),(33.2,-65.805),
                           (35.4,-68.405),(31.2,-72.305),(26.9,-71.005),(25.2,-72.705),
                           (23.7,-73.905),(20.3,-71.805)]),
    'logis':(327504,40.607,[(41.2,-70.205),(41.9,-62.705),(42.4,-58.405),(49.7,-59.405),
                           (49.8,-58.505),(53.9,-59.205),(56.6,-59.705),(55.4,-68.105),
                           (53.4,-67.905),(53.7,-65.405),(48.2,-65.005),(47.6,-74.505),
                           (38.3,-73.705),(38.7,-70.105)]),
    'agapes':(327782,42.386,[(52.7,-17.105),(53.6,-13.205),(59.3,-16.105),(63.1,-12.105),
                            (67,-9.305),(70,-13.905),(66.5,-16.905),(62.3,-22.305)]),
    'remise':(327784,41.746,[(67,-9.305),(69.8,-7.605),(74.5,-4.605),(74.7,-4.505),
                            (78.3,-9.905),(77,-10.705),(74.2,-12.405),(72.9,-12.505),(70,-13.905)]),
    'pignons':(327788,42.005,[(60.5,-9.405),(55.6,-2.005),(63.8,2.895),(64.9,3.695),
                             (67,.995),(75.3,7.095),(76.3,5.695),(79.4,7.595),(82.6,2.695),
                             (73.5,-3.205),(72.6,-3.805),(71.6,-2.505)])
}
TOP={'levis':51.64,'logis':54.35,'agapes':50.83,'remise':48.73,'pignons':53.8}
SLATE=(.89,.93,.97)
ZINC=0x6a7074
PALE=0xeee4d0
DARK=0x393330
WINE=0x733738
OAK=0x80563c
GLASS=0x8699a4


def facade(S,key):
    for part in BAKU[key]:
        mat=part['mat']
        pts=list(zip(*[iter(part['verts'])]*3))
        if key=='remise':
            # Turn at (69.8, -7.605) without straightening the court.
            pivot=3.27566787
            a=math.atan2(1.7,2.8)-math.atan2(3,4.7)
            pts=[(x,y,z) if x<=pivot else
                 (pivot+(x-pivot)*cos(a)-y*sin(a),(x-pivot)*sin(a)+y*cos(a),z) for x,y,z in pts]
        c=tint(part['col'])
        if mat in ('mineral','stone','crepi'):
            c=mod(c,{'stone':(1.32,1.47,1.74),'mineral':(1.41,1.58,1.87),
                     'crepi':(1.18,1.21,1.28)}[mat])
        def shade(x,y,z):
            if mat=='glass':return .68+.51*((z+.1)%3)/3
            if key=='parasol':return .875+.116*cos(x*3-y*2)
            foot=.73+.27*min(1,max(0,z*.92))
            reveal=1.-.37*min(1,max(0,y*3.1))
            return foot*reveal*(.976+.024*sin(7*x+1.6*sin(z*3.7)))
        S.put(pts,part['faces'],mat,c,vary=shade)


def stack(S,x,y,top,w,d):
    S.block(x,y,top-1.837,w,d,3.363,'stone',.811)
    S.block(x,y,top-.434,w+.012,d+.016,.654,'paint',0x985e49)
    if S.low:return
    for z in [top-.763,top-.189]:
        S.block(x,y,z,w+.095,d+.095,.091,'mineral',.796)
    for t in [-.226,.226]:
        S.lathe(x+w*t,y,[(top-.13,.094),(top+.084,.079),(top+.096,.097),(top+.154,.096)],
                'paint',0x884331,n=8)


def roof(S,key,ring):
    """Ruled roof planes, party-wall profiles and returns. NGF throughout."""
    datum=HOUSES[key][1]
    def pt(x,y,h):return (x,y,h-datum)
    def at(i,t,h):
        a,b=ring[i],ring[(i+1)%len(ring)]
        return pt(lin(a[0],b[0],t),lin(a[1],b[1],t),h)
    def side(a,b,base=None,mat='stone'):
        h=(datum-3.1 if base is None else base)-datum
        S.panel3([(*a[:2],h),(*b[:2],h),b,a],mat,.91)
    def edge(i,base=None,mat='stone'):
        side(p[i],p[(i+1)%len(p)],base,mat)
    def survey(heights):
        return [pt(*a,h) for a,h in zip(ring,heights)]
    if key=='levis':
        # The glazed veranda has its own lean-to, 3.2 m below the cornice.
        p=survey([48.568,45.333,45.333,48.88,49.93,48.29,49.15,48.81,48.78,48.568])
        a,b=pt(-2.091,3.357,51.55),pt(6.394,3.585,51.64)
        c,d=pt(9.13,0,48.568),at(2,.726,48.568)
        u,v=pt(9.13,0,45.786),at(2,.726,45.786)
        e,f=pt(7.178,5.564,50.73),at(4,.145,50.55)
        faces=[[p[0],c,b,a],[a,b,e,p[6],p[7],p[8]],[p[8],p[9],p[0],a],
               [c,d,p[3],e,b],[u,p[1],p[2],v],[p[3],p[4],f,e],[e,f,p[5],p[6]]]
        ridges=[(a,b),(a,p[9]),(b,c),(b,e),(e,f)]
        side(u,p[1],mat='crepi')
        side(p[2],v)
        S.panel3([u,v,d,c],'crepi',.919)
        side(d,p[3])
        for i in [3,5,6,7,8]:edge(i)
        side(p[4],f)
        side(f,p[5])
        stacks=[(-1.57,3.023,52.614,.822,.623),(8.254,5.281,50.97,.759,.518)]
    elif key=='logis':
        p=survey([47.44,47.44,47.37,49.39,49.34,47.29,47.22,45.78,45.73,
                  47.58,51.02,50.82,42.67,42.75])
        a,b=at(11,.2461,54.35),at(2,.5797,54.14)
        c,d=at(9,.5774,47.44),at(4,.3183,47.31)
        e,f=pt(9.114,7.251,49.77),at(6,.3853,49.60)
        g,h=at(11,.7256,47.38),at(13,.672,46.32)
        faces=[[p[0],p[1],p[2],b,a,g],[a,b,p[3],p[4],d,e,c,p[10],p[11]],
               [e,d,p[5],p[6],f],[c,e,f,p[7],p[8],p[9]],[g,p[12],p[13],h,p[0]]]
        ridges=[(a,b),(e,f)]
        # 327506 already closes the shared wall to its soffit. Start the
        # exposed strip at the zinc lip so no coincident party face remains.
        edge(1,46.15)
        side(p[2],b)
        side(b,p[3])
        if not S.low:
            # The ridge is off-centre. Fit both verge boards and the attic
            # frame to the same three points as the garden masonry.
            with S.edge(p[2],p[3]) as width:
                peak=math.dist(p[2][:2],b[:2])
                for x,eave in [(0,p[2][2]),(width,p[3][2])]:
                    S.beam((x,-.037,eave),(peak,-.037,b[2]),.123,'paint',DARK)
                start=peak*(7.117-p[2][2])/(b[2]-p[2][2])
                S.beam((start,-.057,7.117),(width,-.057,7.117),.139,'paint',DARK,.161)
                for foot,jamb in [(1.01,3.477),(6.431,4.447)]:
                    S.beam((foot,-.041,7.14),(jamb,-.041,9.29),.105,'paint',DARK)
                    S.block(jamb,-.047,8.46,.129,.138,2.69,'paint',DARK)
                for z in [8.294,9.819]:
                    S.block(3.962,-.049,z,1.099,.147,.122,'paint',DARK)
        for i in [3,7,8,10,12]:edge(i)
        for l,r in [(p[4],d),(d,p[5]),(p[6],f),(f,p[7]),(p[9],c),(c,p[10]),
                    (p[11],a),(a,g),(g,p[12]),(p[13],h),(h,p[0])]:side(l,r)
        stacks=[(8.147,1.051,50.747,.548,.585),(-.67,3.947,54.36,.452,.365)]
    elif key=='agapes':
        p=survey([49.035,49.035,48.535,47.11,47.36,46.55,46.9,50.83])
        a=at(7,.794,50.50)
        b,c=pt(.659,8.233,49.24),pt(6.299,12.017,48.86)
        d=at(4,.4792,48.9)
        e=at(1,.659,48.625)
        faces=[[p[0],p[1],a],[a,p[1],e,b,p[7]],[e,p[2],p[3],p[4],d,c,b],
               [c,d,p[5],p[6],b],[p[6],p[7],b]]
        ridges=[(a,p[1]),(b,c),(c,d)]
        # Keep the courtyard eave level under the slightly higher hipped cap.
        S.panel3([(*p[1][:2],p[2][2]),p[2],e,p[1]],'crepi',.925)
        edge(2)
        edge(3)
        # 327781 has its own walls along 5, 6 and 7. Only the raised
        # returns above the lower rear wing need new stonework.
        edge(5,46.39)
        side(p[6],p[7],45.99)
        stacks=[]
    elif key=='remise':
        p=survey([46.04,46.04,46.04,45.91,45.929,46.02,45.96,46.44,46.66])
        a=at(8,.5208,48.68)
        b=at(3,.505,48.73)
        faces=[[p[0],p[1],p[2],p[3],b,a],[a,b,*p[4:]]]
        ridges=[(a,b)]
        edge(2)
        side(p[3],b,43.53)
        side(b,p[4],43.53)
        edge(4)
        edge(5,45.01)
        edge(6,46.038)
        edge(7,46.37)
        # The shared gable belongs to the restaurant wing. Close the
        # difference once, on the line (67,-9.305) to (70,-13.905).
        S.panel3([p[0],a,(*a[:2],48.90-datum),(*p[0][:2],47.36-datum)],'stone',.851)
        join=at(8,.5208/3,46.66+(48.68-46.66)/3)
        S.panel3([join,p[8],(*p[8][:2],46.55-datum)],'stone',.851)
        S.panel3([a,join,(*a[:2],48.90-datum)],'stone',.851)
        stacks=[(1.46,3.843,50.80,.641,.448)]
    else:
        p=survey([49.918,49.918,45.87,45.76,46.624,46.0,45.77,45.71,46.14,46.67,46.64,48.07])
        a,b,c=pt(2.593,0,53.72),pt(4.985,0,49.918),pt(6.473,0,53.289)
        d,e=pt(2.439,10.05,53.8),pt(5.027,10.05,49.84)
        def cross(i,y,h):
            return at(i,(y-ring[i][1])/(ring[(i+1)%len(ring)][1]-ring[i][1]),h)
        f,g,h=pt(5.01,5.308,49.886),pt(6.334,5.308,53.222),cross(1,5.308,49.877)
        i,j=cross(11,10.05,50.044),cross(1,5.308,45.89)
        k,l=pt(5.01,5.308,45.89),pt(5.027,10.05,45.85)
        m,n=pt(2.383,10.05,50.46),pt(2.239,20.05,50.46)
        o,q=cross(4,20.05,46.41),cross(8,20.05,46.68)
        r,t=pt(.629,20.05,48.72),at(7,.552,48.72)
        v=cross(11,10.05,47.93)
        faces=[[p[0],a,d,i],[a,b,f,e,d],[b,c,g,f],[c,p[1],h,g],
               [k,j,p[2],p[3],p[4],l],[v,m,n,q,p[9],p[10],p[11]],
               [m,p[4],o,n],[o,p[5],p[6],p[7],t,r],[r,t,p[8],q]]
        ridges=[(a,d),(c,g),(m,n),(r,t)]
        for face in [[f,g,h,j,k],[k,l,e,f],[i,d,e,l,m,v],[q,n,o,r]]:
            S.panel3(face,'stone',.867)
        faces.append([m,p[4],l])
        for i0 in [3,5,6,9,10]:edge(i0)
        for a0,b0 in [(p[4],o),(o,p[5]),(p[7],t),(t,p[8]),(p[8],q),(q,p[9]),(p[11],v),(i,p[0])]:
            side(a0,b0)
        side(p[1],h,48.80)
        stacks=[(-1.21,14.48,48.775,.904,.634),(4.97,19.584,48.888,.827,.433)]
    for face in faces:S.panel3(face,'slate',SLATE)
    for a,b in ridges:S.beam(a,b,.092,'iron',ZINC,sides=6)
    for x,y,top,w,d in stacks:stack(S,x,y,top-datum,w,d)


def silhouette(S,key,w):
    high={'levis':5.865,'veranda':2.63,'charles':5.865,'logis':6.833,'remise':4.294,
          'agapes':6.649,'passage':6.149,'pignons':7.913}[key]
    # The simplified elevations stay exactly on the same edges.
    S.panel3([(0,0,-1.96),(w,0,-1.96),(w,0,high),(0,0,high)],
             'crepi' if key in ['passage','levis','veranda','charles','remise'] else 'stone',.927)
    bays={
        'levis':[(.943,1.514,1.05,1.449),(3.283,1.116,1.045,2.413),(6.756,1.342,3.118,1.96),
                 (1.235,4.425,1.161,1.417),(7.395,4.425,1.176,1.417)],
        'veranda':[(2.96,1.561,5.564,1.542)],'charles':[(4.512,1.53,1.144,1.464),(3.23,4.45,1.124,1.313)],
        'logis':[(x,4.848,.803,1.262) for x in [1.059,3.681,6.202]]+[(1.064,1.487,.95,2.269)],
        'agapes':[(2.091,4.707,1.552,2.064),(2.015,1.46,3.254,2.445)],
        'passage':[(1.321,4.396,1.038,1.556),(4.924,4.396,1.038,1.556),(4.948,1.105,1.001,2.368)],
        'remise':[(1.51,1.337,2.353,2.611)] if w<4 else [(3.741,.927,1.048,2.108)],
        'pignons':[(1.037,1.467,1.207,2.846),(3.386,1.762,1.403,2.037),(6.877,1.727,1.489,2.087)]
    }
    if key=='pignons':
        for a,b,x,h in [(0,4.985,2.593,11.715),(4.985,w,6.473,11.284)]:
            S.panel3([(a,0,high),(b,0,high),(x,0,h)],'stone',.91)
            bays[key].extend([(x,4.86,1.455,2.062),(x,7.133,1.056,1.124),(x,8.805,.661,.98)])
    if key=='levis':S.beam((2.337,-1.072,2.544),(9.045,-1.072,2.544),2.006,'matte',0x514847,.083)
    if key=='agapes':S.block(2.011,-.081,2.919,3.737,.295,.496,'paint',0x696563)
    for x,z,a,h in bays[key]:S.slab(x,-.018,z,a,h,0x41434a)


def display(S,x,w,base,top,depth):
    S.block(x,depth,(base+top)/2,w,.096,top-base,'piece',0x786052)
    for z,col in [(base,0x6a513e),(top,0x8e7962)]:
        S.block(x,depth/2,z,w,depth,.072,'piece',col)
    for s in [-1,1]:
        S.block(x+s*w/2,depth/2,(base+top)/2,.072,depth,top-base,'piece',0xa28b70)


def traiteur(S):
    # All luminous surfaces are single outward-facing -Y quads. Lettering
    # uses the game's own outlines and remains legible without night lighting.
    S.sign_text('LES AGAPES',2.011,-.244,2.956,2.355,.204,PALE,'piece')
    S.sign_text('TRAITEUR   ·   RESTAURANT',2.011,-.245,2.789,1.733,.063,0xd9bf8e,'piece')
    display(S,1.911,3.419,.009,2.754,2.268)
    # Back-bar shelving, local wines, stoneware shade and brass suspension.
    S.block(1.956,2.16,1.366,2.66,.114,2.467,'piece',0x362b28)
    for i in range(5):S.block(.664+.646*i,2.043,1.324,.037,.319,2.342,'piece',DARK)
    for j in range(4):
        z=.616+.482*j
        S.block(1.957,2.013,z,2.632,.326,.047,'paint',OAK)
        for k in range(11):
            a=.797+k*.221
            if (k+j)%5==0 or k==5:continue
            bottle(S,a,1.936,z+.024,j+k)
    # Glass-fronted deli case with shallow steel pans, prepared dishes
    # and folded price cards. The left aisle runs through to the back bar.
    S.block(2.56,.915,.341,1.804,.872,.657,'piece',0x453731)
    S.block(2.56,.905,.683,1.874,.914,.082,'iron',0x928e82)
    for x in [1.658,3.462]:
        S.block(x,.534,1.034,.038,.057,.69,'iron',ZINC)
        S.beam((x,.537,1.363),(x,1.342,1.363),.032,'iron',ZINC)
    for z in [1.031,1.366]:S.block(2.56,.91,z,1.873,.806,.026,'glass',0x637b75)
    for j,z in enumerate([.731,1.046]):
        for k in range(4):
            x=1.899+.435*k
            S.block(x,.855,z+.034,.399,.456,.063,'iron',0x968978,ch=.018)
            for i in range(3):
                c=[0xb76a34,0x773933,0xb79b48,0x5d733a,0xc79962][(k+j*2+i//2)%5]
                S.lathe(x+.067*cos(i*2.094),.853+.094*sin(i*2.094),
                        [(z+.055,.087),(z+.091,.092),(z+.143,.044)],'piece',c,n=7)
            S.block(x,.598,z+.071,.126,.024,.078,'piece',PALE)
            S.slab(x,.584,z+.081,.086,.009,0x494138,'piece')
    for i in range(2):bottle(S,3.051+.143*i,.887,1.379,i)
    for x in [1.02,2.56]:
        S.beam((x,1.44,2.731),(x,1.44,2.247),.021,'iron',DARK)
        S.lathe(x,1.44,[(2.071,.211),(2.238,.115),(2.26,.043)],'piece',0xe8c99e,n=12)
    # Scrolls below the upper mullion.
    for j in range(6):
        x=1.391+j*.28
        for sign in [-1,1]:
            path=[(x+sign*(.059+.062*cos(i*.49)),3.995+.174*sin(i*.49)) for i in range(12)]
            S.curve(path,-.167,.013,DARK)
    S.bossage(.04,3.977,0,3.288,6.15,[(2.091,3.675,1.552,2.064,0)],pas=.367,ton=.72,large=.865)


def panes(S,key):
    # Keep these one-sided faces out of Blender's closed-volume normal
    # recalculation. The night survey reads their actual exported winding.
    S.section(key,'Vitrage et éclairage')
    if key=='agapes':
        S.slab(1.011,.185,1.385,1.029,2.601,GLASS,'vitrine')
        S.slab(2.553,.165,1.585,2.004,2.151,GLASS,'vitrine')
        S.slab(2.56,.525,1.032,1.791,.652,0x82968b,'vitrine')
        S.slab(2.011,-.251,3.111,3.375,.021,0xffdb9f,'lampes')
        S.slab(2.56,.507,1.35,1.803,.019,0xffe6be,'lampes')
        for x in [1.02,2.56]:S.slab(x,1.229,2.092,.271,.039,0xffdfae,'lampes')
    else:
        S.slab(6.76,.18,1.081,.939,2.342,GLASS,'vitrine')
        S.slab(6.755,1.685,2.183,1.219,.052,0xffd597,'lampes')
    S.part.finish(preserve_winding=True)


def bottle(S,x,y,z,i):
    c=[0x334132,0x472f2d,0x52422d][i%3]
    S.lathe(x,y,[(z,.046),(z+.204,.046),(z+.246,.021),(z+.329,.018)],'glass',c,n=7)
    S.lathe(x,y,[(z+.064,.047),(z+.152,.047)],'piece',PALE if i%2 else 0xc3a470,n=7)
    S.lathe(x,y,[(z+.297,.021),(z+.334,.022)],'paint',WINE,n=7)


def menu(S,x,y,z):
    for j,(label,w,h) in enumerate([('Menu',.358,.081),('Entrée',.221,.042),
                                    ('Plat du jour',.337,.047),('Dessert',.225,.046)]):
        S.sign_text(label,x,y,z-j*.161,w,h,PALE,'piece',shear=.14)
        if j:S.slab(x,y,z-j*.161-.045,w*.71,.007,0xb1b29d,'piece')


def pont_levis(S):
    S.sign_text('LE PONT LEVIS',6.798,-.089,3.079,3.747,.322,DARK,'paint',depth=.046)
    S.sign_text('Place',.293,-.124,3.165,.112,.033,DARK,'paint')
    S.sign_text('Pierre de Brosse',.293,-.124,3.093,.361,.043,DARK,'paint')
    # A full-height back wall wider than two metres gives PracticalSurvey
    # an unambiguous interior reference across this split neighbourhood.
    display(S,6.756,2.627,-.144,2.334,2.217)
    for i in range(4):
        z=.619+.403*i
        S.block(6.755,1.939,z,1.326,.416,.06,'piece',OAK)
        for j in range(5):bottle(S,6.279+.227*j,1.85,z+.031,i+j)
    menu(S,4.382,-.136,1.343)
    for i in range(4):
        x,z=7.645+.251*(i%2),1.019+.335*(i//2)
        S.slab(x,-.008,z,.234,.319,0xe5d5ba,'piece')
        for k in range(5):S.slab(x,-.012,z+.103-.04*k,.171 if k else .115,.009,DARK,'piece')
    S.bossage(.035,9.094,0,3.369,5.598,
              [(x,3.717,w,1.417,0) for x,w in [(1.235,1.161),(4.438,1.155),(7.395,1.176)]],
              pas=.393,ton=.81,large=1.11)


def seating(S,x,y,z,shade=False):
    # Fitted to the finished contact surface. Keep seats away from both
    # entrance paths and use a thin stem for the patio parasol.
    with S.local(x,y,z):
        S.obstacle(-.894,.894,-.296,.296,-.097,.956,'Chaises')
        S.obstacle(-.369,.369,-.341,.341,-.086,.764,'Table')
        if shade:
            S.obstacle(-.039,.039,-.039,.039,.726,2.711,'Mât du parasol')
            S.cover(rectangle(-.963,.963,-.963,.963),2.165)
            if S.low:
                S.lathe(0,0,[(2.165,1.394),(2.648,.092)],'matte',0xe5d4bd,n=16,phase=pi/8)
                S.block(0,0,1.337,.064,.064,2.71,'paint',OAK)
            else:facade(S,'parasol')
        if S.low:return
        frame=0x343032
        S.lathe(0,0,[(-.06,.231),(.034,.256),(.079,.093),(.114,.042),(.699,.042),(.727,.179)],
                'iron',frame,n=9)
        S.block(0,0,.733,.749,.689,.048,'paint',0x895143 if not shade else 0x765741,ch=.02)
        for s in [-1,1]:
            x=s*.631
            for t in [-1,1]:
                S.beam((x-.246,t*.176,-.068),(x+.19,t*.176,.457),.032,'iron',frame)
                S.beam((x+.246,t*.176,-.068),(x-.19,t*.176,.457),.032,'iron',frame)
                S.beam((s*.741,t*.183,.407),(s*.869,t*.183,.887),.026,'iron',frame)
            S.block(x,0,.446,.411,.435,.048,'paint',0x674641,ch=.029)
            for k in range(2):S.block(s*(.827+.029*k),0,.722+.109*k,.035,.416,.097,'paint',0x957060,ch=.013)
            S.lathe(s*.192,0,[(.757,.089),(.772,.126),(.784,.121)],'piece',PALE,n=12)
            S.lathe(s*.198,.214,[(.758,.034),(.853,.04)],'glass',0xa8a194,n=7)


def side_details(S,key,ring):
    # Narrow returns seen from the optician's garden and the passage to 3 bis.
    if S.low:return
    if key=='logis':
        with S.edge(ring[2],ring[3]):
            for x in [1.679,5.501]:
                S.slab(x,-.036,4.241,1.159,2.216,0x612f31,'paint')
                S.vitrage(x,-.109,3.285,1.014,1.964,cols=2,rows=4,c=0x374253,f=0x842f32,t=.043)
                S.block(x,-.092,3.192,1.415,.203,.133,'mineral',.854)
            S.slab(3.962,-.037,9.061,.841,1.429,DARK,'paint')
            S.vitrage(3.962,-.094,8.392,.736,1.297,f=0x803736)
    elif key=='pignons':
        with S.edge(ring[-1],ring[0]):
            for x in [4.388,7.581,10.964]:
                S.slab(x,-.036,4.878,1.218,1.983,DARK,'paint')
                S.vitrage(x,-.103,3.972,1.057,1.836,rows=3,f=0x895347)
                S.block(x,-.066,3.813,1.467,.213,.141,'mineral',.844)
            S.slab(7.556,-.019,1.083,1.196,2.673,0x5e4433,'paint')
            for k in range(9):S.slab(7.04+.129*k,-.039,1.079,.113,2.597,0x795b46,'paint')
            # A small recessed courtyard lucarne on the steep north pitch.
            with S.local(7.581,-.046,8.107):
                S.block(0,.614,.537,1.137,1.245,1.109,'slate',SLATE)
                S.slab(0,-.045,.569,.827,.994,DARK,'paint')
                S.vitrage(0,-.138,.134,.736,.893,rows=3,f=0x9a8b7b,t=.034)
                S.block(0,-.138,.056,1.298,.287,.123,'mineral',.887)
                for s in [-1,1]:
                    S.block(s*.493,-.055,.621,.156,.319,1.041,'mineral',.891)
                    S.beam((s*.649,-.174,1.131),(0,-.174,1.601),.114,'mineral',.937)
                S.prism([(-.606,1.079),(.606,1.079),(0,1.564)],-.136,1.256,'stone',.973,1)
                for s in [-1,1]:
                    S.panel3([(s*.697,-.212,1.112),(0,-.212,1.666),(0,1.294,1.666),
                              (s*.697,1.294,1.112)],'slate',SLATE)
    elif key=='agapes':
        with S.edge(ring[2],ring[3]):
            for x in [1.081,3.537]:
                S.slab(x,-.044,2.875,.882,1.254,DARK,'paint')
                S.vitrage(x,-.102,2.312,.797,1.124,f=0x9b927f)


def build(low):
    S=Pierre('brosse_coeur',[55.76,42.47,-31.63],231,low)
    for key,(number,datum,fp) in HOUSES.items():
        (x,z),(u,v)=fp[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle)) for i,j in fp]
            w=ring[1][0]
            S.section(key,'Ardoise et maçonnerie')
            collision=ring.copy()
            if key=='logis':
                # brosse.py rounded each end of 327506 to centimetres.
                # A 0.6 mm horizontal clearance at the southern end keeps
                # its collision polygon from entering this exact roof ring.
                a,b=ring[2]
                collision[2]=(a+.0006*cos(angle),b-.0006*sin(angle))
            S.solid(collision,-3.1,TOP[key]-datum,key)
            roof(S,key,ring)
            S.section(key,'Baies et menuiseries')
            if low and key=='remise':
                for i in [0,1]:
                    with S.edge(ring[i],ring[i+1]) as width:silhouette(S,key,width)
            elif low:silhouette(S,key,9.13 if key=='levis' else w)
            else:facade(S,key)
            side_details(S,key,ring)
            if key=='levis':
                for j,name in [(9,'charles'),(1,'veranda')]:
                    with S.edge(ring[j],ring[(j+1)%len(ring)]) as width:
                        if low:silhouette(S,name,width)
                        else:facade(S,name)
                S.cover(rectangle(2.337,9.045,-2.042,-.104),2.187)
                S.section(key,'Le Pont Levis')
                if not low:pont_levis(S)
                seating(S,4.96,-1.219,-.164)
                seating(S,8.374,-1.17,-.205)
                if not low:panes(S,key)
            elif key=='agapes':
                with S.edge(ring[1],ring[2]) as width:
                    if low:silhouette(S,'passage',width)
                    else:facade(S,'passage')
                S.obstacle(1.529,3.827,-.193,0,-.25,2.705,'Vitrine des Agapes')
                S.section(key,'Les Agapes')
                if not low:traiteur(S)
                seating(S,2.959,-2.035,-.171,True)
                if not low:panes(S,key)
            elif key=='pignons' and not low:
                S.sign_text('5',1.939,-.052,2.595,.088,.117,DARK,'paint')
            elif key=='logis' and not low:
                S.bossage(.031,w-.03,0,3.076,5.739,[(u,4.217,.803,1.262,0)
                          for u in [1.059,3.681,6.202]],pas=.372,ton=.77,large=.952)
    S.finish('Place Pierre de Brosse, 8, 6, 3 bis et 5. Le Pont Levis, logis, Les Agapes, '
             'remise et deux pignons. Seuils calés sur le sol de jeu. Intérieurs et cours interprétés.')


if __name__=='__main__':
    build(False)
    build(True)
