"""Small offline stereo mixer. All automation is evaluated on the sample clock."""
from pathlib import Path
from functools import lru_cache
import math,re,warnings
import numpy as np
from scipy import signal
from scipy.io import wavfile

R=48000
T=60
N=R*T
import os
root=Path('artifacts/tmp/odyssey' if os.getenv('CUT')=='odyssey' else 'artifacts/tmp/rive-film')
dest=Path('artifacts/tmp/rive-film/instruments')
pi=np.pi
tau=pi*2
rng=np.random.default_rng(37130)
def sec(x):return round(R*x)
def clock(d):return np.arange(sec(d),dtype=np.float64)/R
def tone(k):return 440*2**((k-69)/12)
def sat(x):return np.clip(x,0,1)
def timeline():return np.zeros((N,2),dtype=np.float32)
def fade(t,on,off):return np.minimum(sat(t/max(.00001,on)),sat((t[-1]-t)/max(.00001,off)))
def ex(t,s):return np.exp(-t/s)
def rms(y):return (np.mean(np.square(y),dtype=np.float64)+1e-13)**.5
def db(y):return round(float(20*np.log10(rms(y))),2)
def stereo(x):return np.repeat(x[:,None],2,axis=1) if x.ndim==1 else x
def peak(y):return y/(np.max(abs(y))+.0000001)
def add(bus,time,y,gain=1,pan=0):
    i=sec(time)
    if i>=len(bus) or i+len(y)<=0:return
    y=y[max(0,-i):len(bus)-i];i=max(i,0)
    if y.ndim==1:y=y[:,None]
    vol=np.sqrt(np.array([1-pan,1+pan],np.float32))*gain
    bus[i:i+len(y)]+=y*vol
def eq(y,hz,kind='low',order=2):
    return signal.sosfilt(signal.butter(order,hz,kind,fs=R,output='sos'),y,axis=0).astype(np.float32)
def noise(t,lo=30,hi=16000,width=1):
    y=rng.standard_normal((len(t),width),dtype=np.float32)
    y=eq(y,[lo,hi],'bandpass')
    return (y if width>1 else y[:,0])/rms(y)
def curve(t,*points):
    return np.interp(t,points[::2],points[1::2]).astype(np.float32)
def envelope(bus,*points):
    bus*=curve(np.arange(len(bus))/R,*points)[:,None]
def duck(bus,times,depth=.50,hold=.032,release=.107,pre=.006):
    t=clock(pre+hold+release*5)-pre
    env=1-depth*sat(1+t/pre)*ex(np.maximum(0,t-hold),release)
    for when in times:
        index=sec(when-pre)
        first=max(0,index);last=min(len(bus),index+len(env))
        if last>first:bus[first:last]*=env[first-index:last-index,None]
def room(y,rt=2.8,low=220,high=7800,pre=.018):
    # Decorrelated diffuse returns, with an independent late-field decay.
    t=clock(rt*1.25)
    ir=noise(t,low,high,2)*(sat((t-pre)/.033)*ex(t,rt/6.908))[:,None]
    ir+=noise(t,low,high*.38,2)*(sat((t-pre)/.12)*ex(t,rt/4.7))[:,None]*.61
    ir=ir/np.sqrt((ir**2).sum(axis=0))
    rev=timeline()
    mid=y.mean(axis=1)
    for i in range(2):
        src=y[:,i]*.56+mid*.44
        rev[:,i]=signal.oaconvolve(src,ir[:,i].astype(np.float32))[:N]
    return rev
def ping(y,beat=.375,amt=.325,feedback=.52):
    returns=timeline()
    source=eq(y,[300,5300],'bandpass')
    for i in range(1,7):
        add(returns,beat*i,source[:,::-1] if i%2 else source,amt*feedback**(i-1),.57*(-1)**i)
    return returns
def write(name,y):
    print(name,db(y),'dB RMS','peak',round(float(np.max(abs(y))),3),flush=True)
    wavfile.write(root/(name+'.wav'),R,y.astype(np.float32))
def read(name):return wavfile.read(root/(name+'.wav'))[1].astype(np.float32)

@lru_cache(maxsize=48)
def raw(path):
    with warnings.catch_warnings():
        warnings.simplefilter('ignore');sr,y=wavfile.read(path)
    y=stereo(y.astype(np.float32)/2**(y.dtype.itemsize*8-1))
    # Trim only the pre-attack silence. Preserve the bow noise of the strings.
    a=abs(y).max(axis=1);head=max(0,np.argmax(a>.022*a.max())-int(.006*sr))
    return (sr,y[head:])

@lru_cache(maxsize=200)
def sample(path,ratio=1.,length=5.):
    sr,y=raw(path)
    rate=sr/R*ratio
    u=np.arange(min(sec(length),int((len(y)-1)/rate)))*rate
    i=u.astype(np.int32);v=(u-i).astype(np.float32)[:,None]
    y=y[i]*(1-v)+y[i+1]*v
    return peak(y)

@lru_cache(None)
def instrument(bank):
    paths=sorted((dest/bank).glob('*.wav'))
    keys=[]
    for p in paths:
        if bank=='piano':
            k=21+int(p.stem[-3:])*2
            art=int(p.stem.split('_')[1][-1])
        else:
            l,sharp,octave=re.search(r'_([A-G])(#?)([0-9])_',p.name).groups()
            k=24+12*int(octave)+'C D EF G A B'.index(l)+bool(sharp)
            art=2 if '_rr2' in p.stem.lower() else 1
        keys.append((k,art,p))
    return keys

def note(bus,bank,at,k,vol,length=2,pan=0,art=1,attack=.015,release=.16,tune=0):
    key,_,path=min(instrument(bank),key=lambda obj:abs(obj[0]-k)+.49*abs(obj[1]-art))
    speed=round(2**((k-key+tune)/12),6)
    y=sample(path,speed,round(length+.1,1))
    y=y[:sec(length)]
    t=np.arange(len(y))/R
    a=fade(t,attack,release)**1.35
    y=y*a[:,None]
    # Even out player-to-player changes in mic placement.
    weight=min(2.4,.175/rms(y[:sec(min(length,.8))]))
    add(bus,at,y,vol*weight,pan)

def drum(bus,when,file,vol=1,pitch=0,pan=0,length=2.55,reverse=False):
    a=sample(dest/'drums'/(file+'.wav'),round(2**(pitch/12),5),length)
    t=np.arange(len(a))/R
    y=a*fade(t,.0009,min(length*.35,.7))[:,None]
    if reverse:y=y[::-1];when-=len(y)/R
    add(bus,when,y,vol,pan)
