"""Visual check of each surface partition next to the aerial reference."""
from survey import *
def overview(x,z,span,length,res=5):
    image=crop(x,z,span,length,res)
    w,h=image.size
    result=Image.new('RGB',(w*2,h),'#152431')
    result.paste(image,(0,0));draw=ImageDraw.Draw(result,'RGBA')
    def coords(ring,offset=0):
        return [(int((u-x)*res+w*.5)+offset,int((v-z)*res+h*.5)) for u,v in ring]
    info=json.loads((WORK/'roofs.json').read_bytes())
    for b in data()['buildings']:
        g=Polygon(b['pts'])
        if not g.intersects(box(x-span*.5,z-length*.5,x+span*.5,z+length*.5)):continue
        row=info.get(b['id'])
        if b['id'] in LANDMARKS or not row:
            draw.polygon(coords(b['pts'],w),'#887552' if not row else '#2a6559')
            continue
        for part in row['facets']:
            a,e,c=part['plane']
            normal=np.array([-a,1,-e]);normal/=np.linalg.norm(normal)
            value=.66+.47*(normal@np.array([.32,.81,-.49]))
            color=np.array([137,159,171]) if b['roof'] not in ['10','12'] else np.array([185,137,116])
            draw.polygon(coords(part['ring'],w),tuple((color*value).astype(int)),outline='#203139')
            if row['coverage']<.62:draw.line(coords(part['ring'],w),fill='#ec8550',width=1)
    result.save(T/'roofstudy.jpg',quality=94)
if __name__=='__main__':overview(*map(int,sys.argv[1:]))
