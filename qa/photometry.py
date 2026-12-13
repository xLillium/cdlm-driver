"""Fit pose corrections across neighbouring panoramic photographs for QA.

Panoramax supplies a good approximate location and heading. Solve for the
small deviations caused by vehicle roll, pitch and GPS offsets. Tie matches
to surveyed building planes, then use an independent street image for visual
checks. Metric elevations are REFERENCE ONLY, never inputs to runtime maps.
"""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
from photos import *
from scipy.optimize import least_squares
from scipy.sparse import lil_matrix
from scipy.spatial.transform import Rotation
from photowalk import gambetta
import time,os
W,H,FOV,TILT=2200,1520,121,16
cv2.setNumThreads(5)
SAVE=REF/'pose'
SAVE.mkdir(exist_ok=True,parents=True)
BASE=json.loads((ROOT/'blender_src/gambetta_site.json').read_bytes())['facades']
def cam(uv,az,tilt=TILT):
    # Axes east, down-screen ground coordinate (south), up.
    d=W/(2*np.tan(np.deg2rad(FOV/2)))
    x=(uv[:,0]-W*.5)/d;h=-(uv[:,1]-H*.5)/d
    u=np.deg2rad(az);pitch=np.deg2rad(tilt)
    y=h*np.cos(pitch)+np.sin(pitch);t=np.cos(pitch)-h*np.sin(pitch)
    v=np.c_[x*np.cos(u)+t*np.sin(u),x*np.sin(u)-t*np.cos(u),y]
    return v/np.linalg.norm(v,axis=1)[:,None]

def features(name,az):
    path=SAVE/(name+'-'+str(az)+'.npz')
    if not path.exists():
        im=view(name,az,TILT,FOV,W,H)
        b=np.array(im.convert('L'))
        engine=cv2.SIFT_create(nfeatures=7500,contrastThreshold=.033,edgeThreshold=12)
        points,desc=engine.detectAndCompute(b,None)
        xy=np.array([p.pt for p in points])
        rays=cam(xy+.5,az)
        desc=desc.astype('uint8')
        np.savez(path,v=rays,d=desc)
    d=np.load(path)
    return d['v'],d['d'].astype('f')
def match(a,b,az):
    path=SAVE/(a+'-'+b+'-'+str(az)+'.npy')
    if path.exists():return np.load(path)
    v,u=features(a,az);w,t=features(b,az)
    cv2.setRNGSeed(99)
    match=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=64))
    idx=match.knnMatch(u,t,k=2)
    pairs=np.array([(f.queryIdx,f.trainIdx) for f,g in idx if f.distance<g.distance*.817],int).reshape(-1,2)
    a0=v[pairs[:,0]];a1=w[pairs[:,1]]
    # Remove repeated texture features with calibrated spherical epipolar fit.
    if len(pairs)>12:
        first=a0[:,::2]/a0[:,1:2];second=a1[:,::2]/a1[:,1:2]
        try:M,mask=cv2.findFundamentalMat(first*900,second*900,cv2.USAC_MAGSAC,6.8,.999,1800)
        except cv2.error:M,mask=cv2.findFundamentalMat(first*900,second*900,cv2.FM_RANSAC,6.8,.999,1800)
        if mask is not None:
            ok=mask.ravel()==1
            a0=a0[ok];a1=a1[ok]
    values=np.c_[a0,a1]
    np.save(path,values)
    return values
def poses():
    rows=entries();keys=[k for k,_ in gambetta() if k in rows]
    loc=np.array([[rows[k]['x'],rows[k]['z']]for k in keys])
    field=np.load(WORK/'terrain.npy')
    ground=sample(field,*loc.T)
    prior=np.c_[loc,ground+2.10,np.zeros((len(loc),3))]
    return keys,prior
def gather():
    keys,prior=poses()
    table=[]
    for j in range(len(keys)-1):
        for k in range(j+1,min(len(keys),j+4)):
            for az in (352,172):
                q=match(keys[j],keys[k],az)
                table.append(np.c_[np.full(len(q),j),np.full(len(q),k),q])
                print(keys[j],keys[k],az,len(q),flush=True)
    table=np.concatenate(table)
    print('total',len(table))
    np.save(SAVE/'matches.npy',table)
if __name__=='__main__' and 'match' in sys.argv:gather()


def frames():
    names=list(BASE)
    origin=np.array([BASE[k]['origin'] for k in names])
    origin[:,1]*=-1
    angle=np.array([BASE[k]['angle'] for k in names])
    rights=np.c_[np.cos(angle),-np.sin(angle)]
    normals=np.c_[np.sin(angle),np.cos(angle)]
    lengths=np.array([BASE[k]['length'] for k in names])
    return names,origin,rights,normals,lengths
def rotate(rays,index,sol):
    M=Rotation.from_rotvec(sol[:,3:]).as_matrix()
    return np.einsum('ijk,ik->ij',M[index],rays)
def assign(eye,v):
    labels,o,r,n,lengths=frames()
    # Candidate intersections. Front plane must be facing the photographer.
    d=(eye[:,:2]@n.T-(n*o[:,:2]).sum(1))
    incidence=-v[:,:2]@n.T
    t=d/np.maximum(.04,incidence)
    s=(eye[:,:2]@r.T-(r*o[:,:2]).sum(1))+t*(v[:,:2]@r.T)
    h=eye[:,2:3]+t*v[:,2:]-o[:,2]
    cost=np.where((t>1)&(t<28)&(s>-.32)&(s<lengths+.32)&(h>.16)&(h<8.55)&(incidence>.249),t,5000)
    idx=cost.argmin(1)
    idx[cost.min(1)>1000]=-1
    return idx
def solve():
    import warnings
    from contextlib import nullcontext
    keys,prior=poses()
    labels,o,r,n,lengths=frames()
    t=np.load(SAVE/'matches.npy')
    s=prior.copy()
    # At regular straight sections estimate common height, keeping slowly
    # varying heading and roll independent. Iterate correspondence membership.
    a=t[:,0].astype(int);b=t[:,1].astype(int)
    va=t[:,2:5];vb=t[:,5:8]
    N=len(keys)
    ctrl=json.loads((ROOT/'qa/gambetta_controls.json').read_bytes())
    ci=np.array([keys.index(v['photo'])for v in ctrl]);cr=np.array([v['ray'] for v in ctrl])
    cf=np.array([labels.index(v['wall']) for v in ctrl])
    cp=np.array([v['position']for v in ctrl])
    goal=o[cf]+np.c_[r[cf]*cp[:,:1],cp[:,1]]
    repeats_anchor=38
    prior[:,0]+=2.57;prior[:,1]+=.22
    s=prior.copy()
    widths=np.array([1.511,.72,.24,.077,.081,.172])
    scales=[.204,.086,.049,.032,.022]
    report=[]
    for it,scale in enumerate(scales):
        A=rotate(va,a,s);B=rotate(vb,b,s)
        ix=assign(s[a],A);jx=assign(s[b],B)
        keep=(ix>=0)&(ix==jx)
        ia,ib=a[keep],b[keep]
        i=ix[keep]
        v=va[keep];w=vb[keep]
        planes=n[i]
        axis=r[i]
        off=(o[i,:2]*planes).sum(1)
        def xy(ray,index,sol):
            p=sol[index,:3]
            d=rotate(ray,index,sol)
            den=np.minimum(-.11,(d[:,:2]*planes).sum(1))
            f=(off-(planes*p[:,:2]).sum(1))/den
            hit=p+d*f[:,None]
            return np.c_[(hit[:,:2]*axis).sum(1),hit[:,2]]
        def delta(q):
            q=q.reshape(N,6)
            return xy(v,ia,q)-xy(w,ib,q)
        start=delta(s)
        ids=np.flatnonzero(np.max(abs(start),axis=1)<[3.4,1.82,.85,.58,.43][it])
        if len(ids)>9500:ids=np.random.default_rng(42).choice(ids,9500,replace=False)
        # Limit the contribution of any one adjacent pair on differently
        # textured façades. A tie to a known wall has two free coordinates.
        nr=len(ids)
        ia,ib,v,w,planes,axis,off=[x[ids] for x in (ia,ib,v,w,planes,axis,off)]
        reg=np.minimum(.14,.013+scale*.85)
        repeats=5
        def error(q):
            q=q.reshape(N,6)
            diff=q-prior
            smooth=np.diff(diff,axis=0)/[.42,.26,.124,.047,.049,.097]
            penalties=np.r_[diff.ravel()/np.tile(widths,N),smooth.ravel()]
            to=goal-q[ci,:3]
            raw=rotate(cr,ci,q)
            anchor=np.cross(to,raw)
            return np.r_[delta(q).ravel(),np.tile(reg*penalties,repeats),np.tile(anchor.ravel(),repeats_anchor)]
        start_controls=2*nr+(2*N-1)*6*repeats
        m=lil_matrix((start_controls+3*len(ctrl)*repeats_anchor,N*6),dtype='int8')
        for k in range(6):
            for j in [0,1]:
                for q in (ia,ib):m[np.arange(nr)*2+j,q*6+k]=1
        g=np.arange(6*N)
        for rep in range(repeats):
            base=2*nr+(2*N-1)*6*rep
            m[base+g,g]=1
            g0=g[:-6]
            for j in (0,6):m[base+6*N+g0,g0+j]=1
        contact=np.tile(np.repeat(ci,3),repeats_anchor)
        for j in range(6):
            m[start_controls+np.arange(len(contact)),contact*6+j]=1
        with nullcontext():
            result=least_squares(error,s.ravel(),jac_sparsity=m.tocsr(),x_scale='jac',loss='soft_l1',f_scale=scale,
                                ftol=2e-6,max_nfev=35)
        s=result.x.reshape(N,6)
        errs=np.linalg.norm(delta(s),axis=1)
        print('pass',it,len(ids),'differences m',np.round(np.percentile(errs,[25,50,75,90]),3),flush=True)
        for k,name in enumerate(keys):
            sel=(ia==k)|(ib==k)
            if np.any(sel) and it==len(scales)-1:
                print(name,'pairs',sel.sum(),round(float(np.median(errs[sel])),3),np.round((s[k]-prior[k])[:3],2),np.round(np.rad2deg(s[k,3:]),2))
                report.append(dict(photo=name,pairs=int(sel.sum()),median=float(np.median(errs[sel])),prior=prior[k].tolist(),fit=s[k].tolist()))
    dump(SAVE/'pose.json',dict(zip(keys,s.tolist())))
    dump(SAVE/'errors.json',report)
if __name__=='__main__' and 'solve' in sys.argv:solve()


def measured(keys,height=10.4,res=90,draw_grid=True):
    sol=json.loads((SAVE/'pose.json').read_bytes());rows=entries()
    result=[]
    for label in keys:
        b=BASE[label];L=b['length']
        angle=b['angle'];step=np.array([math.cos(angle),-math.sin(angle),0])
        outward=np.array([-step[1],step[0],0])
        src=np.array(b['origin'])*[1,-1,1]
        name=min(sol,key=lambda k:np.linalg.norm((src+step*L*.5)-sol[k][:3])+(100 if (sol[k][:3]-src)@outward<0 else 0))
        v=np.array(sol[name])
        w=round((L+.8)*res);h=round((height+.68)*res)
        y,x=np.mgrid[0:h,0:w].astype('f4')
        x=(x+.5)/res-.4;y=height-(y+.5)/res
        relative=x[:,:,None]*step+src-v[:3];relative[:,:,2]+=y
        a,b,c=np.moveaxis(relative@Rotation.from_rotvec(v[3:]).as_matrix(),-1,0)
        row=rows[name]
        yaw=np.deg2rad(row['heading']+azimuth_adjust(row))
        lon=np.mod(.5+(np.arctan2(a,-b)-yaw)/(2*np.pi),1)
        lat=.5-np.arctan2(c,np.hypot(a,b))/np.pi
        im=cv2.imread(str(REF/(name+'.jpg')))
        photo=cv2.remap(im,(lon*im.shape[1]).astype('f'),(lat*im.shape[0]).astype('f'),cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP)
        photo=Image.fromarray(photo[:,:,::-1])
        if draw_grid:
            draw=ImageDraw.Draw(photo,'RGBA')
            for i in [*range(math.floor(L)+1),L]:
                u=(i+.4)*res
                draw.line((u,0,u,h),fill=(160,255,255,125),width=1)
                for pos in (h-15,4):draw.text((u+2,pos),str(round(i,1)),fill='cyan',stroke_width=1,stroke_fill='#142629')
            for j in range(int(height)+1):
                k=(height-j)*res
                draw.line((0,k,w,k),fill=(255,239,124,145),width=1)
                for pos in (4,w-19):draw.text((pos,k+1),str(j),fill='yellow',stroke_width=1,stroke_fill='#342200')
        result.append((label,name,photo))
    full=Image.new('RGB',(sum(i[2].width for i in result)+2*len(result),h+26),'#18242d')
    u=0
    for label,name,photo in result:
        full.paste(photo,(u,26))
        ImageDraw.Draw(full).text((u+3,4),label+'  ·  '+name+'  ·  atchisson CC BY-SA 4.0',font=ImageFont.truetype('arial.ttf',14))
        u+=photo.width+2
    full.save(T/'metric.jpg',quality=96)
if __name__=='__main__' and 'show' in sys.argv:measured(sys.argv[2:])
