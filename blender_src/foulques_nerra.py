"""Langeais. Rue Foulques Nerra below the western rampart. See docs/foulques-nerra.md."""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, cos, sin, pi, lin, mod, tint

# Clockwise game XZ in metres. The first edge faces out along Blender -Y.
# Keep the tiny return to Charles VIII, both changes of direction at 10
# and the re-entrant corner between the two wings of 4.
HOUSES={
    'bis':(327649,41.775,[(-29.3,-76.305),(-12.7,-83.805),(-13.2,-84.805),(-11.4,-85.705),
                         (-13.6,-90.005),(-32,-81.805)]),
    'quatre':(327648,42.626,[(-2.6,-40.405),(3.2,-46.305),(-3.3,-52.305),(3.7,-57.105),
                             (.6,-62.805),(-2.7,-61.305),(-11.1,-57.205),(-9.8,-51.405),
                             (-15.9,-46.105),(-13.8,-40.505),(-7.8,-44.905)]),
    'six':(327647,42.917,[(-9.2,-33.905),(-2.6,-40.405),(-7.8,-44.905),(-13.8,-40.505),
                          (-14.8,-39.905),(-10.4,-34.905)]),
    'dix':(327644,43.361,[(-26.4,-20.705),(-20.2,-23.605),(-18.2,-25.505),(-19.7,-28.005),(-27.9,-25.405)]),
    'terrasse':(21602534,43.548,[(-35.5,-7.105),(-46.6,-.905),(-44.7,2.295),(-33.7,-3.905)]),
    'annexe':(327732,43.726,[(-48.8,-2.305),(-53.1,-.605),(-58.2,1.095),(-57.1,3.895),(-48.1,-.405)]),
    'est':(327729,43.844,[(-70.1,5.295),(-74.8,7.095),(-71.8,15.295),(-67,13.095)]),
    'ouest':(327728,43.857,[(-74.8,7.095),(-79.6,8.495),(-75.7,17.295),(-71.8,15.295)])
}
BAKU=json.loads(Path(__file__).with_name('baku').joinpath('foulques_nerra.json').read_bytes())
STREET='Rue Foulques Nerra'
SLATE=(.865,.895,.953)
IRON=0x38373b
MILK=0xf2e9da
BASE=-2.21
# Eaves and tile / slate breaks in NGF. Stack positions in house coordinates.
EAVES={
    'bis':[51.14,46.01,47.08,47.18,48.13,51.49],
    'quatre':[50.04,49.10,49.10,51.16,48.51,48.62,48.72,45.94,44.86,44.99,49.52],
    'six':[50.04,50.04,49.52,49.02,47.90,48.63],
    'dix':[50.63,50.63,50.63,50.74,49.85],
    'terrasse':[53.71]*4,
    'annexe':[46.875,46.875,46.875,49.61,48.58],
    'est':[49.56,49.56,49.68,49.74],
    'ouest':[49.55,49.55,50.10,49.68]
}
STACKS={
    'bis':[(.862,5.628,53.025,1.115),(10.69,3.667,51.032,.767)],
    'quatre':[(10.854,8.608,51.271,1.063),(5.757,14.185,53.842,.86),(.851,12.251,49.962,.826)],
    'six':[(1.498,6.602,50.701,.745),(1.421,2.341,52.106,1.077)],
    'dix':[(1.168,1.364,51.927,.948)]
}

# Edge number, offset along edge, difference in datum, assembly, masonry top.
FRONTS={
    'bis':[(0,0,0,'logis',51.14),(0,10.13,0,'aile',46.01)],
    'quatre':[(0,0,0,'quatre',49.1),(1,0,0,'pelouse',49.1)],
    'six':[(0,0,0,'six',50.04)],
    'dix':[(0,0,0,'dix',50.63),(1,0,0,'pan',50.63)],
    'terrasse':[(0,0,0,'caves',53.71)],
    'annexe':[(0,0,0,'remise',46.875),(1,0,.053,'cellier',46.875)],
    'est':[(0,0,0,'est',49.56)],
    'ouest':[(0,0,0,'ouest',49.55)]
}
# Windows, gates and transoms remain legible as single planes at distance.
BAYS={
    'logis':[(.738,1.86,1.246,[1.764,8.398]),(.009,2.803,1.264,[5.044]),
             (3.988,1.872,1.228,[1.764,5.044,8.398]),(7.004,1.311,.947,[1.764,5.044,8.398])],
    'aile':[(0,2.86,2.954,[2.166]),(.842,1.496,.965,[5.025]),(.069,2.224,.947,[6.946])],
    'quatre':[(1.213,1.06,.782,[1.583,6.66]),(.049,2.459,1.131,[4.095]),(3.922,1.624,1.124,[4.095])],
    'pelouse':[(3.563,1.716,1.041,[1.933,6.998]),(.444,1.583,1.181,[1.933,6.998]),(.309,1.718,.967,[4.934])],
    'six':[(.098,2.776,2.73,[1.946]),(.003,2.784,1.085,[4.884]),(.729,1.721,1.248,[7.553]),
           (4.087,1.874,1.197,[1.946,4.884,7.553])],
    'dix':[(.139,2.851,1.141,[1.296]),(.923,1.744,1.083,[3.529,5.659]),(4.213,1.964,1.117,[1.296,3.529,5.659])],
    'pan':[(4.213,1.964,1.117,[1.302]),(.918,1.749,1.083,[1.302])],
    'caves':[(.125,2.586,1.522,[1.58]),(.219,2.15,.886,[4.329]),(.397,1.987,1.116,[7.458]),
             (2.189,.905,.671,[9.17]),(1.314,2.447,2.039,[11.228])],
    'remise':[(.18,2.613,2.754,[2.432])],
    'cellier':[(.186,2.258,.971,[1.94]),(1.426,.782,1.244,[3.98])],
    'est':[(.981,1.432,1.177,[2.652]),(3.871,1.342,1.152,[2.652])],
    'ouest':[(.154,2.357,2.929,[1.937]),(.117,2.171,.962,[4.186]),(3.751,1.364,1.191,[2.946])]
}
NUMBERS={'logis':(6.09,2.286,'2 bis'),'quatre':(5.058,2.318,'4'),'six':(5.821,2.362,'6'),
         'dix':(2.313,2.545,'10'),'cellier':(2.854,2.126,'11 bis'),'ouest':(3.52,2.847,'1')}


def elevation(S,key):
    for part in BAKU[key]:
        mat=part['mat']
        pts=list(zip(*[iter(part['verts'])]*3))
        c=tint(part['col'])
        if mat in ('mineral','stone','crepi','rubble'):
            c=mod(c,{'stone':(1.32,1.47,1.74),'mineral':(1.41,1.58,1.87),
                     'crepi':(1.18,1.21,1.28),'rubble':(1.47,1.62,1.88)}[mat])
        def shade(x,y,z):
            if mat=='glass':return .68+.5*((z+.17)%3)/3
            dirt=.72+.28*min(1,max(0,z*.96))
            reveal=1.-.35*min(1,max(0,y*3.1))
            if mat=='rubble':dirt*=.88+.113*cos(3.3*x+.72*z)+.039*sin(8.13*z)
            return dirt*reveal*(.97+.03*sin(x*5.87+1.6*sin(z*3.71)))
        S.put(pts,part['faces'],mat,c,vary=shade)
    if key in NUMBERS:
        x,z,label=NUMBERS[key]
        w=.182+.047*(len(label)-1)
        S.block(x,-.074,z,w,.049,.156,'paint',0x2d4556,ch=.011,axis=1)
        S.sign_text(label,x,-.102,z,w-.093,.088,MILK,'paint')


def stack(S,x,y,h,w):
    S.block(x,y,h-1.812,w,.478,3.074,'stone',.785)
    S.block(x,y,h-.676,w+.021,.506,.803,'paint',0x945440)
    if S.low:return
    for z in [h-.91,h-.32]:S.block(x,y,z,w+.117,.608,.084,'mineral',.806)
    for t in [-.231,.231]:
        S.lathe(x+w*t,y,[(h-.315,.113),(h-.083,.087),(h-.067,.107),(h,.101)],'paint',0x92543d,n=9)
        S.lathe(x+w*t,y,[(h-.018,.07),(h+.002,.075)],'matte',IRON,n=9)


def dormer(S,x,z):
    # Slate cheeks run down into the roof. The pediment sits forward of
    # the sash so that there is a dark reveal even in the overhead sun.
    with S.local(x,.186,z):
        S.block(0,.944,.547,1.414,1.913,1.408,'slate',SLATE)
        S.prism([(-.72,1.238),(.72,1.238),(0,1.759)],-.09,1.99,'mineral',.953,1)
        for t in [-1,1]:
            S.beam((t*.818,.85,1.216),(0,.85,1.822),2.321,'slate',SLATE,depth=.083)
        if S.low:S.slab(0,-.077,.626,.944,1.071,0x44484c)
        else:
            S.vitrage(0,-.112,.117,1.002,1.044,rows=3,t=.039)
            S.frame(0,-.127,.059,1.268,1.164,.124,.195,.917,'mineral')
            S.block(0,-.167,.036,1.463,.325,.105,'mineral',.895)
            for t in [-1,1]:S.beam((t*.726,-.135,1.237),(0,-.135,1.779),.143,'mineral',.931,depth=.104)

# Only the exposed returns receive windows. Sills on the river side are
# below the corresponding street sills. Neither of the two shared walls
# between 4 and 6 carries a window.
RETURNS={
    ('bis',4):[(x,.48,1.021,1.487) for x in (2.115,5.631,8.207,11.947,15.424,18.534)]+
              [(x,z,1.059,1.484) for x in (11.947,15.424,18.534) for z in (3.851,6.884)],
    ('bis',5):[(x,z,1.171,1.716) for x in (1.622,4.369) for z in (.631,3.951,6.864)],
    ('quatre',2):[(1.617,.329,1.138,1.604),(1.617,3.455,1.129,1.619),(5.578,3.438,1.117,1.617)],
    ('quatre',3):[(1.396,.563,.867,1.183),(4.586,3.278,1.172,1.595),(2.496,4.478,.816,1.089)],
    ('quatre',4):[(1.705,z,1.091,1.486) for z in (.49,3.367)],
    ('quatre',5):[(x,z,1.112,1.581) for x in (1.999,4.57,7.44) for z in (.426,3.22)],
    ('quatre',8):[(x,.242,1.01,1.549) for x in (1.317,4.215)],
    ('six',4):[(x,z,1.061,1.453) for x in (1.596,4.941) for z in (.239,3.137)],
    ('dix',3):[(x,z,1.062,1.547) for x in (1.496,4.131,6.902) for z in (.448,3.519)],
    ('dix',4):[(2.198,.502,1.097,1.623),(2.198,3.63,1.097,1.666)],
    ('ouest',1):[(1.853,1.011,.705,1.063),(1.853,3.661,1.018,1.278),(5.206,3.627,1.013,1.304)]
}


def wall(S,key,i,row,bays=None):
    if bays is None:bays=RETURNS.get((key,i),[])
    if key=='bis' and i==4 and len(row)>2:
        # Split the actual reveals at the vertical change in roof height.
        t=math.dist(row[0][:2],row[1][:2])
        wall(S,key,i,row[:2],[b for b in bays if b[0]<t])
        wall(S,key,i,row[2:],[(x-t,z,w,h) for x,z,w,h in bays if x>t])
        return
    mat='rubble' if key in ('terrasse','annexe') else 'crepi' if key in ('ouest','est','six') else 'stone'
    base=min(p[2] for p in row)-.062 if bays else BASE
    for a,b in zip(row,row[1:]):
        if math.dist(a[:2],b[:2])<.0001:continue
        S.panel3([(*a[:2],base),(*b[:2],base),b,a],mat,[tint(.795 if bays else .61)]*2+[tint(.901)]*2)
    if not bays:return
    with S.edge(row[0],row[-1]) as w:
        if (key,i)==('quatre',8):
            # The last 9 cm meet 6 obliquely. Close them with the front
            # skin alone, keeping the thick reveal inside its own lot.
            S.panel3([(w-.09,0,BASE),(w,0,BASE),(w,0,base),(w-.09,0,base)],mat,.918)
            w-=.09
        if S.low:
            S.stripwall(0,w,0,BASE,base,mat,.883)
            for x,z,a,h in bays:S.slab(x,-.025,z+h/2,a,h,0x44484d)
        else:
            S.envelope(0,w,0,BASE,base,bays,mat,.918)
            for x,z,a,h in bays:
                blind=0x9ca6a6 if key=='six' else MILK if key=='quatre' and i in (4,5) else None
                S.window((x,z,a,h),0,frame=MILK,shutter=-1,blind=blind,lights=True,sill=False)
                S.block(x,-.019,z-.052,a+.197,.222,.098,'mineral',.849)
                S.block(x,.009,z+h+.072,a+.276,.127,.144,'mineral',.915)


def roof(S,key,ring,datum):
    # All knots on external edges are interpolated on the original ring.
    # This same list of breakpoints also closes the masonry under each pitch.
    pts=[(*p,h-datum) for p,h in zip(ring,EAVES[key])]
    split={}
    extra=[]
    def point(x,y,h):
        pts.append((x,y,h-datum))
        return len(pts)-1
    def edge(i,t,h):
        a,b=ring[i],ring[(i+1)%len(ring)]
        k=point(lin(a[0],b[0],t),lin(a[1],b[1],t),h)
        split.setdefault(i,[]).append((t,k))
        return k
    skip={i for i,*_ in FRONTS[key]}
    gables={}
    mat='slate'
    if key=='bis':
        # The porch of 327650 closes the east end. Its mating ridge is
        # 36% from (-13.6,-90.005), or 64% along our reversed edge.
        a,b=point(3.43,3.622,52.5),point(10.13,3.68,52.53)
        c,d=point(10.13,0,51.14),point(10.13,0,46.01)
        t=(ring[4][0]-10.13)/(ring[4][0]-ring[5][0])
        e,f=edge(4,t,47.04),edge(4,t,51.62)
        j,k=point(10.13,3.68,49.48),edge(3,.64,50.28)
        faces=[(0,c,b,a),(a,b,f,5),(5,0,a),(d,1,2,j),(2,3,k,j),(j,k,4,e)]
        extra=[(a,0),(a,5),(j,k)]
        skip.add(3)
        for indices in [(c,b,j,d),(b,f,e,j)]:S.panel3([pts[i] for i in indices],'stone',.868)
    elif key=='quatre':
        # Three intersecting ridges. The street gable is offset to the
        # right. The long ridge points across the lane, towards the bridge.
        a,b=edge(0,.585,52.16),point(5.16,10.25,51.81)
        c,d=edge(3,.293,53.23),edge(6,.705,53.04)
        e,f=point(5.09,13.79,53.06),edge(10,.35,51.48)
        j,k=point(.024,12.11,49.64),edge(9,.749,49.79)
        l,m=point(2.205,8.672,49.47),edge(0,.174,49.36)
        n=point(3.78,10.75,50.64)
        faces=[(a,1,2,b),(m,a,b,n,l),(0,m,l,f),(b,2,e,n),(2,3,c,e),(e,c,4,5,6,d),
               (e,d,7,j,n),(j,7,8,9,k),(k,10,f,l,n,j)]
        extra=[(d,e),(e,c),(j,k)]
        gables[0]=49.1
        skip.update([9,10])  # 6 supplies both halves of the common wall.
    elif key=='six':
        a,b=point(4.07,3.297,53.01),point(7.429,3.147,52.89)
        c=edge(1,.65,51.48)
        faces=[(0,1,b,a),(1,c,b),(b,c,2,3,a),(a,3,4,5,0)]
        extra=[(0,a),(a,3),(b,c)]
    elif key=='dix':
        a,b=point(3.513,1.972,52.69),edge(2,.323,52.41)
        faces=[(0,1,2,b,a),(a,b,3,4),(0,a,4)]
        extra=[(0,a),(4,a)]
    elif key=='terrasse':
        faces=[(0,1,2,3)]
        mat='matte'
    elif key=='annexe':
        faces=[(0,1,4),(1,2,3,4)]
    else:
        if key=='est':
            a,b=edge(0,.614,51.15),edge(2,.55,51.39)
        else:
            a,b=edge(0,.648,51.45),edge(2,.361,51.59)
            skip.add(3)  # 327729 owns the party wall.
        faces=[(0,a,b,3),(a,1,2,b)]
        gables[0]=EAVES[key][0]
    for face in faces:S.panel3([pts[i] for i in face],mat,SLATE if mat=='slate' else 0x9b6848)
    ridges=extra if key in ('terrasse','annexe') else [(a,b),*extra]
    for u,v in ridges:
        start,end=pts[u],pts[v]
        t=.101/math.dist(start,end)
        S.beam(tuple(lin(i,j,t) for i,j in zip(start,end)),tuple(lin(i,j,1-t) for i,j in zip(start,end)),
               .087,'iron',0x727379,sides=7)
    for i in range(len(ring)):
        if i in skip and i not in gables:continue
        row=[pts[i],*[pts[k] for _,k in sorted(split.get(i,[]))],pts[(i+1)%len(ring)]]
        if i not in gables:
            wall(S,key,i,row)
            continue
        z=gables[i]-datum
        for p,q in zip(row,row[1:]):
            poly=[(*p[:2],z),(*q[:2],z)]
            if q[2]>z+.0001:poly.append(q)
            if p[2]>z+.0001:poly.append(p)
            paint={'est':0xe2dbcf,'ouest':0xded4c2,'quatre':0xd4c9b9}[key]
            if len(poly)>2:S.panel3(poly,'crepi',mod(paint,(1.15,1.18,1.24)))
            # Stop the two verge feet short of the adjoining lot. Keep
            # their back edges in front of the skew party line.
            u=.057/(q[0]-p[0]) if p==row[0] else 0
            v=1-.057/(q[0]-p[0]) if q==row[-1] else 1
            start=(lin(p[0],q[0],u),-.079,lin(p[2],q[2],u))
            end=(lin(p[0],q[0],v),-.079,lin(p[2],q[2],v))
            S.beam(start,end,.159,'paint',0x544e49,depth=.104)
    for x,y,top,width in STACKS.get(key,[]):stack(S,x,y,top-datum,width)
    if key=='bis':
        dormer(S,14.864,4.235)
        with S.edge(ring[4],ring[5]):dormer(S,1.592,5.93)
    elif key=='quatre':
        with S.edge(ring[5],ring[6]):
            for x in (2.296,6.687):dormer(S,x,6.074)
    elif key=='annexe':
        with S.edge(ring[3],ring[4]) as w:
            S.beam((.058,0,49.61-datum),(w-.058,0,48.58-datum),.115,'iron',0x626666)

def retaining(S,ring):
    # The laser profile over the vault is horizontal at 53.71 with a low
    # stone parapet. Keep its rear face within the surveyed western wall.
    z=10.162
    for i in [0,1,3]:
        with S.edge(ring[i],ring[(i+1)%4]) as w:
            S.block(w/2,.157,z+.451,w-.039,.286,.934,'rubble',.858)
            S.block(w/2,.161,z+.967,w-.026,.37,.116,'mineral',.834)
            S.block(w/2,-.028,z-.136,w-.018,.176,.263,'stone',.973)
    if S.low:return
    # Weathered limestone outcrops and pockets of vegetation over the
    # barred cellar doors. Shallow relief leaves the pavement accessible.
    # A continuous broken ledge. Each cross-section projects from the
    # rubble to a lip and then recedes under the dressed upper wall.
    ledge=[]
    for j in range(34):
        x=.018+12.656*j/33
        b=4.532+.334*sin(j*.47)+.153*cos(j*2.39)
        h=5.434+.131*cos(j*.63)+.079*sin(j*1.67)
        d=.19+.089*cos(j*2.16)
        ledge.extend([(x,.005,b),(x,-.089,b+.094),(x,-d,b+.197),
                      (x,-d-.046,h-.143),(x,-.084,h),(x,.003,h+.076)])
    faces=[(i,i+6,i+7,i+1) for j in range(33) for i in range(6*j,6*j+5)]
    S.put(ledge,faces,'rubble',.748,vary=lambda x,y,z:.86+.126*sin(x*2.73+z*2.36)+.077*cos(x*4.325))
    S.bossage(.038,12.668,0,5.738,9.926,pas=.342,lit=.012,ton=.83,large=.836)
    for x in [.253,4.217,8.483,12.442]:
        S.block(x,-.047,7.752,.276,.138,4.451,'stone',.738)
        S.block(x,-.063,9.748,.419,.171,.187,'mineral',.786)
    for j in range(14):
        x=.028+.903*j
        S.block(x+.449,-.037,5.673+.048*sin(j*.47),.899,.139,.174,'mineral',.772+.11*cos(j))
    for j,x in enumerate([.228,2.911,5.703,6.042,8.232,9.746,12.433]):
        z=5.468+.147*cos(x)
        for k in range(3):
            u=x+.119*(k-1)
            h=z-.49-.92*(.5+.5*cos(j+2.32*k))
            S.beam((x,-.14,z),(u,-.318,h),.024,'matte',0x624b31)
            for i in range(8):
                t=i/8
                a=lin(x,u,t)+.04*sin(2.83*i)
                d=-.282-.054*t
                b=lin(z,h,t)
                c=(0x53603b,0x61733d,0x79854c)[(k+i+j)%3]
                s=(-1)**i*(.77+.38*cos(i*1.715+j*2.131))
                S.panel3([(a,d,b+.082),(a+s*.127,d-.054,b+.092),(a+s*.167,d-.073,b-.016),
                          (a+s*.076,d-.052,b-.115),(a,d,b-.042)],'matte',c)
    S.block(8.539,-.069,.731,.558,.139,1.231,'paint',0xb7af9f,ch=.024,axis=1)
    for z in [.594,1.072]:S.slab(8.539,-.142,z,.541,.017,IRON,'paint')


def plaque(S):
    x,z=7.535,3.073
    S.block(x,-.037,z,.876,.083,.423,'paint',0xe8e5de,ch=.026,axis=1)
    S.frame(x,-.084,z-.181,.809,.366,.015,.013,0x78949d)
    for t,text,w,h in [(.083,'Rue',.173,.076),(-.066,'FOULQUES  NERRA',.712,.087)]:
        S.sign_text(text,x,-.094,z+t,w,h,0x506a75,'paint',shear=.138)
    for s in [-1,1]:
        for t in [-1,1]:
            S.beam((x+.406*s,-.072,z+.175*t),(x+.406*s,-.099,z+.175*t),.021,'iron',IRON,sides=7)


def lantern(S,x,h):
    y=-.806
    S.block(x,-.055,h-.276,.137,.117,.591,'iron',IRON,ch=.026,axis=1)
    for t in (-.148,-.393):S.beam((x,-.041,h+t),(x,y,h+t),.041,'iron',IRON)
    S.beam((x,-.125,h-.387),(x,-.487,h-.143),.035,'iron',IRON)
    S.beam((x,y,h-.443),(x,y,h-.156),.066,'iron',IRON,sides=7)
    S.lathe(x,y,[(h-.203,.086),(h-.156,.161),(h+.197,.233)],'glass',0x918576,n=4,phase=pi/4)
    for s in [-1,1]:
        for t in [-1,1]:
            S.beam((x+s*.111,y+t*.111,h-.153),(x+s*.167,y+t*.167,h+.2),.019,'iron',IRON)
    S.lathe(x,y,[(h+.192,.263),(h+.236,.258),(h+.385,.043),(h+.463,.023)],'iron',IRON,n=4,phase=pi/4)
    S.section(STREET,'Lanterne · '+str(x))
    S.slab(x,y-.176,h+.023,.183,.253,0xffdc9d,'lampes')
    S.part.finish(preserve_winding=True)


def frontage(S,key,ring,datum):
    for i,x,z,name,top in FRONTS[key]:
        with S.edge(ring[i],ring[(i+1)%len(ring)]) as w:
            with S.local(x,0,z):
                if not S.low:elevation(S,name)
                else:
                    width=10.13 if name=='logis' else w-x
                    mat='rubble' if name in ('remise','caves') else 'stone'
                    S.panel3([(0,0,BASE),(width,0,BASE),(width,0,top-datum-z),(0,0,top-datum-z)],mat,.925)
                    for b,h,a,xs in BAYS[name]:
                        for u in xs:S.slab(u,-.033,b+h/2,a,h,0x48494c)
    if key=='terrasse':retaining(S,ring)
    if S.low:return
    if key=='quatre':
        plaque(S)
        lantern(S,7.914,4.416)
    elif key=='dix':
        with S.edge(ring[1],ring[2]):lantern(S,2.277,3.939)


def build(low):
    S=Pierre('foulques_nerra',[-36.76,43.53,-22.24],230,low)
    for key,(number,datum,fp) in HOUSES.items():
        (x,z),(u,v)=fp[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle)) for i,j in fp]
            S.section(STREET,key+' · Maçonnerie et couvertures')
            crest={'bis':53.025,'quatre':53.842,'six':53.01,'dix':52.69,'terrasse':54.735,
                   'annexe':49.61,'est':51.39,'ouest':51.59}[key]
            S.solid(ring,BASE,crest-datum,key)
            roof(S,key,ring,datum)
            S.section(STREET,key+' · Menuiseries et pierre de taille')
            frontage(S,key,ring,datum)
    S.finish('Rue Foulques Nerra. Huit emprises IGN au pied du château. '
             'Caves, baie sur jardin, menuiseries et faces masquées interprétées.')


if __name__=='__main__':
    build(False)
    build(True)
