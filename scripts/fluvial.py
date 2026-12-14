"""Directional water slopes, precipitation ring derivatives and river sand."""
from materials import *
from geo import zipdata

def chop():
    rng=np.random.default_rng(76349)
    n=1024
    # Short fetch and crosswind. Each mode has real-valued quadratures and
    # a phase drawn independently from the fixed river seed.
    freq=np.fft.fftfreq(n,24/n)
    kx,kz=np.meshgrid(freq,freq)
    wave=np.hypot(kx,kz);k=np.maximum(.00001,wave)
    long=(.34*kx+.94*kz)/k
    cross=(.94*kx-.34*kz)/k
    spread=.08+.84*long**8+.082*cross**4
    power=np.exp(-(.68/k)**2)*np.exp(-(k/14)**2)*spread/k**3.71
    coeff=np.fft.fft2(rng.standard_normal((n,n)))*np.sqrt(power)
    sx,sz=(np.fft.ifft2(1j*e*coeff).real for e in (kx,kz))
    s=np.sqrt((sx*sx+sz*sz).mean())
    strength=fractal(n,4,7,.54)
    a=np.stack([sx/s,sz/s,strength*.739],axis=-1)
    Image.fromarray(np.uint8(unit(.5+a*.197)*255)).save(TEX/'clapot.webp',lossless=True)

def sand(n=1024):
    rng=np.random.default_rng(48447)
    grit=rng.standard_normal((n,n),'f4')
    grains=field(n,417)*.42+grit*.58
    broad=fractal(n,5,7,.683)
    flow=field(n,9,53)+.53*field(n,38,172)+.3*field(n,119,259)
    # Rare pebbles, profile rings and white quartz fragments.
    discs=np.zeros((n,n),'f4')
    tone=np.zeros_like(discs)
    count=int(n*n*.004)
    for k in range(count):
        radius=round(np.clip(rng.lognormal(.64,.61),1,11))
        cx,cz=rng.integers(13,n-14,2)
        rgb=rng.uniform(-1.6,.68)
        cv2.ellipse(discs,(int(cx),int(cz)),(radius,max(1,round(.74*radius))),k*179%360,0,360,1.,-1)
        cv2.ellipse(tone,(int(cx),int(cz)),(radius,max(1,round(.74*radius))),k*179%360,0,360,rgb,-1)
    peak=cv2.GaussianBlur(discs,(0,0),1.149)
    tint=grains*19+broad*7+flow*6+tone*66-peak*19
    base=np.array([211.,192.,162.])
    save('falun',base+tint[:,:,None],.169*grains+.124*flow+.58*peak+.295*discs,.831)

def precipitation():
    # A looping field of independent drop impacts. Store derivatives, since
    # the same sheet is sampled on the asphalt and in the river.
    n=192;frames=32
    rng=np.random.default_rng(8639)
    q=np.zeros((frames,n,n),'f4')
    for _ in range(263):
        x,z,start=rng.integers(0,[n,n,frames])
        size=rng.uniform(6,23)
        length=rng.integers(9,24)
        radius=int(size+3)
        axis=np.arange(-radius,radius+1)
        dist=np.hypot(axis[None,:],axis[:,None])
        factor=rng.uniform(.39,1.15)
        u=(x+axis)%n;v=(z+axis)%n
        for t in range(length):
            phase=(t+.5)/length
            r=dist-size*phase**.84
            pulse=np.exp(-.82*r**2)-.58*np.exp(-.77*(r+2.25)**2)
            q[(start+t)%frames][np.ix_(v,u)]+=pulse*(1-phase)**1.39*factor
    slope=lambda k:np.roll(q,1,k)-np.roll(q,-1,k)
    a=np.uint8(np.clip(128+np.stack([slope(2),slope(1)],axis=-1)*92,0,255))
    zipdata(TEX/'averses.bin.gz',a.tobytes())
if __name__=='__main__':chop();sand();precipitation()
