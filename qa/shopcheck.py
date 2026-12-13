"""Perspective pairs at Gambetta shop entrances, one for each side of the lane."""
from photos import *
from compare import VIEWS
def prepare():
    rows=entries();views=json.loads((REF/'views.json').read_bytes())
    for name,row in rows.items():
        if not name.startswith('rue'):continue
        az=348 if row['x']<72 else 353 if row['x']<135 else 344
        for direction,heading in [('N',az),('S',az-180)]:
            k='door'+name[3:]+direction
            views[k]=dict(x=row['x'],z=row['z'],az=heading,pitch=17,fov=100)
    for name,heading in [('place',64),('tour',119),('rue047',82)]:
        row=rows[name]
        views[name+'side']=dict(x=row['x'],z=row['z'],az=heading,pitch=11,fov=93)
    dump(REF/'views.json',views)
def pair(keys,where,w=584):
    views=json.loads((REF/'views.json').read_bytes())
    folder=ROOT/'qa/tmp'/where
    rows=entries();h=round(w*9/16)
    result=Image.new('RGB',(w*2+2,(h+27)*len(keys)),'#162334')
    draw=ImageDraw.Draw(result)
    for i,k in enumerate(keys):
        name='rue'+k[4:-1] if k.startswith('door') else k.split('side')[0]
        v=views[k]
        ref=view(name,v['az'],v['pitch'],v['fov'],w,h)
        shot=Image.open(folder/(k+'.jpg')).resize((w,h),Image.Resampling.LANCZOS)
        y=i*(h+27);result.paste(ref,(0,y+27));result.paste(shot,(w+2,y+27))
        row=rows[name]
        draw.text((8,y+4),f"{name}   ·   Panoramax   {row['by']}   CC BY-SA   {row['date'][:10]}",font=ImageFont.truetype('arial.ttf',14))
        draw.text((w+10,y+4),f"Game   ·   {v['x']:.1f}, {v['z']:.1f}   ·   {v['az']}°   {k[-1]}",font=ImageFont.truetype('arial.ttf',14))
    result.save(T/'pair.jpg',quality=93)
if __name__=='__main__':prepare()
