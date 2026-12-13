"""Original repeatable PBR maps. All sources are equations and seeded noise."""
from geo import ROOT
import cv2, numpy as np, math
from PIL import Image,ImageDraw
TEX=ROOT/'public/textures'
TEX.mkdir(exist_ok=True,parents=True)
rng=np.random.default_rng(37130)
def unit(v):
    return np.clip(v,0,1)
def field(n,sx,sy=None):
    if sy is None:sy=sx
    grid=rng.standard_normal((sy,sx),dtype='f4')
    y,x=np.mgrid[:n,:n].astype('f4')/n
    return cv2.remap(grid,x*sx,y*sy,cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP)
def fractal(n,f0=3,oct=8,p=.63):
    return sum(field(n,f0*2**i)*p**i for i in range(oct))
def normal(a,gain):
    dx=(np.roll(a,1,1)-np.roll(a,-1,1))*gain
    dy=(np.roll(a,-1,0)-np.roll(a,1,0))*gain
    v=np.stack([dx,dy,np.ones_like(dx)],axis=-1)
    return 127.5+127.5*v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),.001)
def save(name,color,height=None,strength=1,rough=None):
    def out(a,suf=''):
        p=TEX/(name+suf+'.webp')
        Image.fromarray(np.uint8(np.clip(a,0,255))).save(p,quality=91 if not suf else 85,method=4)
    if color is not None:out(color)
    if height is not None:out(normal(height,strength),'-n')
    if rough is not None:
        q=np.uint8(np.clip(rough,0,255));out(np.stack([q,q,q],axis=-1),'-r')
    print(name,flush=True)
def asphalt(n=1536):
    f=fractal(n); grit=rng.standard_normal((n,n),dtype='f4')
    stones=field(n,n//2);pebbles=field(n,n//4)
    aggregate=stones*.32+pebbles*.21+grit*.38
    cracks=np.zeros((n,n),'f4')
    def split(x,y,ang,steps,width):
        for i in range(steps):
            ang+=rng.normal(0,.37)
            l=rng.uniform(3,14)
            end=(int(x+l*math.cos(ang)),int(y+l*math.sin(ang)))
            cv2.line(cracks,(int(x),int(y)),end,float(rng.uniform(.36,.88)),width,cv2.LINE_AA)
            if width>1 and rng.random()<.028:split(x,y,ang+.91,9,width-1)
            x,y=end
    for _ in range(6):split(*rng.uniform(0,n,2),rng.uniform(0,6.28),int(rng.uniform(8,40)),2)
    pits=unit((field(n,230)-1.2)*.94)
    weight=4.5*f+aggregate*25+pebbles*5-17*pits-32*cracks
    color=np.array([86,85,83])+weight[...,None]
    height=aggregate*.35+pebbles*.085-pits*.25-cracks*.4
    save('asphalt',color,height,.63,198+f*10+aggregate*21-pits*18)
def mineral(name,base,n=1024,rough=1):
    f=fractal(n); grit=field(n,n//2)+rng.standard_normal((n,n),dtype='f4')*.73
    height=(grit*.12+fractal(n,50,4,.8)*.16)*rough
    weight=f*8+height*28+grit*6
    save(name,base+weight[...,None],height,.78)
def masonry(name,base,across,up,n=1024,slate=False):
    f=fractal(n); grit=rng.standard_normal((n,n),dtype='f4')
    y,x=np.mgrid[:n,:n].astype('f4')
    v=y/n*up+f*.009+field(n,138)*.009
    row=np.floor(v).astype(int)
    u=x/n*across+row*.5+.004*field(n,144)
    column=np.floor(u).astype(int)
    dx=np.minimum(u%1,1-u%1);dy=np.minimum(v%1,1-v%1)
    if slate:
        mask=unit(np.minimum(dx*24,dy*18))
        height=(v%1)*.46+mask*.55+grit*.025
    else:
        mask=unit(np.minimum(dx*(39 if across<10 else 22),dy*18)-.19+grit*.12)
        height=mask*.76+f*.088+grit*.044
    t=rng.standard_normal((up,across)).astype('f4')[row%up,column%across]
    value=f*4.9+grit*5+t*9.5+field(n,311)*4.3-(1-mask)*(38 if slate else 44)
    if slate:value+=17*((v%1)-.5)
    color=np.array(base)+value[...,None]
    save(name,color,height,.98,195+t*11+f*7 if slate else None)
def river(n=1024):
    l=field(n,16,43)*.74+field(n,28,110)*.56+field(n,95,206)*.23+field(n,263,104)*.21+field(n,388,427)*.1
    save('loire',None,l,.64)
def sky(w=4096,h=2048):
    global rng
    rng=np.random.default_rng(10977)
    # A two-layer sky. Projected cloud coordinates approach the horizon
    # continuously at the equirectangular seam. Ray direction follows Three.js.
    f=fractal(2048,5,9,.69)
    f2=fractal(2048,6,9,.67)
    img=np.zeros((h,w,3),'f4')
    def colour(rgb):return np.array(rgb,dtype='f4')[None,None,:]
    lon=(np.arange(w,dtype='f4')/w-.5)*math.tau
    for top in range(0,h,128):
        elev=(.5-np.arange(top,top+128,dtype='f4')[:,None]/h)*np.pi
        z=np.cos(elev)*np.sin(lon);x=np.cos(elev)*np.cos(lon);y=np.sin(elev)
        horizon=unit((y+.03)*1.32)**.48
        sun=unit((-.78*x+.50*y+.37*z)/math.sqrt(.78**2+.50**2+.37**2))
        rgb=colour([229,221,198])*(1-horizon[...,None])+colour([53,123,184])*horizon[...,None]
        rgb=rgb+sun[...,None]**6*colour([33,19,8])
        rgb+=sun[...,None]**74*colour([40,33,19])
        def sample(grid,X,Z):
            return cv2.remap(grid,(X+1.013)*714,(Z-.054)*714,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
        d=1/np.maximum(y+.052,.035)
        u=x*d*.29;v=z*d*.29
        a=sample(f,u,v)
        b=sample(f2,u*.73,v*.67)
        shape=a*.68+b*.5
        lit=unit(.53+(sample(f,u+.035,v-.019)-a)*.44+b*.09)
        cloud=unit((shape-.18)*.98)*unit((y-.01)*5)*.88
        wisps=unit((sample(f2,.33*u,.81*v)-.02)*.4)*unit(y*4)*.36
        rgb=rgb*(1-wisps[...,None])+colour([246,241,232])*wisps[...,None]
        air=colour([163,178,192])+lit[...,None]*colour([100,80,54])+sun[...,None]**7*colour([18,16,10])
        rgb=rgb*(1-cloud[...,None])+air*cloud[...,None]
        rgb+=sun[...,None]**590*colour([160,139,112])
        rgb=np.where((y<-.008)[...,None],colour([80,88,68])*np.maximum(.37,1+y*.86)[...,None],rgb)
        img[top:top+128]=rgb
    save('touraine',img)
def main():
    asphalt()
    mineral('soil',[210,207,189],rough=1.1)
    mineral('grit',[160,151,131],rough=1.3)
    mineral('render',[237,231,218],rough=.53)
    masonry('pavers',[191,178,158],12,16)
    masonry('tuffeau',[224,214,193],6,12)
    masonry('slate',[92,102,114],14,18,slate=True)
    river();sky()
if __name__=='__main__':main()
