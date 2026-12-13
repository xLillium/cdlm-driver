"""Lofted exterior and running gear for the SILEX R2 and SILLAGE V10.

Station dimensions are measured in metres. The final profile is the distant
traffic proxy of the supplied RIVE, whose full-resolution master stays intact.
"""
from vehicle_tools import *
from math import *
from bisect import bisect_right


class StationLine:
    """Monotonic cubic interpolation with independently limited slopes."""
    def __init__(self,stations):
        x,*values = zip(*stations)
        self.x, self.values, self.grad = x, values, []
        for col in values:
            slopes = [(col[i+1]-col[i])/(x[i+1]-x[i]) for i in range(len(x)-1)]
            self.grad.append([slopes[0]] + [
                (2*a*b/(a+b) if a*b>0 else 0) for a,b in zip(slopes,slopes[1:])] + [slopes[-1]])

    def __call__(self,x):
        i = clamp(bisect_right(self.x,x)-1,0,len(self.x)-2)
        h = self.x[i+1]-self.x[i]
        t = clamp((x-self.x[i])/h)
        return tuple(mix(col[i],col[i+1],ease(t))+h*t*(1-t)*mix(gr[i],-gr[i+1],t)
                     for col,gr in zip(self.values,self.grad))


PROFILES = {
    'hatch':{
        'name':'SILEX R2',
        'color':0xE7E9E8,
        # Body stations: length, half-width, bonnet height, wing crest
        'body':[
            (-2.046,.825,.696,.772),(-1.973,.879,.76,.811),(-1.78,.906,.8,.854),
            (-1.29,.94,.851,.904),(-1.02,.92,.897,.917),(-.661,.887,.914,.918),
            (-.13,.873,.928,.935),(.399,.873,.94,.955),(.784,.905,.967,.989),
            (1.281,.945,1.008,1.021),(1.602,.923,1.032,1.049),(1.96,.882,1.038,1.063)],
        # Canopy: length, centre height, edge width, fall, screen curvature
        'roof':[
            (-1.002,.906,.735,.003,.198),(-.81,1.022,.706,.027,.169),(-.333,1.353,.658,.044,.089),
            (-.184,1.415,.649,.048,.077),(.146,1.458,.652,.055,.047),(.692,1.469,.665,.049,-.003),
            (1.245,1.458,.685,.052,-.057),(1.478,1.424,.699,.053,-.073),(1.698,1.25,.737,.05,-.092),
            (1.902,1.042,.742,-.013,-.118)],
        'header':(-.227,1.442), 'pillar':(.516,1.569,.191),
        'axles':[(-1.25,.323,.379,.798,.211),(1.25,.323,.379,.798,.211)],
        'mirror':(-.511,1.003,1.03), 'sill':.168, 'bumper':(.139,.102),
    },
    'super':{
        'name':'SILLAGE V10',
        'color':0xF35818,
        'body':[
            (-2.318,.881,.444,.586),(-2.127,.954,.516,.712),(-1.83,.994,.582,.789),
            (-1.399,1.009,.633,.848),(-1.151,.99,.669,.827),(-.863,.95,.695,.771),
            (-.384,.908,.721,.759),(.06,.9,.737,.785),(.52,.933,.768,.831),
            (.896,.998,.803,.886),(1.438,1.02,.831,.924),(1.772,1.009,.827,.91),
            (2.062,.968,.812,.874),(2.224,.936,.845,.869)],
        'roof':[
            (-1.141,.674,.756,-.085,.234),(-.898,.816,.698,-.014,.197),
            (-.416,1.076,.618,.035,.108),(-.18,1.166,.581,.055,.062),
            (.083,1.197,.562,.058,.02),(.31,1.193,.569,.055,-.019),
            (.589,1.156,.598,.049,-.066),(.937,1.03,.638,.035,-.106),
            (1.306,.893,.705,-.008,-.15),(1.544,.838,.745,-.047,-.177)],
        'header':(-.174,.511), 'pillar':(.519,.86,.27),
        'axles':[(-1.375,.345,.382,.852,.238),(1.375,.363,.399,.854,.29)],
        'mirror':(-.419,1.055,.884), 'sill':.122, 'bumper':(.211,.154),
    },
    'rive':{
        'name':'RIVE 37 GT | LOD',
        'color':0x146768,
        'body':[
            (-2.205,.861,.495,.645),(-1.993,.921,.57,.754),(-1.32,.957,.645,.874),
            (-.816,.911,.69,.828),(-.264,.865,.746,.755),(.422,.898,.767,.79),
            (1.296,.986,.802,.913),(1.738,.952,.79,.876),(2.13,.892,.834,.852)],
        'roof':[
            (-.912,.684,.682,-.058,.257),(-.436,1.024,.613,.026,.13),
            (-.092,1.223,.575,.056,.075),(.298,1.262,.566,.063,0),
            (.708,1.217,.582,.056,-.06),(1.17,1.035,.635,.003,-.13),
            (1.64,.794,.71,-.049,-.21)],
        'header':(-.092,.708), 'pillar':(.653,1.13,.35),
        'axles':[(-1.322,.345,.383,.797,.237),(1.291,.361,.403,.82,.271)],
        'mirror':(-.435,.961,.857),'sill':.151,'bumper':(.181,.133),
    },
}

class Coach:
    def __init__(self,model,low=False):
        self.model = model
        self.low = low
        self.hatch = model=='hatch'
        self.rive = model=='rive'
        self.traffic = model in ('traffic','van','estate','city')
        assert not self.rive or low
        cfg = self.cfg = PROFILES[model]
        self.w = w = Forge(cfg['name'],low)
        w.cap_tubes=self.traffic
        self.body = StationLine(cfg['body'])
        self.roof = StationLine(cfg['roof'])
        self.f, self.r = self.body.x[0],self.body.x[-1]
        self.a, self.b = self.roof.x[0],self.roof.x[-1]
        self.c, self.d = cfg['header']
        self.sill = cfg['sill']
        self.axles = cfg['axles']
        self.stations = self.ribs()
        self.palette()
        w.pivots['Chassis']['model'] = cfg['name']
        w.pivots['Chassis']['wheelbase'] = self.axles[1][0]-self.axles[0][0]
        w.pivots['Chassis']['forward'] = '-X'

    def palette(self):
        w = self.w
        w.paint('VertexCoach',0xFFFFFF,.28,.35)
        w.paint('Paint',self.cfg['color'],.40 if self.hatch else .53,.215,.62)
        w.paint('Headlamp',0xEFEECD if self.rive or self.model=='city' else 0xD8F3FF,.06,.2,.24,1.)
        w.paint('Brake',0xFF170B,.1,.21,.24,.63)
        w.paint('Glass',0x26373E if self.low else 0xB8D7DA,.6 if self.low else .05,.085,.12,
                compact='VertexCoach')
        w.paint('Rubber',0x181B20,.015,.61,compact='VertexCoach')
        w.paint('Ink',0x080D11,.01,.68,compact='VertexCoach')
        w.paint('Trim',0x161C23,.35,.29,.12,compact='VertexCoach')
        w.paint('Satin',0x687078,.81,.32,compact='VertexCoach')
        w.paint('Bright',0xC7D0D6,.9,.17,.12,compact='VertexCoach')
        w.paint('Carmine',0x9E0610,.22,.21,.4,compact='VertexCoach')
        w.paint('Ivory',0xF1EBDD,.08,.28,.15,compact='VertexCoach')
        w.paint('Blue',0x102F5C,.38,.28,.27,compact='VertexCoach')
        w.paint('Accent',0xF34631 if self.hatch else 0xFA973A,.29,.25,.3,compact='VertexCoach')
        w.paint('Liner',0x272D35,.075,.68,compact='VertexCoach')
        w.paint('Wheel',0xEEECE1 if self.hatch else 0xC9964E if self.rive else 0xA8A9AE if self.traffic else 0x434449,
                .46 if self.hatch else .78,.24,.21,compact='VertexCoach')
        w.paint('Bolt',0xB88642,.7,.25,.2,compact='VertexCoach')

    def ribs(self):
        points = set(steps(19 if self.low else 62,self.f,self.r))
        points.update([self.a+.178,self.b-.19])
        points.update(self.body.x)
        for x,r,opening,_,_ in self.axles:
            points = {z for z in points if abs(z-x)>opening+.018}
            for h in steps(11 if self.low else 26,0,pi):
                points.add(x-opening*cos(h))
            for side in (-1,1):
                points.add(x+side*(opening+.012))
        return sorted(points)

    def longitudinal(self,x,y,z):
        near = ease(1-(x-self.f)/.525)
        far = ease(1-(self.r-x)/.412)
        a = abs(y)/.9
        front,rear = self.cfg['bumper']
        return x + near*(front*a**3.25 + .22*(z-.37)**2) - far*(rear*a**3.2 + .13*(z-.57)**2)

    def top(self,x,u,offset=0):
        width,center,wing = self.body(x)
        y = width*u
        t = abs(u)
        rise = ease((t-.404)/.457)
        z = mix(center,wing,rise) + .008*(1-rise)*(1-t**2)
        if self.model=='super':
            z -= .018*exp(-((t-.462)/.172)**2)
        return V((self.longitudinal(x,y,z),y,z+offset))

    def side(self,x,z,s,off=0):
        width,_,wing = self.body(x)
        a = clamp((wing-.054-z)/(wing-.054-self.sill))
        mid = .018 if self.hatch else .038
        y = width-.053*a*a-mid*exp(-((a-.72)/.18)**2)+.006*exp(-((a-.21)/.1)**2)
        if z>wing-.052:
            q = clamp(1-(wing-z)/.052)
            y -= .139*width*(1-sqrt(1-q*q))
        return V((self.longitudinal(x,y,z),s*(y+off),z))

    def lower(self,x):
        for pos,r,opening,_,_ in self.axles:
            if abs(x-pos)<=opening+.000001:
                return r + sqrt(max(0,opening**2-(x-pos)**2))
        return self.sill

    def skin(self):
        w, low = self.w,self.low
        w.bind('01  |  Formed outer panels')
        seam = [0,.45,.695] if low else [.69*j/10 for j in range(11)]
        for s in (-1,1):
            exterior = []
            for x in self.stations:
                _,_,wing = self.body(x)
                step = [self.top(x,s*u) for u in ([seam[-1],.861] if low else [seam[-1],.76,.803,.838,.861])]
                for v in steps(2 if low else 5,0,pi/2)[1:]:
                    step.append(self.side(x,wing-.052*(1-cos(v)),s))
                for v in steps(3 if low else 8)[1:]:
                    step.append(self.side(x,mix(wing-.052,self.lower(x),v),s))
                exterior.append(step)
            w.grid('Rear haunch and front wing',exterior,'Paint',invert=s<0)
            # The glasshouse is hollow. The hood and deck continue just
            # underneath the screen seals, keeping the driver opening clear.
            for end in (-1,1):
                cut = self.a+.16 if end==-1 else self.b-.17
                strip = [x for x in self.stations if (x-cut)*end>0]
                strip = sorted(strip+[cut])
                w.grid('Bonnet' if end<0 else 'Deck',
                     [[self.top(x,s*u) for u in seam] for x in strip],'Paint',invert=s<0)
            edge = [row[-1] for row in exterior]
            folds = [[p+V((0,-s*d,-q)) for p in edge] for d,q in [(0,0),(.026,.006),(.235,.012)]]
            if not low:
                w.grid('Return hem',folds[:2],'Paint',invert=s<0)
                w.grid('Wheel well',folds[1:],'Ink',invert=s<0)
            else:
                w.grid('Wheel well',[folds[0],folds[2]],'Ink',invert=s<0)
            for x,r,opening,y,width in self.axles:
                if low:
                    if self.traffic:
                        arc = [p for p,station in zip(folds[2],self.stations) if abs(station-x)<opening+.016]
                        w.patch('Closed wheel housing',arc,'Ink',(x,(y-.178)*s,r-.052),invert=s>0)
                    continue
                arc = steps(30,0,pi)
                points = [self.side(x+opening*cos(t),r+opening*sin(t),s,.001) for t in arc]
                if self.hatch:
                    rows = [[self.side(x+(opening+d)*cos(t),r+(opening+d)*sin(t),s,o)
                             for t in arc] for d,o in [(0,.001),(.009,.013),(.037,.013),(.061,-.001)]]
                    w.grid('Rolled arch extension',rows,'Paint',invert=s>0)
                    for i in (2,7,12,18,23,28):
                        w.disc('Arch rivet',rows[2][i],(0,s,0),.005,.004,'Satin',8,0)
                w.pipe('Wheel arch guard',points,.008 if self.hatch else .004,'Trim' if self.hatch else 'Paint')
                w.disc('Inner tub',(x,s*(y-width*.64),r),(0,1,0),r-.019,.019,'Ink',24,0)
            # Threshold and pressed sill.
            xf = self.axles[0][0]+self.axles[0][2]+.018
            xr = self.axles[1][0]-self.axles[1][2]-.018
            rail = [(xf+.017,self.sill+.054),(xf,self.sill-.021),
                    (xr,self.sill-.021),(xr-.008,self.sill+.115),(xr-.263,self.sill+.042)]
            sill_y = self.body(0)[0]-.03 if self.traffic else .862 if self.hatch else .906
            w.prism('Lower sill',[(x,s*sill_y,z) for x,z in rail],
                    (0,-s*.198,0),'Blue' if self.hatch else 'Trim',.007,2)
            if not low:
                w.pipe('Rocker brightwork',[(x,s*(.867 if self.hatch else .911),self.sill-.012+
                       .024*ease((x-xr+.28)/.26)) for x in steps(14,xf+.014,xr-.018)],.005,
                       'Accent' if self.hatch else 'Satin')
        w.box('Flat floor',((self.f+self.r)*.5,0,self.sill+.003),(self.r-self.f-.31,1.38,.056),'Ink',.021)
        for front,x in ((True,self.f),(False,self.r)):
            # Reuse the exact upper edge of the loft. Interpolating a second
            # outline here leaves slivers of daylight next to the lamps.
            wing = self.body(x)[2]
            half = [self.top(x,u) for u in seam + ([.861] if low else [.76,.803,.838,.861])]
            for v in steps(2 if low else 5,0,pi/2)[1:]:
                half.append(self.side(x,wing-.052*(1-cos(v)),1))
            profile = [V((p.x,-p.y,p.z)) for p in reversed(half)] + half[1:]
            rows = []
            for t in steps(3 if low else 8):
                ratio = self.side(x,mix(self.sill,wing-.052,t),1).y/half[-1].y
                rows.append([self.cap(front,p.y*ratio,mix(self.sill,p.z,t)) for p in profile])
            w.grid('Fascia',rows,'Paint',invert=not front)
            if not low:
                outer = [self.cap(front,y,self.sill+.002,.070-.043*(abs(y)/.869)**3)
                         for y in steps(24,-.846,.846)]
                z = self.sill+.002
                t = x+(.404 if front else -.417)
                w.prism('Aero lip',outer+[(t,.758,z),(t,-.758,z)],(0,0,-.041),'Trim',.009)
                w.pipe('Wind splitter',outer,.005,'Accent' if self.hatch else 'Satin')

    def cap(self,front,y,z,offset=0):
        x = self.f if front else self.r
        return V((self.longitudinal(x,y,z)+(-offset if front else offset),y,z))

    def screen(self,x,u,off=0):
        center,width,drop,warp = self.roof(x)
        return V((x+warp*abs(u)**2.4,width*u,center-drop*abs(u)**2.24+off))

    def lateral(self,x,t,s,off=0):
        p = self.screen(x,s)
        foot = self.top(p.x,s*.818,-.008)
        return foot.lerp(p,t)+V((0,s*(off+.017*sin(t*pi)),.006*sin(t*pi)))

    def canopy(self):
        w,low = self.w,self.low
        w.bind('02  |  Glasshouse')
        for start,end,mat in [(self.a,self.c,'Glass'),(self.c,self.d,'Trim' if self.model=='super' else 'Paint'),
                              (self.d,self.b,'Glass')]:
            rows = [[self.screen(x,u) for u in steps(8 if low else 22,-1,1)]
                    for x in steps(4 if low else 13,start,end)]
            w.grid('Canopy skin',rows,mat)
            if not low and start==self.c:
                w.grid('Headliner',[[p+V((0,0,-.013)) for p in row] for row in rows],'Liner',invert=True)
            if not low and mat=='Glass':
                for edge in (rows[0],rows[-1]):
                    w.pipe('Glazing seal',edge,.013,'Trim')
        for s in (-1,1):
            post,end,taper = self.cfg['pillar']
            split = lambda v:end-taper*v
            for corner in (False,True):
                samples = steps(5 if low else 23)
                if self.model=='van' and corner:
                    samples = sorted(set(steps(10)+[.933,.948,.962,.974,.982,.989,.995]))
                elif self.traffic and not corner:
                    # Preserve the screen header in the side silhouette too.
                    samples = sorted(set(samples+[(x-self.a)/(split(1)-self.a)
                        for x in self.roof.x if self.a < x < split(1)]))
                glass = [[self.lateral(mix(split(t) if corner else self.a,
                          self.b if corner else split(t),u),t,s) for t in steps(3 if low else 7)]
                         for u in samples]
                w.grid('Quarter panel' if corner else 'Side glass',glass,'Paint' if corner else 'Glass',invert=s>0)
            rest = self.roof.x if self.traffic else ()
            rail = [self.screen(x,s) for x in sorted(set(steps(10 if low else 38,self.a,self.b)+list(rest)))]
            w.pipe('A pillar and roof side rail',rail,.024 if low else .022,
                   'Trim' if self.model=='super' else 'Paint',5 if low else 8)
            if not low:
                w.pipe('Screen reveal',[p+V((0,.012*s,-.011)) for p in rail],.012,'Trim')
                w.pipe('Roof edge piping',[p+V((0,.017*s,.014)) for p in rail],.004,
                       'Satin' if self.hatch else 'Paint')
            for fn,r,mat in [(lambda v:post+.012*v,.029 if self.hatch else .016,'Trim'),
                              (split,.024,'Trim')]:
                ps = [self.lateral(fn(v),v,s,.002) for v in steps(3 if low else 9)]
                w.pipe('Side frame',ps,r,mat,6)
            lower = [self.lateral(x,.019,s,.007) for x in steps(8 if low else 32,self.a,end)]
            w.pipe('Door window seal',lower,.016,'Trim',5)
            if not low:
                w.pipe('Window seal lip',[p+V((0,s*.01,.011)) for p in lower],.004,'Satin')
                p = [self.screen(self.a+.068+.029*t,s*t,.018) for t in steps(12,.07,.87)]
                w.pipe('Wiper blade',p,.009,'Trim')
                w.pipe('Wiper backing',[q+V((0,0,.006)) for q in p],.004,'Satin')
                w.pipe('Wiper arm',[self.screen(self.a+.014,s*.145,.01),p[3]+V((0,0,.013)),
                        p[6]+V((0,0,.012))],.006,'Trim')
            # Mirror carrier. A UV-mapped silvered screen is added at run time.
            x,y,z = self.cfg['mirror']
            anchor = self.lateral(x-.04,.075,s,.002)
            w.pipe('Mirror stalk',[anchor,(x-.03,s*(y-.084),z-.06),(x,s*y,z)],.018,'Trim',7)
            w.egg('Aero mirror pod',(x,s*y,z),(.105,.108,.063 if self.hatch else .048),
                  'Accent' if self.hatch else 'Paint',10 if low else 20,5 if low else 9,exponent=.78)
            if not low:
                w.pipe('Mirror repeater',[(x-.082,s*(y+.057),z-.005),(x-.039,s*(y+.101),z),
                       (x+.014,s*(y+.106),z+.003)],.004,'Headlamp')

    def wheels(self):
        w,low = self.w,self.low
        for i,(x,r,o,track,width) in enumerate(self.axles):
            for s in (-1,1):
                tag = ('F' if i==0 else 'R')+('L' if s==-1 else 'R')
                origin = V((x,s*track,r))
                axis = V((0,s,0))
                parent = 'Chassis'
                if i==0:
                    parent='Steer_'+tag
                    w.pivot(parent,origin)
                wheel = 'Wheel_'+tag
                w.pivot(wheel,origin,parent)['radius_m']=r
                w.bind('05  |  '+tag,wheel)
                rim = (.587 if self.model=='city' else .705 if self.model=='estate'
                       else .659 if self.hatch or self.traffic else .732 if self.rive else .749)*r
                h = .5*width
                if low:
                    w.spin('Radial',origin,axis,[(rim,h),(r-.018,h),(r,h*.8),(r,-h*.8),(r-.023,-h),(rim,-h)],'Rubber',20)
                    w.disc('Barrel',origin+axis*(h-.037),axis,rim,.014,'Trim',18,0)
                    w.ring('Lip',origin+axis*h,axis,rim-.008,.01,'Wheel',18,3)
                else:
                    shoulder = [(rim-.002,h*.92),(rim+.011,h*1.013),(r-.051,h*1.04),
                                (r-.024,h*1.02),(r-.012,h*.963),(r-.002,h*.853),(r,h*.75)]
                    crown = []
                    for v in (.48,0,-.48):
                        crown += [(r,h*(v+.051)),(r-.007,h*(v+.022)),(r-.007,h*(v-.022)),(r,h*(v-.051))]
                    w.spin('Radial grooved tire',origin,axis,shoulder+crown+[(a,-b) for a,b in shoulder[::-1]],'Rubber',52)
                    for b,d in [(rim+.015,1.033),(r-.049,1.044),(r-.037,1.041)]:
                        w.ring('Moulding',origin+axis*h*d,axis,b,.0016,'Liner',44,4)
                    for t in angles(31):
                        points = []
                        for k in (-1,1):
                            points.append([origin+axis*(h*z)+V((rr*cos(t+u+.006*k),0,rr*sin(t+u+.006*k)))
                                for z,rr,u in [(1.025,r-.024,-.021),(.966,r-.011,.016),(.852,r-.001,.032),(.59,r+.0008,.064)]])
                        w.grid('Tread shoulder',points,'Ink')
                    w.spin('Deep rim',origin,axis,[(rim,-h+.015),(rim+.008,h),(rim+.005,h+.005),
                           (rim-.009,h+.007),(rim-.018,h-.013),(rim-.02,-h+.015)],'Wheel',52)
                    w.ring('Rolled edge',origin+axis*(h+.006),axis,rim-.001,.0025,'Bright',48,4)
                    w.disc('Rotor',origin+axis*(h-.072),axis,rim-.04,.025,'Satin',36,.002)
                    w.disc('Rotor hat',origin+axis*(h-.055),axis,.092,.012,'Trim',20,.001)
                    for j,t in enumerate(angles(23)):
                        for q in (0,1):
                            rad = rim-.053-q*.022
                            p = origin+axis*(h-.059)+V((cos(t+.076*q)*rad,0,sin(t+.076*q)*rad))
                            w.patch('Rotor cooling hole',[p+V((.004*cos(a),0,.004*sin(a))) for a in angles(5)],'Ink',invert=s>0)
                    w.bind('05  |  '+tag,parent)
                    w.box('Fixed caliper',origin+axis*(h-.077)+V(((1-2*i)*(rim-.078),0,.028)),
                          (.074,.091,.157),'Accent',.018,(0,.226*(1-2*i),0),3)
                    w.bind('05  |  '+tag,wheel)
                n = (10 if self.hatch else 9 if self.rive else 12 if self.model=='city' else
                     6 if self.model=='estate' else 8 if self.traffic else 5)
                for j,t in enumerate(angles(n)):
                    a,b = V((cos(t),0,sin(t))),V((-sin(t),0,cos(t)))
                    for arm in ([-1,1] if self.model=='super' else [0]):
                        sw = .018 if self.hatch else .022 if self.model=='estate' else .013
                        shape = [(.034,-sw),(.085,-sw*.88),(rim-.012,arm*.047-sw),
                                 (rim-.007,arm*.047+sw),(.087,sw*1.21),(.041,sw)]
                        if low:
                            shape = [shape[j] for j in (0,2,3,5)]
                        coords = [origin+a*rad+b*(offset+.025*rad/rim)+
                                  axis*(h+.004-.022*ease((rad-.082)/rim)) for rad,offset in shape]
                        if low:
                            w.patch('Spoke',coords,'Satin' if self.model=='super' else 'Wheel',invert=s>0)
                        else:
                            w.prism('Forged spoke',coords,-axis*.024,'Wheel',.003,2)
                            if not self.hatch:
                                w.pipe('Diamond-cut edge',[p+axis*.001 for p in coords[3:]],.0024,'Bright',4)
                w.disc('Hub',origin+axis*(h+.003),axis,.058,.02,'Wheel',12 if low else 24,.002)
                if self.model=='city':
                    # Deep plastic wheel trims with a pressed row of oval vents.
                    w.disc('Steel wheel cover',origin+axis*(h+.008),axis,rim-.036,.018,'Wheel',16,0)
                    w.disc('Hub centre',origin+axis*(h+.018),axis,.046,.006,'Satin',10,0)
                elif self.model=='estate':
                    w.disc('Hub centre',origin+axis*(h+.015),axis,.029,.009,'Trim',10,0)
                if not low:
                    w.disc('Hub badge',origin+axis*(h+.014),axis,.028,.008,'Trim',20,.002)
                    w.ring('Badge rim',origin+axis*(h+.018),axis,.026,.002,'Bolt',20,4)
                    for a in angles(5):
                        w.disc('Wheel bolt',origin+axis*(h+.017)+V((.044*cos(a),0,.044*sin(a))),
                               axis,.007,.012,'Satin',6,0)
                    w.pipe('Hub chevron',[origin+axis*(h+.019)+V((u,0,v)) for u,v in
                         [(-.016,.005),(0,-.009),(.016,.005)]],.003,'Accent',5)

