"""Street survey from Lambert 93 control, airborne points and aerials.
QA only. A house frame is right-handed in east, south, height. In the
plates the pavement runs horizontally with gardens above the road.
"""
from survey import *
from cloud_cache import crop as lidar
import cv2
from scipy import ndimage as ndi

@lru_cache
def dataset(kind):
    return json.loads((WORK/(kind+'.json')).read_bytes())
@lru_cache
def batiments():
    return {int(b['id'].split('.')[1]):b for b in data()['buildings']}
def angle(n):
    k='batiment.'+str(n)
    q=dataset('roofs')[k]['facets']
    a,b,_=max(q,key=lambda r:Polygon(r['ring']).area)['plane']
    return np.degrees(np.arctan(-a/b))

class Plan:
    def __init__(self,x,z,degrees,y=0):
        self.x=x;self.z=z;self.ang=degrees;self.y=y
        u=np.deg2rad(degrees)
        self.e=np.array([np.cos(u),np.sin(u)])
        self.s=np.array([-np.sin(u),np.cos(u)])
        self.axes=np.stack((self.e,self.s))
        self.origin=np.array([x,z])
    @classmethod
    def from_building(cls,n,deg=None,shift=0):
        b=batiments()[n]
        p=Polygon(b['pts']).minimum_rotated_rectangle.centroid
        f=cls(p.x,p.y,angle(n) if deg is None else deg,b['base'])
        f.origin+=f.s*shift
        return f
    def xy(self,pts):
        return (np.asarray(pts)-self.origin)@self.axes.T
    def ground(self,pts):
        return np.asarray(pts)@self.axes+self.origin
    def back(self,v):
        return self.ground(np.array(v)).round(2).tolist()
    def clip(self,u,v,w,h):
        return Polygon(self.ground([[u-w/2,v-h/2],[u+w/2,v-h/2],[u+w/2,v+h/2],[u-w/2,v+h/2]]))
    def crop(self,u,v,w,h,classes=None):
        p=lidar(self.clip(u,v,w,h).bounds,classes).astype(float)
        p[:,:2]=self.xy(p[:,:2]);p[:,2]-=self.y
        return p[(np.abs(p[:,0]-u)<=w/2)&(np.abs(p[:,1]-v)<=h/2)]
    def shape(self,n):
        return self.xy(batiments()[n]['pts'])
    def grid(self,u,v,w,h,R):
        z,x=np.mgrid[:round(h*R),:round(w*R)]
        xy=np.stack([(x+.5)/R-w/2+u,(z+.5)/R-h/2+v],axis=2)
        return self.ground(xy)
    def photo(self,u,v,w,h,R):
        q=self.grid(u,v,w,h,R)
        x,z=q.min((0,1));x1,z1=q.max((0,1))
        cx=round((x+x1)/2);cz=round((z+z1)/2)
        W,H=math.ceil(x1-x)+4,math.ceil(z1-z)+4
        m=crop(cx,cz,W,H)
        dst=((q-(cx,cz)+(W/2,H/2))*5-.5).astype('f')
        return Image.fromarray(cv2.remap(np.array(m),dst,None,cv2.INTER_CUBIC))
    def raster(self,u,v,w,h,R=20,layers='avcg',pitch=2,classes=None):
        self.ppm=R
        plane=self.clip(u,v,w,h)
        def xy(p):
            x,z=np.array(p)[:2]
            return ((x+w/2-u)*R,(z+h/2-v)*R)
        def pts(p):return [xy(a) for a in self.xy(p)]
        size=round(w*R),round(h*R)
        if 'a' in layers:buf=self.photo(u,v,w,h,R)
        else:buf=Image.new('RGB',size,'#18262d')
        d=ImageDraw.Draw(buf,'RGBA')
        if 'p' in layers or 'i' in layers:
            p=self.crop(u,v,w,h,classes)
            a,b,c,k,t,l,m=p.T
            rgb=np.uint8(np.clip([42+c*36,135+c*7.9,213-c*29],8,248))
            if 'i' in layers:rgb=np.uint8(np.clip([np.power(t,1.3)*.51,t*1.14+39,t*.81+79],18,240))
            if 'h' in layers:rgb=cv2.applyColorMap(np.uint8(np.clip(c*27,1,255)),cv2.COLORMAP_TURBO).reshape(-1,3)[:,::-1].T
            r=max(1,R*.043)
            for i in np.argsort(c):
                x,z=xy(p[i]);d.ellipse((x-r,z-r,x+r,z+r),tuple(rgb[:,i]))
        if 'g' in layers:
            for x in np.arange(math.ceil((u-w/2)/pitch)*pitch,u+w/2,pitch):
                t=xy([x,v])[0]
                d.line((t,0,t,h*R),(124,255,255,68))
                for j in range(8,round(h*R),288):d.text((t+1,j),str(round(x,2)),'cyan',stroke_width=1,stroke_fill='#132838')
            for z in np.arange(math.ceil((v-h/2)/pitch)*pitch,v+h/2,pitch):
                t=xy([u,z])[1]
                d.line((0,t,w*R,t),(255,237,124,80))
                for j in range(6,round(w*R),311):d.text((j,t+2),str(round(z,2)),'#fff093',stroke_width=1,stroke_fill='#322007')
        if 'c' in layers:
            for row in dataset('parcels'):
                if not plane.intersects(LineString(row['p'])):continue
                d.line(pts(row['p']),(89,255,194,225),width=2)
        if 'v' in layers:
            for n,row in batiments().items():
                if not plane.intersects(Polygon(row['pts'])):continue
                d.line(pts(row['pts']),(253,175,87,239),width=2)
                if 'n' in layers:d.text(pts(Polygon(row['pts']).representative_point().coords)[0],str(n),'#fdd791',anchor='mm',stroke_width=1,stroke_fill='black')
        if 'r' in layers:
            for row in data()['ways']:
                if not plane.intersects(LineString(np.asarray(row['p'])[:,:2])):continue
                d.line(pts(np.asarray(row['p'])[:,:2]),'yellow',width=2)
        if 'b' in layers:
            for x,z,n,*_ in dataset('addresses'):
                i,j=xy(self.xy([x,z]));d.ellipse((i-3,j-3,i+3,j+3),'#ff4232')
                d.text((i+2,j+3),n,'#fffcef',stroke_width=1,stroke_fill='black')
        return buf

def plates(n,u,v,w,h,R=20,layers='avcgb pgh',pitch=2):
    a=Plan.from_building(n)
    print(n,a.origin,a.ang,a.y)
    print(a.shape(n).round(2))
    ims=[a.raster(u,v,w,h,R,key,pitch) for key in layers.split()]
    m=Image.new('RGB',(ims[0].width*len(ims),ims[0].height))
    for j,p in enumerate(ims):m.paste(p,(j*p.width,0))
    m.save(T/'plate.jpg',quality=97)

def elevations(numbers):
    from scipy.signal import find_peaks
    for n in numbers:
        a=Plan.from_building(n)
        key='batiment.'+str(n)
        b=batiments()[n]
        p=a.shape(n);q=dataset('roofs')[key]
        area=Polygon(p)
        print(n,*a.origin.round(4),a.y,round(-a.ang,4),'shape',p[:-1].round(1).ravel().tolist())
        for roof in q['facets']:
            g=a.xy(roof['ring']);h=np.array(roof['ring'])@roof['plane'][:2]+roof['plane'][2]-a.y
            if Polygon(g).area<3:continue
            print('  ',round(a.s@roof['plane'][:2],3),np.round([g[:,0].min(),g[:,0].max(),g[:,1].min(),g[:,1].max(),np.min(h),np.max(h)],2))
        pts=a.crop(0,0,np.ptp(p[:,0])+1.96,np.ptp(p[:,1])+1.81,[1,6])
        def peak(x,n):
            y,q=np.histogram(x,np.arange(-18,20,.04))
            h=ndi.gaussian_filter1d(y.astype('f4'),1)
            ids=find_peaks(h,distance=11)[0]
            return ' '.join(f'{q[i]+.02:.2f}({round(h[i]*2.5)})' for i in sorted(ids,key=lambda x:-h[x])[:n])
        take=pts[(pts[:,2]>.93)&(pts[:,2]<4.21)]
        print('  vertical',peak(take[:,0],3),'/',peak(take[:,1],3))
        gates=[]
        for x,z,num,name,*_ in dataset('addresses'):
            u,v=a.xy([x,z])
            if abs(u)<10 and abs(v)<20:gates.append((num,round(float(u),2),round(float(v),2)))
        print('  gates',gates)
        p=a.crop(0,8,14,9,[1,2,6])
        print('  stair',peak(p[(p[:,2]>.85)&(p[:,2]<3.2),2],4))
        v=next((v for v in dataset('parcels') if Polygon(v['p']).contains(Point(a.origin))),None)
        if v:
            a0=a.xy(v['p'])
            print('  edges',[(x,y) for x,y in a0.round(1).tolist()[:-1] if abs(x)<15 and abs(y)<18][:6])
