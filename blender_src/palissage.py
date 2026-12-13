"""Parametric hedge, briar and small garden tree nursery for the Lambert parcels.
Local size is 2.4 x 1 x 1.5 m for hedge runs and 2 x 2 x 2 m for shrubs.
All volumes take one slope and a scale per instance, preserving the root collar.
"""
from pathlib import Path
import sys,random
sys.path.insert(0,str(Path(__file__).parent))
from kit import *
R=random.Random(286213)
S=Kit('palissage')
def frame(x,y,z,a,b,h,index,col,tilt,bend=.096):
    # An uneven, folded pair of planes. The resulting mesh runs from dark
    # twig insertion to translucent shoot tips beyond the clipping plane.
    step=Vector((cos(a),sin(a),0))
    n=Vector((sin(a),-cos(a),0))
    v=(n*sin(tilt)+Vector((0,0,cos(tilt))))*h
    p=Vector((x,y,z))
    p-=v*.21
    u0=(index%2)*.5+.002;v0=(index//2)*.5+.002
    pts=[];color=[];faces=[];uv=[]
    for i,c in enumerate((-.5,0,.5)):
        for t in (0.,1.):
            pts.append(tuple(p+step*(b*c)+v*t+n*(bend*(1-2*abs(c))*(.513+.48*t))))
            color.append(mod(col,(.347+.65*t)*R.uniform(.91,1.05)))
        if not i:continue
        j=i*2
        faces.append((j-2,j,j+1,j-1))
        l=u0+.248*(i-1);r=l+.248
        uv.append([(l,v0),(r,v0),(r,v0+.496),(l,v0+.496)])
    S.put(pts,faces,'leaf',color,uv,[0,1])
def layer(label,kind,x,y):
    piece=S.parts[-1];piece.finish()
    ob=piece.ob
    if not ob:return
    # Vertex normals follow the envelope, retaining the individual leaves'
    # normal maps without the checkerboard of flat billboard normals.
    normals=[]
    for pt in ob.data.vertices:
        u,v,w=pt.co
        u-=x;v-=y
        if kind==0:
            outward=Vector((max(0,(abs(u)-.954)*1.01)*(1 if u>0 else -1),v, max(.035,(w-1.11)*1.67)))
        else:
            outward=Vector((u,v,max(.107,w-.526)))
        normals.append(outward.normalized())
    for face in ob.data.polygons:face.use_smooth=True
    ob.data.normals_split_custom_set_from_vertices(normals)
def clipped_core(i,medium):
    # Stepped double bevel around the top rather than a rectangular prism.
    # Slightly expanded at module ends so the continuous hedge casts one shadow.
    h=1.392 if not medium else 1.493
    width=.425 if not medium else .508
    pts=[];faces=[];shades=[];tex=[]
    profile=[(-.73,-.081,.31),(-1,.216,.56),(-1,.779,.73),(-.886,.94,.922),(-.542,1,.97),(.52,1,1.),(.928,.919,.94),(1,.76,.756),(1,.163,.637),(.661,-.081,.31)]
    if medium:profile=[(-.92,-.095,.435),(-1,.854,.77),(-.66,1,.99),(.717,1,1.),(1,.837,.79),(.933,-.095,.42)]
    n=len(profile)
    for k in range(4 if not medium else 2):
        x=lin(-1.228,1.226,k/(3 if not medium else 1))
        for j,(d,t,col) in enumerate(profile):
            y=(width*d+R.uniform(-.031,.029))*(.906 if i==1 and t>.9 else 1)
            z=t*h+R.uniform(-.031,.032)
            if i==1 and t>.754:z+=R.uniform(.034,.079)
            pts.append((x,y,z))
            shades.append(mod(.92,R.uniform(.884,1.)*col))
            if k:
                a=(k-1)*n+j;b=(k-1)*n+(j+1)%n
                faces.append((a,b,b+n,a+n))
                u=pts[a][0]/1.421;v=pts[a+n][0]/1.421
                t0=j*3.924/n;t1=(j+1)*3.924/n
                tex.append([(u,t0),(u,t1),(v,t1),(v,t0)])
    end=len(pts)-n
    faces.extend([tuple(range(n-1,-1,-1)),tuple(range(end,end+n))])
    tex.extend([None,None])
    S.put(pts,faces,'hedge',shades,tex,range(len(faces)-2))
def clipped_leaves(i):
    for side in (-1,1):
        for j in range(93):
            ang=R.uniform(-.59,.619)+(pi if side>0 else 0)
            x=R.uniform(-1.211,1.211)
            z=.03+1.246*((j+.5)/93)
            y=(.402+R.uniform(-.051,.032))*side
            sx=R.uniform(.321,.679)
            sy=R.uniform(.346,.611)
            index=(1 if R.random()>.23 else 0) if not i else (0 if R.random()>.151 else 2)
            col=(.671+.244*z)*R.uniform(.661,1.113)
            frame(x,y,z,ang,sx,sy,index,col,R.uniform(-.098,.572),R.uniform(.029,.086))
    for j in range(57):
        x=R.uniform(-1.179,1.186)
        a=R.random()*tau
        y=R.uniform(-.287,.297)
        frame(x,y,1.332+R.uniform(-.032,.073),a,R.uniform(.39,.579),R.uniform(.326,.518),i,R.uniform(.852,1.07),R.uniform(.913,1.625),.044)
    for end in (-1,1):
        for j in range(22):
            y=R.uniform(-.311,.313)
            z=R.uniform(.085,1.319)
            frame(end*1.202,y,z,end*pi*.5+R.uniform(-.356,.361),.378,R.uniform(.31,.464),i,.621+.293*z,R.uniform(.04,.28),.026)
def round_core(i,medium):
    profile=[(-.094,.411,.217),(.293,.766,.441),(.68,.891,.58),(1.322,.884,.78),(1.72,.561,.91),(1.856,.218,.976)]
    if i==1:profile=[(.126,.172,.214),(.618,.573,.476),(1.008,.853,.703),(1.36,.891,.739),(1.638,.681,.9),(1.837,.323,.998)]
    if medium:
        profile=[(z*1.047,r*1.119,c) for z,r,c in profile[::2]+[profile[-1]]]
    S.lathe(.0,.0,profile,'hedge',.991,n=7 if medium else 11)
    if not medium:
        for j in range(5):
            a=2.41*j
            z=.703+.644*R.random()
            r=.315+.172*R.random()
            S.lathe(.567*cos(a),.542*sin(a),[(z-.675,.071,.456),(z-.121,r*.82,.652),(z+.167,r*.811,.806),(z+.329,.104,.913)],'hedge',.928,n=6)
def bush_leaves(kind):
    for i in range(165):
        a=i*2.39996323
        t=R.uniform(-.865,1.)
        w=sqrt(1-t*t)
        r=R.uniform(.719,.975)
        h=R.uniform(.413,.737)
        x=w*r*cos(a);y=w*r*sin(a)
        z=.91+t*.798+(kind==1)*.201
        flower=kind==1 and i%7==0
        shade=(.627+.246*z)*R.uniform(.833,1.017)
        frame(x,y,z-.067,a+pi*.5+R.uniform(-.68,.683),h*R.uniform(.73,1.3),h,2 if flower else 1-kind,shade,R.uniform(.115,.965)+.218*t,.047)
def build():
    for k,(label,kind) in enumerate([('Troene',0),('Charmille',0),('Laurier',1),('Abelia',1)]):
        x=(k-1.5)*3.281
        for j,postfix in enumerate(['Foliage','Core','Distant']):
            y=(1-j)*2.921
            S.item('01 · Haies' if kind==0 else '02 · Massifs',label+postfix,(x,y,0.))
            with S.local(x,y,0):
                if kind==0:
                    if j==0:clipped_leaves(k)
                    else:clipped_core(k,j==2)
                else:
                    if j==0:bush_leaves(k-2)
                    else:round_core(k-2,j==2)
            if j==0:layer(label,kind,x,y)
    S.write('Original metric planting nursery. Foliage and Core are superimposed for the near model. Distant uses the same origin.')
if __name__=='__main__':build()
