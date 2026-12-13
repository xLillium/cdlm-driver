"""Rectilinear QA views from reference panoramas. No image goes into the game."""
from survey import *
from references import REF,to_ll
import cv2
def entries():
    return {r['key']:r for r in json.loads((REF/'selection.json').read_bytes())}
def azimuth_adjust(row):
    x,z=row['x'],row['z']
    lon,lat=to_ll(x+504100,6694800-z)
    X,Z=xz({'lon':lon,'lat':lat+.001})
    return math.degrees(math.atan2(X-x,z-Z))
def view(key,azimuth=None,pitch=0,fov=94,width=960,height=540):
    m=entries()[key]
    src=cv2.imread(str(REF/(key+'.jpg')))
    H,W=src.shape[:2]
    if W/H<1.98:return Image.fromarray(cv2.resize(src,(width,height))[:,:,::-1])
    center=m['heading']+azimuth_adjust(m)
    offset=math.radians(azimuth-center if azimuth!=None else 0)
    y,x=np.mgrid[0:height,0:width].astype('f4')
    d=width/(2*math.tan(math.radians(fov*.5)))
    x=(x+.5-width*.5)/d;y=(height*.5-y-.5)/d
    angle=math.radians(pitch)
    y,z=y*math.cos(angle)+math.sin(angle),math.cos(angle)-y*math.sin(angle)
    lon=(np.arctan2(x,z)+offset)/(2*np.pi)+.5
    lat=.5-np.arctan2(y,np.hypot(x,z))/np.pi
    result=cv2.remap(src,lon*W,lat*H,cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP)
    return Image.fromarray(result[:,:,::-1])
def sheet(names,dst='photos',cols=2,w=544,h=312):
    out=Image.new('RGB',(cols*w+cols*2,(h+24)*math.ceil(len(names)/cols)),'#12232c')
    draw=ImageDraw.Draw(out)
    for i,params in enumerate(names):
        args=[params] if isinstance(params,str) else params
        name,*rest=args
        if name not in entries(): continue
        x=i%cols*(w+2);y=i//cols*(h+24)
        row=entries()[name]
        shot=view(*args,width=w,height=h)
        out.paste(shot,(x,y+24))
        txt=f'{name}   {row["x"]}, {row["z"]}   ·   {round(row["heading"]+azimuth_adjust(row))}°'
        draw.text((x+4,y+2),txt,font=ImageFont.truetype('arial.ttf',14))
    out.save(T/f'{dst}.jpg',quality=92)
if __name__=='__main__':sheet(sys.argv[1:])
