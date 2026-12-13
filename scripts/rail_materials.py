"""Aggregate stone, concrete form ties, vertical staining and fine relief."""
from materials import *
from scipy.spatial import cKDTree
def aggregate(n=768):
    # Differing facet inclinations of a broken quarried stone field.
    t=np.mgrid[:n,:n].astype('f4')/n
    y,x=t
    points=rng.random((2375,2))
    loc=t.reshape(2,-1).T
    dist,id=cKDTree(points,boxsize=1).query(loc,2)
    edge=unit(((dist[:,1]-dist[:,0])*191).reshape(n,n))
    k=id[:,0].reshape(n,n)
    tilt=rng.uniform(-1,1,points.shape)
    slope=(((loc-points[id[:,0]]+.5)%1-.5)*tilt[id[:,0]]).sum(1).reshape(n,n)*67
    c=rng.standard_normal(len(points))[k]
    rock=rng.standard_normal((n,n),dtype='f4')
    dirt=field(n,7)*5+field(n,184)*13
    base=(102+edge*27+rock*11+c*18+slope*22+dirt)*(.63+.37*edge)
    mix=field(n,3)
    save('ballast',np.stack([base*1.04+mix*7,base*.977,base*.94-mix*6],-1),
        edge*(1.93+.47*c+slope*.6)+rock*.092,.86,191+18*rock+13*c)
def concrete(n=1024):
    y,x=np.mgrid[:n,:n].astype('f4')/n
    f=fractal(n);g=fractal(n,9,6,.79)
    grit=rng.standard_normal((n,n),dtype='f4')
    chips=unit((field(n,345)+grit*.43-1.42)*1.46)
    trail=unit((field(n,39,4)*.69+field(n,135,6)*.31+.25*f-.6)*.89)
    u=abs((x*4+.0013*g)%1-.5)
    v=abs((y*3+.0021*g)%1-.5)
    hole=unit((.023-np.hypot(u,v*1.33))*138)
    seam=unit((v-.495)*250)+.68*unit((u-.496)*355)
    weather=4*f+4*g+field(n,137,19)*3-10*seam-34*trail
    base=198+grit*6+weather-32*chips-47*hole
    save('concrete',np.stack([base*1.03,base,base*.93-3*f],-1),.08*f+.07*g+.08*grit-.28*seam-.36*chips-.6*hole-.14*trail,.92,217+grit*9+f*7)
if __name__=='__main__':aggregate();concrete()
