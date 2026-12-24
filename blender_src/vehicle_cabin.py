"""Fitted, removable RIVE cabin trim. No import or write to the user's master."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from vehicle_tools import *
from math import atan,pi,cos,sin,sqrt


def build():
    w=Forge('RIVE 37 | Habillage intérieur',driver=True)
    w.paint('VertexHide',0xFFFFFF,.048,.61)
    w.paint('CabinBright',0xA9A89D,.78,.25,.084)
    w.paint('CabinGold',0xCD9A55,.69,.31,.16)
    w.paint('CabinMetal',0x32383C,.54,.32)
    for key,color in [('Seam',0x765030),('Saddle',0x904525),('Hem',0xA96135),
                      ('Textile',0x252A2D),('Suede',0x1B2124),('Cavity',0x070D10),
                      ('Alcantara',0x3B3B3D)]:
        w.paint(key,color,0,.61,compact='VertexHide')
    w.bind('01  |  Stitched dashboard')
    # A thin upper skin follows the original dash. Instrument cases open to
    # the driver and leave the five original chrome bezels exposed.
    w.box('Dash skin',(-.407,0,.732),(.416,1.224,.064),'Textile',.03,(0,-.015,0),4)
    for side in (-1,1):
        y=side*.311
        w.box('Demister slot',(-.542,y,.764),(.051,.471,.009),'Cavity',.004)
        for k in (-1,0,1):
            w.box('Demister outlet',(-.542+.013*k,y,.769),(.003,.435,.004),'CabinMetal',.001)
        w.box('Demister bridge',(-.542,y,.77),(.059,.013,.004),'Textile',.001)
        w.pipe('Fascia welt',[(-.189,side*v,.734) for v in steps(8,.169,.596)],.004,'Saddle')
        w.pipe('Threshold piping',[(-.162,side*v,.686) for v in steps(8,.005,.578)],.0024,'CabinGold')
        # Side register and closable flaps.
        normal=V((1,-.28*side,.25)).normalized()
        p=V((-.177,.569*side,.755))
        w.disc('Air register',p,normal,.038,.019,'CabinMetal',24,.002)
        w.disc('Register face',p+normal*.011,normal,.032,.006,'Cavity',24,.001)
        w.ring('Vent bezel',p+normal*.012,normal,.034,.0024,'CabinBright',28,5)
        upright,across,_=basis(normal)
        for j in range(-2,3):
            offset=.01*j
            extent=sqrt(.03**2-offset**2)
            w.pipe('Air vane',[p+normal*.015+across*offset+upright*u for u in (-extent,extent)],.0018,'CabinMetal',4)
        w.pipe('Door cap seam',curve([(-.478,.629*side,.737),(-.319,.619*side,.733),
                  (.061,.621*side,.736),(.434,.617*side,.758)]),.005,'Saddle')
        w.box('Window lock',(.114,.571*side,.641),(.088,.034,.021),'CabinMetal',.006)
        for j in (-1,1):
            w.box('Window switch',(.114+j*.021,.571*side,.651),(.029,.023,.011),'CabinBright',.003,(0,.07,0))
        w.pipe('A-pillar inner seal',curve([(-.611,.654*side,.751),(-.488,.626*side,.87),
               (-.316,.585*side,1.015),(-.121,.563*side,1.12),(-.03,.557*side,1.151)]),.007,'Alcantara',6)
        w.pipe('Upper rail',curve([(-.021,.54*side,1.15),(.216,.537*side,1.182),(.538,.539*side,1.175)]),.013,'Alcantara',6)
        w.pipe('Upper rail seam',curve([(-.021,.537*side,1.14),(.216,.534*side,1.171),(.538,.536*side,1.164)]),.0023,'Seam',5)
    w.bind('04  |  Headliner')
    # Measured underside of the roof skin, 7 mm above the fitted cloth.
    def ceiling(x,y):
        crown=(1.238,1.250,1.255,1.259,1.261,1.260,1.257,1.251,1.244,1.229)
        t=clamp((x+.02)/.075,0,8.999)
        i=int(t)
        return mix(crown[i],crown[i+1],t-i)-.19*y*y-.04*y**4
    def cloth(x,y,drop=.007):
        return V((x,y,ceiling(x,y)-drop))
    across=steps(20,-.475,.475)
    w.grid('Headliner',[[cloth(x,y) for y in across] for x in steps(16,-.015,.62)],'Alcantara')
    for x in (.205,.425):
        w.pipe('Roof bow',[cloth(x,y,.0085) for y in across],.0042,'Alcantara',6)
    # Two visors folded up against the header, clear of the sight line, each
    # with a rolled edge, a bound seam and a satin pivot.
    for centre,half in ((-.300,.150),(.205,.150)):
        def visor(u,v,drop):
            x=mix(.004,.128,.5+.5*v)
            return cloth(x,centre+half*u,drop)
        rows=[(-1,.012),(-.97,.019),(-.88,.0225),(0,.0235),(.88,.0225),(.97,.019),(1,.012)]
        us=[-1,-.985,-.95,-.8,-.5,0,.5,.8,.95,.985,1]
        w.grid('Sun visor',[[visor(u,v,d-(.007 if abs(u)==1 else .002 if abs(u)==.985 else 0)) for u in us]
                            for v,d in rows],'Alcantara')
        rim=[visor(u,-.80,.0238) for u in steps(10,-.94,.94)]+[visor(u,.80,.0238) for u in steps(10,.94,-.94)]
        w.pipe('Visor binding',rim,.0009,'Seam',4,True)
        w.pipe('Visor pivot',[visor(u,-.93,.020) for u in (-1.09,-.93)],.0032,'CabinMetal',6)
    w.bind('02  |  Instrument pods')
    for center,span in ((-.335,.212),(.074,.131)):
        w.box('Gauge carrier',(-.205,center,.759),(.061,2*span,.141),'Suede',.026,(0,-atan(.37),0),3)
        def contour(t,u):
            return V((mix(-.459,-.173,t)-.016*abs(u)**3,center+span*u*(.871+.13*t),
                      .758+(.018+.078*ease(t))*sqrt(max(0,1-u**6))))
        ulist=steps(24,-1,1)
        w.grid('Leather eyebrow',[[contour(t,u) for u in ulist] for t in steps(7)],'Suede')
        outer=[contour(1,u) for u in ulist]
        inner=[p+V((.001,0,-.009)) for p in outer]
        w.grid('Turned hem',[outer,inner],'Textile',invert=True)
        w.pipe('Moulding',inner,.0021,'Saddle',6)
        for j in range(28):
            u=-.94+j*.068
            w.pipe('Thread',[contour(.944,v)+V((0,0,.0013)) for v in (u,u+.035)],.00093,'Hem',4)
    for y in (-.47,-.334,-.201,.02,.128):
        p=V((-.162,y,.764))
        n=V((1,0,.37)).normalized()
        w.ring('Gasket',p,n,.058,.0034,'Cavity',32,5)
    # Pin switches and nameplate in the area between the instrument pods.
    w.box('Switch bed',(-.178,-.088,.749),(.026,.078,.099),'CabinMetal',.008,(0,-.31,0))
    n=V((1,0,.32)).normalized()
    for j in (-1,0,1):
        p=V((-.164-j*.0093,-.088,.754+j*.029))
        w.disc('Switch bezel',p,n,.011,.003,'CabinGold',14,0)
        w.disc('Push button',p+n*.003,n,.0084,.006,'Cavity',12,0)
        w.pipe('Control index',[p+n*.0065+V((0,u,0)) for u in (-.004,.004)],.00085,'CabinBright',4)
    w.box('Glovebox inlay',(-.164,.387,.693),(.019,.317,.057),'Saddle',.009)
    for z in (.674,.713):
        w.pipe('Inlay pinstripe',[(-.153,v,z) for v in (.245,.529)],.00115,'CabinGold',4)
    w.box('Glovebox release',(-.147,.391,.69),(.013,.083,.012),'CabinBright',.003)
    w.bind('03  |  Parcel shelf')
    w.box('Rear platform',(.914,0,.796),(.428,1.161,.043),'Suede',.021,(0,.004,0),3)
    for s in (-1,1):
        p=V((.906,.284*s,.82))
        w.disc('Loudspeaker',p,(0,0,1),.115,.009,'CabinMetal',34,.002)
        w.ring('Grille surround',p+V((0,0,.003)),(0,0,1),.112,.003,'Textile',32,4)
        for j in range(-7,8):
            a=.013*j
            u=sqrt(.103**2-a*a)
            w.pipe('Acoustic slot',[p+V((a,v,.005)) for v in (-u,u)],.0031,'Cavity',4)
        w.pipe('Shelf binding',[(1.114,v*s,.818) for v in (0,.538)],.003,'Seam')
    w.box('Rear stop mount',(1.124,0,.831),(.058,.367,.043),'Textile',.013,(0,.12,0))
    w.box('Rear reflector',(1.153,0,.832),(.004,.331,.014),'Saddle',.0015,(0,.12,0))
    w.export('vehicle_rive_cabin')
    w.save('vehicle_rive_cabin',(-.207,0,.768),(3,-1,2),2.27)

if __name__=='__main__':
    build()
