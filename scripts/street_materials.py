"""Calibrated Touraine road finishes, procedural colour/normal/roughness."""
from materials import *
def setts(n=1536):
    # Roughly 14 cm pale stone blocks with worn lips and sand-filled joints.
    base=np.array([204,178,142])
    y,x=np.mgrid[:n,:n].astype('f4')/n
    f=fractal(n); grit=rng.standard_normal((n,n),dtype='f4')
    up,across=18,17
    v=y*up+f*.015+field(n,197)*.0076
    row=np.floor(v).astype(int)%up
    u=x*across+row*.5+.019*field(n,50)+.012*field(n,187)
    col=np.floor(u).astype(int)%across
    def cell():return rng.standard_normal((up,across),dtype='f4')[row,col]
    du,dv=abs(u%1-.5),abs(v%1-.5)
    dist=.5-(du**8+dv**8)**.125
    chip=unit((field(n,138)-1.12)*.97)
    offset=dist+grit*.009-abs(field(n,160))*.007-chip*.034
    core=unit((offset-.004)*18)
    edge=unit((offset-.008)*46)
    stone_height=1.1*(1-(1-core)**2)+.32*core
    bump=.03*grit+.12*field(n,170)+.08*f+.18*cell()
    value=grit*6.4+f*7.1+12.6*cell()+field(n,358)*7+chip*(-9)
    value+=-43*(1-edge)+8*(1-core)*edge
    stone=base+value[...,None]+cell()[...,None]*[4,6,9]+cell()[...,None]*[4,0,-8]
    save('setts',stone,stone_height+bump,.87,198+grit*9.1+f*7-cell()*11+(1-core)*28)
def marking(n=768):
    # Pigmented resin and worn reflective beads over darker road aggregate.
    f=fractal(n,3,7,.71)
    grit=rng.standard_normal((n,n),dtype='f4')
    grain=field(n,n//2)
    pits=unit((grain*.83+field(n,n//6)*.62+f*.26+grit*.60-1.6)*1.25)
    grey=243+grit*10.4+f*6.9+grain*7.7-pits*121
    save('marking',np.stack([grey,grey,grey*.97],-1),.115*grit+.19*grain-pits*.34,.57,174+grit*6+f*8)
def sidewalk(n=1024):
    grit=rng.standard_normal((n,n),dtype='f4')
    pebble=field(n,n//2)
    chips=unit((pebble-1.35)*1.48)
    patches=fractal(n,6,7,.73);f=fractal(n)
    v=grit*9+pebble*10+chips*23+f*5.2+patches*2.9
    save('walkway',[133,129,121]+v[...,None],grit*.12+pebble*.29+patches*.1,.71,204+grit*8+pebble*7)
def curb(n=1024):
    # Dressed granite edging stones, 1.0 m pieces and a bevel.
    f=fractal(n); grit=rng.standard_normal((n,n),dtype='f4')
    y,x=np.mgrid[:n,:n].astype('f4')/n
    u=x*4+f*.002
    chip=unit((field(n,161)-1.56)*1.63)
    edge=unit(np.minimum(u%1,1-u%1)*85-chip*.83)
    tint=rng.standard_normal(4,dtype='f4')[np.floor(u).astype(int)%4]
    b=grit*12+field(n,317)*11+f*6+tint*8-58*(1-edge)-chip*16
    save('kerb',[180,172,160]+b[...,None],edge+grit*.142+f*.066,.65)
if __name__=='__main__':setts();marking();sidewalk();curb()
