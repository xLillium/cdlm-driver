"""Rue Jeanne d'Arc, Dunois and Descartes. Survey notes in docs/precept-dunois.md."""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, mod, tint, lin, cos, sin, pi

# IGN BD TOPO X east, Z south. Start each ring on the left of the
# elevation as seen from outside. Datum at that corner, metres NGF.
HOUSES={
    'precept':(327565,43.810,[(-38.5,-151.605),(-29.7,-154.605),(-31.6,-160.705),(-33.3,-160.105),
                             (-33.7,-161.605),(-40.9,-157.405),(-40.5,-156.705)]),
    'link':(327564,43.783,[(-40.9,-150.805),(-38.5,-151.605),(-40.5,-156.705),(-42.8,-155.905)]),
    'court':(327656,43.766,[(-32.9,-129.105),(-27.1,-118.905),(-23.2,-121.405),(-27.4,-128.605),
                           (-30.4,-126.905),(-31.8,-129.505)]),
    'terrace':(327558,45.116,[(-31.6,-160.705),(-22.7,-163.305),(-23.5,-169.305),(-30.7,-167.405),
                             (-32.2,-169.305),(-35.2,-168.105),(-34.7,-167.005),(-39.2,-165.605),
                             (-39.8,-166.505),(-44.1,-165.105),(-43.8,-164.405),(-43,-162.605),
                             (-40.9,-157.405),(-33.7,-161.605),(-33.3,-160.105)]),
    'huit':(327556,45.624,[(-22.5,-171.005),(-17.3,-172.005),(-19.4,-180.505),(-22.9,-179.005),
                          (-24.1,-183.705),(-26.2,-182.905),(-26,-182.505),(-24.7,-176.105),(-23.9,-176.405)]),
    'six':(327557,44.692,[(-12.4,-173.205),(-13.5,-181.705),(-15.3,-187.305),(-20.5,-185.605),
                         (-20.4,-185.205),(-19.4,-180.505),(-17.3,-172.005)]),
    'descartes':(327559,50.294,[(-26,-182.505),(-32,-180.105),(-36.5,-178.205),(-34.9,-172.205),
                               (-34.7,-171.705),(-33.8,-172.105),(-24.7,-176.105)])
}
# LiDAR HD eave heights at the vertices above. The rear of 48 Descartes
# stands a full floor above its neighbours' court.
EAVES={
    'precept':[50.682,50.682,51.46,51.517,50.182,51.787,52.26],
    'link':[48.148,48.148,48.919,48.865],
    'court':[47.896,47.896,47.542,47.722,48.778,48.788],
    'terrace':[51.144,51.144,53.361,53.245,51.689,48.442,49.447,49.671,48.809,49.074,
               49.729,51.114,46.456,53.134,51.303],
    'huit':[51.52,51.52,52.09,52.429,52.518,52.64,52.93,53.356,51.164],
    'six':[51.348,51.348,51.722,51.339,51.5,51.954,51.931],
    'descartes':[52.903,52.903,52.849,52.95,52.959,52.974,53.087]
}
# x, y, top NGF and stack width. The pot positions on Jeanne d'Arc
# are read from the panorama, the others from rooffinish.json.
STACKS={
    'precept':[(1.646,3.349,54.47,.72),(5.761,3.526,54.789,.62)],
    'terrace':[(6.47,5.699,55.855,.914),(-.773,2.814,57.014,.821)],
    'huit':[(2.209,7.777,55.949,.641)],
    'six':[(13.035,4.305,55.868,.77),(1.159,4.433,53.884,.605)],
    'descartes':[(11.234,3.678,55.895,.709),(10.932,.54,53.827,.431)]
}
BAKU=json.loads(Path(__file__).with_name('baku').joinpath('precept_dunois.json').read_bytes())
SLATE=(.823,.864,.933)
IVORY=0xf3ebdb
INK=0x303839
BRASS=0xe6bf83


def facade(S,key):
    for part in BAKU[key]:
        mat=part['mat']
        pts=list(zip(*[iter(part['verts'])]*3))
        c=tint(part['col'])
        if mat in ('mineral','stone','crepi'):
            c=mod(c,(1.41,1.58,1.87) if mat=='mineral' else (1.32,1.47,1.74))
        def shade(x,y,z):
            if mat=='glass':return .68+.54*((z+.16)%3)/3
            dirt=.7+.3*min(1,max(0,z*.926))
            reveal=1.-.33*min(1,max(0,y*3.1))
            return dirt*reveal*(.968+.032*sin(x*5.87+1.6*sin(z*3.71)))
        S.put(pts,part['faces'],mat,c,vary=shade)


def chimney(S,x,y,h,w,pale):
    col=0xb3a99a if pale else 0x974f39
    S.block(x,y,h-1.653,w,.477,2.961,'stone',.738)
    S.block(x,y,h-.739,w+.024,.501,1.095,'paint',col)
    if S.low:return
    for z in [h-.57,h-.284]:S.block(x,y,z,w+.14,.594,.086,'mineral',.841)
    for dx in [-.24,.24]:
        S.lathe(x+w*dx,y,[(h-.252,.096),(h-.075,.081),(h-.049,.103),(h,.096)],
                'paint',0x894834,n=8)
        S.lathe(x+w*dx,y,[(h-.014,.071),(h+.002,.075)],'matte',INK,n=8)


def dormer(S,x,h,w=1.156):
    # Short hipped slate cap, stone cheeks and paired inset casements.
    a=w/2
    S.block(x,.845,h+.376,w,1.732,1.152,'slate',SLATE)
    S.block(x,.062,h+.481,w+.055,.228,1.022,'mineral',.94)
    e=h+.998
    l,r=x-a-.094,x+a+.094
    top=(x,.573,e+.493)
    for p,q in [((l,-.177,e),(r,-.177,e)),((r,-.177,e),(r,1.855,e)),((l,1.855,e),(l,-.177,e))]:
        face=[p,q,top] if p[1]==q[1] else [p,q,(x,1.855,e+.493),top] if p[1]<q[1] else [p,q,top,(x,1.855,e+.493)]
        S.panel3(face,'slate',SLATE)
    S.block(x,-.022,e-.031,w+.191,.368,.082,'mineral',.9)
    if S.low:S.slab(x,-.071,h+.452,w-.22,.837,INK)
    else:
        S.vitrage(x,-.125,h+.059,w-.26,.819,rows=3)
        S.frame(x,-.112,h+.007,w-.099,.959,.078,.147,.862,'mineral')


def roof(S,key,ring,datum):
    # Split the ends of the gables on the exact surveyed lines. All roof
    # polygons use the same vertices as the tops of the corresponding walls.
    pts=[(*p,h-datum) for p,h in zip(ring,EAVES[key])]
    split={}
    hips=[]
    def point(x,y,h):
        pts.append((x,y,h-datum))
        return len(pts)-1
    def edge(i,t,h):
        a,b=ring[i],ring[(i+1)%len(ring)]
        n=point(lin(a[0],b[0],t),lin(a[1],b[1],t),h)
        split.setdefault(i,[]).append((t,n))
        return n
    if key=='precept':
        a,b=edge(6,.3,53.872),edge(1,.595,53.688)
        faces=[(0,1,b,a),(a,b,2,3,4,5,6)]
    elif key=='link':
        a,b=edge(3,.435,50.916),edge(1,.591,50.863)
        faces=[(0,1,b,a),(a,b,2,3)]
    elif key=='court':
        a,b=edge(3,.692,49.686),edge(1,.433,49.7)
        faces=[(0,1,b,a,4,5),(a,b,2,3)]
    elif key=='terrace':
        a,b=point(-1.48,3.27,55.273),edge(1,.575,55.127)
        # A lower roof steps down to the west, across the terrace party line.
        c=edge(4,.736,51.854)
        d=edge(4,.736,48.345)
        e=edge(11,.185,52.216)
        f=point(*pts[a][:2],52.116)
        g=point(*pts[13][:2],49.104)
        split[12]=[(1,g)]
        faces=[(0,1,b,a,13,14),(b,2,3,4,c,a),(e,12,g,f),(e,f,d,5,6,7,8,9,10,11)]
        for row in [(g,13,a,f),(f,a,c,d)]:S.panel3([pts[k] for k in row],'stone',.797)
        hips.append((e,f))
    elif key=='huit':
        a,b=point(3.091,2.96,53.585),edge(2,.535,53.672)
        c=edge(6,.641,55.689)
        d=point(-.54,7.79,55.662)
        faces=[(0,1,a),(1,2,b,a),(a,b,3,8,0),(3,4,d),(4,5,6,c,d),(d,c,7,8,3)]
        hips.extend([(0,a),(1,a),(c,d)])
    elif key=='six':
        a,b=point(2.61,2.17,54.45),edge(2,.455,54.449)
        faces=[(0,1,2,b,a),(a,b,3,4,5,6),(0,a,6)]
        hips.extend([(0,a),(6,a)])
    else:
        a,b=edge(6,.451,55.218),edge(2,.59,55.215)
        faces=[(0,1,2,b,a),(a,b,3,4,5,6)]
    for face in faces:S.panel3([pts[k] for k in face],'slate',SLATE)
    for j,k in [(a,b),*hips]:
        p,q=pts[j],pts[k]
        f=min(.18,.068/math.dist(p,q))
        S.beam(tuple(lin(u,v,f) for u,v in zip(p,q)),tuple(lin(u,v,1-f) for u,v in zip(p,q)),
               .089,'iron',0x77797c,sides=7)
    for i in range(1,len(ring)):
        indices=[i]+[k for _,k in sorted(split.get(i,[]),key=lambda obj:obj[0])]+[(i+1)%len(ring)]
        row=[pts[k] for k in indices]
        with S.edge(row[0],row[-1]) as w:
            profile=[(math.dist(row[0][:2],p[:2]),p[2]) for p in row]
            side(S,key,i,w,profile)
    for i,(x,y,cap,width) in enumerate(STACKS.get(key,[])):
        chimney(S,x,y,cap-datum,width,i%2==1)
    if key=='huit':dormer(S,2.633,5.871)
    if key=='six':
        with S.local(7.286,.876,0):dormer(S,0,7.806,1.051)

# Only expose lights on free elevations. The stepped party wall of
# Descartes is shared by the Dunois wing below it.
RETURNS={
    ('court',1):[(2.138,2.489,.933,1.077)],
    ('court',2):[(x,.478,1.051,1.52) for x in (1.411,4.215,6.977)],
    ('court',3):[(1.994,1.313,.864,1.106)],
    ('terrace',2):[(x,z,1.106,1.549) for x in (1.491,3.763,5.975) for z in (1.719,4.742)],
    ('terrace',4):[(1.012,1.927,.788,1.071)],
    ('terrace',6):[(1.356,2.357,.806,1.065)],
    ('huit',2):[(1.938,2.225,1.089,1.428)],
    ('huit',4):[(1.087,5.153,.768,.876)],
    ('huit',8):[(x,z,.971,1.4) for x in (1.556,3.976) for z in (1.411,3.631)],
    ('six',2):[(1.473,5.761,.703,.721),(3.926,5.766,.701,.711)],
    ('six',6):[(1.314,1.157,1.116,1.668),(3.441,1.157,1.103,1.668),
               (1.314,3.852,1.079,1.645),(3.441,3.852,1.079,1.645)],
    ('descartes',1):[(1.301,.826,.894,1.219),(3.648,.862,.851,1.213)],
    ('descartes',5):[(x,z,1.112,1.501) for x in (1.689,4.801,7.916) for z in (-2.695,.332)]
}


def side(S,key,i,w,profile):
    bays=RETURNS.get((key,i),[])
    gable=(key,i)==('terrace',1)
    mat='crepi' if key in ('court','link') else 'stone'
    base=-4.337 if key=='descartes' else -.983
    h=min(t for _,t in profile)-.055 if bays else base
    if gable:h=44.933+6.15-45.116
    for (a,z),(b,t) in zip(profile,profile[1:]):
        if b-a<.0001:continue
        col=[tint(.617 if not bays else .88)]*2+[tint(.908)]*2
        if gable:col=mod(0xd0c2aa,(1.32,1.47,1.74))
        S.quad((a,0,h),(b,0,h),(b,0,t),(a,0,z),mat,col)
    if gable:
        with S.local(0,0,-.183):street(S,'gable',w,6.15)
        return
    if not bays:return
    if S.low:
        S.stripwall(0,w,0,base,h,mat,.917)
        for x,z,a,t in bays:S.slab(x,-.027,z+t/2,a,t,0x4c4946)
    else:
        S.envelope(0,w,0,base,h,bays,mat,.938)
        for x,z,a,t in bays:
            S.window((x,z,a,t),0,frame=IVORY,shutter=-1,sill=False,lights=True)
            S.block(x,-.028,z-.047,a+.159,.209,.094,'mineral',.896)
            if (key,i)==('six',6) and z>3:
                S.frame(x,-.033,z-.102,a+.249,t+.234,.117,.103,.921,'mineral')
                S.course(x,-.047,z+t+.122,a+.131,[(.085,.06,.837),(.154,.071,.96)])
                for s in [-1,1]:
                    u=x+s*a*.224
                    S.block(u,.038,z+.438,a*.431,.067,.851,'paint',IVORY)
                    for j in range(10):S.slab(u,-.001,z+.106+j*.073,a*.379,.019,0xbfb5a4)
    if (key,i)==('six',6):
        dormer(S,2.469,6.988)
        S.block(2.395,-.088,2.996,4.264,.202,.191,'paint',0x727073)
        if not S.low:S.course(2.519,0,3.398,4.767,[(.092,.054,.79),(.131,.147,.96)])
    if (key,i)==('court',2):dormer(S,4.17,4.097,1.421)


def number(S,x,z,label,y=-.094):
    w=.215 if len(label)==1 else .27
    S.block(x,y,z,w,.049,.156,'paint',0x365364,ch=.014,axis=1)
    S.sign_text(label,x,y-.029,z,.062 if len(label)==1 else .121,.087,IVORY,'paint')


def setting(S,x,y,h):
    # Oak pedestal and two upholstered chairs, crockery, stemware and a vase.
    S.block(x,y,h+.38,.117,.117,.744,'piece',0x453731)
    S.block(x,y,h+.051,.471,.476,.084,'piece',INK,ch=.053)
    S.block(x,y,h+.762,.977,.717,.065,'piece',0xc18a54,ch=.047)
    for s in [-1,1]:
        a=x+s*.674
        S.block(a,y,h+.466,.439,.487,.117,'piece',0x974930,ch=.046)
        S.block(a+s*.194,y,h+.707,.089,.489,.531,'piece',0xad5e40,ch=.044,axis=0)
        for u in [-.151,.151]:
            for v in [-.158,.158]:S.block(a+u,y+v,h+.213,.042,.042,.417,'piece',0x49332b)
        S.lathe(x+s*.302,y,h_profile(h,[(.796,.088),(.817,.132),(.826,.133)]),'piece',IVORY,n=10)
        S.lathe(x+s*.219,y+s*.212,h_profile(h,[(.796,.039),(.81,.009),(.881,.008),(.924,.048),(.99,.039)]),
                'piece',0xbd9774,n=8)
        S.block(x+s*.31,y-s*.192,h+.804,.197,.073,.018,'piece',0xddd4c8)
    S.lathe(x,y,h_profile(h,[(.796,.057),(.89,.069),(.978,.036)]),'piece',0x839275,n=8)
    for j in range(3):
        q=(x+.089*cos(2*j),y+.079*sin(2*j),h+1.106+.052*sin(4*j))
        S.beam((x,y,h+.947),q,.011,'piece',0x647240)
        S.beam(q,(q[0]+.039,q[1],q[2]+.066),.064,'piece',0xd39b57,sides=5)


def h_profile(h,pairs):
    return [(h+z,r) for z,r in pairs]


def room(S,corner):
    # The east room turns the corner. Let its timber floor and ceiling meet
    # the oblique wall pierced by the south-facing terrace window.
    x0,x1,floor,ceiling=(.011,5.591,.476,2.891) if corner else (.436,4.517,.181,2.573)
    width=x1-x0
    a=(x0+x1)/2
    back=3.423
    left=x0-.393 if corner else x0
    S.block((x1+left)/2,back,1.451,x1-left,.169,3.05,'piece',0xbb976e)
    S.block(x1,1.792,1.458,.113,3.225,3.037,'piece',0x8a6c4a)
    if not corner:S.block(x0,1.776,1.416,.11,3.29,3.039,'piece',0xbba483)
    outline=[(x0,.193),(x1,.193),(x1,back),(left,back)]
    S.prism(outline,ceiling-.002,ceiling+.1,'piece',0xc3ac88)
    # The terrain keeps rising inside each closed building. Two timber
    # platforms and the stepped rear banquette clear the underlying grade.
    if corner:
        S.prism(outline,.267,.475,'piece',0x815437)
        for l,r,z in [(2.50,2.801,.604),(2.801,3.091,.742),(3.091,x1,.876)]:
            S.block((l+r)/2,1.817,z-.24,r-l,3.23,.48,'piece',0x89583a)
        S.block(a,3.066,.774,width,.709,.436,'piece',0x67452e)
    else:
        for y0,y1,z in [(.193,.469,.214),(.469,.746,.343),(.746,1.795,.49),
                        (1.795,2.163,.633),(2.163,2.716,.762),(2.716,back,.94)]:
            S.block(a,(y0+y1)/2,z-.213,width,y1-y0,.426,'piece',0x865834)
    for y in [.91,1.94,3.021]:
        S.block(a,y,ceiling-.064,width,.135,.139,'piece',0x664332)
    S.block(a,3.117,1.006,width-.131,.405,.293,'piece',0x455448)
    S.block(a,3.236,1.287,width-.124,.139,.352,'piece',0x59694d)
    for x in ([1.22,4.198] if corner else [1.606,3.532]):
        setting(S,x,1.152,(.475 if x<2 else .876) if corner else .49)
        S.block(x,3.284,floor+1.62,.729,.124,.855,'piece',0x704932,ch=.027,axis=1)
        S.slab(x,3.211,floor+1.62,.652,.777,0xe3c68d,'piece')
        S.slab(x-.068,3.202,floor+1.56,.379,.457,0x975339,'piece')
        S.slab(x+.135,3.196,floor+1.782,.191,.358,0x536855,'piece')
        S.block(x,3.231,floor+1.939,.539,.116,.082,'piece',0x714832)
        S.beam((x,.91,ceiling-.052),(x,.91,floor+1.958),.019,'iron',INK)
        S.lathe(x,.91,h_profile(floor,[(1.825,.202),(1.887,.192),(1.995,.081),(2.024,.033)]),
                'piece',0xb17b48,n=12)
        S.lathe(x,.91,h_profile(floor,[(1.731,.052),(1.774,.093),(1.827,.066)]),'piece',0xf3d796,n=10)
    # Back-bar shelves and a row of bottles above the banquette.
    for j in range(2):
        z=floor+1.293+.394*j
        S.block(a,3.146,z,.872,.25,.053,'piece',0x51392c)
        for i in range(6):
            x=a+(i-2.5)*.136
            S.lathe(x,3.106,h_profile(z,[(.027,.046),(.203,.046),(.239,.019),(.31,.019)]),
                    'piece',[0x3e4737,0x865439,0x434136][(i+j)%3],n=6)
            S.slab(x,3.058,z+.124,.068,.084,0xd4b982,'piece')


def illumination(S,key):
    # Preserve the explicit -Y winding of both lights and the glass in front.
    S.section('Rue Jeanne d’Arc' if key=='precept' else 'Rue Dunois',key+' · Éclairage et verre')
    if key=='precept':
        S.slab(1.62,.159,1.515,1.269,1.811,0x80919a,'vitrine')
        S.slab(3.8,.191,1.644,.833,1.296,0x87969a,'vitrine')
        for x in [1.268,3.72]:S.slab(x,-.482,3.422,.144,.034,0xffe6bc,'lampes')
        windows=[(1.606,1.955),(3.532,1.955)]
    elif key=='gable':
        S.slab(2.919,.156,1.651,4.912,2.315,0x84939a,'vitrine')
        S.slab(.327,-1.082,4.763,.208,.272,0xffdb9c,'lampes')
        windows=[(1.22,2.25),(4.198,2.25)]
        for x in [1.254,2.522,4.361]:S.slab(x,-.177,2.869,.134,.043,0xffdfaa,'lampes')
    else:
        S.slab(7.804,.172,1.275,1.594,2.183,0x897d6b,'vitrine')
        S.slab(8.557,1.247,2.067,.121,.066,0xffcd86,'lampes')
        windows=[]
    for x,z in windows:
        S.slab(x,.815,z,.137,.071,0xffda8c,'lampes')
        S.slab(x,3.169,z+.165,.493,.045,0xffcd86,'lampes')
    S.part.finish(preserve_winding=True)


def lantern(S):
    # Wall lantern at the east corner, on a pair of wrought stays.
    x=.327
    S.block(x,-.032,4.263,.084,.093,.704,'iron',INK)
    for z in [4.163,4.451]:S.beam((x,-.049,z),(x,-.947,z),.039,'iron',INK)
    S.beam((x,-.271,4.158),(x,-.737,4.447),.033,'iron',INK)
    S.beam((x,-.922,4.148),(x,-.922,4.571),.048,'iron',INK)
    S.lathe(x,-.922,[(4.502,.086),(4.572,.172),(4.959,.239)],'glass',0xa1947e,n=4,phase=pi/4)
    S.lathe(x,-.922,[(4.95,.292),(5.014,.29),(5.178,.067),(5.244,.055)],'iron',INK,n=4,phase=pi/4)
    for s in [-1,1]:
        for t in [-1,1]:
            S.beam((x+s*.119,-.922+t*.119,4.555),(x+s*.172,-.922+t*.172,4.972),.021,'iron',INK)


# Opaque silhouette pass. Retain the glazed bays, shutters and cornices
# at the street, without repeating the joinery and interior geometry.
BAYS={
    'precept':[(1.62,.565,1.338,1.9),(3.8,.181,.984,2.283),(6.179,.629,1.221,1.836),(8.29,.226,.963,2.238),
               (2.023,3.519,1.214,1.904),(6.471,3.519,1.214,1.904)],
    'link':[(1.007,.414,1.038,1.76),(1.007,2.73,1.014,1.287)],
    'court':[(1.46,1.478,.844,.722),(4.66,-.087,1.023,2.331),(6.873,.668,1.073,1.521),(9.54,-.055,2.592,2.662),
             (4.67,3.034,.917,.565),(9.55,3.034,.917,.565)],
    'terrace':[(1.978,3.298,.782,1.312),(7.804,.154,1.668,2.239)],
    'gable':[(1.392,3.731,1.077,1.57),(4.725,3.731,1.077,1.57),(2.919,.476,4.931,2.349)],
    'huit':[(1.051,.66,1.091,1.549),(4.273,-.204,1.058,2.249),(1.574,2.908,1.025,1.584),(3.588,2.908,1.025,1.584)],
    'six':[(1.537,1.122,1.114,1.713),(4.399,1.048,1.071,2.145),(7.174,1.734,1.116,1.338),
           (1.537,3.978,1.187,1.616),(4.399,3.978,1.187,1.616),(7.174,3.978,1.187,1.616)],
    'descartes':[(1.289,.752,1.047,1.402),(3.211,.926,.871,1.215),(5.19,.309,.972,1.913)]
}


def street(S,key,w,h):
    if key=='court':
        # The rendered court dips lower than the 1 m grade grid at the
        # right jamb. A continuous stone tread meets both gate leaves.
        with S.local(9.54,0,0):
            a=1.3525
            S.prism([(-a,-.461),(a,-.461),(a,-.19),(-a,-.124)],-.5985,-.0855,'mineral',.813,1)
            S.floor([(-a,-.5985),(a,-.5985),(a,0),(-a,0)],-.157,grade_x=-.033/a,name='Seuil du portail')
    if S.low:
        S.quad((0,0,-.8),(w,0,-.8),(w,0,h),(0,0,h),'stone',.927)
        for x,z,a,t in BAYS[key]:
            light=key=='link' or key=='precept' and (z>3 or x==6.179)
            S.slab(x,-.027,z+t/2,a,t,0xbfb8ae if light else 0x494647)
        if key in ['precept','gable']:
            x,z,a=(2.494,3.06,3.932) if key=='precept' else (2.919,3.093,5.094)
            S.block(x,-.084,z,a,.206,.49,'paint',INK)
        return
    facade(S,key)
    if key=='precept':
        S.bossage(.342,8.925,0,.517,6.382,[(x,z-.127,a+.281,t+.414,0) for x,z,a,t in BAYS[key]],
                  pas=.337,lit=.007,ton=.684,large=.947)
        number(S,3.8,2.652,'4')
        number(S,8.29,2.652,'2')
        S.block(8.359,-.05,3.071,.744,.117,.336,'paint',0xebe0cb,ch=.029,axis=1)
        S.frame(8.359,-.114,2.928,.698,.288,.013,.012,0x927c62)
        S.sign_text('RUE',8.359,-.127,3.141,.186,.059,INK,'paint')
        S.sign_text('JEANNE D’ARC',8.359,-.127,3.028,.573,.071,INK,'paint')
        room(S,False)
        # Framed menu on the pier between the window and the grille.
        S.block(2.761,-.064,1.945,.424,.151,.621,'paint',INK,ch=.015,axis=1)
        S.slab(2.761,-.145,1.945,.367,.566,0xe6d4ad,'piece')
        S.sign_text('MENU',2.761,-.151,2.152,.174,.046,INK,'piece')
        for j in range(10):
            S.slab(2.761,-.152,2.073-j*.039,.273 if j%3 else .155,.008,0x654130,'piece')
    elif key=='terrace':
        rows=[(x,z-.126,a+.242,t+.312,0) for x,z,a,t in BAYS[key]]
        S.bossage(.029,w-.048,0,.321,5.848,rows,pas=.379,lit=.009,ton=.578,large=.834)
    elif key=='gable':
        number(S,5.621,2.344,'14')
        S.sign_text('P R E C E P T',2.919,-.151,3.135,2.552,.201,BRASS,'paint')
        S.sign_text('R E S T A U R A N T',2.919,-.151,2.957,1.323,.071,IVORY,'paint')
        for x in [1.254,2.522,4.361]:
            S.block(x,-.098,2.891,.186,.143,.098,'iron',INK)
        lantern(S)
        room(S,True)
    elif key in ('court','huit','six','descartes'):
        x,z,label={'court':(5.533,2.059,'3'),'huit':(4.273,2.334,'8'),
                   'six':(5.246,3.071,'6'),'descartes':(4.387,1.967,'48')}[key]
        number(S,x,z,label,-.043)


def build(low):
    S=Pierre('precept_dunois',[-30.25,45.24,-162.27],218,low)
    for key,(number_id,datum,footprint) in HOUSES.items():
        (x,z),(u,v)=footprint[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number_id],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle)) for i,j in footprint]
            road='Rue Jeanne d’Arc' if key in ('precept','link','court') else 'Rue Descartes' if key=='descartes' else 'Rue Dunois'
            S.section(road,key+' · Maçonnerie et ardoise')
            top=max((h for _,_,h,_ in STACKS.get(key,[])),default=50.916 if key=='link' else 50.462)
            S.solid(ring,-4.337 if key=='descartes' else -.983,top-datum,key)
            roof(S,key,ring,datum)
            S.section(road,key+' · Façade')
            street(S,key,ring[1][0],EAVES[key][0]-datum)
            if not low and key in ('precept','terrace'):
                illumination(S,key)
                if key=='terrace':
                    with S.edge(ring[1],ring[2]),S.local(0,0,-.183):illumination(S,'gable')
    S.finish("Rue Jeanne d’Arc, Dunois et Descartes. Sept emprises IGN, deux niveaux de rue, "
             "devanture et salles du Precept interprétées. Voir docs/precept-dunois.md.")


if __name__=='__main__':
    build(False)
    build(True)
