"""In-place visual studies. All measured coordinates are local Lambert metres."""
from photos import *
VIEWS={
 'viaduc':(326,28),'viaducE':(239,6),'viaducW':(60,9),'rueToursEst':(247,0),'nantes':(69,0),
 'loire2':(333,0),'loire3':(333,1),'loire4':(333,3),'nord':(333,0),
 'giratoire':(80,0),'tourne':(240,-5),'passage1':(350,0),'villon':(160,1),
 'ron':(251,0),'ronsard2':(251,0),'gare':(112,0),'falloux':(135,0),'juillet':(203,0),
 'gambetta1':(258,1),'gambetta2':(263,3),'gambetta3':(265,8),'place':(296,16),
 'tour':(223,11),'charles1':(345,4),'fort':(334,2),'roumer':(334,3),'jeanne':(255,1),
 'tuffeau':(260,2),'mistrais3':(346,0),'saint1':(281,2),'saintlaurent':(117,5),
 'rabelais2':(52,0),'rabelais3':(331,-2),'tours1':(247,2),'tours2':(246,0),'clermont':(345,0),
 'boutique1':(258,0),'boutique2':(260,0),'boutique3':(262,5),'boutique4':(263,6),
 'boutique5':(273,12),'mairie':(135,0),'thiers1':(217,0),'thiers2':(202,0),
 'ronsard1':(92,0),'passage2':(173,0),'falloux3':(132,0),'chardon':(251,0)
}
def prepare():
    rows=entries();views={}
    for name,(az,pitch) in VIEWS.items():
        if name not in rows:continue
        row=rows[name]
        views[name]=dict(x=row['x'],z=row['z'],az=az,pitch=pitch,fov=88)
    dump(REF/'views.json',views)
def compare(keys,where='match',w=640,h=360):
    folder=ROOT/'qa/tmp'/where
    rows=entries()
    result=Image.new('RGB',(w*2+2,(h+27)*len(keys)),'#162334')
    draw=ImageDraw.Draw(result)
    for i,name in enumerate(keys):
        az,pitch=VIEWS[name]
        ref=view(name,az,pitch,88,w,h)
        shot=Image.open(folder/(name+'.jpg')).resize((w,h),Image.Resampling.LANCZOS)
        y=i*(h+27)
        result.paste(ref,(0,y+27));result.paste(shot,(w+2,y+27))
        row=rows[name]
        draw.text((8,y+4),f"{name}   ·   Panoramax   {row['by']}   CC BY-SA   {row['date'][:10]}",font=ImageFont.truetype('arial.ttf',14))
        draw.text((w+10,y+4),f"Game   ·   {row['x']:.1f}, {row['z']:.1f}   ·   {az}°",font=ImageFont.truetype('arial.ttf',14))
    result.save(T/'pair.jpg',quality=93)
if __name__=='__main__':
    prepare()
    if len(sys.argv)>2:compare(sys.argv[2:],sys.argv[1])
