"""Reproduce the metric checks used while modelling the Langeais landmarks.

Optional system-Python study script, independent from the Blender build.
Needs NumPy, laspy, lazrs and SciPy. Input is four IGN LiDAR HD COPC tiles.
It writes a compact measurement cache and a 25 cm gridded surface study,
not meshes. The manual models can be rebuilt offline without this step.
"""
import json
import sys
import tempfile
from pathlib import Path
from urllib.request import urlretrieve

import laspy
import numpy as np
from scipy.optimize import least_squares

ROOT=Path(__file__).resolve().parents[1]
QA=ROOT/'qa'/'landmarks'
QA.mkdir(parents=True,exist_ok=True)
CACHE=Path(tempfile.gettempdir())/'langeais-ref'
CACHE.mkdir(parents=True,exist_ok=True)
BASE='https://data.geopf.fr/telechargement/download/LiDARHD-NUALID/NUALHD_1-0__LAZ_LAMB93_HH_2025-06-20/'
TILES=[f'LHD_FXX_0{x}_{y}_PTS_LAMB93_IGN69.copc.laz' for x,y in
       ((503,6695),(504,6695),(504,6696),(503,6696))]
ORIGIN=(504100,6694800)
BOUNDS={
    'bridge':(-216,-780,-2,-385),
    'approach':(-271,-443,-44,-298),
    'south_bank':(-66,-780,-2,-694),
    'chateau':(-84,-70,50,62),
    'jardins':(-133,-130,15,30),
    'eglise':(-20,138,45,196),
    'college':(86,659,255,812),
    'gymnase':(26,760,229,962),
    'sports':(100,935,188,1043),
    'stade':(370,13,735,270),
    'mairie':(150,-29,212,31),
    'saint_laurent':(-610,285,-494,394),
    'gare':(319,-90,380,-37)}


def points():
    parts=[]
    for name in TILES:
        x,y=name.split('_')[2:4]
        path=ROOT/'data'/'gis'/'lidar'/f'{x}-{y}.laz'
        if not path.exists():path=CACHE/name
        if not path.exists():
            tmp=CACHE/(name+'.part')
            print('Caching',name,flush=True)
            urlretrieve(BASE+name,tmp)
            with tmp.open('rb') as f:
                if f.read(4)!=b'LASF': raise ValueError('Not a LAS file')
            tmp.replace(path)
        with laspy.open(path) as src:
            for c in src.chunk_iterator(500000):
                x=np.asarray(c.x)-ORIGIN[0]
                y=np.asarray(c.y)-ORIGIN[1]
                take=np.zeros(x.shape,dtype=bool)
                for a,b,d,e in BOUNDS.values():
                    take |= (x>=a)&(x<d)&(y>=b)&(y<e)
                if take.any():
                    parts.append(np.stack((x[take],y[take],np.asarray(c.z)[take],
                                          np.asarray(c.classification)[take]),axis=1).astype('float32'))
    return np.concatenate(parts)


def grids(cloud):
    maps={}
    for name,bounds in BOUNDS.items():
        a,b,d,e=bounds
        take=(cloud[:,0]>=a)&(cloud[:,0]<d)&(cloud[:,1]>=b)&(cloud[:,1]<e)
        x,y,z,c=cloud[take].T
        if name=='bridge':
            take=np.abs(x+35+.5219*(y+736.5))<14
            x,y,z=x[take],y[take],z[take]
        top=np.zeros((4*(e-b),4*(d-a)),dtype=np.uint16)
        u=np.minimum(((x-a)*4).astype(int),top.shape[1]-1)
        v=np.minimum(((e-y)*4).astype(int),top.shape[0]-1)
        np.maximum.at(top,(v,u),np.round(z*100).astype(np.uint16))
        maps[name]=top
    np.savez_compressed(QA/'landmark_surfaces.npz',**maps)


def fitcone(x,y,z,prior):
    def residual(p):
        x0,y0,height,slope=p
        return height-np.hypot(x-x0,y-y0)*slope-z
    return least_squares(residual,prior,loss='cauchy',f_scale=.10).x


def bridge(cloud):
    # First approximation from the endpoints of BD TOPO's D57 centreline.
    a,b,d,e=BOUNDS['bridge']
    x,y,z,c=cloud[(cloud[:,0]>=a)&(cloud[:,0]<d)&(cloud[:,1]>=b)&(cloud[:,1]<e)].T
    start=np.array([-35.,-736.5])
    axis=np.array([-200.5,-419.4])-start
    axis/=np.linalg.norm(axis)
    right=np.array([axis[1],-axis[0]])
    s=(x-start[0])*axis[0]+(y-start[1])*axis[1]
    w=(x-start[0])*right[0]+(y-start[1])*right[1]
    supports=[44.893,134.958,224.978,315.068]
    apex=[]
    for p in supports:
        for side in (-1,1):
            mask=(np.abs(s-p)<2)&(z>(63.18 if p<70 or p>275 else 63.53))&(w*side>4.2)&(w*side<8)
            apex.append(fitcone(s[mask],w[mask],z[mask],(p,side*5.5,64,.48)))
    apex=np.array(apex)
    centres=apex.reshape((4,2,4)).mean(axis=1)
    cfit=np.polyfit(centres[:,0],centres[:,1],1)
    ds=np.mean(centres[:,0]-supports)
    ends=[(start+t*axis+np.polyval(cfit,t)*right).round(3).tolist() for t in (ds,359.961+ds)]
    samples=[]
    for k in range(-30,391,5):
        pavement=z[(np.abs(s-k)<2.5)&(np.abs(w)<1.9)&(z>42)&(z<49)]
        if pavement.size: samples.append([k,round(float(np.median(pavement)),3),int(pavement.size)])
    data=np.array(samples)
    data=data[(data[:,0]>=0)&(data[:,0]<=360)]
    profile=np.polyfit(data[:,0]/359.961,data[:,1],2)
    error=np.abs(np.polyval(profile,data[:,0]/359.961)-data[:,1])
    return {'BD_axis_seed_EN':[[-35,-736.5],[-200.5,-419.4]],'fitted_ends_EN':ends,
        'tower_peaks_station_offset_elevation_gradient':apex.round(3).tolist(),
        'road_samples_station_NGF_count':samples,'coefficients_t2_t_1':profile.round(5).tolist(),
        'max_abs_median_residual_m':round(float(error.max()),4)}


def approach(cloud):
    """Compare local station heights with airborne returns at the bridge banks.

    These are intentionally independent of the ground stamp reconstruction.
    The upper flight and first metres of cycleway follow the playable road,
    which differs from the original point cloud on the roundabout embankment.
    """
    import landmarks_approach_site as A
    a,b,d,e=BOUNDS['approach']
    x,y,z,c=cloud[(cloud[:,0]>=a)&(cloud[:,0]<d)&(cloud[:,1]>=b)&(cloud[:,1]<e)].T
    # Keep classes 3–4 in coping samples. Low stonework comes back as low
    # vegetation across much of the revetment. Suppress the overhead railway
    # (class 17) at the mouth of the cycle underpass.
    mask=(z>38)&(z<49)&~np.isin(c,[5,7,9,17,18])
    x,y,z,c=x[mask],y[mask],z[mask],c[mask]
    u,v=A.N.uv(x,y)
    def stations(path,radius,quantile,surface=False):
        out=[]
        for x0,y0,height in path:
            take=(u-x0)**2+(v-y0)**2<radius**2
            if surface:take &= (c==1)|(c==2)
            samples=z[take]
            level=float(np.quantile(samples,quantile)) if len(samples) else None
            out.append([round(x0,3),round(y0,3),round(height,3),
                        round(level,3) if level else None,len(samples)])
        return out
    stair=[]
    p,q=A.STAIR.uv(x,y)
    for along in np.arange(-1.,7.92,.25):
        samples=z[(abs(p-along)<.125)&(abs(q+.64)<.894)&((c==1)|(c==2))]
        if samples.size:stair.append([along,round(float(np.median(samples)),3),len(samples)])
    return {'origin_EN':A.NORTH[:2],'angle':A.ANGLE,
            'fields':['east_on_bridge_axis','distance_beyond_north_end','survey_NGF','spot_grid_NGF','count'],
            'cycle_q50_radius0.66':stations(A.MEASURED_CYCLE,.66,.5,True),
            'east_coping_q95_radius0.65':stations(A.QUAI,.65,.95),
            'divider_q95_radius0.65':stations(A.PARAPET,.65,.95),
            'cycle_adjustments_game_NGF':[p[2] for p in A.CYCLE[:3]],
            'divider_adjusted_game_NGF':[round(p[2],3)for p in A.ROAD_DIVIDER],
            'stairs':{'origin_EN':A.STAIR.xy(0.,0.),'angle':A.STAIR.angle,
                'samples_x_median_NGF_count':stair,
                'ends_m':[A.FIRST,A.LAST],'original_NGF':[A.SURVEY_HI,A.LO],
                'adjusted_NGF':[A.HI,A.LO],'estimated_tread_count':A.STEPS}}


def castle(cloud):
    x,y,z,c=cloud[(cloud[:,0]>5)&(cloud[:,0]<50)&(cloud[:,1]>-17)&(cloud[:,1]<57)].T
    theta=np.arctan2(14.4,-6)
    u=(x-30.4)*np.cos(theta)+(y-17.1)*np.sin(theta)
    v=-(x-30.4)*np.sin(theta)+(y-17.1)*np.cos(theta)
    peaks=[]
    for a,b,tip in [(-19.8,1.3,75),(11.0,-1.7,77.5),(28.3,-4.8,81.0)]:
        m=(np.hypot(u-a,v-b)<5.)&(z>67.5)&(z<tip+.5)
        p=fitcone(u[m],v[m],z[m],(a,b,tip,1.9))
        peaks.append({'roof_cone_local_xy_NGF_gradient':p.round(3).tolist(),
            'finial_NGF':round(float(z[np.hypot(u-p[0],v-p[1])<.8].max()),2)})
    return {'facade_origin_EN':[30.4,17.1],'facade_axis_EN':[-6.,14.4],
            'towers_south_to_north':peaks}


def street_details(cloud):
    """Keep enough raw evidence to verify the two street-level reconstructions."""
    x,y,z,c=cloud.T
    c0,s0=np.array([.671,.741])/np.hypot(.671,.741)
    a=c0*(x+575.1)+s0*(y-317.15)
    b=-s0*(x+575.1)+c0*(y-317.15)
    m=(np.hypot(a-3.5,b-1)<1.9)&(z>48.5)
    p=fitcone(a[m],b[m],z[m],(3.5,1.,53.,1.3))
    cen=[-575.1+c0*p[0]-s0*p[1],317.15+s0*p[0]+c0*p[1]]
    out={'roadside_turret':{'center_EN':np.array(cen).round(3).tolist(),
            'apex_NGF':round(p[2],3),'slope':round(p[3],3),'n':int(m.sum()),
            'note':'Roof has vegetation-classified returns. The conical fit is confirmed by street photography.'}}
    c0,s0=np.array([-8.9,11.7])/np.hypot(8.9,11.7)
    a=c0*(x-188.2)+s0*(y-.5)
    b=-s0*(x-188.2)+c0*(y-.5)
    samples=[]
    for yf in np.arange(-10.68,-6.14,.161):
        m=(abs(b-yf)<.084)&(abs(a)<1.717)&(z<45)
        if m.any():samples.append([round(yf,3),round(float(np.median(z[m])),3),int(m.sum())])
    out['mairie_stair']={'origin_EN':[188.2,.5],'axis_EN':[-8.9,11.7],
                         'samples_local_y_NGF_count':samples}
    return out


def sports(cloud):
    """Fixed instrument frames, not a crop in an approximate camera plane."""
    import landmarks_sports_site as D
    out={}
    for name,f in (('hall',D.H),('tennis',D.T),('football',D.P),('rugby',D.R),('annex',D.V)):
        a,b,d,e=BOUNDS['sports' if f.y>500 else 'stade']
        x,y,z,c=cloud[(cloud[:,0]>a)&(cloud[:,0]<d)&(cloud[:,1]>b)&(cloud[:,1]<e)].T
        u,v=f.uv(x,y)
        row={'frame_EN_angleRadians':[f.x,f.y,f.angle]}
        def region(x0,y0,x1,y1):
            return (u>x0)&(u<x1)&(v>y0)&(v<y1)
        def height(mask):
            h=z[mask]
            return {'n':len(h),'median_NGF':round(float(np.median(h)),3),
                    'p95_NGF':round(float(np.quantile(h,.95)),3),'max_NGF':round(float(h.max()),3)}
        def plane(mask):
            mask=mask&(c==2)
            X=np.column_stack([u[mask],v[mask],np.ones(mask.sum())])
            h=z[mask]
            keep=np.ones(len(X),dtype=bool)
            for s in (.29,.161,.093,.076):
                p=np.linalg.lstsq(X[keep],h[keep],rcond=None)[0]
                err=np.abs(h-X@p)
                keep=err<s
            return {'n':len(h),'ABC_local_NGF':p.round(7).tolist(),
                    'p50_p90_errors_m':np.round(np.quantile(err,[.5,.9]),4).tolist()}
        if name=='hall':
            row['roof']=height(region(-24.4,-10.51,24.31,10.43)&(z>91.71))
            row['centerline']=height(region(-23.69,-.21,23.69,.2)&(z>93.4))
        elif name=='tennis':
            row['floor']=plane(region(-17.51,-18.12,17.1,17.52))
            row['wire']=height(region(-17.98,-18.57,17.64,17.97)&(z>90.3)&(z<92.68))
        elif name=='football':
            row['pitch']=plane(region(-55.,-31.86,55.,34.13))
            row['training']=plane(region(-121.83,-38.09,-59.47,42.784))
            row['stand']=height(region(-13.58,-42.25,12.41,-35.01)&(z>43.)&(z<46.7))
            row['stand_ridges']=[height(region((x+y)*.5-.46,-38.61,(x+y)*.5+.46,-35.16)&(z>43.6)&(z<45.61))
                                 for x,y in zip(D.STAND_UPRIGHTS,D.STAND_UPRIGHTS[1:])]
            row['mast']=height(region(28.614,35.65,30.73,36.69)&(z>50.))
        elif name=='rugby':
            row['pitch']=plane(region(-36.27,-62.51,36.4,53.35))
            row['crossbars']=[height(region(x-3.1,y-.42,x+3.1,y+.42)&(z>41.8)&(z<42.86))for x,y,z0 in D.H_POSTS]
        else:
            row['roof']=height(region(-12.9,-6.61,12.68,6.51)&(z>47.9))
            row['north']=height(region(-11.9,7.15,11.9,9.51)&(c==2))
            row['south']=height(region(-11.9,-8.1,11.9,-6.61)&(c==2))
        out[name]=row
    return out


if __name__=='__main__':
    cloud=points()
    grids(cloud)
    data={'credit':'IGN LiDAR HD, acquisition 2023-02-08, Licence Ouverte 2.0',
        'urls':[BASE+f for f in TILES],'origin_L93':ORIGIN,'elevation':'NGF-IGN69 metres',
        'study_bounds_EN':BOUNDS,'npz':'north-up maximum centimetres on a 0.25 m grid, 0 = no return',
        'bridge':bridge(cloud),'approach':approach(cloud),
        'chateau':castle(cloud),'detail':street_details(cloud),'sports':sports(cloud)}
    for name in ('eglise','gare','jardins','college','gymnase','mairie','saint_laurent'):
        left,bottom,right,top=BOUNDS[name]
        q=cloud[(cloud[:,0]>left)&(cloud[:,0]<right)&(cloud[:,1]>bottom)&(cloud[:,1]<top)]
        roof=q[q[:,3]==6]
        data[name]={'maximum_class6_XYZ':roof[roof[:,2].argmax(),:3].astype(float).round(2).tolist(),
                    'maximum_all_XYZ':q[q[:,2].argmax(),:3].astype(float).round(2).tolist()}
    (QA/'landmark_survey.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
    print('Saved',QA)
