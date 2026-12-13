"""Generate both original rivals and the three inexpensive traffic models.

blender.exe -b --factory-startup --python-exit-code 1 --python blender_src/vehicle_build.py
Pass -- hatch, super, rive or low to rebuild only a subset.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from vehicle_coachwork import *


# Single-line lettering cut as geometry. All characters are drawn in a unit cell.
GLYPHS = {
    '0':['10208091988919080110'], '1':['16495950','1090'], '2':['0719899794010090'],
    '3':['098998968555859391801001'], '4':['70790393'], '7':['09999730'],
    'A':['00495990','2373'], 'E':['99090090','0474'], 'G':['99891908011080919454'],
    'I':['095999','5950','005090'], 'L':['090090'], 'R':['00098998968505','5590'],
    'S':['998919080615849391801000'], 'T':['0999','5950'], 'V':['09405099'],
    'X':['0990','0099'], 'Y':['094599','4540'], '•':['34556533'],
    'F':['000999','0474'], 'D':['00097998811000'],
}

def typeface(w,text,width,height,mapping,mat,radius=.003):
    advance = width/(len(text)-.21)
    for i,c in enumerate(text):
        for stroke in GLYPHS.get(c,[]):
            coords = []
            for x,y in zip(stroke[0::2],stroke[1::2]):
                u = -.5*width+advance*(i+.79*int(x)/9)
                v = (int(y)/9-.5)*height
                p = mapping(u,v)
                if not coords or (V(p)-V(coords[-1])).length>.0001:
                    coords.append(p)
            if len(coords)>1:
                w.pipe('Lettering '+c,coords,radius,mat,6)

class Car(Coach):
    def aperture(self,front,y,z,width,height,*,rim='Trim',corners=.5,skew=0,tilt=0,depth=.027,inside='Ink'):
        """Radiused intake whose lip, return and inner bed follow the body."""
        w = self.w
        outline = [(u+skew*v,v+tilt*u) for u,v in oval(14 if self.low else 32,width/2,height/2,corners)]
        def row(t,d):
            return [self.cap(front,y+u*t,z+v*t,d) for u,v in outline]
        if self.low:
            if width>.84:
                w.grid('Recess',[row(t,.022) for t in (.001,.4,.72,.91,1)],inside,True,invert=front)
            else:
                w.patch('Recess',row(1,depth*.70),inside,self.cap(front,y,z,depth*.70),invert=front)
            return
        w.grid('Inlet throat',[row(t,.012) for t in steps(6 if width>.84 else 3,.001,.966)],
               inside,True,invert=front)
        w.grid('Return',[row(.96,.011),row(.985,depth)],'Trim',True,invert=front)
        w.grid('Shoulder',[row(t,d) for t,d in [(.983,depth),(1.003,depth+.003),(1.035,depth),(1.089,.001)]],
               rim,True,invert=front)
        w.pipe('Beaded edge',row(1,depth+.002),.0035,'Satin',5,True)

    def optical(self,front,points,material='Headlamp',radius=.009,depth=.039):
        smooth = points if self.low else curve(points,4)
        self.w.pipe('Optical guide',[self.cap(front,y,z,depth) for y,z in smooth],
                   radius*(1.35 if self.low else 1),material,6 if self.low else 8)

    def sill_label(self,name,height,span,z,front=False,material='Bright',depth=.021,radius=.004):
        typeface(self.w,name,span,height,lambda a,b:self.cap(front,(-1 if front else 1)*a,z+b,depth),
                 material,radius)

    def plate(self,z,x):
        w = self.w
        w.box('Plate recess',(x,0,z),(.033,.494,.122),'Trim',.012)
        w.box('Reflective plate',(x+.019,0,z),(.013,.474,.105),'Ivory',.004)
        for s in (-1,1):
            w.box('Plate band',(x+.027,.218*s,z),(.003,.036,.101),'Blue',.001)
        if not self.low:
            name='R2  •  14' if self.hatch else 'V10  •  S'
            typeface(w,name,.309,.062,lambda a,b:(x+.027,a,b+z),'Ink',.0053)
            typeface(w,'37',.025,.024,lambda a,b:(x+.03,a+.218,b+z-.023),'Ivory',.0013)
            for s in (-1,1):
                w.disc('Security screw',(x+.027,s*.181,z),(1,0,0),.005,.004,'Satin',8,0)

    def tip(self,y,z,diameter,depth):
        w = self.w
        p = self.cap(False,y,z,depth)
        r = diameter/2
        d = V((1,y*.094,.049)).normalized()
        if self.low:
            w.disc('Exhaust',p,d,r,.034,'Ink',12,0)
            return
        w.spin('Tail pipe',p,d,[(r-.009,-.15),(r+.001,-.07),(r,.008),
                     (r-.005,.012),(r-.011,.008),(r-.009,-.03)],'Bright',30)
        w.disc('Dark ceramic',p-d*.021,d,r-.009,.005,'Ink',24,0)
        w.ring('Thermal ring',p-d*.009,d,r,.002,'Satin',26,5)

    def bumper_hatch(self):
        w = self.w
        w.bind('03  |  Rally lamps and cooling')
        self.aperture(True,0,.387,1.043,.334,rim='Blue',corners=.58)
        self.aperture(True,0,.643,.872,.092,rim='Trim',corners=.48)
        if not self.low:
            for z in steps(6,.261,.506):
                w.pipe('Heat exchanger',[self.cap(True,y,z,.014) for y in steps(12,-.435,.435)],.004,'Satin',4)
            for y in steps(28,-.45,.45):
                w.pipe('Vertical grille',[self.cap(True,y,z,.016) for z in (.292,.48)],.0025,'Trim',4)
        for s in (-1,1):
            self.aperture(True,s*.677,.348,.184,.236,rim='Blue',corners=.45,skew=.11*s)
            self.aperture(True,s*.612,.641,.386,.168,rim='Trim',corners=.47,
                          skew=.39*s,tilt=.092*s,depth=.034)
            points=[(s*.453,.662),(s*.576,.682),(s*.752,.707),(s*.791,.685),(s*.769,.596)]
            self.optical(True,points,radius=.0077,depth=.043)
            self.optical(True,[(s*.477,.577),(s*.585,.592),(s*.679,.601)],radius=.0057,depth=.041)
            if not self.low:
                for j in (0,1):
                    c = self.cap(True,s*(.554+.114*j),.629+.012*j,.029)
                    d = V((-1,s*(.2+.102*j),.075)).normalized()
                    w.disc('LED housing',c,d,.041,.018,'Satin',20,.003)
                    w.disc('LED projector',c+d*.012,d,.034,.013,'Trim',20,.002)
                    w.ring('Projector halo',c+d*.019,d,.028,.004,'Headlamp',22,5)
                    w.disc('LED lens',c+d*.02,d,.016,.005,'Headlamp',14,.002)
                # Rally auxiliary lamp pods on forged stays.
                for j in (0,1):
                    y = s*(.135+.235*j)
                    c = self.cap(True,y,.48+.021*j,.093)
                    d = V((-1,y*.265,.034)).normalized()
                    w.pipe('Pod support',[c-d*.131,c-d*.026],.026,'Trim',10)
                    w.spin('Driving lamp',c,d,[(.061,-.082),(.093,-.059),(.102,-.015),
                           (.101,.001),(.094,.012),(.087,.009),(.079,-.04)],'Trim',30)
                    w.disc('Selective lens',c+d*.006,d,.087,.009,'Bolt',26,.004)
                    w.ring('Lamp surround',c+d*.012,d,.084,.004,'Ivory',28,5)
                    a,b,_=basis(d)
                    for j0 in range(-4,5):
                        h = .078*sqrt(1-(j0/4.5)**2)
                        w.pipe('Fluted beam glass',[c+d*.012+a*(.017*j0)+b*k for k in (-h,h)],.0018,'Bright',4)
                for j in range(3):
                    z=.291+.047*j
                    w.pipe('Inlet blade',[self.cap(True,s*y,z,.017) for y in steps(4,.604,.739)],.005,'Satin',5)
            self.aperture(False,.676*s,.85,.348,.193,corners=.46,rim='Carmine',inside='Carmine',skew=.1*s)
            self.optical(False,[(s*.535,.908),(s*.717,.917),(s*.79,.885),(s*.788,.806),(s*.556,.799)],
                         'Brake',.009,.039)
            self.optical(False,[(s*.563,.85),(s*.717,.85)],'Brake',.0065,.039)
            self.aperture(False,.703*s,.429,.169,.065,rim='Carmine',inside='Carmine')
            self.tip(s*.55,.27,.112,.067)
            if not self.low:
                self.optical(False,[(s*.572,.824),(s*.704,.824)],'Accent',.004,.04)
        self.aperture(False,0,.293,1.383,.185,corners=.52)
        self.plate(.548,1.966)
        if not self.low:
            self.sill_label('S I L E X',.06,.508,.855,radius=.0056)
            self.sill_label('R 2',.044,.182,.661,radius=.0046,material='Carmine')
            for s in (-1,1):
                self.optical(True,[(s*.078,.68),(s*.03,.637),(0,.618)],'Ivory',.011,.036)
            w.pipe('Hatch seam',[self.cap(False,y,.671,.005) for y in steps(21,-.758,.758)],.004,'Trim',5)

    def bumper_super(self):
        w = self.w
        w.bind('03  |  Projection and aerodynamics')
        self.aperture(True,0,.258,.91,.182,rim='Trim',corners=.52)
        if not self.low:
            for j in range(18):
                y=(j-8.5)*.043
                w.pipe('Fins',[self.cap(True,y,z,.015) for z in (.199,.308)],.003,'Satin',4)
            for side in (-1,1):
                for j in (0,1):
                    self.optical(True,[(side*.061,.389+j*.018),(0,.356+j*.018)],'Bright',.0056,.008)
        for s in (-1,1):
            self.aperture(True,s*.663,.301,.342,.251,rim='Trim',corners=.63,skew=-.34*s,tilt=.19*s)
            self.aperture(True,s*.625,.467,.366,.099,rim='Trim',corners=.62,skew=.54*s,tilt=.237*s)
            self.optical(True,[(s*.459,.441),(s*.623,.493),(s*.796,.536),(s*.766,.487)],radius=.008)
            self.optical(True,[(s*.59,.442),(s*.743,.48)],radius=.0056)
            self.optical(True,[(s*.786,.484),(s*.817,.395),(s*.818,.251)],radius=.006)
            if not self.low:
                for j in (0,1,2):
                    y = .569+.056*j
                    c = self.cap(True,s*y,.46+.014*j,.044)
                    d = V((-1,.32*s,.074)).normalized()
                    w.disc('Projector',c,d,.021,.014,'Bright',16,.002)
                    w.disc('LED core',c+d*.008,d,.015,.008,'Headlamp',14,.002)
                for j in (0,1):
                    ps = [self.cap(True,s*y,.232+.062*j+.185*(y-.66),.016) for y in steps(9,.539,.795)]
                    w.pipe('Brake duct vane',ps,.009,'Satin',6)
                # Swept carbon flics at each bumper corner.
                for j in (0,1):
                    arr = [self.cap(True,s*y,.175+j*.054+.07*(y-.646),.062) for y in steps(6,.654,.856)]
                    w.grid('Dive plane',[arr,[p+V((.129,-s*.024,.011)) for p in arr]],'Trim',invert=s<0)
                    w.pipe('Dive plane edge',arr,.003,'Satin')
        self.aperture(False,0,.671,1.781,.216,rim='Trim',corners=.41,depth=.034)
        self.aperture(False,0,.324,1.682,.254,rim='Trim',corners=.66,depth=.034)
        for s in (-1,1):
            self.optical(False,[(s*.049,.731),(s*.309,.726),(s*.644,.727),(s*.839,.74),
                         (s*.79,.691),(s*.595,.662)],'Brake',.009,.044)
            self.optical(False,[(s*.518,.698),(s*.765,.708)],'Brake',.0048,.043)
            for j in (0,1):
                self.tip(s*(.513+.144*j),.343,.13,.076)
            if not self.low:
                for j in range(6):
                    y=.298+.066*j
                    self.optical(False,[(s*y,.592),(s*(y+.047),.643)],'Satin',.0036,.021)
                for j in (0,1,2):
                    y = s*(.202+j*.229)
                    w.prism('Extractor vane',[(1.917,y,.148),(2.283,y,.236),(2.299,y,.102),(2.081,y,.095)],
                             (0,.013,0),'Trim',.004)
        self.plate(.358,2.273)
        if not self.low:
            self.sill_label('S I L L A G E',.039,.44,.642,depth=.035,radius=.0034)
            self.sill_label('V 10',.037,.157,.532,depth=.009,radius=.0031)
            for j in (0,1):
                for s in (-1,1):
                    self.optical(False,[(s*.046,.769-.019*j),(0,.742-.019*j)],'Bright',.005,.046)

    def rive_trim(self):
        w = self.w
        w.bind('03  |  RIVE styling cues')
        self.aperture(True,0,.311,1.05,.211)
        self.aperture(False,0,.543,1.582,.283)
        for s in (-1,1):
            c = self.cap(True,s*.677,.517,.019)
            d = V((-1,s*.358,.26)).normalized()
            w.disc('Headlamp',c,d,.13,.03,'Trim',18,0)
            w.ring('Halo',c+d*.019,d,.107,.009,'Headlamp',18,4)
            for j in (0,1):
                y=s*(.483+j*.216)
                p = self.cap(False,y,.55,.045)
                w.disc('Tail',p,(1,0,0),.097,.041,'Carmine',14,0)
                w.ring('Stop',p+V((.025,0,0)),(1,0,0),.076,.009,'Brake',14,4)
            for start,end in ((self.f,self.a),(self.b,self.r)):
                w.grid('Tapes',[[self.top(x,s*y/self.body(x)[0],.007) for y in (.016,.109)]
                                for x in steps(6,start,end)],'Ivory',invert=s<0)
            w.grid('Roof stripe',[[self.screen(x,s*y/self.roof(x)[1],.008) for y in (.016,.109)]
                                   for x in steps(5,self.c,self.d)],'Ivory',invert=s<0)
            for f,z0,x in ((True,.37,self.f),(False,.69,self.r)):
                w.grid('Tail stripe',[[self.cap(f,s*y,z,.006) for y in (.016,.109)]
                           for z in (z0,self.top(x,.08).z)],'Ivory',invert=(s>0)!=f)
            w.patch('Roundel',[self.side(-.109+.196*cos(t),.464+.196*sin(t),s,.012)
                           for t in angles(24)],'Ivory',self.side(-.109,.464,s,.019),invert=s>0)
            typeface(w,'37',.232,.149,lambda u,v:self.side(-.109-s*u,.464+v,s,.032),'Blue',.014)

    def paint_hatch(self):
        w = self.w
        w.bind('04  |  Val de Loire livery')
        for s in (-1,1):
            # Tricolour graphic on the hood, over the windscreen and roof.
            for u0,u1,material in [(.054,.326,'Blue'),(.371,.477,'Accent')]:
                w.grid('Bonnet flash',[[self.top(x,s*(u+.092*ease((x-self.f)/(self.a-self.f))),.005)
                        for u in steps(2 if self.low else 5,u0,u1)] for x in steps(8 if self.low else 20,self.f,self.a)],
                       material,invert=s<0)
                w.grid('Roof flash',[[self.screen(x,s*u,.004) for u in (u0,u1)] for x in steps(7,self.c,self.d)],
                       material,invert=s<0)
            for z0,z1,material in [(0,.062,'Accent'),(.077,.211,'Blue'),(.229,.267,'Accent')]:
                # Rising rear quarter graphics wrap the flare.
                def graphic(u,v):
                    offset = mix(z0,z1,v)
                    x = mix(.169,.978,u)-.521*offset
                    z = .226+u*.453+offset
                    return self.side(x,z,s,.009)
                w.grid('Rear quarter sweep',[[graphic(u,v) for v in steps(2 if self.low else 6)]
                            for u in steps(7 if self.low else 21)],material,invert=s>0)
            w.grid('Number panel',[[self.side(x,z,s,.006) for x in steps(5,-.515,-.067)]
                      for z in steps(6,.403,.788)],'Ivory',invert=s<0)
            w.grid('Race band',[[self.side(x,z,s,.009) for x in steps(5,-.515,-.067)]
                      for z in (.737,.794)],'Blue',invert=s<0)
            typeface(w,'14',.289,.224,lambda u,v:self.side(-.293-s*(u+.09*v),.565+v,s,.016),'Blue',.021)
            if not self.low:
                typeface(w,'S I L E X',.34,.028,lambda u,v:self.side(-.293-s*u,.767+v,s,.014),'Ivory',.0026)
                typeface(w,'R 2',.187,.045,lambda u,v:self.side(-.684-s*u,.584+v,s,.009),'Blue',.0042)
                w.pipe('Door border',[self.side(x,z,s,.003) for x,z in curve([
                    (-.746,.889),(-.783,.729),(-.815,.374),(-.748,.294),(-.202,.27),
                    (.275,.286),(.382,.354),(.405,.619),(.459,.934)],5)],.004,'Trim')
                w.pipe('Rally handle',[self.side(x,.796+.01*sin(pi*t/3),s,.018)
                      for t,x in enumerate((.17,.213,.286,.315))],.012,'Trim',8)
                w.pipe('Driver window slide',[self.lateral(x,t,s,.011) for x,t in
                     [(.003,.186),(.003,.596),(.231,.596),(.231,.186),(.003,.186)]],.0042,'Trim')
                w.pipe('Hood shut',[self.top(x,s*(.617+.08*t),.005)
                      for t,x in zip(steps(20),steps(20,-1.993,-.975))],.0035,'Trim')
                for j in range(4):
                    x=-1.613+j*.068
                    w.grid('Louvred panel',[[self.top(x+dx,s*u,h) for u in steps(5,.502,.646)]
                                for dx,h in ((-.019,.005),(.011,.026),(.024,.002))],'Trim',invert=s<0)
                for x in (-1.809,-1.089):
                    p = self.top(x,s*.681,.009)
                    w.disc('Quick-release',p,(0,0,1),.027,.007,'Satin',16,.001)
                    w.ring('Bonnet lock',p+V((0,0,.004)),(0,0,1),.018,.0025,'Bright',14,4)
                for x,r,opening,track,width in self.axles:
                    w.prism('Mud flap',[(x+opening+.027,s*y,z) for y,z in
                        [(.68,.289),(.9,.298),(.944,.078),(.701,.085)]],(.009,0,0),'Trim',.002)
        w.box('Roof snorkel',(.174,0,1.468),(.368,.488,.118),'Blue',.053,(0,.075,0),4)
        w.box('Air scoop mouth',(-.009,0,1.49),(.024,.392,.052),'Ink',.011,(0,.075,0))
        w.box('Roof spoiler',(1.614,0,1.439),(.301,1.57,.055),'Blue',.017,(0,-.074,0))
        for s in (-1,1):
            w.prism('Spoiler end plate',[(x,s*.748,z) for x,z in
                    [(1.33,1.406),(1.571,1.496),(1.793,1.488),(1.755,1.36),(1.472,1.341)]],
                    (0,.023*s,0),'Accent',.007,2)
            w.box('Spoiler post',(1.556,s*.445,1.377),(.115,.046,.138),'Trim',.011,(0,-.36,0))
        if not self.low:
            w.pipe('Aerial',[(.873,0,1.471),(.924,0,1.551),(1.026,0,1.773)],[.016,.005,.002],'Trim')
            w.pipe('Roof lamp',[self.screen(self.d+.075,u,.014) for u in steps(12,-.283,.283)],.009,'Brake')

    def trim_super(self):
        w = self.w
        w.bind('04  |  Carbon ducts and engine cover')
        for s in (-1,1):
            center=V((.646,.511))
            outline = [(.39,.331),(.395,.424),(.465,.581),(.581,.688),
                       (.811,.748),(.948,.717),(.924,.619),(.838,.463),(.768,.301),(.594,.279)]
            points = [V(p) for p in outline] if self.low else curve(outline,4,True)
            def lift(f,off):
                return [self.side(*center.lerp(p,f),s,off) for p in points]
            if self.low:
                w.patch('Ram air',lift(1,.018),'Trim',self.side(*center,s,.027),invert=s<0)
            else:
                w.grid('Duct inner', [lift(t,.008) for t in steps(5,.001,.975)],'Ink',True,invert=s<0)
                w.grid('Return edge',[lift(.973,.009),lift(.996,.049)],'Trim',True,invert=s<0)
                w.grid('Scallop',[lift(t,o) for t,o in [(1,.05),(1.035,.051),(1.085,.042),(1.16,.001)]],
                       'Paint',True,invert=s<0)
                w.pipe('Carbon lip',lift(.997,.051),.006,'Trim',6,True)
                for j in range(4):
                    z=.36+j*.073
                    w.pipe('Duct wing',[self.side(x,z+(x-.553)*.14,s,.027)
                        for x in steps(8,.469+j*.006,.752+j*.027)],.0065,'Satin')
                w.pipe('Scissor door shut',[self.side(x,z,s,.004) for x,z in curve([
                    (-.746,.723),(-.831,.649),(-.876,.466),(-.824,.28),(-.54,.222),(.115,.225),
                    (.247,.286),(.291,.48),(.397,.648),(.496,.741)],4)],.0036,'Trim')
                w.pipe('Flush latch',[self.side(x,.648+.032*t,s,.009)
                      for t,x in zip(steps(6),steps(6,.169,.323))],.009,'Satin')
                w.pipe('Hood gap',[self.top(x,s*(.442+.126*t),.006)
                           for x,t in zip(steps(24,-2.16,-1.06),steps(24))],.0035,'Trim')
                for j in range(5):
                    x=-1.574+j*.078
                    w.grid('Front arch exhaust',[[self.top(x+u,s*y,h) for y in steps(6,.65,.809)]
                            for u,h in ((-.027,.004),(.012,.017),(.03,.003))],'Trim',invert=s<0)
                # Sculpted flying buttress over each intake.
                upper = [self.screen(x,s,.012) for x in steps(17,.535,1.532)]
                lower = [self.top(x,s*.918,.006) for x in steps(17,.572,1.645)]
                mid = [a.lerp(b,.42)+V((.03,s*.026,.057*sin(pi*j/17)))
                                     for j,(a,b) in enumerate(zip(upper,lower))]
                w.grid('Flying buttress',[upper,mid,lower],'Paint',invert=s>0)
                w.pipe('Buttress spine',mid,.007,'Paint')
                w.pipe('Quarter ridge',[self.side(x,self.body(x)[2]-.107,s,.002)
                                          for x in steps(12,1.79,2.165)],.004,'Satin')
        for j in range(4 if self.low else 8):
            x = mix(1.605,2.02,j/(3 if self.low else 7))
            w.grid('Engine louvre',[[self.top(x+u,t,h) for t in steps(6 if self.low else 16,-.536,.536)]
                   for u,h in [(-.023,.008),(.004,.033),(.029,.012)]],'Trim')
        w.pipe('Trailing blade',[self.top(2.19,u,.026) for u in steps(9 if self.low else 28,-.824,.824)],
               .019,'Trim',6)
        if not self.low:
            w.pipe('Aero trim',[self.top(2.204,u,.035) for u in steps(26,-.798,.798)],.004,'Satin')

    def cabin(self):
        if self.low:
            return
        w,h = self.w,self.hatch
        w.bind('06  |  Interior')
        zseat = .568 if h else .404
        xseat = .154 if h else .148
        z = .873 if h else .721
        lateral = .358 if h else .352
        cx = -.149 if h else -.091
        tilt = .323 if h else .35
        axis = V((1,0,tilt)).normalized()
        shaft = V((cx,-lateral,z))
        w.box('Interior floor',(.039,0,zseat-.143),(1.542,1.338,.171),'Ink',.052)
        w.box('Parcel shelf',(.945,0,z+.014),(.676,1.293,.106),'Liner',.039)
        w.box('Dashboard',(cx-.371,0,z+.009),(.434,1.492,.177),'Liner',.063,(0,-.062,0),4)
        w.box('Instrument hood',(cx-.229,-lateral,z+.072),(.223,.487,.155),'Trim',.044,(0,-.135,0),3)
        w.box('Digital cluster',(cx-.116,-lateral,z+.068),(.033,.444,.143),'Ink',.014,(0,-atan(tilt),0))
        w.box('Pairing rail',(cx-.138,.246,z+.011),(.034,.785,.013),'Accent',.005)
        w.box('Centre tunnel',(.049,0,zseat+.043),(1.187,.221,.208),'Trim',.031)
        w.pipe('Shift lever',[(.044,0,zseat+.105),(.01,0,zseat+.275)],.012,'Satin',9)
        w.egg('Knob',(.01,0,zseat+.272),(.029,.029,.037),'Trim',14,7)
        for j in range(4):
            w.box('Accessory switch',(-.114+j*.039,0,zseat+.152),(.028,.046,.013),'Satin',.003)
        for s in (-1,1):
            y=lateral*s
            w.box('Inner door panel',(.024,.698*s,zseat+.128),(1.322,.14,.369),'Liner',.052)
            w.box('Door pull',(.134,.627*s,zseat+.198),(.426,.061,.041),'Trim',.011)
            w.pipe('Door inlay',[(-.354,s*.634,zseat+.283),(.276,s*.634,zseat+.289),(.518,s*.634,zseat+.313)],.008,'Accent')
            w.box('Seat pan',(xseat,y,zseat-.021),(.488,.443,.104),'Liner',.049,(0,.074,0),4)
            w.box('Shell',(xseat+.235,y,zseat+.242),(.111,.439,.548),'Trim',.051,(0,.254,0),4)
            w.box('Seat rest',(xseat+.284,y,zseat+.571),(.126,.291,.212),'Liner',.053,(0,.192,0),4)
            for j in (-1,1):
                w.box('Bolster',(xseat+.163,y+j*.169,zseat+.244),(.136,.102,.456),'Liner',.039,(0,.251,0),3)
                w.pipe('Seat piping',[(xseat+.036+.147*t,y+j*.161,zseat+.042+.42*t)
                             for t in steps(8)],.005,'Accent')
                w.box('Belt slot',(xseat+.218,y+j*.066,zseat+.493),(.014,.092,.032),'Ink',.007)
            for j in range(5):
                w.box('Lumbar pad',(xseat+.103+j*.021,y,zseat+.082+j*.078),
                      (.064,.264,.076),'Liner',.023,(0,.257,0),3)
            if h:
                w.pipe('Half cage',[(-.672,s*.63,.417),(-.637,s*.649,.913),(-.134,s*.577,1.338),
                      (.874,s*.594,1.346),(1.015,s*.615,.492)],.024,'Blue',10)
                w.pipe('Diagonal stay',[(.921,s*.605,.519),(.903,-s*.598,1.321)],.021,'Blue',10)
        w.pipe('Steering shaft',[shaft,shaft-axis*.255],.029,'Trim',12)
        wheel = w.pivot('Handwheel',shaft)
        wheel['tilt'] = tilt
        w.bind('07  |  Controls','Handwheel')
        a,b,d = basis(axis)
        r = .167 if h else .149
        w.ring('Alcantara grip',shaft,d,r,.017,'Liner',44,9)
        w.ring('Inner stitching',shaft+d*.013,d,r-.008,.0018,'Accent',40,4)
        w.disc('Airbag',shaft,d,.052,.045,'Trim',28,.005)
        w.ring('Horn accent',shaft+d*.024,d,.044,.0025,'Satin',28,5)
        for t in (0,pi,-pi*.5):
            spoke = [shaft+(a*cos(t)+b*sin(t))*q+(b*cos(t)-a*sin(t))*v
                       for q,v in [(.031,-.023),(.13,-.014),(r,.021),(r,.024),(.032,.025)]]
            w.prism('Steering spoke',spoke,d*.009,'Satin',.004,2)
        for s in (-1,1):
            w.pipe('Hand wheel badge',[shaft+d*.024+a*(s*u)+b*v for u,v in ((.024,.01),(0,-.014))],.003,'Accent')
        w.pipe('Index stripe',[shaft+b*r+a*q for q in (-.011,.011)],.018,'Accent',9)

    def generate(self):
        self.skin()
        self.canopy()
        if self.hatch:
            self.bumper_hatch()
            self.paint_hatch()
        elif self.rive:
            self.rive_trim()
        else:
            self.bumper_super()
            self.trim_super()
        self.cabin()
        self.wheels()
        stem = 'vehicle_'+self.model+('_lod' if self.low else '')
        stats = self.w.export(stem)
        if not self.low:
            self.w.save(stem)
        return stats


if __name__ == '__main__':
    options = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for key in ('hatch','super','rive'):
        if options and key not in options and 'low' not in options and 'high' not in options:
            continue
        if key!='rive' and 'low' not in options:
            Car(key).generate()
        if 'high' not in options:
            Car(key,True).generate()
