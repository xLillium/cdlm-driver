"""Stonework shared by the classical buildings of the bourg.

Local front faces -Y, positive Z up. Capitals and mouldings are profiles
in metres. Bays go all the way through the masonry, including curved heads.
"""
from pavillon import *

IVOIRE=0xf2eee3
CIMENT=0xbeb9ac
VITRE=0x46525b
TUILE=0x93624e
BRONZE=0x705238
LAVIS=0xe6e1d5

class Pierre(Quartier):
    grid_path='bourg_sol'

    def chaine(self,x,y,z,w,h,b=.24,c=1.,ch=.012):
        self.block(x,y+b/2,z+h/2,w,b,h,'mineral',c,ch=ch,axis=0)

    def course(self,x,y,z,w,shape,c=1.):
        """Stacked string course, profile = (projection, riser, tint)."""
        if self.low:
            h=sum(t[1] for t in shape)
            b=max(t[0] for t in shape)
            self.block(x,y-b*.43,z+h*.5,w+b*.71,b*1.12,h,'mineral',c)
            return
        for b,h,shade in shape:
            self.block(x,y-b*.457,z+h*.5,w+1.6*b,b*1.106,h,'mineral',mod(c,shade),
                       ch=min(.011,.19*h),axis=0)
            z+=h

    def bossage(self,a,b,y,base,top,holes=(),pas=.39,lit=.009,ton=.58,large=1.055):
        """Cut coursing lines against the actual apertures."""
        if self.low:return
        z=base;row=0
        while z<top-.018:
            z1=min(z+pas,top)
            # holes = centre, sill, width, vertical height, arch rise
            pieces=[(a,b)]
            for x,s,w,h,r in holes:
                if z1<s or z>s+h+r:continue
                k=max(0,z-s-h)/max(.001,r)
                t=w*.5*sqrt(max(0,1-k*k))+.027
                pieces=[(l0,r0) for l,e in pieces for l0,r0 in [(l,min(x-t,e)),(max(x+t,l),e)] if r0-l0>.015]
            for l,e in pieces:
                self.slab((l+e)/2,y-.003,z,e-l,lit,mod(0xb7af9f,ton))
                if large:
                    first=a+large*(.34 if row%2 else .86)
                    for t in np.arange(first,b,large):
                        if t<l+.04 or t>e-.04:continue
                        self.slab(t,y-.0036,(z+z1)/2,lit*.74,z1-z,mod(0xb7af9f,ton*1.24))
            row+=1;z=z1

    def arc(self,x,y,z,rx,rz,inset,depth,mat='mineral',c=1.,seg=24,joints=False):
        """Extruded elliptical ring above a spring line. Its flat ends fit the jambs."""
        n=8 if self.low else seg
        if joints and not self.low:
            for i in range(n):
                u=pi*(i+.012)/n;v=pi*(i+.988)/n
                self.prism([(x+(rx+b)*cos(a),z+(rz+b)*sin(a)) for a,b in
                            ((u,0),(v,0),(v,inset),(u,inset))],y,y+depth,mat,mod(c,self.rng.uniform(.897,1.)),1)
            return
        ring=[(x+(rx+b)*cos(t),y+d,z+(rz+b)*sin(t))
               for t in span(0,pi,n) for d,b in ((0,0),(0,inset),(depth,inset),(depth,0))]
        faces=[(4*i+j,4*i+(j+1)%4,4*i+4+(j+1)%4,4*i+4+j) for i in range(n) for j in range(4)]
        faces.extend([(3,2,1,0),(4*n,4*n+1,4*n+2,4*n+3)])
        self.put(ring,faces,mat,c)

    def arche(self,x,y,z,w,r,d=.43,c=1.,steps=24):
        """Complete the two spandrels over a rectangular opening."""
        n=4 if self.low else steps//2
        for s in (-1,1):
            p=[(x+s*w*.5*cos(t),z+r*sin(t)) for t in span(0,pi*.5,n)]
            p[-1]=(x,z+r)
            self.prism(p+[(x+s*w*.5,z+r)],y,y+d,'stone',c,1)
        if not self.low:
            self.arc(x,y-.018,z,w*.5-.005,r-.005,.048,.045,'mineral',.78,steps)

    def vitrage(self,x,y,z,w,h,r=0.,cols=2,rows=2,c=VITRE,f=IVOIRE,t=.063,plis=0.):
        """Fanlight and jambs. Glass shades are local to the individual leaves."""
        bottom=z;top=z+h;n=8 if self.low else 24
        self.slab(x,y+.046,z+h*.5,w+.018,h+.012,mod(c,.64),'glass',.68)
        if r>0:
            arc=[(x+.5*w*cos(a),y+.033,top+r*sin(a)) for a in span(0,pi,n)]
            self.put(arc,[tuple(range(n+1))],'glass',mod(c,1.17))
        if self.low:
            if w>1.0:self.slab(x,y,z+h*.5,t,h,f)
            return
        for i in range(cols):
            mid=x+w*((i+.5)/cols-.5)
            k=self.rng.uniform(.888,1.161)
            self.slab(mid,y+.032,z+h*.5,w/cols-.018,h-.037,mod(c,k),'glass',.41)
            if plis:
                count=max(5,int(w/cols/.046))
                for j in range(count):
                    k=.65+.26*sin(j*1.03)+.075*sin(j*2.7)
                    t0=mid+(w/cols)*((j+.5)/count-.5)
                    self.slab(t0,y+.024,z+h*.5,w/(count*cols)+.001,h-.038,mod(plis,k),'matte',.77)
        for i in range(cols+1):
            p=w*(i/cols-.5);offset=r*sqrt(max(0.,1-(2*p/w)**2))
            self.block(x+p,y,z+(h+offset)*.5,t,.058,h+offset,'paint',f)
        for j in range(rows+1):
            self.block(x,y-.003,z+h*j/rows,w+.01,.062,t,'paint',f)
        if r>0:
            self.arc(x,y-.026,top,w/2-t/2,r-t/2,t,.063,'paint',f,seg=20)

    def corniche(self,x,y,z,w,step=.47,c=1.,dentils=True):
        self.course(x,y,z,w,[(.051,.045,.66),(.108,.077,1.),(.148,.041,.88),(.102,.156,.79),
                             (.205,.065,.875),(.34,.086,.94),(.311,.056,.79),(.4,.062,1.)],c)
        if self.low:return
        self.block(x,y-.186,z+.611,w+.81,.479,.038,'iron',0x686966)
        if dentils:
            n=max(2,int((w+.175)/step))
            for i in range(n):
                a=x+(w+.01)*((i+.5)/n-.5)
                self.block(a,y-.172,z+.238,.137,.199,.221,'mineral',.921,ch=.017,axis=1)
                self.block(a,y-.167,z+.339,.185,.258,.053,'mineral',.904)
                self.prism([(y-.068,z-.074),(y-.175,z-.047),(y-.229,z+.133),(y-.081,z+.161)],
                           a-.062,a+.062,'mineral',.797,0)

    def fleur(self,x,y,z,r,n=7,c=.98):
        """Cut petals with raised veins. Used for acanthus and stone rosettes."""
        if self.low:return
        for j in range(n):
            a=tau*j/n
            u,v=cos(a)*r,sin(a)*r
            pts=[(x+s*u+t*v,y-r*d,z+s*v-t*u) for s,t,d in
                 ((.02,0,.06),(.56,-.224,.09),(1.,0,.017),(.67,.218,.048),(.62,0,.316))]
            self.put(pts,[(i,(i+1)%4,4) for i in range(4)],'mineral',mod(c,.88+.12*cos(a)))
        self.beam((x,y+.02,z),(x,y-r*.38,z),r*.413,'mineral',c,sides=8)

    def pilastre(self,x,y,z,h,w=.359,c=1.):
        self.chaine(x,y-.129,z,w,h,.179,c)
        if self.low:return
        self.course(x,y-.11,z,w,[(.104,.126,.79),(.145,.055,.89),(.076,.056,.86),(.053,.081,.955)],c)
        for k in range(5):
            self.slab(x+(k-2)*w*.172,y-.131,z+h*.482,.021,h-.936,0xb7ae9b)
        self.course(x,y-.12,z+h-.58,w,[(.043,.044,.74),(.069,.085,.958),(.087,.242,.935),
                                       (.169,.054,.912),(.164,.069,.78),(.201,.086,.94)],c)
        for j in (-1,0,1):
            self.fleur(x+j*w*.37,y-.207,z+h-.295,.122,6)
        for s in (-1,1):
            self.beam((x+s*(w*.5+.068),y-.18,z+h-.211),(x+s*(w*.5+.068),y-.299,z+h-.211),
                      .164,'mineral',.811,sides=9)
