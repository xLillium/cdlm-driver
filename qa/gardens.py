"""Investigate observed front boundaries and surface reflectance at street scale."""
from survey import *
import cloud_cache as cloud
import cv2
from scipy.ndimage import gaussian_filter
@lru_cache
def bounds():
    path=WORK/'parcels.json'
    if not path.exists():
        a=[]
        for key,g,props in ign('parcels'):
            for poly in polys(g):
                a.append(dict(id=props['idu'],p=pack(poly.exterior.coords)))
        dump(path,a)
    return [Polygon(b['p']) for b in json.loads(path.read_bytes())]
def inspect(x,z,w,h,r=8,focus=True):
    size=(int(h*r),int(w*r))
    rect=box(x-.5*w,z-.5*h,x+.5*w,z+.5*h)
    corners=np.array([x-w*.5,z-h*.5])
    p=cloud.crop(rect.bounds).astype('f8')
    surface=cloud.raster('terrain-hd')
    u,v=np.int32((p[:,:2]-corners)*r).T
    hgt=p[:,2]-sample(surface,*p[:,:2].T)
    ground=p[:,3]==2
    intensity=np.zeros(size,'f4');count=intensity.copy()
    np.add.at(intensity,(v[ground],u[ground]),p[ground,4])
    np.add.at(count,(v[ground],u[ground]),1.)
    a=gaussian_filter(intensity,.233*r)/np.maximum(.006,gaussian_filter(count,.233*r))
    ht=np.zeros(size,'f4');keep=~ground
    np.maximum.at(ht,(v[keep],u[keep]),hgt[keep])
    mask=np.zeros(size,'u1')
    np.maximum.at(mask,(v[keep],u[keep]),np.uint8(p[keep,3]))
    im=np.uint8(np.clip(a[:,:,None]/4050.,0,1)*np.array([153,161,182]))
    geol=im.copy()
    for cl,col in [(1,[235,112,83]),(3,[193,234,116]),(4,[100,204,82]),(5,[25,135,75]),(6,[33,59,84])]:
        sel=(mask==cl)&(ht>.193)
        im[sel]=np.uint8(np.clip(ht[sel,None]+.53,.61,1.08)*col)
    im=cv2.dilate(im,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(max(3,r//3),)*2))
    def overlay(im,parcels=True):
        draw=ImageDraw.Draw(im,'RGBA')
        def line(points,col):
            draw.line([tuple(pt) for pt in ((np.array(points)[:,:2]-corners)*r)],fill=col,width=1)
        if parcels:
            for poly in bounds():
                if rect.intersects(poly):line(poly.exterior.coords,(246,184,68,170))
            for b in data()['buildings']:
                if rect.intersects(Polygon(b['pts'])):line(b['pts'],(255,235,112,220))
            for way in data()['ways']:
                if rect.intersects(LineString(way['p'])):line(way['p'],(17,223,246,170))
        for X in range(math.ceil((x-w/2)/10)*10,int(x+w/2)+1,10):
            i=(X-x+w/2)*r
            draw.text((i+2,3),str(X),fill='white',stroke_width=1,stroke_fill='#18172c')
        for Z in range(math.ceil((z-h/2)/10)*10,int(z+h/2)+1,10):
            i=(Z-z+h/2)*r
            draw.text((2,i+1),str(Z),fill='white',stroke_width=1,stroke_fill='#18172c')
        return im
    out=Image.new('RGB',(size[1]*2,size[0]*2))
    out.paste(overlay(crop(x,z,w,h,r),False),(0,0))
    out.paste(overlay(Image.fromarray(im),focus),(size[1],0))
    out.paste(overlay(Image.fromarray(cv2.applyColorMap(np.uint8(np.clip(a/4300,0,1)*255),cv2.COLORMAP_TURBO)[:,:,::-1]),focus),(0,size[0]))
    view=np.float32(cv2.dilate(ht.astype('f4'),np.ones((3,3),'u1')))
    elev=cv2.applyColorMap(np.uint8(np.clip(view/3.1,0.,1.)*255),cv2.COLORMAP_VIRIDIS)[:,:,::-1]
    elev[view<.13]=geol[view<.13]*.58
    out.paste(overlay(Image.fromarray(elev),focus),(size[1],size[0]))
    out.save(T/'frontages.jpg',quality=97)
if __name__=='__main__':inspect(*map(int,sys.argv[1:]))

def mapped(x,z,w,h,r=6,show='bounds'):
    from curtilage import GO
    size=(int(w*r),int(h*r));corner=np.array([x-w/2,z-h/2])
    rect=box(*corner,x+w/2,z+h/2)
    def xy(ps):return [tuple(pt) for pt in ((np.array(ps)[:,:2]-corner)*r)]
    src=crop(x,z,w,h,r)
    lay=src.convert('L').convert('RGB')
    draw=ImageDraw.Draw(lay,'RGBA')
    def poly(g,tint,edge=None,l=1):
        for p in polys(g):
            draw.polygon(xy(p.exterior.coords),fill=tint,outline=edge,width=l)
    for way in data()['ways']:
        p=LineString(way['p'])
        if p.intersects(rect):
            if show!='park':poly(p.buffer(way['width']*.5),0x6a764625,(105,224,255,170))
            draw.line(xy(way['p']),(135,238,245,210),width=1)
    if 'soil' in show:
        from soilmap import read_yards
        for g in read_yards(rect):
            poly(g,(122,66,21,146),(250,204,114,210))
    for b in data()['buildings']:
        g=Polygon(b['pts'])
        if rect.intersects(g):poly(g,(18,43,73,125),(218,238,247,205))
    for row in json.loads((GO/'boundaries.json').read_bytes()):
        if not (x-w/2-13<row['a'][0]<x+w/2+13 and z-h/2-13<row['a'][1]<z+h/2+13):continue
        g=LineString([row['a'],row['b']])
        c={'hedge':(106,212,51,195),'wall':(255,169,72,243),'fence':(240,83,147,230),'gate':(120,126,255,255)}[row['type']]
        draw.line(xy(g.coords),c,width=max(2,int(row['w']*r)))
    if 'bush' in show:
        for xx,zz,y,ht,wx,wz,ang,kind in json.loads((GO/'bushes.json').read_bytes()):
            if abs(xx-x)>w/2+4 or abs(zz-z)>h/2+4:continue
            u,v=xy([(xx,zz)])[0]
            draw.ellipse([u-wx*r,v-wz*r,u+wx*r,v+wz*r],fill=(54,179,93,122),outline=(85,255,122,198))
    dst=Image.new('RGB',(size[0]*2,size[1]));dst.paste(src);dst.paste(lay,(size[0],0))
    dst.save(T/'yard.jpg',quality=97)
