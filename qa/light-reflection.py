"""Compare wet-road intersections with an expensive dense screen-space
reference. Not ray-traced ground truth. All four folders use frozen world
time. Include dry controls to detect accidental changes to other materials."""
from pathlib import Path
import cv2 as cv
import sys,numpy as np,json
cv.setNumThreads(1)
src=Path('qa/tmp')
def regions(name):
    if name.endswith('.png'):return [(562,630,649,1048),(1271,645,1353,1044),(73,802,512,1070),(654,454,1252,558)]
    return [(503,678,633,1010),(1307,678,1436,1010),(60,830,441,1060)]
def samples(folder,n):
    img=cv.imread(str(folder/n))
    return np.concatenate([img[y:b,x:a].reshape(-1,3) for x,y,a,b in regions(n)],axis=0)
base=src/sys.argv[1]
others=[src/name for name in sys.argv[2:]]
for name in ['at1464rain','at1464nightrain','motion']:
    pictures=[name+'.png'] if name!='motion' else [f'drive{i:03}.jpg' for i in range(42,84)]
    track={p:[] for p in others}
    for n in pictures:
        ref=samples(base,n)
        for folder in others:
            values=samples(folder,n)
            track[folder].append(cv.absdiff(ref,values).max(axis=1))
    for folder,s in track.items():
        d=np.concatenate(s)
        stats=dict(pixels=len(d),mean=round(float(d.mean()),4),above6=int((d>=6).sum()),p99=float(np.percentile(d,99)))
        print(name,folder.name,*stats.values())
        (folder/('reflection-'+name+'.json')).write_text(json.dumps(stats))
