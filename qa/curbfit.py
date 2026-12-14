"""Independently recover the limits of asphalt using IGN ground backscatter.
The same section can be checked against the footpath crest, stakes and aerials.
"""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
from survey import *
from cloud_cache import crop as lidar
from scipy import ndimage as ndi

def profile(id,step=5,extent=8):
    w=next(w for w in data()['ways'] if w['id']==id)
    axis=LineString(np.array(w['p'])[:,:2])
    p=lidar(axis.buffer(extent+4).bounds,[2])
    for s in np.arange(step,axis.length-2,step):
        pos=np.array(axis.interpolate(s).coords[0])
        t=np.array(axis.interpolate(min(s+3,axis.length)).coords[0])-np.array(axis.interpolate(max(s-3,0)).coords[0])
        t=t/np.linalg.norm(t);n=np.array([-t[1],t[0]])
        a,b=((p[:,:2]-pos)@np.column_stack([t,n])).T
        use=(abs(a)<step*.57)&(abs(b)<extent)
        a,b,e,y=a[use],b[use],p[use,4],p[use,2]
        order=np.argsort(b);b=b[order];e=e[order];y=y[order]
        if len(y)<50:continue
        bins=np.arange(-extent,extent,.1)
        def band(v,idx):
            w=ndi.gaussian_filter1d(np.bincount(idx,minlength=len(bins)),1.44)
            return ndi.gaussian_filter1d(np.bincount(idx,weights=v,minlength=len(bins)),1.44)/np.maximum(.001,w)
        idx=np.clip(((b+extent)*10).astype(int),0,len(bins)-1)
        intensity=band(np.clip(e,300,2800),idx)
        dy=band(y-np.median(y),idx)
        vals=[]
        for sign in (-1,1):
            good=(bins*sign>1.36)&(bins*sign<4.64)
            # Peak of reflectance change directly beside dark asphalt.
            score=sign*(np.roll(intensity,-2)-np.roll(intensity,2))*.0013+sign*(np.roll(dy,-2)-np.roll(dy,2))*4.
            cost=np.clip(score,-1.7,1.35)-.24*(abs(bins)-w['width']/2)**2-.00135*abs(intensity-1275)
            j=np.argmax(cost*good-(~good)*1000)
            vals.append((bins[j]+.05,score[j]))
        l,r=vals
        center=pos+n*(l[0]+r[0])*.5
        print(f'{s:>4.0f} ({center[0]:7.2f},{center[1]:7.2f})  edges {l[0]:5.2f} {r[0]:5.2f}  W {r[0]-l[0]:4.2f}  shift {np.mean([l[0],r[0]]):+.2f} score {l[1]:4.1f} {r[1]:4.1f}')
if __name__=='__main__':profile(*(int(x) for x in sys.argv[1:]))
