"""Optical finishing pass for the second trailer.
Lights come from the rendered scene. Generate one additive screen plate at 1/4
scale, then composite in RGB before the 1:1 type. Coordinates below are pixels
on that plate. The tracked accents use frame counts within the named take.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import uniform_filter

root=Path('artifacts/tmp/odyssey')
cuts=json.loads((root/'cuts.json').read_text())
dest=root/'optics'
W,H=640,360
y,x=np.ogrid[:H,:W]
x=x.astype('float32');y=y.astype('float32')
gain={'radiant':0,'exhaust':.58,'velvet':.35,'blitz':.6,'ink':.28,'drop':.4,'spirefront':.41,
      'fastpan':.35,'push':.17,'dash':.17,'rush':.39,'fasttrain':.36,'see':.29,'lefur':.17,
      'orchestra':.14,'vortex':.23,'hymne':.39,'towers':.5,'droplets':.48,'diner':.42,
      'pull':.77,'cityhall':.89,'run':1.13,'slingshot':1.2,'leather':.57,'wheel':.79,
      'beam':.81,'crown':.8,'runoff':.87,'speed':.87,'applause':.77,'doors':.51,
      'premiere':0,'daybreak':.31,'home':.32}
gain.update(accelerate=.35,crossing=.41,underpass=.25,reignite=.42,
            lycee=.2,schoolwide=.2,halls=.89,pilot=.57,rain=.81,ascend=.8,
            thiers=.87,boulevard=.87,cinemascope=.86,time=.29,concert=.14,anglade=.51)
def sat(v):return np.clip(v,0,1)
def smooth(v):
    u=sat(v)
    return u*u*(3-2*u)
def spread(signal,h,w):
    # The convolution of three normalised box kernels approximates a
    # Gaussian. Runtime is independent of the width of the horizontal streak.
    for _ in range(3):signal=uniform_filter(signal,(h,w),mode='constant')
    return signal
def light(dst,v,color):
    for i,c in enumerate(color):dst[:,:,i]+=v*c

def response(rgb,amount,dst,allow_red):
    r,g,b=rgb.transpose(2,0,1)
    l=r*.2126+g*.7152+b*.0722
    # A bright window is a soft source. Only smaller hot practicals throw
    # a well defined streak across the cylindrical element.
    cut=uniform_filter(l,15)
    nodes=sat((l-168)/74)**2*sat((l-cut-10)/61)
    if nodes.max()>.016:
        tight=spread(nodes,3,47)
        wide=spread(nodes,5,157)
        halo=spread(nodes,21,19)
        v=amount*(tight*79+wide*72+halo*46)
        light(dst,54*np.tanh(v/54),(.71,.875,1.02))
        light(dst,amount*spread(nodes,11,11)*58,(1,.662,.298))
    if allow_red:
        tails=sat((r-g-62)/105)*sat((r-161)/88)
        if tails.max()>.026:
            core=spread(tails,5,101)
            halo=spread(tails,21,21)
            light(dst,amount*61*np.tanh(core*.53+halo*.58),(1,.228,.102))
def lens(dst,cx,cy,energy,size=1,warm=False):
    a=abs(x-cx)/size;b=(y-cy)/size
    glow=np.exp(-a*.0073)*np.exp(-(b/1.94)**2)*.57
    glow+=np.exp(-a*.013)*np.exp(-(b/9.72)**2)*.347
    glow+=np.exp(-np.sqrt((a/67)**2+(b/39)**2))*.41
    glow+=np.exp(-((a/24)**2+(b/22)**2))*.67
    light(dst,energy*glow,(1,.787,.433) if warm else (.678,.903,1))
    # Small defocused aperture reflections lie on the lens axis.
    for q,radius,mean,col in [(.41,13,.057,(.4,.74,1)),(1.81,31,.08,(1,.57,.22)),
                             (2.51,55,.053,(.68,.81,1))]:
        dist=np.sqrt((x-320-q*(320-cx))**2+((y-180-q*(180-cy))*1.29)**2)
        ring=np.exp(-((dist-radius*size)/(size*5.7))**2)
        light(dst,energy*mean*(ring+.5*sat(1-dist/(radius*size))),col)

def plate(pic,key,i):
    a=gain.get(key,0)
    out=np.zeros((H,W,3),np.float32)
    if a:
        response(pic,a,out,key in ('exhaust','pull','cityhall','run','wheel','crown','runoff','applause','daybreak','halls','thiers','boulevard','ascend'))
    if key=='radiant' and i>=13:
        # The quartz relay closes on frame 13. Centre samples are from the
        # inner bulb, excluding the moving reflection on the outer ring.
        t=[13,17,21,25,30,35,39,44]
        cx=np.interp(i,t,[347.74,351.64,356.54,361.65,368.26,373.56,376.26,376.53])
        cy=np.interp(i,t,[219.04,217.38,215.2,212.45,209.76,207.3,204.6,201.19])
        energ=24+71*np.exp(-(i-13)/5.8)
        lens(out,float(cx),float(cy),energ,1.39)
    if key in ['diner','reignite'] and i>=57:
        t=[57,70,90,105,119]
        pos=i if key=='diner' else (i-57)*62/92+57
        cx=np.interp(pos,t,[395,392,385,381,377])
        cy=np.interp(pos,t,[222,222,219,215,213])
        lens(out,float(cx),float(cy),22+53*np.exp(-(i-57)/6.7),.76)
    if key=='slingshot':
        t=[0,8,16,24,32,40,48,56,64,72,80,88,96,104]
        cx=np.interp(i,t,[287,287,293,307,327,349,364,370,372,374,381,408,474,590])
        cy=np.interp(i,t,[213,222,231,240,245,246,243,239,234,230,227,226,223,211])
        lens(out,float(cx),float(cy),float(38*smooth(i/36)*(1-smooth((i-64)/30))),.73)
    if key in ['ink','daybreak','hymne']:
        # Follow the sun through the canopies, haze and suspension cables.
        r,g,b=pic.transpose(2,0,1)
        sun=sat((r-244)*.15)*sat((g-208)*.046)*sat((b-115)*.017)*(y<216)
        weight=sun.sum()
        if weight>1:
            cx=float((x*sun).sum()/weight);cy=float((y*sun).sum()/weight)
            intensity=min(1,weight/37)*(.49 if key=='ink' else 1)
            if key=='daybreak':intensity*=smooth((i-6)/13)*(1-smooth((i-49)/17))
            lens(out,cx,cy,24*intensity,1.08,True)
    if key=='premiere' and i>=73:
        # Light spills into the printed disc during the last projector pulses.
        r,g,b=pic.transpose(2,0,1)
        iris=sat((g-132)/46)*sat((r-158)/34)*(x>136)*(x<499)*(y>17)*(y<337)
        iris*=sat(1.25-((x-326)/162)**2-((y-174)/154)**2)
        intensity=float(smooth((i-74)/17))
        light(out,146*intensity*(iris+spread(iris,39,39)*.41),(1,.858,.641))
        lens(out,320+(89-i)*1.6,180.,34*intensity,1.3,True)
    return np.minimum(255,out+.5).astype('uint8')

def source(file):
    with Image.open(file) as im:
        im.draft('RGB',(W,H))
        return np.asarray(im,dtype='float32')

def process(job):
    key,i,n,check=job
    target=dest/f'{n:04d}.png'
    blank=dest/'clear.png'
    if not check and key not in gain:
        if target.exists():target.unlink()
        os.link(blank,target)
        return
    pic=source(root/'master'/key/f'{i:04d}.jpg')
    data=plate(pic,key,i)
    if check:
        # Quick proof using the same display-space optical transfer as the master.
        result=255-((255-data)*(255-pic))/255
        pair=np.concatenate([pic,result],axis=1).astype('uint8')
        Image.fromarray(pair).save(root/'tests'/f'{key}-{i:03d}.jpg',quality=96)
    else:
        if target.exists():target.unlink()
        Image.fromarray(data).save(target,compress_level=1)

if __name__=='__main__':
    check='--test' in sys.argv
    dest.mkdir(exist_ok=True)
    (root/'tests').mkdir(exist_ok=True)
    Image.new('RGB',(W,H)).save(dest/'clear.png')
    samples={'radiant':[14,30],'exhaust':[21],'ink':[131],'spirefront':[55],'fasttrain':[85],
             'hymne':[61],'diner':[90],'cityhall':[51],'run':[35],'slingshot':[61],
             'wheel':[27],'beam':[33],'runoff':[28],'speed':[8],'applause':[53,168],
             'premiere':[82,89],'daybreak':[18,57,148],'pull':[16]}
    start=0
    tasks=[]
    selection=sys.argv[sys.argv.index('--shots')+1:] if '--shots' in sys.argv else []
    for take in cuts:
        key=take['id']
        for i in samples.get(key,[]) if check else range(take['n']):
            if selection and key not in selection:continue
            tasks.append((key,i,start+i,check))
        start+=take['n']
    with ThreadPoolExecutor(max_workers=5) as pool:
        for i,_ in enumerate(pool.map(process,tasks)):
            if (i+1)%300==0:print(i+1,flush=True)
