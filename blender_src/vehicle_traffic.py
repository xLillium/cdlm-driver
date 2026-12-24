"""Original civilian traffic vehicles with a single rigid skin for rolling gear."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from vehicle_build import *


PROFILES['traffic'] = {
    'name':'Quai | Cinq portes', 'color':0x728398,
    'body':[
        (-2.008,.774,.665,.711),(-1.91,.833,.746,.762),(-1.654,.863,.79,.824),
        (-1.24,.874,.843,.873),(-.935,.86,.906,.911),(-.473,.852,.916,.928),
        (.265,.841,.934,.954),(.96,.865,.976,.984),(1.256,.873,1.008,1.014),
        (1.619,.858,1.015,1.029),(1.944,.81,1.025,1.052)],
    'roof':[
        (-.985,.913,.702,-.006,.178),(-.686,1.137,.663,.048,.128),
        (-.302,1.365,.626,.058,.099),(-.102,1.441,.626,.077,.068),
        (.374,1.487,.629,.075,.005),(.849,1.459,.635,.07,-.046),
        (1.241,1.406,.643,.057,-.076),(1.395,1.369,.652,.048,-.072),
        (1.644,1.193,.68,.038,-.095),(1.848,1.032,.704,-.012,-.11)],
    'header':(-.191,1.353),'pillar':(.112,1.495,.354),
    'axles':[(-1.264,.303,.351,.747,.184),(1.264,.303,.351,.747,.184)],
    'mirror':(-.573,.934,1.029), 'sill':.183,'bumper':(.158,.133),
}

PROFILES['van'] = {
    'name':'Atelier | Fourgon court', 'color':0xD2D1C8,
    'body':[
        (-2.261,.825,.81,.843),(-2.163,.873,.904,.927),(-1.904,.909,.952,.985),
        (-1.389,.931,1.039,1.061),(-.937,.925,1.072,1.089),(-.161,.916,1.085,1.11),
        (.927,.915,1.094,1.128),(1.409,.933,1.089,1.127),(1.881,.922,1.087,1.12),
        (2.208,.902,1.086,1.113)],
    'roof':[
        (-1.357,1.051,.803,-.01,.172),(-1.061,1.445,.781,.049,.153),
        (-.812,1.743,.77,.063,.112),(-.643,1.857,.776,.075,.095),
        (-.323,1.892,.794,.081,.063),(.794,1.884,.821,.078,.01),
        (1.776,1.872,.814,.064,-.048),(2.028,1.844,.815,.057,-.063),
        (2.141,1.738,.808,.023,-.082),(2.175,1.091,.772,-.015,-.129)],
    'header':(-.685,2.1),'pillar':(.012,.065,.044),
    'axles':[(-1.409,.327,.377,.806,.206),(1.409,.327,.377,.806,.206)],
    'mirror':(-.786,1.022,1.233), 'sill':.214,'bumper':(.108,.047),
}

PROFILES['estate'] = {
    'name':'Vallée | Break familial', 'color':0x394C5D,
    'body':[
        (-2.192,.808,.654,.731),(-2.081,.858,.743,.786),(-1.87,.887,.79,.839),
        (-1.363,.905,.827,.891),(-1.064,.899,.866,.895),(-.83,.883,.916,.931),
        (.125,.888,.966,.985),(.935,.902,.99,1.005),(1.359,.9095,1.009,1.024),
        (1.839,.904,1.019,1.032),(2.229,.881,1.034,1.038),(2.319,.838,1.029,1.041)],
    'roof':[
        (-1.051,.878,.729,.001,.207),(-.816,1.046,.699,.035,.186),
        (-.315,1.373,.663,.062,.098),(-.197,1.437,.662,.071,.071),
        (.163,1.489,.677,.067,.039),(.68,1.503,.689,.063,.01),
        (1.379,1.497,.704,.058,-.017),(1.812,1.477,.714,.055,-.044),
        (2.018,1.413,.716,.058,-.08),(2.142,1.23,.719,.045,-.099),
        (2.26,1.038,.724,-.006,-.107)],
    'header':(-.227,1.963),'pillar':(.196,2.053,.228),
    'axles':[(-1.359,.322,.371,.773,.21),(1.359,.322,.371,.773,.21)],
    'mirror':(-.584,.964,1.027), 'sill':.172,'bumper':(.149,.111),
}

PROFILES['city'] = {
    'name':'Mésange | Trois portes', 'color':0x417469,
    'body':[
        (-1.886,.711,.571,.641),(-1.833,.758,.648,.692),(-1.681,.786,.712,.746),
        (-1.266,.804,.785,.803),(-.969,.799,.833,.858),(-.597,.795,.847,.871),
        (.129,.791,.867,.876),(.741,.794,.89,.906),(1.188,.809,.902,.923),
        (1.498,.794,.907,.926),(1.727,.755,.91,.921)],
    'roof':[
        (-1.029,.835,.67,-.005,.161),(-.658,1.139,.621,.043,.115),
        (-.37,1.345,.606,.059,.079),(-.217,1.413,.602,.062,.051),
        (.241,1.444,.604,.067,.016),(.83,1.441,.621,.067,-.017),
        (1.196,1.415,.625,.065,-.032),(1.403,1.369,.624,.051,-.052),
        (1.51,1.22,.636,.038,-.073),(1.666,.912,.633,-.006,-.085)],
    'header':(-.299,1.381),'pillar':(.409,1.397,.222),
    'axles':[(-1.188,.275,.315,.695,.155),(1.188,.275,.315,.695,.155)],
    'mirror':(-.586,.868,.966), 'sill':.165,'bumper':(.148,.089),
}


class Local(Car):
    def __init__(self,key):
        super().__init__(key,True)
        self.van=key=='van'
        self.city=key=='city'
        self.estate=key=='estate'
        self.w.paint('Period plate',0xE2B536,.04,.32,compact='VertexCoach')
        self.w.paint('Prism',0xB4C9CA,.5,.21,compact='VertexCoach')
        self.w.paint('Charcoal',0x353B41,.09,.62,compact='VertexCoach')

    def side(self,x,z,s,off=0):
        # A pressed shoulder over a scalloped door, fading into the rolled
        # wheel arches. Keep the two fascia boundaries and track unchanged.
        p=super().side(x,z,s,off)
        edge=min(ease((x-self.f)/.32),ease((self.r-x)/.32))
        wing=self.body(x)[2]
        t=clamp((wing-.052-z)/(wing-.052-self.sill))
        flare=max(exp(-((hypot(x-a,z-r)-opening)/.085)**2) for a,r,opening,_,_ in self.axles)
        p.y+=s*edge*(.025*flare-.019*sin(pi*t)**2+.009*sin(t*tau))
        return p

    def lateral(self,x,t,s,off=0):
        p=super().lateral(x,t,s,off)
        # Compound bow in the side panes, flush with the roof and belt.
        p.y+=s*sin(t*pi)*(.009+.012*cos(2.4*x))
        return p

    def canopy(self):
        super().canopy()
        # Deep surround at the foot of the screen and shelf. The seat backs
        # inside these apertures are traced in fleet-craft's single glass draw.
        # Match the 8 x 4 glass grid. Measure along the first strip of glass,
        # since a longitudinal offset spans most of the upright van window.
        for x,header,width,sign in ((self.a,self.c,.069,-1),(self.b,self.d,.047,1)):
            border=[[],[]]
            for v in steps(8,-1,1):
                p=self.screen(x,v)
                tangent=(self.screen(mix(x,header,.25),v)-p).normalized()
                base=p+V((sign*.005,0,.005))
                border[0].append(base)
                border[1].append(base+tangent*width)
            self.w.grid('Ceramic border',border,'Trim',invert=sign>0)
        for s in (-1,1):
            # A broad enamelled B-pillar and black ceramic frit behind the
            # windscreen header. The two slim blades sit above the cowl.
            post=self.cfg['pillar'][0]
            self.w.grid('Door sash',[[self.lateral(post+u+.012*t,t,s,.009)
                        for t in steps(4)] for u in (-.049,.049)],'Trim',invert=s>0)
            self.w.grid('Windscreen frit',[[self.screen(self.c+dx,s*u,.006)
                        for u in steps(6)] for dx in (-.045,0)],'Trim',invert=s<0)
            self.w.pipe('Blade',[self.screen(self.a+.038+.041*u,s*u,.016)
                        for u in steps(5,.04,.89)],.009,'Trim',3)
            if not self.van:
                # The quarter-light divides the three-door from the raked
                # five-door greenhouse. Pick up a thin sky line at the belt.
                end=self.cfg['pillar'][1]
                self.w.grid('Belt moulding',[[self.lateral(x,t,s,.021) for t in (.016,.038)]
                            for x in steps(12,self.a+.15,end-.025)],
                            'Satin' if self.city else 'Bright',invert=s>0)

    def aperture(self,front,y,z,width,height,*,corners=.5,skew=0,tilt=0,inside='Ink'):
        if not y or z<.5:
            return super().aperture(front,y,z,width,height,corners=corners,inside=inside)
        # Preserve the calibrated emissive guides, wrapping the reflector
        # bucket and the thin black perimeter gasket around them.
        outline=oval(16,width*.5,height*.5,corners)
        def ring(scale,d):
            return [self.cap(front,y+(u+skew*v)*scale,z+(v+tilt*u)*scale,d) for u,v in outline]
        lens='Prism' if front else inside
        self.w.grid('Lens gasket',[ring(1.09,.005),ring(1,.026)],'Ink',True,invert=front)
        self.w.grid('Reflector bevel',[ring(1,.026),ring(.81,.014)],
                    'Satin' if front else 'Carmine',True,invert=front)
        # Keep the hatch lens bed behind the 22 mm black tailgate strip.
        depth=.014 if not front and self.model=='traffic' else .024
        self.w.patch('Fluted lens',ring(.81,.014),lens,self.cap(front,y,z,depth),invert=front)
        if not front and (self.estate or self.van):
            # The estate has a separate return. The van's vertical lamp
            # ends at the rear door, clear of the sliding-door track.
            return
        # Turn the lens around the corner onto the wing. Keep these passive
        # reflectors separate from the measured emitting beam centres.
        s=1 if y>0 else -1
        start=self.f if front else self.r
        run=(.115 if self.city else .211) * (1 if front else -1)
        outer=y+s*width*.46
        mid=z+tilt*(outer-y)
        rows=[[self.cap(front,outer,mid+height*v,.023) for v in (-.34,.34)]]
        for t,span in ((0,.96),(.29,.83),(.78,.66),(1,.31)):
            x=start+run*t
            center=min(mid+t*(.054 if front else .018),self.body(x)[2]-.07)
            rows.append([self.side(x,center+v*height*span,s,.007) for v in (-.34,.34)])
        self.w.grid('Wing lens',rows,lens,invert=(s>0)==front)
        edge=[row[0] for row in rows]+[rows[-1][1]]+[row[1] for row in reversed(rows[:-1])]
        self.w.pipe('Lens seal',edge,.005,'Trim',3)

    def skin(self):
        super().skin()
        for s in (-1,1):
            for x,r,opening,_,_ in self.axles:
                # Fold the actual faceted wing edge into the well. An
                # overlapping concentric arc cuts through the side panels.
                lip=[[],[],[]]
                for station in reversed(self.stations):
                    if abs(station-x)>opening+.000001:
                        continue
                    z=self.lower(station)
                    edge=self.side(station,z,s)
                    inward=V((x-station,0,r-z)).normalized()
                    lip[0].append(edge+inward*.008+V((0,-s*.014,0)))
                    lip[1].append(edge+inward*.006+V((0,s*.006,0)))
                    lip[2].append(edge)
                self.w.grid('Rolled arch lip',lip,'Paint',invert=s>0)
        for front,x in ((True,self.f),(False,self.r)):
            w=self.body(x)[0]
            self.w.grid('Lower valance',[[self.cap(front,w*u,self.sill+dz,d)
                        for u in steps(12,-.91,.91)] for dz,d in
                        ((-.012,.001),(.012,.021),(.046,.001))],'Charcoal',invert=not front)

    def wheels(self):
        # Use the visible side of each turned profile. The recessed disc
        # closes the barrel, the inner sidewall returns into the dark tub.
        w=self.w
        for i,(x,r,_,track,width) in enumerate(self.axles):
            for s in (-1,1):
                tag=('R' if i else 'F')+('L' if s<0 else 'R')
                origin=V((x,s*track,r))
                axis=V((0,s,0))
                parent='Chassis'
                if not i:
                    parent='Steer_'+tag
                    w.pivot(parent,origin)
                wheel='Wheel_'+tag
                w.pivot(wheel,origin,parent)['radius_m']=r
                w.bind('05  |  '+tag,wheel)
                h=width*.5
                rim=r*(.58 if self.city else .69 if self.estate else .60 if self.van else .65)
                a,b,_=basis(axis)
                def ring(rad,depth):
                    return [origin+axis*depth+rad*(a*cos(t)+b*sin(t)) for t in angles(20)]
                w.grid('Tyre shoulder',[ring(rad,d) for rad,d in [
                    (rim-.005,h-.009),(rim+.036,h+.005),(r-.023,h),
                    (r,h*.74),(r,-h*.75),(r-.031,-h)]],'Rubber',True)
                w.grid('Turned barrel',[ring(rad,d) for rad,d in [
                    (rim-.021,h-.067),(rim-.016,h-.004),(rim-.006,h+.008),(rim+.005,h-.008)]],
                    'Wheel',True)
                w.patch('Recessed brake disc',ring(rim-.021,h-.067),'Trim')
                spokes=10 if self.city else 6 if self.estate else 7 if self.van else 5
                for t in angles(spokes):
                    def point(rad,angle,depth):
                        return origin+axis*depth+rad*(a*cos(t+angle)+b*sin(t+angle))
                    span=pi/spokes
                    w.grid('Dished spoke',[[point(rad,bias+span*u*weight,d) for u in (-1,1)]
                        for rad,bias,weight,d in [(.043,0,.96,h-.006),(.102,.034,.78 if self.city else .53,h+.005),
                                                 (rim-.015,.12,.43 if self.city else .32,h-.012)]],'Wheel')
                w.grid('Hub bevel',[ring(.062,h-.01),ring(.051,h+.011)],'Wheel',True,invert=True)
                w.patch('Hub face',ring(.051,h+.011),'Satin' if self.van else 'Wheel')

    def rearplate(self,x,z):
        w=self.w
        w.box('Plate',(x,0,z),(.028,.476,.107),'Period plate' if self.city else 'Ivory',.004)
        for s in (-1,1):
            w.box('Département',(x+.015,s*.217,z),(.006,.039,.107),'Blue',.001)
        for j in range(7):
            y=(j-3)*.045
            w.box('Plate type',(x+.016,y,z),(.006,.017 if j%2 else .028,.055),'Ink',.001)
        p = self.cap(True,0,.49 if self.van else .36 if self.city else .402,.064 if self.city else .045)
        w.box('Front plate',p,(.021,.441,.093),'Ivory',.004)
        for s in (-1,1):
            w.box('Plate band',p+V((-.012,.204*s,0)),(.005,.032,.091),'Blue',.001)
        for j in range(7):
            w.box('Plate lettering',p+V((-.013,.042*(j-3),0)),(.006,.017 if j%2 else .024,.048),'Ink',.001)

    def seam(self,points,s):
        # Follow the exported three-strip door loft. The analytic surface
        # dives farther inward at the waist than the low-poly skin.
        def surface(x,z):
            i=bisect_right(self.stations,x)
            a,b=self.stations[i-1:i+1]
            def section(station):
                top=self.body(station)[2]-.052
                span=top-self.lower(station)
                if z>=top or span<.001:
                    return self.side(station,z,s)
                t=clamp((top-z)/span)*3
                j=min(2,int(t))
                lo=self.side(station,top-span*j/3,s)
                hi=self.side(station,top-span*(j+1)/3,s)
                return lo.lerp(hi,t-j)
            return section(a).lerp(section(b),(x-a)/(b-a))+V((0,s*.006,0))
        steps_ = []
        for i in range(len(points)-1):
            start,end=V(points[i]),V(points[i+1])
            for t in steps(max(1,ceil((end-start).length/.081)))[:-1]:
                steps_.append(start.lerp(end,t))
        steps_.append(V(points[-1]))
        # A flush ribbon follows the pressed panel instead of floating wire.
        rows=[]
        for i,p in enumerate(steps_):
            dx,dz=(steps_[min(i+1,len(steps_)-1)]-steps_[max(0,i-1)]).normalized()
            rows.append([surface(p.x-dz*u,p.y+dx*u) for u in (-.005,.005)])
        self.w.grid('Panel gap',rows,'Ink',invert=s>0)

    def hatch_exterior(self):
        w=self.w
        self.aperture(True,0,.368,1.09,.242,corners=.59)
        self.aperture(True,0,.565,1.458,.113,corners=.41)
        self.aperture(False,0,.305,1.479,.143,corners=.43)
        self.aperture(False,0,.818,1.501,.098,corners=.44)
        self.rearplate(1.953,.593)
        for s in (-1,1):
            self.aperture(True,.633*s,.602,.349,.144,inside='Trim',tilt=.146*s,skew=.22*s)
            self.optical(True,[(s*.495,.589),(s*.672,.623),(s*.793,.698)],radius=.014)
            self.optical(True,[(s*.598,.569),(s*.734,.582)],radius=.008)
            self.aperture(True,s*.663,.328,.137,.126,corners=.71)
            self.aperture(False,s*.619,.849,.283,.139,corners=.54,inside='Carmine',tilt=.16*s)
            self.optical(False,[(s*.527,.857),(s*.719,.909),(s*.744,.838),(s*.677,.815)],
                         'Brake',.011,.033)
            self.optical(False,[(s*.539,.401),(s*.677,.401)],'Carmine',.009,.022)
            for x in (-.051,.811):
                w.pipe('Latch',[self.side(x+u,.814+.01*x,s,.009) for u in (-.062,.062)],.013,'Satin',4)
            for pts in [
                [(-.77,.835),(-.789,.456),(-.697,.297),(.063,.282),(.089,.895)],
                [(.063,.282),(.673,.294),(.967,.749),(1.072,.917)]]:
                self.seam(pts,s)
            w.pipe('Hatch channel',[self.screen(self.d+.015,s*u,.011) for u in steps(4,.05,.996)],.015,'Trim',4)
            w.pipe('Bonnet seam',[self.top(x,s*.681,.005) for x in steps(5,-1.864,-1.054)],.003,'Trim',4)
            w.pipe('Roof rail',[self.screen(x,.903*s,.013) for x in steps(6,-.13,1.29)],.011,'Trim',4)
        w.box('Tail spoiler',(1.371,0,1.396),(.225,1.341,.041),'Paint',.016,(0,.127,0))
        w.box('Centre brake light',(1.479,0,1.386),(.019,.37,.017),'Brake',.003)
        w.disc('Badge',self.cap(True,0,.569,.032),(1,0,0),.044,.019,'Bright',10,0)
        w.disc('Rear badge',self.cap(False,0,.819,.032),(1,0,0),.039,.016,'Bright',10,0)

    def van_exterior(self):
        w=self.w
        self.aperture(True,0,.478,1.573,.411,corners=.37)
        self.aperture(True,0,.755,1.377,.149,corners=.57)
        self.aperture(False,0,.364,1.722,.217,corners=.27)
        self.rearplate(2.213,.712)
        for s in (-1,1):
            self.aperture(True,s*.638,.743,.362,.165,corners=.49,inside='Trim',tilt=.13*s)
            self.optical(True,[(s*.481,.718),(s*.681,.734),(s*.816,.798)],radius=.024,depth=.044)
            self.optical(True,[(s*.587,.777),(s*.756,.815)],radius=.007,depth=.045)
            self.optical(True,[(s*.592,.412),(s*.694,.417)],radius=.013,depth=.041)
            self.aperture(False,s*.778,.816,.108,.471,corners=.38,inside='Carmine')
            self.optical(False,[(s*.804,.621),(s*.799,.977),(s*.753,1.033),(s*.741,.924)],
                         'Brake',.012,.037)
            self.optical(False,[(s*.748,.801),(s*.807,.801)],'Ivory',.015,.035)
            for x in (-.209,.361):
                w.pipe('Handle',[self.side(x+u,.947,s,.017) for u in (-.072,.072)],.017,'Trim',4)
            for pts in [
                [(-.847,.997),(-.92,.574),(-.849,.272),(.113,.27),(.123,1.049)],
                [(.187,1.06),(.179,.304),(.992,.293),(1.217,.747),(1.356,.86),(1.356,1.085)]]:
                self.seam(pts,s)
            w.pipe('Sliding door track',[self.side(x,.915,s,.01) for x in steps(4,.394,2.01)],.014,'Trim',4)
            w.pipe('Rubbing strip',[self.side(x,.458,s,.005) for x in steps(6,-.892,.946)],.045,'Trim',4)
            w.pipe('Upper cargo panel seam',[self.lateral(x,t,s,.006) for x,t in [
                (.157,.033),(.151,.831),(.241,.901),(1.326,.907),(1.413,.864),(1.419,.045)]],.004,'Trim',4)
            w.pipe('Box corner seal',[self.screen(x,s*.824,.014) for x in steps(5,2.126,2.175)],.011,'Trim',4)
            for x in (-.321,1.506):
                z=self.screen(x,.731).z
                w.box('Roof foot',(x,s*.596,z+.032),(.165,.103,.124),'Trim',.022)
            p=self.screen(2.139,s*.917)
            w.box('Cargo lamp',p+V((.009,0,-.013)),(.056,.116,.032),'Carmine',.006)
        for x in (-.321,1.506):
            w.box('Roof rack',(x,0,self.screen(x,.731).z+.095),(.089,1.624,.039),'Satin',.009)
        w.pipe('Rear door seal',[self.cap(False,0,z,.011) for z in (.451,1.082)]+[
            self.screen(x,0,.008) for x in steps(6,2.175,2.117)],.007,'Trim',4)
        w.box('Door catch',(2.221,-.166,.915),(.032,.246,.05),'Trim',.006)
        w.box('Rear lamp',(2.131,0,1.776),(.028,.36,.027),'Brake',.004)
        w.disc('Badge',self.cap(True,0,.761,.035),(1,0,0),.061,.012,'Bright',10,0)
        for z in (.393,.489,.579):
            w.pipe('Grille',[self.cap(True,y,z,.035) for y in steps(8,-.539,.539)],.011,'Satin',4)

    def estate_exterior(self):
        w=self.w
        # A long roof, separate rear quarter windows and flush rails give the
        # family estate a different broadside silhouette from the five-door.
        self.aperture(True,0,.352,1.267,.236,corners=.47)
        self.aperture(True,0,.583,1.39,.133,corners=.51)
        self.aperture(False,0,.26,1.523,.112,corners=.42,inside='Charcoal')
        self.aperture(False,0,.694,.619,.19,corners=.39,inside='Charcoal')
        self.rearplate(2.343,.692)
        for z in (.561,.613):
            w.pipe('Grille lath',[self.cap(True,y,z+.03*abs(y),.036) for y in steps(8,-.52,.52)],.009,'Satin',4)
        for s in (-1,1):
            self.aperture(True,s*.64,.607,.373,.141,corners=.48,inside='Trim',tilt=.219*s,skew=.262*s)
            self.optical(True,[(s*.473,.608),(s*.672,.644),(s*.781,.685)],radius=.013,depth=.044)
            self.optical(True,[(s*.55,.57),(s*.712,.589),(s*.764,.628)],radius=.009,depth=.041)
            self.aperture(True,s*.678,.346,.166,.143,corners=.69,inside='Charcoal')
            self.optical(True,[(.637*s,.333),(.715*s,.345)],radius=.014)
            self.aperture(False,s*.661,.905,.344,.147,corners=.52,inside='Carmine',tilt=.09*s)
            self.optical(False,[(s*.51,.924),(s*.723,.957),(s*.798,.941),(s*.78,.878),
                                 (s*.594,.87)],'Brake',.011,.036)
            self.optical(False,[(s*.551,.9),(s*.673,.904)],'Prism',.009,.034)
            self.optical(False,[(s*.572,.377),(s*.739,.39)],'Carmine',.012,.025)
            side_lens=[[self.side(x,z+dz,s,.005) for dz in (-h,h)] for x,z,h in
                       [(2.042,.951,.008),(2.182,.94,.037),(2.297,.913,.062)]]
            side_lens.append([self.cap(False,s*.792,z,.019) for z in (.85,.97)])
            w.grid('Rear lens return',side_lens,'Carmine',invert=s>0)
            for x in (.035,1.015):
                w.pipe('Pull',[self.side(x+u,.866+.029*x,s,.012) for u in (-.079,.077)],.015,'Satin',4)
            for points in [
                [(-.812,.834),(-.841,.614),(-.776,.294),(.15,.295),(.179,.931)],
                [(.15,.295),(.833,.293),(.969,.664),(1.151,.87),(1.185,.953)]]:
                self.seam(points,s)
            w.pipe('Quarter divider',[self.lateral(1.187-.089*t,t,s,.004) for t in steps(4)],.032,'Trim',5)
            w.pipe('Satin sill',[self.side(x,.24,s,.015) for x in steps(7,-.875,.831)],.016,'Satin',4)
            w.pipe('Window finish',[self.lateral(x,.019,s,.021) for x in steps(11,-.838,2.035)],.006,'Bright',4)
            w.pipe('Roof rail base',[self.screen(x,.859*s,.011) for x in steps(8,-.173,1.901)],.022,'Trim',5)
            w.pipe('Brushed rail',[self.screen(x,.859*s,.038+.029*sin(pi*t)**.35)
                for t,x in zip(steps(10),steps(10,-.149,1.879))],.018,'Satin',5)
            w.pipe('Bonnet seam',[self.top(x,s*.681,.009) for x in steps(6,-2.032,-1.067)],.0038,'Trim',4)
            w.pipe('Tailgate seal',[self.cap(False,s*y,z,.008)
                for y,z in [(.72,.99),(.718,.739),(.692,.541),(.589,.493),(.017,.49)]],.0042,'Trim')
        w.pipe('Rear wiper',[self.screen(x,u,.021) for x,u in [(2.241,0),(2.212,.163),(2.144,.697)]],.011,'Trim')
        w.pipe('Header trim',[self.screen(self.d+.011,u,.009) for u in steps(7,-.991,.991)],.016,'Trim')
        w.box('Upper stop strip',(1.998,0,1.438),(.036,.368,.019),'Brake',.003,(0,.24,0))
        w.disc('Badge',self.cap(True,0,.597,.049),(1,0,0),.043,.021,'Bright',10,0)
        w.disc('Rear badge',self.cap(False,0,.916,.029),(1,0,0),.037,.018,'Bright',10,0)
        self.tip(-.585,.226,.069,.032)

    def city_exterior(self):
        w=self.w
        # The period hatch uses broad injection-moulded bumpers, unpainted
        # rubbing strips, an aerial, prismatic lamps and separate indicators.
        for front,height in ((True,.369),(False,.43)):
            edge=.702 if front else .748
            w.grid('Moulded bumper',[[self.cap(front,y,height+dz,d)
                    for y in steps(12,-edge,edge)] for dz,d in
                    [(-.101,.003),(-.074,.039),(.051,.045),(.094,.018),(.097,.002)]],
                    'Charcoal',invert=not front)
            w.pipe('Bumper bead',[self.cap(front,y,height+.021,.055)
                 for y in steps(9,-edge+.019,edge-.019)],.008,'Trim',4)
        self.aperture(True,0,.548,.866,.067,corners=.42)
        self.aperture(True,0,.223,.879,.079,corners=.47)
        self.rearplate(1.741,.675)
        for s in (-1,1):
            self.aperture(True,s*.537,.543,.303,.121,inside='Prism',corners=.54,tilt=.073*s)
            self.optical(True,[(s*.415,.54),(s*.521,.547),(s*.611,.563)],radius=.022,depth=.034)
            self.optical(True,[(s*.652,.524),(s*.665,.584)],'Accent',.016,.025)
            self.optical(True,[(s*.473,.358),(s*.605,.359)],'Ink',.023,.062)
            self.aperture(False,s*.626,.738,.148,.258,inside='Carmine',corners=.4)
            self.optical(False,[(s*.591,.688),(s*.671,.695)],'Brake',.022,.019)
            self.optical(False,[(s*.582,.823),(s*.666,.829)],'Accent',.016,.021)
            self.optical(False,[(s*.59,.761),(s*.663,.767)],'Prism',.012,.022)
            self.optical(False,[(s*.476,.414),(s*.569,.414)],'Carmine',.016,.063)
            for lo,hi,z in [(-1.83,-1.573,.367),(-.85,.851,.433),(1.51,1.683,.431)]:
                w.grid('Moulding',[[self.side(x,z+dz,s,offset) for dz,offset in
                    [(-.033,.001),(-.029,.025),(.029,.025),(.033,.001)]]
                    for x in steps(5,lo,hi)],'Charcoal',invert=s>0)
            self.seam([(-.789,.786),(-.796,.522),(-.721,.263),(.326,.268),(.399,.707),(.403,.818)],s)
            w.pipe('Door latch',[self.side(.272+u,.748,s,.014) for u in (-.068,.068)],.024,'Trim',4)
            w.pipe('Wing indicator',[self.side(-.878+u,.667,s,.013) for u in (-.022,.022)],.013,'Accent',4)
            w.pipe('Window division',[self.lateral(.44+.016*t,t,s,.005) for t in steps(5)],.019,'Trim',5)
            w.pipe('Roof gutter',[self.screen(x,.919*s,.013) for x in steps(8,-.297,1.353)],.009,'Charcoal',4)
            w.pipe('Bonnet edge',[self.top(x,.716*s,.006) for x in steps(6,-1.761,-1.019)],.0037,'Trim',4)
            w.pipe('Hatch seal',[self.cap(False,s*y,z,.015)
                 for y,z in [(.522,.904),(.513,.614),(.445,.561),(.013,.555)]],.004,'Charcoal',4)
            w.pipe('Window seal',[self.screen(x,s*u,.016) for x,u in
                [(1.394,0),(1.393,.653),(1.405,.873),(1.437,.951),(1.576,.947),(1.642,.822),(1.647,0)]],
                .013,'Trim',4)
        w.pipe('Aerial',[(-.201,0,1.392),(-.161,0,1.467),(.092,0,1.798)],[.018,.008,.003],'Trim',4)
        w.pipe('Hatch wiper',[self.screen(x,u,.019) for x,u in [(1.644,-.102),(1.62,.143),(1.563,.681)]],.011,'Trim')
        w.disc('Badge',self.cap(True,0,.552,.033),(1,0,0),.036,.016,'Bright',10,0)
        w.box('Boot latch',(1.735,0,.821),(.044,.197,.047),'Trim',.004)
        self.tip(.476,.217,.05,.031)

    def generate(self):
        self.skin()
        self.canopy()
        self.w.bind('03  |  Details')
        if self.van:
            self.van_exterior()
        elif self.estate:
            self.estate_exterior()
        elif self.city:
            self.city_exterior()
        else:
            self.hatch_exterior()
        self.wheels()
        stem='vehicle_'+self.model
        stats = self.w.export(stem+'_lod',skin_wheels=True)
        assert stats['batches']==4 and stats['triangles']<8000,stats
        self.w.save(stem)

if __name__=='__main__':
    options=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for model in ('traffic','van','estate','city'):
        if not options or model in options:
            Local(model).generate()
