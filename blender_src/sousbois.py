"""Additional branch assemblies for the wooded bluffs, verges and floodplain.
Called from woodland.py so the materials and scene remain a single library.
"""
from mathutils import Vector
from math import sin,cos,pi,sqrt
import bpy,random
def grow(Geo,limb,spray,bark,sc):
    r=random.Random(631320)
    rand=r.uniform
    Z=Vector((0,0,1))
    def v(azimuth,rad,height):
        return Vector((rad*cos(azimuth),rad*sin(azimuth),height))
    def parent(name,x,y):
        p=bpy.data.objects.new(name,None);sc.collection.objects.link(p);p.location=(x,y,0.)
        return p
    def fan(g,P,angle,tilt,w,h,style,center,bright,high,pine=False):
        # The folded sprays share bent canopy normals across adjacent branches.
        t=v(angle+pi*.5,1,0);d=v(angle,sin(tilt),cos(tilt));n=t.cross(d)
        verts=[]
        for u,f in ([(0,0),(1,0),(1,1),(0,1),(.48,.52)] if high else [(0,0),(1,0),(1,1),(0,1)]):
            p=P+t*((u-.5)*w)+d*((f-.5)*h)
            if high and len(verts)==4:p+=n*.115*w
            base=(P-center).normalized()
            N=(base*.76+(p-P)*(.38/max(.33,h))+Z*.42).normalized()
            x0=(style%2)*.5;y0=(1-style//2)*.5
            m=max(.068,min(.981,bright*(.526+.50*f)))
            c=(m*.667,m*.811,m*.974) if pine else (m*.908,m,m*.83)
            verts.append(g.vert(p,(x0+.006+u*.488,y0+.006+f*.488),c,N))
        if high:
            for i in range(4):g.faces.append((verts[i],verts[(i+1)%4],verts[4]))
        else:g.faces.append(tuple(verts))
    for high in (True,False):
        name=('Tree' if high else 'Grove')+'4'
        p=parent(name,36,0 if high else 10)
        g=Geo();f=Geo()
        trunk=[Vector((0,0,-.32)),Vector((0,0,.32)),v(.37,.03,2.38),v(.78,.089,6.42),v(1.34,.213,9.724)]
        limb(g,trunk,[.29,.21,.156,.085,.023],9 if high else 5)
        count=61 if high else 20
        for i in range(count):
            u=(i+rand(-.02,.424))/count
            a=i*2.39996+rand(-.128,.128)
            ht=1.097+u*8.342
            extent=rand(1.922,2.69)*(1.053-u)**.784
            start=Vector((.061,.12,ht))
            tip=start+v(a,extent,rand(-.33,.16)+u*.326)
            joint=start+v(a+.031,extent*.516,-.239+u*.238)
            if high or i%3==0:limb(g,[start,joint,tip],[.047,.031,.009],4 if high else 3)
            for k in range(5 if high else 2):
                at=(.41+.153*k) if high else (.48+.442*k)
                q=start.lerp(tip,at)+v(a+(1 if k%2 else -1),.23*(1.-u),rand(-.14,.093))
                size=(1.376-.8*u) if high else (3.256-1.812*u)
                fan(f,q,a+rand(-.439,.439),rand(1.1,1.746),size*1.22,size,3,start-Z*.37,.713+.249*u,high,True)
                if high and k%2:
                    fan(f,q,a+pi*.55,rand(-.61,.62),size*.86,size*.64,2,start-Z*.47,.88,high,True)
        for k in range(4):fan(f,trunk[-1],k*1.931,.287,.75,.91,3,trunk[-2],.994,high,True)
        g.output(name+'Bole',bark,p);f.output(name+'Crown',spray,p)
    for variant in range(3):
        name='Brush'+str(variant)
        p=parent(name,variant*4,17)
        g=Geo()
        for k in range(22+variant*3):
            azimuth=k*2.39996+rand(-.23,.23)
            t=rand(.02,1)
            width=.86*sqrt(t)
            q=v(azimuth,width*(1.08 if variant==2 else .93),(.18+.58*(1-t)**.756)*rand(.89,1.1))
            for j in range(2):
                angle=azimuth+rand(-.5,.5)+j*1.32
                fan(g,q,angle,rand(.24,1.13),rand(.58,.814),rand(.535,.916),[1,0,2][variant],
                    Vector((0,0,.23)),rand(.72,1.14)*(.467+.746*q.z),True)
        for i in range(8):
            a=2*pi*i/8
            fan(g,v(a,.439,.271),a,.116,1.184,1.052,0,Vector((0,0,.221)),.511,False)
        g.output(name+'Foliage',spray,p)
