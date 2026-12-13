"""Visual quality-control overlays. All IGN and OSM imagery is reference only."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from geo import *
from PIL import Image,ImageDraw,ImageFont
from functools import lru_cache

T=ROOT/'qa/tmp/survey'
T.mkdir(parents=True,exist_ok=True)
@lru_cache(maxsize=3)
def tile(i):
    return Image.open(i)
def crop(x,z,width,length=None,res=5):
    if not length:length=width
    w=int(width*5);h=int(length*5)
    buf=Image.new('RGB',(w,h))
    ox=round((x+1500)*5-w/2);oz=round((z+1500)*5-h/2)
    for col in range(-2,5):
        for row in range(-2,4):
            tx,tz=col*5000-ox,row*5000-oz
            if tx>=w or tx<=-5000 or tz>=h or tz<=-5000:continue
            path=photo_tile(col*1000-1500,row*1000-1500)
            if path.exists():buf.paste(tile(path),(tx,tz))
    if res!=5:buf=buf.resize((round(width*res),round(length*res)),Image.Resampling.LANCZOS)
    return buf
def raster(x,z,width,length=None,res=5,osm=True,topo=True,pad=False,build=True,water=False,labels=False):
    if not length:length=width
    img=crop(x,z,width,length,res)
    draw=ImageDraw.Draw(img,'RGBA')
    size=img.size
    def coords(pts):
        return [((p[0]-x)*res+size[0]/2,(p[1]-z)*res+size[1]/2) for p in pts]
    rect=box(x-width/2,z-length/2,x+width/2,z+length/2)
    if topo:
        for key,g,v in roads():
            if not rect.intersects(g):continue
            if pad and v.get('largeur_de_chaussee'):
                draw.line(coords(g.coords),(223,61,72,56),int(res*v['largeur_de_chaussee']))
            draw.line(coords(g.coords),(255,67,48,210),max(2,int(res*.17)))
    if build:
        for b in data()['buildings']:
            poly=Polygon(b['pts'])
            if not rect.intersects(poly):continue
            draw.line(coords(b['pts']),(252,222,107,202),max(1,int(res*.15)))
            if labels:
                draw.text(coords(poly.representative_point().coords)[0],b['id'].split('.')[1],fill='white',anchor='mm',stroke_width=1,stroke_fill='#0a181a')
    if osm:
        for w in data()['ways']:
            if not rect.intersects(LineString(w['p'])):continue
            pts=coords([w['p'][i] for i in w['idx']])
            if pad:draw.line(pts,(0,215,255,42),int(res*w['width']))
            draw.line(pts,(34,242,252,238),max(2,int(res*.19)))
            for p in pts:
                if -20<p[0]<size[0]+20 and -20<p[1]<size[1]+20:
                    draw.ellipse([p[0]-2,p[1]-2,p[0]+2,p[1]+2],fill='cyan')
            if labels:
                c=LineString(pts).intersection(box(0,0,size[0],size[1]))
                if not c.is_empty:
                    p=c.centroid
                    draw.text((p.x,p.y),str(w['id']),fill='cyan',stroke_width=1,stroke_fill='#0a181a')
    if water:
        for w in data()['roumer']:
            draw.line(coords(w),(16,69,229,178),max(2,int(res*.92)))
    return img
def scale(x,z,w,h,res=5,spacing=10,ident=False):
    p=raster(x,z,w,h,res,osm=ident,topo=False,build=ident,labels=ident)
    a,b=p.size
    draw=ImageDraw.Draw(p,'RGBA')
    font=ImageFont.truetype('arial.ttf',13)
    def label(u,v,s):draw.text((u,v),str(s),font=font,fill='#fff0c1',stroke_width=2,stroke_fill='#18172c')
    for X in range(math.ceil((x-w/2)/spacing)*spacing,int(x+w/2)+1,spacing):
        i=int((X-x)*res+a/2)
        draw.line((i,0,i,b),fill=(34,236,255,86))
        for j in range(10,b,230):label(i+2,j,X)
    for Z in range(math.ceil((z-h/2)/spacing)*spacing,int(z+h/2)+1,spacing):
        j=int((Z-z)*res+b/2)
        draw.line((0,j,a,j),fill=(255,200,76,108))
        for i in range(10,a,265):label(i,j-16,Z)
    p.save(T/'grid.jpg',quality=97)
@lru_cache
def data():return json.loads((WORK/'land.json').read_bytes())
@lru_cache
def roads():return list(ign('troncon_de_route'))
def conflicts():
    issues=json.loads((ROOT/'artifacts/streets.json').read_bytes())['problems']
    mosaic=Image.new('RGB',(3*448,5*483),'#19262e')
    draw=ImageDraw.Draw(mosaic)
    for i,r in enumerate(issues):
        if not r['issue']:continue
        x,z=r['issue']['pos']
        p=raster(x,z,38,38,11)
        mosaic.paste(p,(i%3*448+15,i//3*483+46))
        draw.text((i%3*448+15,i//3*483+7),f"{i}  {r['name']}  · {r['id']}  ·  {x}, {z}",fill='white',font=ImageFont.truetype('arial.ttf',14))
        draw.text((i%3*448+15,i//3*483+25),f"{r['issue']['id']}  {r['nearest']} m   {r['issue']['s']} m",fill='#f8ba74',font=ImageFont.truetype('arial.ttf',14))
    mosaic.save(T/'conflicts.jpg',quality=92)
def point_overlay(x,z,span,res=11):
    from points import around
    import cv2
    pts=around(x,z,span/2)
    side=round(span*res)
    pix=np.clip(np.int32((pts[:,:2]-[x,z]+span/2)*res),0,side-1)
    u,v=pix.T
    color=np.zeros((side,side,3),'u1')
    vals=np.sqrt(np.clip(pts[:,4]/2000,0,1))*180+40
    color[v,u]=np.uint8(vals[:,None])
    for k,tint in [(6,[.92,.28,.18]),(5,[.1,.64,.25]),(1,[.88,.3,.45]),(4,[.24,.44,.17])]:
        sel=pts[:,3]==k
        color[v[sel],u[sel]]=np.uint8(vals[sel,None]*tint)
    color=cv2.dilate(color,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(max(3,res//3),)*2))
    img=Image.fromarray(color)
    draw=ImageDraw.Draw(img,'RGBA')
    rect=box(x-span/2,z-span/2,x+span/2,z+span/2)
    def coords(pts):
        return [((p[0]-x)*res+side/2,(p[1]-z)*res+side/2) for p in pts]
    for b in data()['buildings']:
        if rect.intersects(Polygon(b['pts'])):draw.line(coords(b['pts']),(252,222,107,222),2)
    for k,g,tags in roads():
        if rect.intersects(g):draw.line(coords(g.coords),(250,75,220,220),2)
    for w in data()['ways']:
        if not rect.intersects(LineString(w['p'])):continue
        pts=coords([w['p'][i] for i in w['idx']])
        draw.line(pts,(0,235,255,255),2)
        for u,v in pts:draw.ellipse((u-3,v-3,u+3,v+3),fill='cyan')
    return img
def cloud_conflicts():
    issues=json.loads((ROOT/'artifacts/streets.json').read_bytes())['problems']
    for group in range(2):
        out=Image.new('RGB',(3*366,2*404),'#162334')
        draw=ImageDraw.Draw(out)
        for j,i in enumerate([0,1,2,3,4,5,6,7,8,9,12,13][group*6:(group+1)*6]):
            r=issues[i]; x,z=r['issue']['pos']
            img=point_overlay(x,z,28,13)
            out.paste(img,(j%3*366,j//3*404+40))
            draw.text((j%3*366+6,j//3*404+10),str(i)+' '+r['name'],font=ImageFont.truetype('arial.ttf',16))
        out.save(T/f'lidar{group}.jpg',quality=95)
if __name__=='__main__':conflicts()
