"""Individual stalls, in survey metres. All occupancy is illustrative.

Surveyed rows use the same local axes as their painted boundaries. No new
road, routing decision, invented kerb or permanent car on a junction.
"""
from geo import ROOT
import math,sys,random
sys.path.append(str(ROOT/'blender_src'))
from landmarks_school_site import A,F

def mistrais(place):
    # Diagonal on the eastward bend. Leave clear gaps at both white piers
    # and keep the first four spaces off the raised zebra and curved corner.
    for i,k in enumerate('ct.tec..tcet..c'):
        if k not in 'ctev':continue
        if i<7:
            u=26.931+(i+.5)*2.536
            a=.05
            v=20.647+a*(u-27)+2.246
        else:
            u=44.683+(i-7+.5)*2.536
            a=.106
            v=21.813+a*(u-46)+2.187
        if 58.26<u<63.59:continue
        place(A,u-a*2.22,v,a+(math.pi if i in (0,1,6,9,10,14) else 0.),k,
              paint={0:0xc2c0b9,3:0x32353a,5:0x3e4e63,8:0x454746,9:0xaba8a6,
                     10:0x20333c,11:0xbc201d}.get(i))
    # Between the chestnuts outside the school. Retain the queue for taxis.
    for i,k in enumerate('t.cec'):
        if k=='.':continue
        u=30.737+(i+.5)*2.573
        place(A,u-.082,10.06+.041*(u-31),.019+(math.pi if i%2 else 0.),k)
    for i,k in enumerate('vcct.ec'):
        if k=='.':continue
        u=50.878+(i+.5)*2.62
        place(A,u-.563,10.679+.139*(u-51.2),.247+(math.pi if i in (1,5) else 0.),k)
    # The staff courtyard follows its own surveyed local frame, not the
    # compass direction of the street. Only bays enclosed by the apron.
    for x,line,sign in [(25.427,'.ctt.c.',1),(36.971,'.e.cct',-1),(49.627,'.ttvc.',1)]:
        for i,k in enumerate(line):
            if k not in 'ctev':continue
            y=-23.927+(i+.5)*2.554+(x-23)*.144
            place(F,x,y,.148+sign*math.pi/2+(math.pi if i==3 else 0),k,private=True)
    for i,k in enumerate('c.tte.ev.c.'):
        if k=='.':continue
        u=-84.233+(i+.5)*2.568
        place(F,u+.024,-89.859,(i%3==0)*math.pi,k,offset=.053,
              paint=0xe6e5dc if not i else None,private=True)

def residence(place):
    from residence_site import BAYS,RACAN,MIST,FOUG
    # The paint pass and the cars share the exact same row definition and
    # bay count. Face some vehicles towards the lane and some into the bay.
    for j,(f,a,b,v,w,count,occupancy) in enumerate(BAYS):
        for i,k in enumerate(occupancy):
            if k=='.':continue
            u=a+(i+.5)*(b-a)/count
            back=(i+j*2)%7 in (1,3,4)
            if f is RACAN and a>20 and i<3:back=False
            if f is FOUG and -13.528<u<-8:back=False
            yaw=math.pi if (v>0)^back else 0
            colour=None
            if f is RACAN and a>20:colour={0:0xc2bdb2,1:0xdd8e18,2:0x174ca4}.get(i)
            if f is MIST and 6<u<8.439:colour=0xe0c66c
            if f is FOUG and -13.528<u<-8:colour=0x9ea0a7 if i==0 else 0xcecab6
            place(f,u,-(v+w)*.5,yaw,k,paint=colour,private=True)

def boyer(place):
    from boyer_site import F,RANGS,ARBRE,EAST
    # Alternating orientations, family cars, vans and two open accessible bays.
    paints=[0x646a71,0xe3e2d9,0x26373e,0x283942,0xc0c4c6,0xe5e2dc,0x772820,0x505c63,
            0xb7c0c6,0x354a58,0xb52329,0x263f75,0x57646a,0x20262c,0x969da4]
    for j,(a,b,v,w,line) in enumerate(RANGS):
        for i,k in enumerate(line):
            if k=='.':continue
            u=a+(i+.5)*(b-a)/len(line)
            yaw=math.pi if (j in (1,3,5))^((i*3+j)%7<3) else 0
            c=paints[(i*4+7*j)%len(paints)]
            if not j:c=[0x293740,0xe6e5df,0x434a50,0x592321,0x989d9a,0x343d49,0x82858a,0x2d3539][i]
            place(F,u,-(v+w)*.5,yaw,k,paint=0xeeeae0 if k=='v' else c,private=True)
    for j,(a,b,line) in enumerate(ARBRE):
        for i,k in enumerate(line):
            if k=='.':continue
            v=a+(i+.5)*(b-a)/len(line)
            place(F,sum(EAST)/2,-v,(-1 if i%4 in (1,2) else 1)*math.pi/2,k,
                  paint=0xe6e5e2 if k=='v' else paints[(7*i+j)%len(paints)],private=True)
    for i,(u,v,k,c) in enumerate([(20.31,30.855,'c',0x2c3541),(20.36,36.768,'c',0xffffff),
              (20.335,47.817,'t',0x20252d),(20.376,53.637,'e',0x415469),
              (20.363,65.723,'c',0xb7b9b4),(-20.512,4.421,'c',0x97262a)]):
        place(F,u,-v,math.pi if u<0 else 0.,k,paint=c,private=True)

def juillet(place):
    from juillet_site import J,STANDS,cote
    for j,(a,b,v,d,w,line) in enumerate(STANDS):
        for i,k in enumerate(line):
            if k=='.':continue
            u=a+(i+.5)*(b-a)/len(line)
            place(J,u,-cote(v,u),math.atan2(w,d)+(math.pi if j else 0),k,private=True)

def martin(place):
    from martin_site import R,RANGS,PARALLELES,OUEST,recul
    for k,(a,b,v,w,line) in enumerate(RANGS):
        for j,c in enumerate(line):
            if c=='.':continue
            u=a+(b-a)*(j+.5)/len(line)
            yaw=math.pi if (k in (0,5,7,8))^((j+3*k)%5==1) else 0
            colour=0xa12725 if not k and not j else 0xe7e6db if c=='v' else None
            place(R,u,-(v+w)*.5,yaw,c,paint=colour,private=True)
    a,b,v,w,line=PARALLELES
    for j,c in enumerate(line):
        if c!='.':place(R,a+(b-a)*(j+.5)/len(line),-(v+w)*.5,-math.pi*.5,c,private=True)
    for k,(a,b,line) in enumerate(OUEST):
        for j,c in enumerate(line):
            v=a+(b-a)*(j+.5)/len(line)
            if c!='.':place(R,recul(v)+2.594,-v,1.597+(math.pi if j%3==0 else 0),c,private=True)

def europe(place):
    # The long axis of the building is oblique to the street-side bays.
    # Leave the approach to both the market and library open.
    from residence_site import Grid
    lot=Grid(0,0,0)
    for x,z,yaw,model in ((133.39,3.49,-2.445,'t'),(169.51,11.38,-.908,'c'),
                          (174.57,18.02,2.234,'e'),(163.95,50.45,.697,'c'),
                          (169.66,45.67,-2.445,'e'),(152.16,60.33,.697,'c')):
        place(lot,x,-z,yaw,model,private=True)

def lac(place):
    from etang import PARK,POOL
    for i,(y,k) in enumerate(((-4.83,'t'),(-1.61,'c'),(2.26,'c'),(16.81,'e'))):
        place(PARK,-36.79,y,(-1 if i%2 else 1)*math.pi/2,k,private=True)
    # Leave the accessible berth and the two pedestrian landings free.
    place(POOL,7.573,20.92,0.,'c',offset=.031,paint=0x5c758a,private=True)

def parked():
    # c city car, t compact, e estate, v short wheelbase service van.
    kinds={'c':'city','t':'traffic','e':'estate','v':'van'}
    rows=[]
    def place(f,u,v,angle,k,*,paint=None,offset=0.,private=False):
        seed=round((u+300)*12581+v*11303)
        rng=random.Random(seed)
        x,n=f.xy(u+rng.uniform(-.061,.061),v+rng.uniform(-.102,.102))
        r=dict(id=kinds[k],x=round(x,3),z=round(-n,3),yaw=round(f.angle+angle+rng.uniform(-.036,.037),6),
               seed=seed,rack='bars' if k=='e' and rng.random()<.54 else False)
        if paint is not None:r['paint']=paint
        if offset:r['lift']=offset
        if private:r['yard']=True
        rows.append(r)
    mistrais(place)
    residence(place)
    boyer(place)
    juillet(place)
    martin(place)
    europe(place)
    lac(place)
    from fourchine_parking import parked as fourchine
    fourchine(place)
    return rows
