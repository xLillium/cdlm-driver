"""Southern rue Anne-de-Bretagne, Langeais. Survey notes in docs/anne-bout.md."""
import json
import math
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, cos, sin, lin, mod, tint

BAKU=json.loads(Path(__file__).with_name('baku').joinpath('anne_bout.json').read_bytes())

# BD TOPO XZ, counterclockwise in Blender, first edge left to right from
# the road. Datum is the finished pavement at the first corner, in NGF.
HOUSES={
    'vingtHuit':(327485,42.671,[(-28.1,94.795),(-22.5,89.095),(-26.3,85.195),(-36.3,75.295),
                   (-38.4,77.595),(-41,80.595),(-37.2,84.795),(-34.6,81.995),(-31.5,85.195),(-34.4,87.995)]),
    'trenteDeux':(327486,42.698,[(-36.2,103.595),(-27.7,95.195),(-28.1,94.795),(-34.4,87.995),
                   (-37.2,84.795),(-41,80.595),(-43,82.795),(-35.6,91.595),(-39,94.495),
                   (-46.3,85.895),(-49.4,88.695),(-48,90.195),(-36.7,103.295)]),
    'trenteSix':(327488,42.547,[(-44.6,111.095),(-36.7,103.295),(-48,90.195),
                   (-51.6,93.595),(-45.7,100.995),(-50,105.195)]),
    'vingtTrois':(327622,42.485,[(-10,86.595),(-13.7,90.395),(-9.2,94.895),(-10.4,96.295),
                   (-8.8,97.895),(-8.4,97.995),(-8.1,97.995),(-7.8,97.895),(-7.6,97.495),
                   (-7.6,97.195),(-7.6,96.795),(-7.1,96.395),(-6.8,96.695),(-3.5,92.595)]),
    'vingtCinq':(327620,42.544,[(-13.7,90.395),(-20.2,97.095),(-18,99.595),(-16.1,98.095),
                   (-12.9,101.695),(-11.9,103.895),(-11.3,104.795),(-9.6,103.395),(-9.6,101.695),
                   (-11,99.995),(-8.8,97.895),(-10.4,96.295),(-9.2,94.895)]),
    'vingtSept':(327619,42.623,[(-20.2,97.095),(-25.5,102.095),(-11.6,118.295),(-6.5,124.495),
                   (-2.6,122.295),(-9.8,114.595),(-16.2,107.795),(-13.4,104.895),
                   (-14.5,103.395),(-12.9,101.695),(-16.1,98.095),(-18,99.595)]),
    'vingtNeuf':(327621,42.662,[(-25.5,102.095),(-35.9,112.095),(-26.3,122.295),
                   (-25.2,121.095),(-23.9,122.095),(-22.8,121.295),(-21.7,119.995),
                   (-22.5,118.295),(-18,114.095),(-13.4,119.795),(-11.6,118.295)]),
    'salon':(327814,42.489,[(-40.4,117.695),(-45,121.695),(-40.9,126.395),
                   (-36.7,123.695),(-35.9,125.095),(-34.8,123.195)])
}

# Perimeter heights and intermediate break points (edge fraction, NGF).
# The crest on the north side of 327485 is precisely 1 - .464 along
# the reversed last edge of 327482 in anne_sud.py.
EAVES={
    'vingtHuit':([48.68,48.68,49.05,48.17,52.61,49.21,49.17,52.42,52.18,49.29],
                 {1:[(.536,51.47)],2:[(.269,48.12),(.587,48.24)],4:[(.239,53.62)],
                  8:[(.192,53.32)],9:[(.683,51.19)]}),
    'trenteDeux':([49.93,49.93,50.99,53.22,52.87,52.54,50.13,53.92,51.08,
                   48.75,51.54,51.51,50.99],
                  {2:[(.387,56.71),(.817,53.94)],11:[(.544,51.26),(.799,56.67)]}),
    'trenteSix':([50.2,50.2,51.73,51.26,51.08,50.54],
                 {1:[(.236,53.49),(.486,51.51)],2:[(.599,53.58)],5:[(.479,53.59)]}),
    'vingtTrois':([50.6,50.6,51.61,51.47,50.62,50.62,50.62,50.62,50.62,50.62,50.62,
                   51.74,51.71,51.48],{1:[(.6,53.68)],12:[(.285,54.13)],13:[(.86,51.48)]}),
    'vingtCinq':([50.6,50.6,53.37,53.61,51.65,45.01,44.88,44.87,45.02,52.02,49.63,51.47,51.61],
                 {4:[(.466,50.59),(.466,45.13)],8:[(.534,45.16),(.534,50.66)],12:[(.4,53.68)]}),
    'vingtSept':([52.19,52.19,49.33,49.27,46.14,47.02,53.12,52.15,51.98,51.24,52.56,51.95],
                 {1:[(.06,52.9),(.661,52.74),(.89,50.19)],3:[(.495,49.47)],
                  5:[(.58,49.64),(.738,52.17)]}),
    'vingtNeuf':([52.19,52.19,52.73,52.77,52.04,51.95,52.02,52.81,52.74,49.46,47.02],
                 {1:[(.127,52.93)],10:[(.294,52.95),(.94,52.81)]}),
    'salon':([50.23,50.72,50.91,51.26,51.53,49.99],{2:[(.535,52.94)]})
}
SLATE=(.87,.91,.94)
ZINC=0x747678
IVORY=0xf5edda
INK=0x35485d
ROAD='Rue Anne de Bretagne'
PROFILES={((-26.3,85.195),(-22.5,89.095)):[(0,49.05),(.464,51.47),(1,48.68)]}
for key,(_,_,fp) in HOUSES.items():
    heights,extra=EAVES[key]
    for i,(a,b) in enumerate(zip(fp,fp[1:]+fp[:1])):
        PROFILES[a,b]=[(0,heights[i]),*extra.get(i,()),(1,heights[(i+1)%len(fp)])]


def sample(section,t,after=False):
    # A repeated station allows a vertical step in the roof profile.
    for (a,l),(b,r) in zip(section,section[1:]):
        if b>a and (t<b-1e-8 if after else t<=b+1e-8):return lin(l,r,(t-a)/(b-a))


def returns(S,key,ring):
    """Only build the part of a return exposed above the adjoining roof."""
    _,datum,fp=HOUSES[key]
    heights,extra=EAVES[key]
    def pt(i,t,h):
        a,b=ring[i],ring[(i+1)%len(ring)]
        return lin(a[0],b[0],t),lin(a[1],b[1],t),h-datum
    for i in range(1,len(ring)):
        a,b=fp[i],fp[(i+1)%len(ring)]
        own=PROFILES[a,b]
        other=PROFILES.get((b,a),[(0,datum-1.42),(1,datum-1.42)])
        cuts=sorted({round(t,8) for t,_ in own}|{round(1-t,8) for t,_ in other})
        for l,r in zip(cuts,cuts[1:]):
            h,k=sample(own,l,True),sample(own,r)
            u,v=sample(other,1-l),sample(other,1-r,True)
            if max(h-u,k-v)<1e-6:continue
            if min(h-u,k-v)<-1e-6:
                f=(h-u)/(h-u+v-k)
                peak=pt(i,lin(l,r,f),lin(h,k,f))
                face=[pt(i,l,u),peak,pt(i,l,h)] if h>u else [peak,pt(i,r,v),pt(i,r,k)]
            else:
                face=[pt(i,l,u),pt(i,r,v)]
                if k>v+1e-6:face.append(pt(i,r,k))
                if h>u+1e-6:face.append(pt(i,l,h))
            S.panel3(face,'stone',.854)
    return ([(*a,h-datum) for a,h in zip(ring,heights)],
            {i:[pt(i,t,h) for t,h in pts] for i,pts in extra.items()})


def roof(S,key,ring):
    p,q=returns(S,key,ring)
    datum=HOUSES[key][1]
    def pt(x,y,h):return x,y,h-datum
    if key=='vingtHuit':
        l,g,r=pt(.08,0,48.68),pt(3.86,0,53.216),pt(7.38,0,48.68)
        a,b=pt(3.74,2.911,53.25),pt(3.904,14.01,53.54)
        c,d=q[1][0],q[4][0]
        u,v=q[2]
        e,f=q[8][0],q[9][0]
        faces=[[p[0],l,a,f],[l,g,a],[g,r,c,a],[r,p[1],c],[c,p[2],u,p[8],e,a],
               [f,a,e,p[9]],[p[8],u,v,p[7]],[p[7],v,p[3],p[4],d,b],[p[7],b,d,p[5],p[6]]]
        ridges=[(g,a),(a,e),(a,c),(a,f),(b,d)]
    elif key=='trenteDeux':
        r,t=q[2]
        u,l=q[11]
        faces=[[p[0],p[1],p[2],r,l,p[12]],[l,r,t,p[7],p[8],u],
               [p[7],t,p[3],p[4],p[5],p[6]],[u,p[8],p[9],p[10],p[11]]]
        ridges=[(l,r),(p[7],p[4]),(u,p[8])]
    elif key=='trenteSix':
        r,t=q[1]
        l,d=q[5][0],q[2][0]
        a=pt(8.069,4.11,53.51)
        faces=[[p[0],p[1],r,a,l],[l,a,p[4],p[5]],[a,d,p[3],p[4]],
               [a,r,t],[a,t,p[2],d]]
        ridges=[(l,a),(a,r),(a,d)]
    elif key=='vingtTrois':
        r,l,d=q[1][0],q[13][0],q[12][0]
        a,b=pt(1.981,1.161,51.48),pt(3.586,4.196,54.13)
        faces=[[p[0],p[1],r,b,a,l],[l,a,p[13]],[a,b,d,p[13]],[b,r,p[2],p[11],p[12],d],
               [p[2],p[3],p[10],p[11]]]
        # Rounded stair projection behind the corner house.
        c=pt(6.492,8.084,51.91)
        arc=p[3:11]+[p[3]]
        faces.extend([[u,v,c] for u,v in zip(arc,arc[1:])])
        ridges=[(b,d),(b,r),(a,b)]
    elif key=='vingtCinq':
        l=q[12][0]
        a,b=pt(5.83,3.682,53.67),pt(5.947,7.541,53.49)
        (r,u),(v,t)=q[4],q[8]
        # Exposed wall above the low garden annexe.
        S.panel3([u,v,t,r],'stone',.78)
        faces=[[p[0],p[1],p[2],p[3],a,l],[l,a,p[10],p[11],p[12]],[p[10],a,b,p[9]],
               [a,p[3],p[4],r,b],[b,r,t,p[9]],[u,p[5],p[6],p[7],p[8],v]]
        ridges=[(l,a),(a,p[3]),(a,b),(b,r)]
    elif key=='vingtSept':
        a,b=pt(4.46,4.17,54.84),pt(4.52,8.53,54.88)
        c,d=pt(6.41,9.91,53.67),pt(6.58,13.79,51.13)
        e=pt(6.86,19.18,51.08)
        r,t,k=q[1]
        l,m=q[5]
        g=q[3][0]
        faces=[[p[0],p[1],r,a],[p[0],a,b,p[7],p[8],p[11]],[p[11],p[8],p[9],p[10]],
               [p[7],b,c,p[6]],[a,r,t,c,b],[p[6],c,t,m],[m,t,k,d],[d,k,e],[m,d,e,l],
               [k,p[2],p[3],g,e],[l,e,g,p[4],p[5]]]
        ridges=[(a,b),(a,r),(b,c),(d,e),(e,g)]
    elif key=='vingtNeuf':
        r=q[1][0]
        l,u=q[10]
        a,b=pt(8.28,7.77,55.62),pt(1.159,.471,52.44)
        c=pt(1.537,14.274,52.58)
        faces=[[p[0],p[1],r,a,b],[p[0],b,u],[b,a,c],[b,c,l,u],[r,p[2],a],
               [a,p[2],p[3],p[7],p[8],c],[p[3],p[4],p[5],p[6],p[7]],
               [c,p[8],p[9],p[10],l]]
        ridges=[(b,a),(a,r),(a,c),(a,p[2])]
    else:
        g,r=pt(3.432,0,52.75),q[2][0]
        faces=[[p[0],g,r,p[3],p[4],p[5]],[g,p[1],p[2],r]]
        ridges=[(g,r)]
    for face in faces:S.panel3(face,'slate',SLATE)
    for a,b in ridges:S.beam(a,b,.079,'iron',ZINC,sides=6)
    S.part.finish(preserve_winding=True)

# Stacks are independent of the ridge. Positions and upper extents follow
# the clusters of high returns rather than the BD TOPO nominal heights.
STACKS={
    'trenteDeux':[(11.47,4.118,57.08,.54,.943),(1.572,13.366,53.42,.621,.812)],
    'trenteSix':[(10.968,2.638,55.33,.532,1.15),(11.003,4.838,55.45,.602,1.038)],
    'vingtSept':[(-.894,4.347,55.39,.51,1.044)],
    'vingtNeuf':[(.772,4.762,55.72,.553,1.109),(13.847,6.613,54.48,.604,1.237)]
}


def skyline(S,key,datum):
    for x,y,h,w,d in STACKS.get(key,()):
        z=h-datum
        S.block(x,y,z-2.348,w,d,4.421,'stone',.738)
        S.block(x,y,z-.348,w+.065,d+.072,.437,'paint',0x945743)
        if S.low:continue
        for dz in [-.563,-.148]:
            S.block(x,y,z+dz,w+.118,d+.127,.076,'mineral',.849)
        for t in [-.227,.227]:
            S.lathe(x,y+t*d,[(z-.114,.118),(z+.083,.098),(z+.09,.121),
                    (z+.137,.117)],'paint',0x904933,n=8)
    if key!='vingtNeuf':return
    # The belvedere above the hip is visible from the back lane.
    with S.local(8.216,7.533,55.44-datum):
        S.block(0,0,-.394,2.431,2.604,1.169,'stone',.85)
        S.block(0,0,.645,2.266,2.433,1.012,'glass',0x3e454e)
        for z in [.169,1.15]:S.block(0,0,z,2.543,2.7,.158,'mineral',.973)
        for k in range(4):
            with S.local(ang=k*math.pi/2):
                a,b=(1.143,1.219) if k%2==0 else (1.219,1.143)
                if not S.low:
                    for j in range(5):S.block(a*(j/2-1),-b,.657,.109,.114,.919,'paint',IVORY)
                S.panel3([(-a-.14,-b-.14,1.217),(a+.14,-b-.14,1.217),(0,0,1.72)],'slate',SLATE)


def flank(S,w,xs,z,top):
    for x in xs:
        S.slab(x,-.018,z,1.151,2.095,0x444c50)
        if S.low:continue
        for s in [-1,1]:
            S.block(x+s*.628,-.009,z,.117,.127,2.137,'mineral',.918)
            S.block(x+s*.439,-.063,z,.231,.081,2.101,'paint',0xb6b8af)
        for y in [z-.327,z+.327]:S.slab(x,-.044,y,.879,.035,IVORY)
        S.slab(x,-.048,z,.052,2.119,IVORY)
        S.block(x,-.06,z-1.113,1.477,.178,.134,'mineral',.845)
        S.block(x,-.017,z+1.123,1.388,.166,.155,'mineral',.937)
    if top and not S.low:S.course(w/2,0,top-.247,w-.288,[(.092,.131,.83),(.168,.108,.97)])


def side_streets(S,key,ring):
    if key=='vingtTrois':
        # The side lane at 19 stays open. Four lower openings and three
        # upper ones turn the corner towards the railway.
        with S.edge(ring[13],ring[0]) as w:
            flank(S,w,[1.335,3.126,4.955,7.163],1.971,0)
            flank(S,w,[1.533,4.405,7.173],5.873,8.084)
    if key=='vingtNeuf':
        with S.edge(ring[1],ring[2]) as w:
            flank(S,w,[2.662,6.884,11.178],2.119,0)
            flank(S,w,[2.662,6.884,11.178],6.134,9.472)
        with S.edge(ring[7],ring[8]) as w:
            flank(S,w,[1.642,4.639],2.114,0)
            flank(S,w,[1.642,4.639],6.178,9.571)
    if key=='salon':
        with S.edge(ring[5],ring[0]) as w:
            flank(S,w,[2.083,5.854],5.168,7.383)


def facade(S,key):
    for part in BAKU[key]:
        mat=part['mat']
        pts=list(zip(*[iter(part['verts'])]*3))
        col=tint(part['col'])
        if mat in ('mineral','stone','crepi'):
            col=mod(col,{'mineral':(1.41,1.58,1.87),'stone':(1.32,1.47,1.74),
                         'crepi':(1.18,1.21,1.28)}[mat])
        def shade(x,y,z):
            if mat=='glass':return .79+.48*((z+.1)%3)/3
            if mat=='piece':return .81+.17*min(1,z*.66)
            foot=.73+.27*min(1,max(0,z*.92))
            reveal=1.-.33*min(1,max(0,y*3.1))
            return foot*reveal*(.976+.024*sin(7*x+1.6*sin(z*3.7)))
        S.put(pts,part['faces'],mat,col,vary=shade)


# Centre, sill, width and height in façade coordinates. The same schedule
# cuts the masonry joints around the detailed windows and colours the LOD.
BAYS={
    'vingtHuit':[(2.09,.065,2.93,2.66),(4.345,.854,1.08,1.74),(5.994,.039,1.109,2.573),
                 (1.987,3.443,1.28,1.718),(4.319,3.443,1.097,1.718),(6.649,3.443,1.055,1.718)],
    'trenteDeux':[(5.478,.086,1.532,3.028)]+[(x,.812,1.356,2.305) for x in [2.672,8.297,10.439]]
                 +[(x,4.117,1.325,2.173) for x in [2.672,5.478,8.297,10.439]],
    'trenteSix':[(1.876,.105,1.184,2.911),(5.028,.718,2.834,2.298),(8.217,.206,1.482,2.811)]
                +[(x,4.183,1.36,2.39) for x in [1.876,5.028,8.217]],
    'vingtTrois':[(1.232,.105,1.195,2.936),(3.652,.759,1.414,2.216),(3.652,4.45,1.448,2.596)],
    'vingtCinq':[(4.698,.125,1.48,2.984)]+[(x,.779,1.351,2.339) for x in [1.709,7.686]]
                 +[(x,4.236,1.407,2.588) for x in [1.709,4.698,7.686]],
    'vingtSept':[(1.297,1.064,1.298,2.672),(3.664,.099,1.588,3.637),(6.021,1.064,1.298,2.672)]
                 +[(x,4.728,1.255,2.994) for x in [1.297,3.664,6.021]],
    'vingtNeuf':[(7.171,.109,1.766,3.419)]+[(x,1.13,1.436,2.398) for x in [1.543,4.358,9.985,12.799]]
                 +[(x,4.637,1.395,3.028) for x in [1.543,4.358,7.171,9.985,12.799]],
    'salon':[(3.045,.046,5.172,2.754),(1.581,4.035,1.19,2.518),(4.442,4.035,1.19,2.518)]
}

PLATES={'vingtHuit':('28',5.128,2.424),'trenteDeux':('32',4.36,2.46),
        'trenteSix':('36',.865,2.523),'vingtTrois':('23',2.228,2.573),
        'vingtCinq':('25',5.821,2.533),'vingtSept':('27',2.444,2.734),
        'vingtNeuf':('29',5.939,2.596),'salon':('31',5.837,2.505)}


def silhouette(S,key,w,h):
    S.stripwall(0,w,0,-.51,h,'crepi')
    if key=='vingtHuit':
        S.panel3([(.08,0,h),(7.38,0,h),(3.86,0,10.545)],'stone',.947)
        S.slab(3.86,-.014,8.117,.642,.642,0x414951)
    if key=='salon':
        S.panel3([(0,0,h),(w,0,h),(w,0,h+.49),(3.432,0,10.261)],'stone',.934)
        S.slab(3.045,-.032,3.165,5.438,.763,INK)
        S.block(.434,-.703,5.258,.144,.622,1.725,'matte',INK)
    for x,z,a,b in BAYS[key]:
        S.slab(x,-.022,z+b/2,a,b,0x54504a if z<.3 else 0x424a53)
    for x in {'trenteDeux':[2.672,8.297],'trenteSix':[1.876,5.028,8.217]}.get(key,()):
        t=2.78 if key=='trenteDeux' else 2.46
        S.block(x,.899,h+t/2,1.521,1.9,t,'mineral',.881)
        S.slab(x,-.068,h+t*.45,1.113,t*.722,0x404552)

def salon(S):
    S.section(ROAD,'Le Salon by Gwen · Enseignes')
    S.sign_text('Le Salon',2.535,-.236,3.193,2.184,.371,IVORY,'paint')
    S.sign_text('by Gwen',4.412,-.236,3.136,1.376,.267,0xecd2a2,'paint',shear=.203)
    # Small gilt scissors with pierced handles and two tapered blades.
    for s in [-1,1]:
        x,z=1.088,3.162
        for j in range(10):
            def eye(k):
                t=k*math.pi/5
                return x-.141+.073*cos(t),-.24,z+s*.108+.066*sin(t)
            S.beam(eye(j),eye(j+1),.019,'iron',0xe4c892,sides=5)
        S.prism([(x-.119,z+s*.076),(x-.086,z+s*.101),(x+.276,z-s*.167),
                 (x+.157,z-s*.141)],-.249,-.222,'paint',0xe4c892,1)
    S.beam((1.031,-.23,3.162),(1.031,-.265,3.162),.042,'iron',IVORY,sides=8)
    for s in [-1,1]:
        with S.local(.434,-.71,0,s*math.pi/2):
            for j,ch in enumerate('COIFFURE'):
                S.sign_text(ch,0,-.093,5.93-.192*j,.079 if ch=='I' else .278,.157,IVORY,'paint')
    # One-sided emitters and window panes share a strict local -Y normal.
    # The full-height Piece rear wall in the Baku room orients the night pass.
    S.section(ROAD,'Le Salon by Gwen · Vitrage et éclairage')
    for x in [1.474,4.617]:S.slab(x,.069,1.564,1.848,2.278,0x9caeb0,'vitrine')
    S.slab(3.045,.344,1.399,1.021,2.612,0x9caeb0,'vitrine')
    for x in [1.341,4.74]:
        for s in [-1,1]:
            S.slab(x+s*.525,.786,2.673,.164,.106,0xffe6bc,'lampes')
    S.part.finish(preserve_winding=True)


def details(S,key,w,h):
    n,x,z=PLATES[key]
    S.block(x,-.073,z,.218,.043,.169,'paint',0x2a435a,ch=.018,axis=1)
    S.sign_text(n,x,-.101,z,.132,.093,IVORY,'paint')
    holes=[(*b,0) for b in BAYS[key]]
    if key in ('vingtTrois','vingtCinq','vingtSept','vingtNeuf','trenteDeux'):
        S.bossage(.02,w-.02,0,.223,h-.488,holes,pas=.392,lit=.009,
                  ton=.742,large=0 if key=='vingtNeuf' else 1.13)
        # Weathered limestone courses between the doorways.
        ends=[(x-a/2-.026,x+a/2+.026) for x,z,a,_ in BAYS[key] if z<.33]
        for l,r in [(0,ends[0][0]),(ends[0][1],w)]:
            if r-l>.12:S.block((l+r)/2,-.01,.213,r-l-.023,.095,.614,'stone',.628)
    if key=='vingtSept':
        for x in [1.297,3.664,6.021]:S.fleur(x,-.198,8.666,.171,8)
    if key=='salon':salon(S)


def build(low):
    S=Pierre('anne_bout',[-26.73,42.56,102.37],218,low)
    tops={'vingtHuit':53.62,'trenteDeux':56.71,'trenteSix':53.59,'vingtTrois':54.13,
          'vingtCinq':53.68,'vingtSept':54.88,'vingtNeuf':57.16,'salon':52.94}
    for key,(number,datum,fp) in HOUSES.items():
        (x,z),(u,v)=fp[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle))
                  for i,j in fp]
            w,h=ring[1][0],EAVES[key][0][0]-datum
            S.section(ROAD,key+' · Toiture et murs mitoyens')
            S.solid(ring,-1.42,tops[key]-datum,key)
            roof(S,key,ring)
            S.section(ROAD,key+' · Façade et souches')
            skyline(S,key,datum)
            side_streets(S,key,ring)
            if low:silhouette(S,key,w,h)
            else:
                facade(S,key)
                details(S,key,w,h)
    S.finish('Rue Anne-de-Bretagne, du 23 au 36. Huit emprises IGN, profils LiDAR HD et seuils '
             'sur le trottoir. Maçonnerie, lucarnes, belvédère et intérieur du salon interprétés.')


if __name__=='__main__':
    build(False)
    build(True)
