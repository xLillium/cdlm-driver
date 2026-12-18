"""RIVE 37 | millimetre cutting patterns and closed hard-surface profiles.
Build the two pattern files, replay Baku's brushes, then bind and pack.
Run build.ps1 from this directory or the project root.
"""
import sys, math
sys.dont_write_bytecode=True
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parents[2])]
from vehicle_tools import *
from vehicle_people import Rig
import vehicle_tools, vehicle_tailor
from math import atan, atan2, radians, exp
OUT=PROJECT/'qa/tmp/baku-chars/driver'
OUT.mkdir(exist_ok=True,parents=True)
X,Y,Z=[V(v) for v in [(1,0,0),(0,1,0),(0,0,1)]]
L='Leather'
Q='Quilting'
T='Trim'
C='Cream'
B='Brass'
N='Coat'
K='Rubber'
A='Lacquer'
P='PaintedStripe'
S='Stud'
palette={N:0x152B31,T:0x217B78,'Denim':0x16292F,'Shoe':0x111C21,
         'Shirt':0x1C2527,'Skin':0xBD815F,L:0x121A1F,Q:0x283D42,
         'Harness':0xc39353,C:0xf5e9c9,'Vermilion':0xb83f23,K:0x090f14,
         S:0xa5b3b6,A:0xEADDBB,P:0x086766,'Visor':0x153941,B:0xCE9347,
         'Thread':0x9ca99e,'Alcantara':0x384849,'Bronze':0xc4924f}
def style(w,walk):
    if walk:
        w.paint('VertexCloth',0xffffff,.018,.65)
        w.paint('VertexShell',0xffffff,.21,.23,.55)
        w.paint('VertexVisor',0xffffff,.74,.12,.43)
    else:
        w.paint('VertexTextile',0xffffff,.045,.58)
    for name,rgb in palette.items():
        hard=name in [B,P,A,'Visor']
        if not walk:
            rgb={N:0x18272c,'Denim':0x18272c,T:0x207980,L:0x11181c,
                 'Shoe':0x11181c,Q:0x25383c}.get(name,rgb)
        compact=('VertexVisor' if name=='Visor' else 'VertexShell' if hard else 'VertexCloth') if walk else (name if hard else 'VertexTextile')
        args={A:(.21,.23,.55),P:(.4,.28,.28),'Visor':(.85,.105,.48),B:(.75,.22,0),
              S:(.69,.29,0),'Bronze':(.67,.28,0),L:(.025,.4,0),'Shoe':(.03,.38,0)}.get(name,(.02,.64,0))
        w.paint(name,rgb,*args,compact=compact)
        if name in [L,N,T,'Denim','Shoe','Harness',Q,'Alcantara']:
            nt=w.materials[name].node_tree
            bs=nt.nodes.get('Principled BSDF')
            bs.inputs['Sheen Weight'].default_value=.085 if name not in (L,'Shoe') else .035
            uv=nt.nodes.new("ShaderNodeTexCoord")
            noise=nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs['Scale'].default_value=1050
            noise.inputs['Detail'].default_value=2
            bump=nt.nodes.new("ShaderNodeBump")
            bump.inputs['Strength'].default_value=.26
            bump.inputs['Distance'].default_value=.00021
            nt.links.new(uv.outputs['Object'],noise.inputs['Vector'])
            nt.links.new(noise.outputs['Fac'],bump.inputs['Height'])
            nt.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
            uv.location=(-900,0);noise.location=(-670,0);bump.location=(-375,0)

def interp(rows,x):
    if x<=rows[0][0]:return rows[0][1:]
    for a,b in zip(rows,rows[1:]):
        if x<=b[0]:
            return [mix(i,j,(x-a[0])/(b[0]-a[0])) for i,j in zip(a[1:],b[1:])]
    return rows[-1][1:]

def ang(n): return [i*tau/n for i in range(n)]
def samples(n):return [i/n for i in range(n+1)]
def norm(v):return V(v).normalized()
def round_rect(d,h,r):
    return [(-d+r,-h),(d-r,-h),(d,-h+r),(d,h-r),(d-r,h),(-d+r,h),(-d,h-r),(-d,-h+r)]
def arc(n,p=.9):return [(power(cos(t),p),power(sin(t),p)) for t in ang(n)]

class Cut:
    def __init__(self,w,offset=(0,0,0),rotation=None):
        self.w=w;self.offset=V(offset);self.rotation=rotation or Matrix.Identity(3)
    def world(self,v):return (self.offset+self.rotation@V(v))*.001
    def solid(self,name,rows,mat,loop=False,sharp=62):
        n=len(rows[0]);m=len(rows)
        pts=[self.world(v) for row in rows for v in row]
        faces=[]
        for i in range(m if loop else m-1):
            a=i*n;b=((i+1)%m)*n
            for j in range(n):
                k=(j+1)%n
                faces.append((a+j,a+k,b+k,b+j))
        if not loop:faces.extend([tuple(reversed(range(n))),tuple(range((m-1)*n,m*n))])
        ob=self.w.mesh(name,pts,faces,mat,closed=True)
        if sharp:ob.data.set_sharp_from_angle(angle=radians(sharp))
        return ob
    def sheet(self,name,surface,mat,nu,nv):
        # Matched face grids with closed, narrow returns along all four cut edges.
        rows=[[self.world(surface(u,v,d)) for v in samples(nv) for u in samples(nu)] for d in [0,1]]
        pitch=nu+1;n=len(rows[0]);faces=[]
        for i in range(nv):
            for j in range(nu):
                a=pitch*i+j;f=[a,a+1,a+1+pitch,a+pitch]
                faces.extend([f,[k+n for k in reversed(f)]])
        boundary=list(range(pitch))+[i*pitch+nu for i in range(1,nv+1)]+list(range(n-2,n-pitch-1,-1))+[i*pitch for i in range(nv-1,0,-1)]
        for a,b in zip(boundary,boundary[1:]+boundary[:1]):faces.append((a,b,b+n,a+n))
        ob=self.w.mesh(name,rows[0]+rows[1],faces,mat,closed=True)
        ob.data.set_sharp_from_angle(angle=radians(55))
        return ob
    def stud(self,name,at,axis,r,h,mat,n=12,fillet=.18):
        a,b,d=basis(axis)
        profile=[(-h*.5,r*.92),(-h*.25,r),(.26*h,r),(.5*h,r*(1-fillet))] if fillet else [(-h*.5,r),(.5*h,r)]
        return self.solid(name,[[V(at)+z*d+q*(a*cos(t)+b*sin(t)) for t in ang(n)] for z,q in profile],mat,sharp=50)
    def tape(self,name,path,mat,width,depth=None,guide=Y,loop=False,n=4):
        # A transported cross section keeps stitched edges and laces from twisting.
        path=list(map(V,path)); rows=[];g=guide
        for i,p in enumerate(path):
            t=norm(path[(i+1)%len(path)]-path[i-1]) if loop else norm(path[min(len(path)-1,i+1)]-path[max(0,i-1)])
            if abs(t.dot(g))>.99:g=basis(t)[0]
            a=norm(g-t*t.dot(g)); b=t.cross(a);g=a
            w=width[i] if isinstance(width,list) else width
            h=depth or w
            cross=[(-1,-1),(1,-1),(1,1),(-1,1)] if n==4 else arc(n,.88)
            rows.append([p+w*u*a+h*v*b for u,v in cross])
        return self.solid(name,rows,mat,loop,sharp=55 if n==4 else 77)
    def tab(self,name,at,u,v,width,height,depth,mat,r=1.5):
        d=u.cross(v).normalized()
        r=min(r,width*.45,height*.45)
        return self.solid(name,[[V(at)+a*u+b*v+d*q for a,b in round_rect(width/2,height/2,r)] for q in (-depth/2,depth/2)],mat,sharp=36)
    def brush(self,obj,curve,op='crease',r=20,d=3):
        path=[list(self.world(v)-self.w.centers[self.w.part]) for v in curve]
        self.w.recipes.setdefault(obj.name,[]).append(dict(op=op,curve=path,radius=r*.001,strength=d*.001,topology_aware=False))

def shell(w,center):
    h=Cut(w,center)
    # Swept front, lower chin, narrow temples and raised nape.
    # Columns: height, front, rear, half breadth, rear rise.
    rows=[(-108,-115,75,78,32),(-105,-136,91,85,32),(-98,-148,103,91,30),
          (-91,-149,110,95,28),(-76,-146,117,99,23),(-52,-138,124,104,14),
          (-43,-137,127,106,11),(-38,-131,128,107,9),
          (-33,-119,129,108,8),(-15,-116,131,109,5),(14,-116,132,110,2),
          (41,-116,127,108,0),(48,-125,124,106,0),(53,-125,122,105,0),
          (60,-119,120,103,0),(77,-107,111,96,0),(94,-91,100,86,0),
          (108,-71,86,70,0),(119,-49,66,50,0),(126,-24,42,30,0),(129,-5,24,13,0)]
    def at(z,t,e=0):
        f,b,y,k=interp(rows,z)
        c=cos(t);s=sin(t)
        return V(((f+b)/2-((b-f)/2+e)*power(c,.91),(y+e)*power(s,.91),z+k*(1-c)/2))
    h.solid('01 / Split-level composite shell',[[at(z,t) for t in ang(40)] for z,*_ in rows],A)
    # Eyeline defined by an angular wrap. Both seals turn around the shield corners.
    def glass(t,v,d):
        a=1.342*t; c=cos(a);s=sin(a)
        z=mix(-34+17*t*t+4*abs(t)**10,44-7*t*t-6*abs(t)**10,v)
        bump=4.8*sin(pi*v)
        return V((2-(139+d+bump)*power(c,.92),(114+d+bump*.63)*power(s,.93),z))
    h.sheet('02 / Smoke shield',lambda u,v,d:glass(u*2-1,v,-3*d),'Visor',28,4)
    def gasket(t,v,d):return glass(t*1.03,v*1.14-.07,-2-d*19)
    h.sheet('03 / Recessed eyeport well',lambda u,v,d:gasket(2*u-1,v,d),K,24,2)
    for i in [0,1]:
        k=i*2-1
        for j,(shift,r,m) in enumerate([(0,2.4,L),(4.5,2,K),(7,1.35,P)]):
            path=[glass(t,i,1.1-j*.75)+Z*k*shift for t in steps(24,-1,1)]
            h.tape('04 / Eyeport reveal',path,m,r,r,Z,n=5 if not j else 4)
    for s in [-1,1]:
        h.tape('05 / Temple seal',[glass(s,v,1) for v in samples(5)],K,3,2,X)
        # Flush pivot with machined shoulder, set screw, inset hex socket.
        for dist,rad,thick,m,n in [(109,25,11,K,20),(115,21,5,B,20),(117.7,16,2.6,L,16),(119,12,3,S,14),(121,7,2.5,B,12),(122.4,4.2,1,K,6)]:
            h.stud('06 / Ratchet',(-19,s*dist,9),s*Y,rad,thick,m,n,.12 if n>6 else 0)
        for t in ang(6):
            h.stud('06 / Index detent',(-19+18*cos(t),s*117.65,9+18*sin(t)),s*Y,1.25,1,K,6,0)
        q=glass(s*.613,.42,0);d=norm((-1,s*1.08,0))
        for r,e,m in [(5.4,1,K),(3.8,3,B),(2,5,S)]:h.stud('07 / Tear-off',q+d*e,d,r,2.6,m,10,0)
        # Side blade and gold keyline follow the rear kick.
        for z,sz,m in [(-88,4.6,P),(-80,1.25,B)]:
            h.sheet('08 / Chin flash',lambda u,v,d:at(z+u*27+(v-.5)*sz*2,s*(.03+u*3.11159),1.7-3.1*d),m,20,1)
        # Louvered chin vents. A stepped perimeter stands higher than the dark recess.
        def vent(u,v,d):
            t=s*(.207+.39*u-.027*v)
            return at(-75+u*8+v*(24-6*u),t,d)
        h.sheet('09 / Ram air inlet',lambda u,v,d:vent(u,v,2.25-4*d),K,5,1)
        for i in range(4):
            path=[vent(u,i/3,4) for u in samples(5)]
            h.tape('09 / Louver',path,A if i in (0,3) else Q,1.6,2.5,Z)
        for u in [0,1]:h.tape('09 / Chin return',[vent(u,v,3) for v in samples(2)],A,1.8,2,Y)
        for u in [.25,.5,.75]:h.tape('09 / Intake grille',[vent(u,v,2.7) for v in (0,1)],Q,.62,.65,Y)
    h.tape('10 / Leather neck roll',[at(-102,t,-4) for t in ang(40)],K,8,7,Z,True,7)
    h.tape('10 / Roll stitch',[at(-99,t,2.5) for t in ang(40)],'Thread',.84,.85,Z,True)
    h.tape('11 / Kamm lip',[at(34,t,2)+Z*4*cos(2*t) for t in steps(16,2.13,4.15)],A,3,6,Z,n=6)
    h.tape('11 / Kamm shadow',[at(28,t,1)+Z*4*cos(2*t) for t in steps(16,2.13,4.15)],P,1.6,4,Z)
    # Constant-width longitudinal paint. Cross the pole on a shallow fillet.
    for s in [-1,1]:
        for y0,y1,m in [(2.2,17,P),(19.8,22.4,B)]:
            bands=[]
            for front in [True,False]:
                zs=[z for z,*_ in rows if z>= (53 if front else -92) and z<=126]
                side=[]
                for z in zs:
                    f,b,ry,k=interp(rows,z)
                    def paint(y,depth):
                        a=math.asin((y/ry)**(1/.91))
                        return at(z,s*(a if front else pi-a))+norm(((-1 if front else 1)*max(.07,1-(z/130)**4),0,max(0,(z-50)/76)))*depth
                    side.append([paint(y0,1.55),paint(y1,1.55),paint(y1,-1.5),paint(y0,-1.5)])
                if front:bands+=side
                else:
                    bands+=[[V((x,s*y,129.35-(y/16)**2+e)) for y,e in [(y0,1.4),(y1,1.4),(y1,-1.3),(y0,-1.3)]] for x in (-5,17)]
                    bands+=side[::-1]
            h.solid('12 / Touraine coachline',bands,m)
        # Side-by-side NACA ducts swept into the crown.
        def scoop(x,y,z):return V((x,s*y,z))
        ribs=[]
        for x,y,z,d,t in [(-80.5,44,100,11.4,4.7),(-86,44,100,12.3,5.55),(-87,44,100,13,6.1),(-87,44,96,15,12),(-81,44,99,16,12),(-60,45,106,15,10),(-35,46,113,11,6),(-16,47,114,5,2)]:
            ribs.append([scoop(x,y+a,z+b) for a,b in round_rect(d,t,1.8)])
        h.solid('13 / Crown scoop',ribs,P)
        h.tab('13 / Intake throat',(-81.2,s*44,100),Y,Z,23.8,10.5,2.1,K,2)
        for j in [-1,1]:h.tab('13 / Duct vane',(-83.7,s*44+j*5,100),Y,Z,1.6,10.6,4.6,B)
    for i in range(3):
        h.tab('14 / Central filter',(-146+i*2,0,-70+i*6),Y,Z,25-i*4,3.8,5,K)
    h.tab('15 / Shield lock',(-144,0,-36),Y,Z,27,9,7,L,2)
    h.tab('15 / Latch',(-148,0,-36),Y,Z,15,3.5,3,B)


def tailored(c,name,rows,mat,segments,spacing,p=.88,wrinkle=None):
    """The same stations drive the panel inserts and the actual brush guides."""
    def shape(z,a,relief=0):
        x,y,rx,ry=interp(rows,z)
        dz,dr=wrinkle(z,a) if wrinkle else (0,0)
        return V((x+(rx+dr+relief)*power(cos(a),p),y+(ry+dr+relief)*power(sin(a),p),z+dz))
    levels=[]
    for r,q in zip(rows,rows[1:]):
        n=max(1,round((q[0]-r[0])/spacing))
        levels.extend(mix(r[0],q[0],i/n) for i in range(n))
    levels.append(rows[-1][0])
    ob=c.solid(name,[[shape(z,a) for a in ang(segments)] for z in levels],mat)
    return ob,shape,levels

def band(c,shape,name,mat,z,w,r,n=16):
    return c.solid(name,[[shape(h,a,d) for a in ang(n)] for h,d in [(z-w*.5,-1),(z-w*.4,r),(z+w*.4,r),(z+w*.5,-1)]],mat)
def plaque(c):
    # Outer binding and its seam are centred at (91,78) from the panel centre.
    c.solid('Race number / bound leather',[[(x,y,1288+z) for y,z in round_rect(w,h,8)] for x,w,h in
            [(86,91,79),(116,97,85.5),(126,97,85.5),(130,94.5,83)]],L,sharp=47)
    c.tab('Race number / inset',(130,0,1288),Y,Z,176,149,2.1,K,5)
    for s in [-1,1]:
        c.tape('Race number / cord',[(130,s*93,1215),(130,s*93,1361)],'Thread',.82,.8,Y)
        c.tape('Race number / cord',[(130,-87,1288+s*80),(130,87,1288+s*80)],'Thread',.82,.8,Z)
    # Bespoke slanted block figures, drawn as solid cut leather.
    three=[(0,0),(53,0),(66,12),(66,43),(57,51),(66,60),(66,89),(54,101),(0,101),
           (0,84),(43,84),(46,81),(46,64),(42,60),(15,60),(15,43),(42,43),(46,39),(46,21),(42,17),(0,17)]
    seven=[(0,101),(67,101),(67,84),(31,0),(9,0),(45,83),(0,83)]
    for outline,off in [(three,-72),(seven,3)]:
        c.solid('Race number / 37',[[(x,off+y+.125*(z-50),1227+z) for y,z in outline] for x in (130.5,134)],C,sharp=28)
    strokes=[ [(-70,1340),(-70,1357),(-55,1357),(-55,1349),(-70,1349)],[(-61,1349),(-54,1340)],
              [(-25,1340),(-25,1357)],[(7,1357),(15,1340),(18,1340),(27,1357)],
              [(70,1357),(54,1357),(54,1340),(70,1340)],[(54,1349),(67,1349)] ]
    for line in strokes:
        c.tape('Race number / R I V E',[(132,y,z) for y,z in line],B,1.35,1.7,X)
    for s in [-1,1]:
        c.tape('Race number / team rule',[(132,42*s,1219),(132,77*s,1219)],T,1.3,1.6,X)

def jacket(w,walk):
    w.bind('02 | Tailor','Hips' if walk else 'Suit')
    c=Cut(w)
    rows=([(839,9,0,85,101),(872,7,0,108,148),(918,7,0,117,166),(965,4,0,122,162),
        (991,4,0,115,153),(1024,5,0,107,144),(1050,5,0,106,141),(1065,6,0,112,147),
        (1086,7,0,108,141),(1130,7,0,111,141),(1195,2,0,115,147),
        (1246,-4,0,121,152),(1307,-7,0,127,162),(1346,-5,0,123,170),
        (1379,-1,0,114,179),(1415,1,0,100,193),(1438,3,0,89,187),
        (1456,4,0,78,152),(1476,4,0,69,101),(1488,3,0,56,62)] if walk else
        [(6,0,0,68,110),(24,0,0,93,135),(74,7,0,106,151),(113,19,0,101,145),
        (145,29,0,97,135),(174,42,0,96,132),(213,51,0,97,134),(253,61,0,107,140),
        (294,74,0,115,152),(320,80,0,112,161),(351,89,0,102,175),
        (378,95,0,89,179),(400,96,0,73,154),(418,98,0,62,99),(429,98,0,60,62)])
    def folds(z,a):
        f=exp(-((z-(1095 if walk else 157))/62)**2)
        return 0, (1.2*sin(7*a+.021*z)+f*3.1*cos(z*.14+3*sin(a*2)+a))*(.2+.8*abs(sin(a)))
    body,shape,levels=tailored(c,'Nomex / shaped jacket',rows,N,28 if walk else 36,12 if walk else 10,.82,folds)
    def face(z,y,f=-1,out=0):
        x,_,d,r=interp(rows,z)
        a=math.asin(power(clamp(y/r,-.998,.998),1/.82))
        q=shape(z,a if f>0 else pi-a)
        return V((q.x+out*f,y,z))
    waist=1037 if walk else 110
    collar=1478 if walk else 419
    for s in [-1,1]:
        for f in [-1,1]:
            for i,(start,end,shift) in enumerate([(33,74,12),(61,30,-5),(93,145,17),(154,196,-15),(236,191,8),(267,293,0)]):
                z0=waist+start*(1.22 if walk else .85)
                z1=waist+end*(1.22 if walk else .85)
                path=[face(mix(z0,z1,t)+shift*sin(t*pi),s*mix(28,133,t),f) for t in samples(6)]
                c.brush(body,path,'crease',26,5.9)
                c.brush(body,[v+Z*14 for v in path],'ridge',23,4.6)
            c.brush(body,[face(collar-85,s*65,f),face(collar-60,s*109,f)],'clay',39,2.9)
            # Piping interrupted by the back patch, keeping shader seam guides clear.
            if walk:
                for lo,hi in ([(964,1020),(1053,1444)] if f<0 else [(964,1020),(1053,1204),(1372,1444)]):
                    path=[face(z,59*s,f,1.5) for z in steps(max(3,int((hi-lo)/25)),lo,hi)]
                    c.tape('Princess seam',path,T,2.4,2.25,Y,n=5)
            if walk:
                z0=collar-(94 if walk else 75)
                def panel(u,v,d):
                    z=mix(z0,collar-20,v)+u*14-13
                    return face(z,s*mix(82-19*v,141-29*v,u),f,7-d*11)
                c.sheet('Chevron / shoulder yoke',panel,T,3,6)
                c.tape('Chevron / ivory edge',[panel(.16,v,0) for v in samples(6)],C,3,1.4,Y)
                c.tape('Chevron / lower welt',[panel(u,.07,0) for u in samples(4)],Q,1.6,1.7,Z)
        if walk:
            # Patch and opposing embroidered V.
            if s==1:
                c.sheet('Touraine / badge',lambda u,v,d:face(1316+38*v,68+52*u,-1,5-d*8),L,4,2)
                for j,col in enumerate((T,C,B)):
                    c.sheet('Touraine / tricolore',lambda u,v,d:face(1322+25*v,73+14*j+13*u,-1,7-d*3),col,2,1)
            else:
                for z,col in [(1314,C),(1326,T)]:
                    c.tape('Team / double chevron',[face(z+abs(t)*17,-91+t*25,-1,4) for t in steps(6,-1,1)],col,3,3.8,Z)
    # Placket and actual recessed zipper.
    path=[face(z,0,-1,1) for z in steps(17,waist+12,collar-7)]
    c.tape('Zip / shadow',path,K,10,2,Y)
    c.tape('Zip / chain',[p-X*2.7 for p in path],S,2,1.2,Y)
    for s in [-1,1]:
        c.tape('Zip / bound edge',[p+Y*s*7-X*2.7 for p in path],Q,3.3,2.4,Y,n=5)
    z=collar-56
    q=face(z,0,-1,6)
    u=norm(face(z+12,0)-face(z-12,0))
    c.tab('Zip / slider',q,Y,u,12,16,6,S)
    c.tab('Zip / pull',q-u*13-X*4,Y,u,9,22,3,B if walk else 'Bronze')
    c.tab('Zip / eye',q-u*18-X*6,Y,u,4,7,1.7,K)
    if walk:
        band(c,shape,'Belt / full grain',L,1037,44,5,28)
        for z in (1021,1053):
            c.tape('Belt / binding',[shape(z,a,5) for a in ang(28)],Q,1.4,1.55,Z,True)
        c.tab('Belt / clasp',(-112,0,1037),Y,Z,80,46,12,L,6)
        c.tab('Belt / buckle',(-120,0,1037),Y,Z,57,32,5,B,5)
        c.tab('Belt / inset',(-123,0,1037),Y,Z,43,20,3,P,2)
        c.tape('Belt / V',[(-125,-14,1042),(-125,0,1032),(-125,14,1042)],B,1.6,2.1,X)
        plaque(c)
        w.bind('02 | Tailor','Neck')
    else:harness(c,face)
    x=3 if walk else 95
    col=[(collar+z,x,0,d,r) for z,d,r in [(-35,79,88),(-7,80,86),(8,76,80),(18,72,76),(22,66,71),(27,65,68),(45,64,69),(68,64,66),(93,55,61)]]
    _,seal,_=tailored(c,'Neck / balaclava',col,L,20,40)
    if walk:
        band(c,seal,'Neck / gusset',Q,collar+36,23,4,20)
        c.solid('Neck / fire skirt',[[seal(collar+z,a,r) for a in ang(20)] for z,r in [(33,-2),(42,3),(50,10),(58,12),(68,11),(77,5)]],L)
    band(c,seal,'Neck / embroidered welt',T,collar+9,11,2.4,22)
    band(c,seal,'Neck / piping',C,collar+15,3.8,1.6,22)

def harness(c,face):
    for s in [-1,1]:
        def chest(z,dy=0):
            return face(z,s*(28+69*math.sqrt(clamp((z-137)/268)))+dy,-1,7)
        path=[chest(z) for z in [144,154,168,180,200,234,264,292,321,351,377,393,401]]
        path.extend([V((x,s*y,z)) for x,y,z in [(40,98,411),(62,99,419),(94,100,422),(123,100,418),(150,101,405),(164,101,391),(177,100,373),(181,99,351),(182,98,325),(173,94,303),(157,91,284),(141,88,260),(139,84,237),(137,81,210),(129,78,185),(122,75,157),(107,71,132)]])
        def strap(name,k,r,h,m):
            ribs=[]
            for j,p in enumerate(path):
                d=norm((path[min(len(path)-1,j+1)]-path[max(0,j-1)]).cross(Y))
                def guide(y):
                    if j>=18:
                        # Both selvages sit above the scapula for the entire return.
                        return face(p.z,p.y+y,1,10.5)
                    if j>=13:
                        q=p+Y*y
                        q.z+=4.5-6*s*y/23
                        return q
                    return p+Y*y
                ribs.append([guide(k+u*r)+d*h*v for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]])
            c.solid(name,ribs,m)
        strap('Harness / shoulder',0,23,4,'Harness')
        for i in [-1,1]:strap('Harness / edge',i*20,1,4.75,C)
        # Recessed friction adjuster with an exposed webbing bridge.
        q=chest(304)
        axis=norm(chest(324)-chest(284));d=norm(axis.cross(Y))
        c.tab('Adjuster / shoe',q+d*5,Y,axis,56,69,7,L,6)
        c.tab('Adjuster / machined rim',q+d*10,Y,axis,52,61,4,S,5)
        c.tab('Adjuster / aperture',q+d*13,Y,axis,44,51,3,K,3)
        c.tab('Adjuster / return',q+d*15,Y,axis,38,39,4,'Harness')
        c.tab('Adjuster / roller',q+d*18,Y,axis,49,8,7,S,2)
        c.tab('Adjuster / lock',q+d*17.9-axis*15,Y,axis,26,6,3,'Bronze')
        lap=[(-87,21*s,145),(-79,48*s,146),(-63,86*s,146),(-39,117*s,146),(-8,137*s,143),(27,144*s,140),(57,140*s,136),(85,128*s,132),(109,104*s,130),(124,79*s,129),(132,50*s,127),(136,26*s,126),(136,0,126)]
        if s==1:lap.extend([(x,-y,z) for x,y,z in reversed(lap[:-1])])
        def waist_band(name,offset,r,h,m):
            ribs=[]
            for j,p in enumerate(lap):
                tangent=V(lap[min(len(lap)-1,j+1)])-V(lap[max(j-1,0)])
                out=norm(Z.cross(tangent))*s
                ribs.append([V(p)+Z*(offset+r*u)+out*h*v for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]])
            c.solid(name,ribs,m)
        if s==1:
            waist_band('Lap / webbing',0,20,4,'Harness')
            for t in [-16,16]:waist_band('Lap / stitch',t,1,4.8,C)
        c.tab('Harness / rear anchor',face(140,s*72,1,14),Y,Z,58,33,12,L,4)
        c.tab('Harness / rear slide',face(141,s*72,1,22),Y,Z,48,13,6,S,3)
        c.tab('Lap / tongue',(-84,43*s,146),Y,Z,36,33,12,S,4)
        c.tab('Lap / tongue',(-80,31*s,170),Y,Z,30,30,12,S,3)
    for x,r,thick,m in [(-109,41,20,L),(-120,36,5,S),(-124,30,6,K),(-128,25,7,'Vermilion'),(-133,15,4,'Bronze')]:
        c.stud('Release / cam', (x+20,0,149),-X,r,thick,m,22)
    c.tab('Release / lever',(-117,2,149),norm((0,1,.29)),norm((0,-.29,1)),47,10,8,L,3)
    for a in ang(6):c.stud('Release / screw',(-103,33*cos(a),149+33*sin(a)),-X,2.1,2,K,6,0)


def sleeve(w,walk,s,side):
    def crease(z,a):
        j=1116 if walk else (232 if upper else 6)
        g=exp(-((z-j)/69)**2)
        q=exp(-((z-(938 if walk else 169))/46)**2)
        return (0, (g*3.1+q*1.9)*cos(.165*z+2.6*sin(a+.36*s)) + .95*sin(5*a+.022*z))
    def sculpt(ob,shape,places,span):
        for i,z in enumerate(places):
            a=s*1.57 if walk else (pi if s<0 else 0)
            path=[shape(z+sin(2.2*t+.9*i)*span,a+t) for t in steps(8,-1.7,1.9)]
            c.brush(ob,path,'crease',14.5,3.8)
            c.brush(ob,[p+Z*10 for p in path],'ridge',15,3.2)
    if walk:
        w.bind('03 | Driver sleeves','Upper'+side)
        c=Cut(w,(0,s*199,0))
        rows=[(838,0,0,29,26),(875,-1,0,37,35),(922,-3,3*s,39,37),(942,-3,4*s,43,41),
              (958,-2,4*s,41,38),(973,-1,4*s,43,42),(1004,2,7*s,46,43),
              (1054,5,8*s,54,49),(1083,7,9*s,54,52),(1115,7,9*s,50,48),
              (1144,7,10*s,52,48),(1172,6,9*s,51,48),(1211,4,8*s,53,48),
              (1251,1,7*s,59,53),(1308,-3,6*s,61,55),(1341,-4,4*s,64,56),
              (1384,-3,2*s,69,61),(1413,0,-3*s,70,62),(1438,1,-9*s,59,53),
              (1455,2,-19*s,41,37),(1463,3,-24*s,19,17)]
        ob,shape,levels=tailored(c,'Nomex / shaped sleeve',rows,N,16,12,.92,crease)
        sculpt(ob,shape,[935,966,1066,1094,1120,1146,1174,1284,1368],15)
        axis=s*pi/2
        upperShape=foreShape=shape
        shoulder=1416; elbow=1116; wrist=854; dr=-1
    else:
        shoulder=0;elbow=0;wrist=244;dr=1
        c=Cut(w)
        axis=pi if s<0 else 0
        for upper in (True,False):
            w.bind('03 | Driver sleeves',('Upper' if upper else 'Fore')+side)
            rows=([(-50,0,0,17,17),(-42,0,0,38,36),(-25,0,0,54,52),(0,0,0,65,63),
                (26,1,0,69,65),(55,1,0,67,63),(81,0,0,63,61),(119,0,-3,59,58),
                (151,-2,-3,56,53),(181,0,0,53,51),(201,0,1,55,53),(223,0,2,51,49),
                (234,0,0,48,46),(254,0,0,40,39),(267,0,0,26,26),(273,0,0,12,12)] if upper else
                [(-32,0,0,18,19),(-24,0,0,36,35),(-10,0,0,47,45),(6,0,0,53,51),
                (27,1,1,54,52),(52,2,0,54,52),(85,1,0,52,49),(125,0,-1,45,43),
                (145,0,-1,43,42),(157,0,0,45,44),(167,0,0,42,41),(180,0,0,43,42),
                (203,0,0,39,38),(235,0,0,33,32),(246,0,0,30,30),(255,0,0,24,24)])
            ob,shape,levels=tailored(c,'Nomex / '+('humerus' if upper else 'radius'),rows,N,18,10,.91,crease)
            sculpt(ob,shape,[67,151,179,207,230] if upper else [10,33,61,125,155,177],12)
            if upper:upperShape=shape
            else:foreShape=shape
    if not walk:w.bind('03 | Driver sleeves','Upper'+side)
    def quilt(shape,lo,hi,a,width,material):
        def patch(u,v,d):
            t=2*u-1
            q=mix(lo,hi,v)+dr*(7*t*t*(1-2*v))
            return shape(q,a+t*width*(.84+.16*sin(pi*v)),5.4-d*8)
        c.sheet('Articulation / padded cap',patch,material,6,5)
        for v in [.22,.45,.68]:
            c.tape('Articulation / ribs',[patch(u,v,0) for u in samples(6)],Q,2.4,2.2,Z,n=5)
        c.tape('Articulation / binding',[patch(u,.94,0) for u in samples(6)],T,2.3,2.1,Z)
    quilt(upperShape,shoulder-dr*20,shoulder+dr*69,axis,.91,Q)
    for k,m,wd in [(93,C,11),(108,T,7)]:
        band(c,upperShape,'Rank stripe',m,shoulder+dr*k,wd,4.4)
    for f in [-1,1]:
        path=[upperShape(shoulder+dr*t,axis+f*.79,1.9) for t in steps(9,60,198)]
        c.tape('Raglan / cord',path,T,2.6,n=5,guide=Z)
    if not walk:w.bind('03 | Driver sleeves','Fore'+side)
    quilt(foreShape,elbow-dr*7,elbow+dr*65,axis+(.93*s if walk else .49),.92,Q)
    for f in [-1,1]:
        path=[foreShape(elbow+dr*t,axis+f*.54,2.5) for t in steps(10,48,173)]
        c.tape('Forearm / welt',path,T,2.6,guide=Z,n=5)
    band(c,foreShape,'Cuff / ivory',C,wrist-dr*77,10,4.5)
    band(c,foreShape,'Cuff / team stripe',T,wrist-dr*63,12,4.5)
    c.solid('Cuff / leather gauntlet',[[foreShape(wrist-dr*q,t,r) for t in ang(16)] for q,r in
            [(58,1),(55,4),(43,4),(24,3),(4,3),(-7,1)]],L)
    band(c,foreShape,'Cuff / wrist strap',Q,wrist-dr*26,25,6.7)
    a=axis
    p=foreShape(wrist-dr*26,a,8)
    d=norm((cos(a),sin(a),0));u=Z.cross(d)
    c.tab('Cuff / velcro',p,u,Z,37,23,5,L,4)
    c.tab('Cuff / tab',p+d*3,u,Z,28,15,3,'Bronze',2)
    c.tape('Cuff / chevron',[p+d*5+u*t+Z*(abs(t)*.67-4) for t in [-10,0,10]],L,1.35,1.5,d)

def glove(w,walk,s,side):
    w.bind('04 | Pittards',('Hand' if walk else 'Grip')+side)
    c=Cut(w,(0,199*s,854) if walk else (0,0,0))
    def lateral(p):return V((p[0],p[1]*s,p[2]))
    def digi(label,keys,guide,r,mat=L):
        centers=[lateral(p) for p in keys];ribs=[];welt=[]
        for i,(p,k) in enumerate(zip(centers,keys)):
            tangent=norm(centers[min(i+1,len(keys)-1)]-centers[max(i-1,0)])
            a=norm(guide-tangent*tangent.dot(guide))
            b=tangent.cross(a)
            if (walk and b.y*s<0) or (not walk and b.y*s<0 and i==0):
                if i==0:guide=-guide
                a=norm(guide-tangent*tangent.dot(guide));b=tangent.cross(a)
            size=r*k[3]
            ribs.append([p+a*(size*u*.94)+b*(size*v) for u,v in arc(8,.85)])
            welt.append(p+a*(size*.45)+b*(size*.886))
        c.solid(label,ribs,mat)
        c.tape('Finger / piping',welt[:-1],T if 'Thumb' in label else 'Thread',1.04,1.04,guide)
        # Separate raised leather scales over the metacarpal joints.
        p=centers[1];t=norm(centers[2]-centers[0]);a=norm(guide-t*t.dot(guide));b=t.cross(a)
        c.solid('Knuckle / armour',[[p+t*i*r+(a*u+b*v*.54)*r*f+b*r*.76 for u,v in arc(6)] for i,f in [(-.98,.38),(-.49,.86),(.36,.9),(.86,.43)]],Q)
    if walk:
        rows=[(-95,-4,1*s,25,12),(-86,-4,1*s,36,19),(-70,-2,2*s,41,24),(-52,-1,2*s,42,26),
              (-32,-1,1*s,37,25),(-11,0,0,31,26),(8,0,0,31,29),(19,0,0,24,20)]
        ob,shape,_=tailored(c,'Glove / palm',rows,L,14,17,.81)
        for j,length in enumerate([66,74,68,54]):
            x=-33+j*19.5
            digi('Finger / articulated',[(x,2,-72,.8),(x,4,-86,1.02),(x-1,4,-98,.98),
                (x-2,2,-84-length*.43,.89),(x-3,0,-84-length*.54,.95),
                (x-3,-7,-84-length*.76,.82),(x-2,-15,-84-length*.91,.78),
                (x,-21,-84-length*.96,.61),(x+1,-25,-84-length*.97,.31)],X,10.15-.35*j)
        digi('Thumb / articulated',[(-20,-6,-28,1),(-32,-12,-45,1.15),(-45,-15,-59,1.04),
              (-50,-20,-74,.92),(-48,-24,-86,.88),(-44,-27,-96,.68),(-39,-30,-99,.36)],X,13)
        def panel(u,v,d):
            return shape(-78+52*v,s*(pi*.5+(u-.5)*1.58),3-d*6)
        def palm(u,v,d):
            return shape(-78+52*v,-s*(pi*.5+(u-.5)*1.58),2.6-d*5)
    else:
        rows=[(-52,56,s*16,17,19),(-46,56,s*15,26,27),(-34,49,s*14,32,31),
              (-22,42,s*12,29,33),(-7,35,s*8,22,32),(12,33,s*7,19,31),
              (28,30,s*8,16,26),(39,29,s*10,12,20),(43,26,s*14,8,12)]
        ob,shape,_=tailored(c,'Glove / palm',rows,L,16,13,.75)
        for j in range(4):
            z=33-j*20.1
            reach=1-.039*abs(j-1)
            digi('Finger / rim',[(35,18,z,1.05),(26,26,z,1.1),(15,29,z+1,.97),(6,29,z,1.02),
                (-5,27,z,.96),(-14,22,z,.88),(-21*reach,15,z-1,.93),(-25*reach,5,z-2,.87),
                (-24*reach,-5,z-3,.86),(-21*reach,-10,z-3,.65),(-18*reach,-13,z-3,.34)],Z,10.5-j*.29)
        digi('Thumb / rim',[(42,-4,-1,1.1),(36,-12,14,1.25),(28,-17,27,1.12),(17,-23,38,1),
            (5,-26,44,.95),(-6,-24,46,.86),(-14,-18,47,.73),(-17,-14,46,.42)],Z,13.2)
        def panel(u,v,d):return shape(-29+56*v,s*(u-.5)*1.56,3.3-6*d)
        def palm(u,v,d):return shape(-31+56*v,pi+s*(u-.5)*1.45,2.5-d*5)
    c.sheet('Glove / perforated pad',panel,Q,5,5)
    c.sheet('Glove / suede heel',palm,'Alcantara',4,4)
    for j in [.1,.24,.38,.52,.66,.8,.94]:
        c.tape('Glove / fluting',[panel(j,v,0) for v in (.12,.35,.61,.85)],L,1.25,1.2,Z)
    for j in [.08,.92]:
        c.tape('Glove / seam',[palm(j,v,0) for v in samples(4)],'Thread',.9,.9,Z)
    for v,m in [(.29,'Bronze'),(.47,C)]:
        c.tape('Glove / V',[panel(u,v+.56*abs(.5-u),-.32) for u in steps(6,.12,.88)],m,2.2,2.2,Z)


def tailoring(w,walk):
    jacket(w,walk)
    for s,side in [(-1,'L'),(1,'R')]:
        sleeve(w,walk,s,side)
        glove(w,walk,s,side)
        leg(w,walk,s,side)


def leg(w,walk,s,side):
    w.bind('05 | Fireproof trousers','Thigh'+side if walk else 'Suit')
    c=Cut(w,(0,s*(99 if walk else 86),0))
    if walk:
        rows=[(109,2,0,45,43),(134,3,0,50,45),(153,2,0,56,50),(178,0,0,53,48),
            (197,1,0,56,50),(233,3,0,52,48),(280,8,0,59,51),(336,13,0,67,55),
            (389,7,0,64,54),(435,0,0,59,54),(474,-6,0,60,55),(502,-9,0,63,56),
            (548,-9,0,66,59),(590,-8,0,71,63),(683,-6,0,82,71),(754,1,-3*s,93,78),
            (823,6,-10*s,103,84),(871,8,-17*s,108,86),(911,9,-21*s,109,82),(965,6,-24*s,95,71)]
        def fold(z,a):
            g=exp(-((z-499)/83)**2)+exp(-((z-195)/69)**2)
            return 0,g*3.35*sin(.119*z+3.1*cos(a-.39*s))+1.4*cos(6*a+.016*z+s)
        ob,shape,levels=tailored(c,'Nomex / shaped trousers',rows,'Denim',16,18,.91,fold)
        knee=500; ankle=161; top=898
    else:
        # Tilt every section to follow the shin and turn continuously over the patella.
        rows=[(0,-479,-157,45,44,.51),(42,-455,-116,53,48,.53),(71,-441,-88,57,51,.55),
            (115,-415,-48,66,55,.56),(159,-388,-7,65,56,.56),(206,-363,34,60,55,.58),
            (241,-345,65,64,59,.76),(260,-329,82,68,63,1.12),(285,-302,89,71,67,1.53),
            (326,-260,85,72,67,1.68),(400,-192,72,75,68,1.74),(492,-101,57,78,73,1.67),
            (549,-39,53,79,77,1.62),(609,19,56,73,71,1.57)]
        def shape(z,a,relief=0):
            x,h,rx,ry,angle=interp(rows,z)
            r=relief+(1.3+1.6*exp(-((z-218)/93)**2))*cos(z*.14+sin(a+.6)*2.5)+1.55*sin(6*a+z*.02)
            d=(rx+r)*power(cos(a),.88)
            return V((x+cos(angle)*d,(ry+r)*power(sin(a),.88),h-sin(angle)*d))
        levels=steps(39,0,609)
        ob=c.solid('Nomex / braced leg',[[shape(z,a) for a in ang(16)] for z in levels],N)
        knee=265;ankle=54;top=550
    for i,z in enumerate([ankle+19,ankle+49,ankle+84,knee-76,knee-44,knee-14,knee+19,knee+55,knee+97,top-86]):
        path=[shape(z+sin(t*2+i)*16,s*(t+1.18)) for t in steps(10,-1.62,1.63)]
        c.brush(ob,path,'crease',21,4.7)
        c.brush(ob,[shape(z+14+sin(t*2+i)*16,s*(t+1.18)) for t in steps(10,-1.62,1.63)],'ridge',20,3.8)
    for k,m,r in [(0,T,5),(.18,C,1.8)]:
        path=[shape(z,s*(pi*.5-k),2) for z in steps(22,ankle,top)]
        c.tape('Trouser / braid',path,m,r,2.7,X)
    def knee_cap(u,v,d):
        a=u*2-1
        z=knee+(v-.5)*(132 if walk else 96)*(1-.18*a*a)
        return shape(z,pi+.96*a,5.6-9*d)
    c.sheet('Knee / reinforcement',knee_cap,Q,7,6)
    for v in [.14,.32,.5,.68,.86]:
        c.tape('Knee / rib',[knee_cap(u,v,0) for u in samples(7)],N,3.1,2.6,Z,n=5)
    band(c,shape,'Ankle / ribbed cuff',T,ankle if walk else ankle+16,17,4.7 if walk else 6.5)
    band(c,shape,'Ankle / binding',L,ankle-13 if walk else ankle+2,12,6)
    w.bind('06 | Rally boots','Foot'+side if walk else 'Suit')
    a=.53
    rot=Matrix.Rotation(a,3,'Y')
    base=V((-477,s*86,-150))-rot@(Z*85)
    boot(Cut(w,(0,s*99,0) if walk else base, None if walk else rot),s)

def boot(c,s):
    # Last narrows at the arch and curls up at the front. Heights in mm.
    last=[(-177,7,8),(-169,32,4),(-147,47,1),(-114,54,0),(-78,53,0),(-34,44,2),
          (2,47,1),(39,48,0),(62,41,0),(75,25,2),(79,8,4)]
    def last_ring(z,d):
        return [(x+(-1 if x<0 else 1)*d,(r+d)*k,z+h) for k in [-1,1] for x,r,h in (last if k<0 else last[::-1])]
    c.solid('Boot / treaded outsole',[last_ring(z,d) for z,d in [(4,-3),(7,0),(14,1.3),(19,-1)]],K)
    c.solid('Boot / sole welt',[last_ring(z,d) for z,d in [(16,0),(19,1),(22,-1)]],Q)
    for x in [-148,-124,-100,-76,-48,-18,12,42,60]:
        r,h=interp(last,x)
        c.tab('Boot / tread',(x,0,h+4),X,Y,14,1.66*r,6,K,3)
    rows=[(18,-48,0,124,50),(28,-48,0,126,52),(40,-49,0,124,53),(51,-47,0,118,52),
        (60,-40,0,108,50),(68,-24,0,90,49),(81,-10,0,75,47),
        (98,3,0,60,45),(116,6,0,53,45),(134,5,0,53,47),(151,5,0,51,45)]
    _,shape,_=tailored(c,'Boot / full-grain upper',rows,'Shoe',16,25,.72)
    band(c,shape,'Boot / collar',Q,130,32,5)
    band(c,shape,'Boot / padded roll',L,144,11,6)
    def cap(u,v,d):
        return shape(23+v*(30+13*sin(pi*u)),pi+1.19*(u*2-1),3-5*d)
    c.sheet('Boot / toe',cap,Q,8,3)
    c.tape('Boot / toe welt',[cap(u,.9,0) for u in samples(10)],'Thread',1.25,1.3,Z)
    def heel(u,v,d):
        return shape(23+v*(39+29*sin(pi*u)),1.28*(u*2-1),3.2-6*d)
    c.sheet('Boot / counter',heel,Q,7,3)
    c.tape('Boot / counter seam',[heel(u,.91,0) for u in samples(8)],T,2,1.5,Z)
    def tongue(u,v,d):
        return shape(61+v*64,pi+(u-.5)*.98,5.5-9*d)
    c.sheet('Boot / padded tongue',tongue,L,4,6)
    for k in [-1,1]:
        path=[tongue(.5+k*.421,v,.05) for v in samples(8)]
        c.tape('Boot / eyestay',path,Q,6,3,Y)
        for v in steps(4,.05,.86):
            p=tongue(.5+k*.42,v,0)
            c.stud('Boot / eyelet',p+V((-2,-k*1,2)),norm((-1,-k*.5,.76)),3.3,3,'Bronze',7,0)
        for v in steps(3,.05,.6575):
            path=[tongue(.5+k*.42*(2*t-1),v+.2025*t,0)+V((-5,0,4)) for t in samples(3)]
            c.tape('Boot / cross lace',path,'Thread',1.7,1.4,Z)
    for j,m in [(0,T),(1,C)]:
        c.tape('Boot / flank',[shape(z+8*j,s*a,2) for z,a in [(34,2.1),(41,1.83),(58,1.54),(78,1.3),(86,1.18)]],m,4-j*2,2.6,Z)
