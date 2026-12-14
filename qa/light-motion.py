"""Compare moving WebGPU captures from qa/gpu.mjs. Track exactly the same
reference features in every variant. This is a temporal residual, not an
isolated specular measurement. Reject occlusions and high-flow boundaries."""
from pathlib import Path
import cv2 as cv
import sys, json, numpy as np
cv.setNumThreads(2)
base=Path('qa/tmp')
args=sys.argv[1:]
stdout='--json' in args
panel='--rive' in args
folders=[base/name for name in args if name not in ('--json','--rive')]
def poses(folder):
    return np.array([[f['distance'],f['speed'],f['fov'],*f['eye']] for f in json.loads((folder/'motion.json').read_bytes())])
ref=poses(folders[0])
assert len(ref)==84
for d in folders:
    assert np.allclose(poses(d),ref,atol=1.e-6,rtol=0),d
def grey(folder,j):
    image=cv.imread(str(folder/f'drive{j:03}.jpg'),cv.IMREAD_GRAYSCALE)
    if image is None or image.shape!=(1080,1920):
        raise ValueError(f'{folder.name} frame {j} needs a 1080p image')
    return image
def validate_chase(reference,variants,j):
    if not panel:
        return
    # A busy device can return a stale canvas despite identical camera
    # telemetry. No RIVE material can change the top of a chase shot.
    for folder,img in zip(folders,variants):
        error=cv.absdiff(reference[:440],img[:440]).mean()
        if error>=.25:
            raise ValueError(f'{folder.name} frame {j} mismatched background ({error:.3f})')
def sample(img,p):
    return cv.remap(img,p.reshape(-1,1,2),None,cv.INTER_LINEAR).reshape(-1).astype(float)
def pairs(a,b):
    # Exclude the car, end of the mirrors and the distant sky. Uniform
    # grid, with round-trip flow checked on the original sequence only.
    if panel:
        # Fixed central chase region, including the rear glass and deck.
        v,u=np.mgrid[601:813:4,832:1088:4]
        q=np.stack((u,v),axis=-1).reshape(-1,2).astype('float32')
    else:
        v,u=np.mgrid[200:1008:12,60:1860:12]
        q=np.stack((u,v),axis=-1)[(v<569)|(u<620)|(u>1300)].astype('float32')
    args=dict(winSize=(17,17),maxLevel=3,criteria=(3,14,.01))
    t,f,e=cv.calcOpticalFlowPyrLK(a,b,q,None,**args)
    r,g,_=cv.calcOpticalFlowPyrLK(b,a,t,None,**args)
    mask=(f.ravel()>0)&(g.ravel()>0)&(np.square(q-r).sum(axis=1)<.25)&(e.ravel()<16)
    return q[mask],t[mask]
stats=[{} for d in folders]
for start,k in [(0,'day'),(42,'nightRain')]:
    last=[grey(d,start) for d in folders]
    validate_chase(last[0],last,start)
    errors=[[]for d in folders]
    for j in range(start+1,start+42):
        frames=[grey(d,j) for d in folders]
        validate_chase(frames[0],frames,j)
        u,v=pairs(last[0],frames[0])
        for a,b,delta in zip(last,frames,errors):
            delta.append(np.abs(sample(a,u)-sample(b,v)))
        last=frames
    for s,delta in zip(stats,errors):
        a=np.concatenate(delta)
        s[k]=dict(points=len(a),mean=round(float(a.mean()),3),p95=float(np.percentile(a,95)),above12=round(float(np.mean(a>12)*100),3))
if stdout:
    print(json.dumps(stats))
else:
    for folder,s in zip(folders,stats):
        print(folder.name,*[(x['mean'],x['p95'],x['above12']) for x in s.values()])
        (folder/('rive.json' if panel else 'flow.json')).write_text(json.dumps(s))
