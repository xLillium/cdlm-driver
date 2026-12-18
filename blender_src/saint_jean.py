"""Rue Charles VIII and Place Saint-Jean, Langeais. See docs/saint-jean.md.

Each closed Baku assembly uses its own frontage frame. Shared party corners
and the longer courtyard wings are retained in the collision rings.
"""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, rectangle, mod, tint, lin, cos, sin, pi

# IGN BD TOPO X east, Z south about L93 (504100, 6694800). The datum for
# each principal edge comes from the wide grade grid. Heights are NGF.
HOUSES={
    'trois':(327651,42.389,[(1.6,-102.705),(-.5,-108.005),(-6,-106.105),(-4.8,-102.605),
                          (-12,-99.505),(-12.4,-100.605),(-19.5,-97.605),(-18.6,-94.605),(-7,-99.105)]),
    'fournil':(327653,42.495,[(-.5,-108.005),(-2.5,-114.605),(-3.7,-114.305),(-4.5,-116.305),
                    (-12.3,-112.905),(-13.1,-114.405),(-18.5,-113.005),(-19.1,-113.805),
                    (-23.5,-112.305),(-20.9,-106.505),(-11.4,-109.805),(-10.9,-108.905),
                    (-7.7,-109.905),(-6.4,-107.205),(-6,-106.105)]),
    'sept':(327654,42.680,[(-4.5,-116.305),(-9.4,-127.605),(-17.1,-123.805),(-14.4,-117.705),
                         (-19.6,-115.205),(-19.1,-113.805),(-18.5,-113.005),(-13.1,-114.405),(-12.3,-112.905)]),
    'james':(327655,42.924,[(-9.4,-127.605),(-12.4,-134.705),(-21.7,-129.705),(-22.1,-130.605),
                          (-24.3,-129.605),(-21.4,-122.205),(-17.1,-123.805)]),
    'six':(327637,42.811,[(-2.7,-123.705),(-.2,-118.105),(.5,-118.305),(5.6,-120.405),(5,-122.105),
                        (8.2,-123.405),(8.6,-122.605),(9.8,-123.005),(8.9,-124.405),(10.5,-125.705),
                        (9.7,-126.805),(10.1,-127.305),(9.1,-128.505),(6.8,-126.405),(5.9,-127.705),(5,-128.705)]),
    'huit':(327636,42.992,[(-7,-132.605),(-2.7,-123.705),(5,-128.705),(2.6,-132.905),(-.4,-137.105)]),
    'salle':(327638,42.955,[(2.1,-138.905),(-.4,-137.105),(2.6,-132.905),(5,-128.705),(5.9,-127.705),
                          (8.2,-129.605),(5.7,-132.405),(4.5,-133.805),(5.5,-134.705)]),
    'cafe':(327639,42.855,[(5.3,-141.405),(2.1,-138.905),(5.5,-134.705),(4.5,-133.805),
                         (5.7,-132.405),(6.8,-133.305),(12.2,-126.905),(14.7,-124.205),(18.7,-125.805)])
}
BAKU=json.loads(Path(__file__).with_name('baku').joinpath('saint_jean.json').read_bytes())
DARK=0x343338
MILK=0xf6e9cd
OAK=0x764b32
SLATE=(.858,.875,.929)
# All three square elevations use a common horizontal entablature.
PLACE=42.855


def facade(S,key):
    """Metric UVs on dressed blocks, graded dirt below the raised footway."""
    for part in BAKU[key]:
        mat=part['mat']
        pts=list(zip(*[iter(part['verts'])]*3))
        col=tint(part['col'])
        if mat in ('mineral','stone','crepi'):
            col=mod(col,(1.41,1.58,1.87) if mat=='mineral' else (1.32,1.47,1.74))
        def shade(x,y,z):
            if mat=='lampes':return 1.
            if mat=='glass':return .72+.56*((z+.1)%3)/3
            dirt=.67+.33*min(1,max(0,z*.96))
            reveal=1.-.33*min(1,max(0,y*3.1)) if key!='terrasse' and mat!='piece' else 1.
            return dirt*reveal*(.97+.03*sin(x*5.87+1.6*sin(z*3.71)))
        S.put(pts,part['faces'],mat,col,vary=shade)


# Eaves and simplified ridges through the class 6 roof returns. The long
# cross wings have their own ridges. Additional points on an edge split
# the *wall* there too, so no light leaks under a raking gable.
EAVES={
    'trois':[47.69,47.69,48.41,48.79,46.76,46.11,46.09,47.84,48.02],
    'fournil':[47.82,47.82,48.251,48.251,50.06,49.37,48.72,48.01,47.72,48.27,47.74,47.68,49.83,49.87,49.94],
    'sept':[49.725,49.725,50.4,50.5,49.24,49.25,49.26,50.42,50.56],
    'james':[49.842,49.842,49.81,49.99,49.65,48.45,50.42],
    'six':[49.32,49.32,49.35,49.63,49.37,50.53,50.65,49.8,46.25,45.1,45.08,44.73,44.76,49.97,50.05,49.21],
    'huit':[49.20,49.20,48.6,52.60,49.946],
    'salle':[49.946,49.946,52.60,49.07,48.38,48.51,50.84,52.35,52.49],
    'cafe':[49.946,49.946,52.49,52.35,50.84,50.9,49.08,46.56,47.33]
}
STACKS={
    'trois':[(.644,2.788,52.26)],'fournil':[(6.246,3.051,53.302),(9.063,14.379,50.85)],
    'sept':[(1.276,4.963,54.343)],'james':[(6.429,4.627,54.896),(.626,4.156,54.52)],
    'six':[(.388,3.313,53.57)],'huit':[(2.928,4.139,53.795)],
    'salle':[(.441,3.585,53.781)],'cafe':[(.516,4.471,53.815),(1.671,13.245,51.871)]
}


def roof(S,key,ring,datum):
    pts=[(*p,h-datum) for p,h in zip(ring,EAVES[key])]
    split={}
    def point(x,y,h):
        pts.append((x,y,h-datum))
        return len(pts)-1
    def edge(i,t,h):
        a,b=ring[i],ring[(i+1)%len(ring)]
        k=point(lin(a[0],b[0],t),lin(a[1],b[1],t),h)
        split.setdefault(i,[]).append((t,k))
        return k
    skip={0}
    if key=='trois':
        a,b=edge(8,.62,51.89),edge(1,.528,52.10)
        faces=[(0,1,b,a),(a,b,2,3),(a,3,4,8),(4,5,6,7,8)]
    elif key=='fournil':
        skip.add(2)
        a,b=edge(14,.46,51.64),edge(3,.289,51.71)
        c,d=edge(8,.557,50.30),point(7.783,9.943,50.30)
        faces=[(0,1,2,3,b,a),(a,b,4,d,11,12,13,14),(4,5,6,7,8,c,d),(d,c,9,10,11)]
    elif key=='sept':
        a,b=edge(8,.428,53.90),edge(1,.548,53.90)
        faces=[(0,1,b,a),(a,b,2,3,7,8),(3,4,5,6,7)]
    elif key=='james':
        a,b=edge(6,.418,54.09),edge(1,.48,54.04)
        c,d=edge(3,.44,51.17),edge(5,.574,50.65)
        faces=[(0,1,b,a),(a,b,2,6),(6,2,3,c,d),(d,c,4,5)]
    elif key=='six':
        a,b=edge(15,.654,52.11),edge(2,.468,52.32)
        c,d=edge(4,.604,51.72),point(1.452,7.833,51.55)
        faces=[(0,1,2,b,a),(a,b,3,4,d,15),(4,c,d),(c,5,6,7,13,d),(13,14,15,d),(7,8,9,10,11,12,13)]
    elif key=='huit':
        skip.add(4)
        a,b=point(3.256,4.172,52.45),edge(1,.722,52.887)
        c=edge(3,.188,53.39)
        d=edge(4,3.421/7.988116,49.946)
        e=edge(4,3.422/7.988116,49.20)
        faces=[(0,1,b,a),(a,b,2,3,c),(a,c,4,d),(a,d,e),(a,e,0)]
    elif key=='salle':
        a,b=edge(8,.218,53.44),edge(1,.812,53.39)
        faces=[(0,1,b,a),(a,b,2,3,4,5,6,7,8)]
    else:
        a,b=edge(8,.787,53.40),edge(1,.782,53.44)
        c,d=point(1.688,7.022,51.25),point(1.424,15.51,51.27)
        e,f=edge(8,.214,50.14),edge(7,.619,48.40)
        faces=[(0,1,b,a),(a,b,2,3,4,5,c),(c,5,6,d),(d,6,7,f),(d,f,8,e),(c,d,e,a)]
    for face in faces:S.panel3([pts[k] for k in face],'slate',SLATE)
    S.beam(pts[a],pts[b],.098,'iron',0x727176,sides=6)
    for i in range(len(ring)):
        if i in skip:continue
        row=[i]+[k for t,k in sorted(split.get(i,[]))]+[(i+1)%len(ring)]
        for j,k in zip(row,row[1:]):
            p,q=pts[j],pts[k]
            if key=='cafe' and i==8:
                with S.edge(p,q) as w:
                    alley(S,w,p[2],q[2],j==a)
                continue
            S.quad((*p[:2],-1.42),(*q[:2],-1.42),q,p,'stone',
                   [tint(.52),tint(.52),tint(.898),tint(.898)])
    for x,y,height in STACKS[key]:
        h=height-datum
        S.block(x,y,h-1.923,.724,.512,3.368,'stone',.811)
        if S.low:continue
        S.block(x,y,h-.662,.731,.528,.838,'paint',0x9b624c)
        for t in [-.468,-.283]:S.block(x,y,h+t,.832,.613,.077,'mineral',.866)
        for s in [-1,1]:
            S.lathe(x+s*.175,y,[(h-.268,.114),(h-.075,.093),(h-.064,.109),(h,.102)],
                    'paint',0x994e36,n=8)


def alley(S,w,z0,z1,end):
    """The narrow Impasse du Moulin Rouge falls 1.17 m along the return."""
    h=min(z0,z1)-.127
    S.quad((0,0,h),(w,0,h),(w,0,z1),(0,0,z0),'crepi',.93)
    if S.low:
        S.stripwall(0,w,0,-1.42,h)
        return
    n=max(1,int(w/3.074))
    bays=[]
    for j in range(n):
        x=w*(j+.5)/n
        tx,tz,_=S.survey(x,0)
        run=math.hypot(tx-18.7,tz+125.805)
        b=-1.168+run*.056795
        door=j==0 and not end
        bays.append((x,b+(.163 if door else .873),1.019,2.154 if door else 1.397,door))
        if h>b+5.68:bays.append((x,3.491,.977,1.662,False))
    S.envelope(0,w,0,-1.42,h,[bay[:4] for bay in bays],'crepi',.937)
    for x,b,a,t,door in bays:
        if door:S.block(x,.127,b+t/2,a+.02,.076,t+.02,'paint',0x6d6959)
        else:
            S.vitrage(x,.142,b,a,t,f=0xc6b89f)
            S.block(x,-.027,b-.054,a+.223,.221,.103,'mineral',.891)
    S.block(w/2,.379,(h-1.42)/2,w,.139,h+1.42,'stone',.643)


# The distant pass shares the roof, keeps the primary window rhythm and
# replaces the detailed interiors with inset silhouettes.
ELEVATION={
    'trois':(5.301,[2.798],3.151,[(2.798,1.31),(4.858,.927)]),
    'fournil':(5.325,[1.295,3.887],3.583,[(1.586,1.846),(4.719,3.246)]),
    'passage':(5.617,[1.091],3.303,[(1.312,1.106)]),
    'sept':(7.045,[2.171,6.238,10.226],4.099,[(2.171,1.67),(6.238,1.18),(10.226,1.67)]),
    'james':(6.918,[1.907,5.576],4.049,[(2.028,2.966),(5.505,3.137)]),
    'six':(6.509,[1.663,4.366],3.764,[(1.522,1.953),(4.391,2.976)]),
    'huit':(6.208,[2.364,6.956],3.478,[(3.563,1.01),(6.956,1.328)]),
    'cafe':(7.091,[2.318],4.345,[(1.277,1.185),(2.991,1.289)]),
    'salle':(7.091,[1.51],3.991,[(.8,1.148),(2.314,1.028)]),
    'angle':(7.091,[.921,5.472],4.345,[(.851,1.195),(2.867,.912),(5.472,1.141)])
}


def silhouette(S,key,w):
    h,upper,level,ground=ELEVATION[key]
    if key=='angle':
        S.stripwall(0,3.421,0,-.5,h,'stone')
        S.stripwall(3.421,w,0,-.5,6.345,'stone')
    else:S.stripwall(0,w,0,-.5,h,'stone')
    for x in upper:
        S.slab(x,-.027,level+.727,1.08,1.518,0x844736 if key=='huit' else 0x4e5053)
    for x,a in ground:S.slab(x,-.027,1.497,a,2.265,0x484441)
    if key=='fournil':S.block(w/2,-.136,2.999,w-.25,.249,.76,'paint',0xe8b49a)
    if key in ('cafe','salle','angle'):
        end=2.122 if key=='angle' else w
        S.block(end/2,-.129,3.249,end,.294,.622,'paint',0x584e4e)


def enamel(S,x,z,label):
    S.block(x,-.039,z,.216,.072,.16,'paint',0x284057,ch=.016,axis=1)
    S.sign_text(label,x,-.083,z,.066,.094,MILK,'paint')


def room(S,l,r,z,depth,lights):
    """Continuous rear partition, end walls, dark soffit, timber floor."""
    x=(l+r)/2
    w=r-l
    S.block(x,depth,1.552,w,.141,3.303,'piece',0x755846)
    # Start just inside the reveals so that the floor and return ends
    # never share a plane with the street face.
    y,d=(depth+.082)/2,depth-.082
    S.block(x,y,.161,w,d,.11,'piece',0x5d4434)
    S.block(x,y,z,w,d,.125,'piece',0x6a5341)
    for u in (l,r):S.block(u,y,1.56,.102,d,3.234,'piece',0x9c7d60)
    S.block(x,depth-.104,.815,w-.071,.09,1.147,'piece',0x4c372d)
    S.block(x,depth-.125,1.403,w-.078,.14,.075,'piece',0xad8051)
    for u in lights:
        S.beam((u,1.132,z),(u,1.132,z-.433),.016,'iron',DARK)
        S.lathe(u,1.132,[(z-.543,.185),(z-.513,.186),(z-.398,.046)],'paint',0xb27b43,n=12)
        S.lathe(u,1.132,[(z-.597,.046),(z-.532,.131)],'lampes',0xffda97,n=10)


def bakery(S):
    room(S,.481,6.52,2.729,2.442,[1.586,3.702,4.837,5.883])
    for u,w in [(1.586,1.857),(4.245,2.302),(5.87,.947)]:
        S.slab(u,.034,1.45,w-.062,2.348,0x81949a,'vitrine')
    S.block(5.87,1.867,1.479,1.182,.132,2.533,'paint',0x624434)
    S.block(5.87,1.76,1.743,.958,.079,1.497,'glass',0x40382e)
    S.block(5.57,1.631,1.197,.039,.127,.399,'iron',0xc69d56)
    for x in [1.672,4.02]:
        for z in [1.006,1.583]:
            S.block(x,1.961,z,1.737,.392,.082,'piece',OAK)
            for i in range(8):
                u=x+(i-3.5)*.198
                S.beam((u,1.822,z+.057),(u+.107*sin(1.7*i),2.135,z+.53+.091*cos(i)),
                       .11,'piece',0xd49141 if i%2 else 0xe7ae62,sides=7)
    for label,x,w in [('PATISSERIE',2.021,2.497),('BOULANGERIE',4.922,2.621)]:
        S.sign_text(label,x,-.272,2.993,w,.383,0x632730,'paint')
    S.sign_text('B',4.198,-.133,1.917,.198,.291,0xf5c684,'piece',shear=.182)
    for i,c in enumerate([0xf1dfb8,0x908679,0xb6c290,0x846957]):
        x=.914+.313*(i%2)
        z=1.982-.428*(i//2)
        S.block(x,-.059,z,.288,.019,.403,'piece',c)
        for j in range(4):S.slab(x,-.071,z+.087-j*.041,.215-j*.016,.013,0x4e3b37)


def bakery_return(S,w):
    # The projecting pink panel on the masonry cheek reads up the street.
    S.block(w/2,-.036,1.589,.486,.118,1.972,'paint',0xd29179,ch=.039,axis=1)
    S.block(w/2,-.108,1.589,.408,.044,1.883,'paint',0xf3c4a4,ch=.029,axis=1)
    for j,ch in enumerate('BOULANGERIE'):
        S.sign_text(ch,w/2,-.135,2.339-.151*j,.062 if ch=='I' else .115,.112,0x63302e,'paint')


def wine(S):
    room(S,.348,7.237,2.986,2.83,[1.127,2.737,4.513,6.621])
    for x,z,w,h,y in [(2.028,.821,2.966,2.058,.159),(4.481,.681,.935,2.105,.093),
                      (6.529,.681,.935,2.105,.093),(5.505,.254,1.019,2.571,1.081)]:
        S.slab(x,y,z+h/2,w,h,0x778490,'vitrine')
    S.block(5.505,1.126,.482,1.018,.146,.463,'paint',0x52636c)
    S.block(5.084,.968,1.41,.039,.084,.359,'iron',0xc19b68)
    S.sign_text("L'AMI JAMES",3.884,-.046,3.337,4.049,.366,0x302728,'paint',depth=.016)
    for x,name in [(2.025,'BAR à VINS & BIERES'),(5.696,'CAVE à VINS & BIERES')]:
        S.sign_text(name,x,-.045,3.657,2.963,.137,0x3e3131,'paint')
    S.sign_text('Salle climatisée',2.028,.123,2.238,1.627,.155,MILK,'piece',shear=.13)
    for x,name in [(4.481,'BIÈRES'),(6.529,'VINS')]:
        S.sign_text(name,x,.061,2.144,.523,.112,MILK,'piece')
    S.bossage(.211,7.496,0,4.021,6.591,[(x,4.031,1.554,2.224,0) for x in (1.907,5.576)],pas=.426,large=1.042)
    for x in [1.808,3.723,5.618]:
        for z in [1.502,1.916]:
            S.block(x,2.437,z,1.733,.347,.069,'piece',OAK)
            for j in range(7):
                u=x+(j-3)*.199
                c=[0x434135,0x5a392d,0x323428][j%3]
                S.lathe(u,2.354,[(z+.034,.056),(z+.234,.056),(z+.266,.026),(z+.352,.022)],'glass',c,n=6)
                S.lathe(u,2.354,[(z+.079,.058),(z+.177,.058)],'piece',0xb79866,n=6)
    # Freestanding specials board, tucked against the downhill jamb.
    with S.local(7.362,-.459,.234,.298):
        for s in [-1,1]:
            for t in [-1,1]:S.beam((s*.286,t*.182,-.056),(s*.286,0,1.119),.039,'paint',OAK)
        S.block(0,-.096,.647,.551,.045,.821,'matte',0x29302e)
        for j,label in enumerate(['Vins de Loire','BIÈRES','Planches']):
            S.sign_text(label,0,-.123,.915-j*.231,.436-j*.046,.054,MILK,'piece',shear=.129)


def dining(S,key):
    # Each edge is slightly rotated. Keep its rear screen inside its lot.
    w={'cafe':4.061,'salle':3.081,'angle':2.122}[key]
    bays={'cafe':[(1.277,1.185),(2.991,1.289)],'salle':[(.8,1.148),(2.314,1.028)],
          'angle':[(.851,1.195)]}[key]
    label,x,width={'cafe':('Café',1.936,1.181),'salle':('Restaurant',1.547,2.762),
                   'angle':("de l'Église",1.064,1.791)}[key]
    S.sign_text(label,x,-.302,3.253,width,.299,MILK,'piece')
    room(S,.077,w-.077,2.996,2.557,[u for u,_ in bays])
    for u,a in bays:
        door=key=='salle' and u>2.
        bottom=.486 if door else .774
        S.slab(u,.136,(2.842+bottom)/2,a-.079,2.842-bottom,0x708796,'vitrine')
        if door:continue
        S.block(u,1.236,.971,.904,.665,.079,'piece',0xbc9161,ch=.018)
        S.block(u,1.236,.581,.088,.087,.804,'paint',OAK)
        S.block(u,1.801,.945,.667,.107,.812,'piece',0x814537,ch=.044)
        for s in [-1,1]:
            S.lathe(u+s*.226,1.198,[(1.012,.094),(1.035,.152)],'piece',MILK,n=10)
            S.lathe(u+s*.273,1.416,[(1.011,.036),(1.136,.045)],'glass',0xa1936c,n=8)
        S.block(u,2.403,1.963,.755,.117,.717,'paint',0x423327,ch=.037,axis=1)
        S.block(u,2.331,1.966,.657,.035,.614,'piece',0xd2a369)
        S.slab(u,2.309,1.968,.512,.363,0x89583d,'piece')


def pavement(S,key):
    # Sampled top of the raised pavement at each table's centre. The
    # 4 cm foot allowance absorbs the local crossfall without a new floor.
    x,y,h={'cafe':(2.799,-.973,43.052),'salle':(.824,-1.207,43.093),
           'angle':(1.013,-1.453,43.135)}[key]
    with S.local(x,y,h-PLACE):
        S.obstacle(-.832,.832,-.216,.216,-.089,.961,'Chaises en rotin')
        S.obstacle(-.322,.322,-.32,.32,-.081,.759,'Guéridon')
        if not S.low:facade(S,'terrasse')


def street(S,key,w):
    h=ELEVATION[key][0]
    if key=='fournil':
        S.obstacle(.191,3.117,-.233,.026,-.197,3.471,'Pâtisserie')
        S.obstacle(3.117,5.417,-.181,.026,-.197,2.661,'Vitrine')
        S.obstacle(5.417,6.837,-.066,.026,-.197,2.661,'Entrée de la boulangerie')
        # The soffit shelters the display behind the glass as well as
        # the recessed entrance. Keep the street edge at the fascia.
        S.cover(rectangle(.193,6.811,-.276,1.132),2.573)
    if key=='james':
        S.obstacle(.531,7.118,-.184,.032,-.18,.821,'Appui de la cave')
        with S.local(7.362,-.459,.234,.298):
            S.obstacle(-.301,.301,-.195,.19,-.107,1.139,'Ardoise')
    if key=='six':S.obstacle(.515,5.997,-.102,.021,-.233,2.895,'Ancienne boutique')
    if key in ('cafe','salle','angle'):
        end=2.122 if key=='angle' else w
        S.obstacle(.014,end-.015,-.168,.017,-.119,2.941,'Restaurant')
        S.cover(rectangle(.016,end-.016,-.397,1.132),2.795)
        pavement(S,key)
    if S.low:
        silhouette(S,key,w)
        return
    facade(S,key)
    # The upper partitions stop at the eaves and clear the show windows.
    z=3.022 if key in ('fournil','james','cafe','salle','angle') else -.386
    if key=='angle':
        S.block(1.71,.471,4.987,3.268,.172,3.931,'stone',.628)
        S.block(5.664,.471,3.191,4.477,.172,6.246,'stone',.628)
    else:
        S.block(w/2,.471,(h+z)/2-.053,w-.148,.172,h-z-.106,'stone',.628)
    if key in ('trois','passage','sept','six','huit'):
        x,y,n={'trois':(4.136,2.276,'3'),'passage':(1.357,2.812,'5'),'sept':(3.383,3.004,'7'),
               'six':(1.535,3.073,'6'),'huit':(3.563,2.669,'8')}[key]
        enamel(S,x,y,n)
    if key=='fournil':bakery(S)
    if key=='james':wine(S)
    if key in ('cafe','salle','angle'):dining(S,key)
    if key=='angle':
        S.block(7.063,-.034,3.721,.751,.094,.344,'paint',0xe2d7bf,ch=.021,axis=1)
        S.sign_text('PLACE',7.063,-.089,3.782,.317,.062,DARK,'paint')
        S.sign_text('SAINT-JEAN',7.063,-.089,3.671,.601,.088,DARK,'paint')
    if key=='passage':
        with S.local(1.953,0,4.65,pi/2):
            S.beam((0,0,0),(-.923,0,0),.044,'iron',DARK)
            S.beam((-.023,0,-.289),(-.512,0,0),.031,'iron',DARK)
            S.lathe(-.886,0,[(.052,.101),(.397,.163)],'lampes',0xffe6be,n=4,phase=pi/4)
            S.lathe(-.886,0,[(.387,.223),(.552,.057),(.618,.037)],'iron',DARK,n=4,phase=pi/4)
            for s in [-1,1]:
                for t in [-1,1]:
                    S.beam((-.886+s*.074,t*.074,.047),(-.886+s*.123,t*.123,.391),.016,'iron',DARK)


def build(low):
    S=Pierre('saint_jean',[-3.65,42.73,-119.43],218,low)
    for key,(number,datum,footprint) in HOUSES.items():
        (x,z),(u,v)=footprint[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle))
                  for i,j in footprint]
            road='Place Saint-Jean' if key in ('cafe','salle') else 'Rue Charles VIII'
            S.section(road,key+' · Maçonnerie et ardoise')
            S.solid(ring,-1.42,max(h for _,_,h in STACKS[key])-datum,key)
            roof(S,key,ring,datum)
            S.section(road,key+' · Façade')
            with S.local(0,0,PLACE-datum if key in ('cafe','salle') else 0):
                street(S,key,ring[1][0])
            if key=='fournil':
                with S.edge(ring[1],ring[2]) as w:
                    if not low:bakery_return(S,w)
                with S.edge(ring[2],ring[3]) as w:
                    with S.local(0,0,42.634-datum):street(S,'passage',w)
            if key=='huit':
                S.section('Place Saint-Jean','Restaurant · Angle')
                with S.edge(ring[4],ring[0]) as w:
                    with S.local(0,0,PLACE-datum):street(S,'angle',w)
    S.finish("Rue Charles VIII et place Saint-Jean. Huit emprises IGN, boulangerie de l’Église, "
             "L’ami James et café-restaurant de l’Église. Menuiseries et intérieurs interprétés.")


if __name__=='__main__':
    build(False)
    build(True)
