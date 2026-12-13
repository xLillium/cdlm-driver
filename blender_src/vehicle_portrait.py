"""Facial surfaces for the Langeais resident workshop, in metres.
The continuous nose, cheeks, chin and brow share one skin. Hair and lids
are separately editable. X faces the back, Y the right and Z the crown.
"""
from vehicle_tools import *
from vehicle_coachwork import StationLine
from math import exp, atan2, asin
from random import Random

# Front, back and breadth of the cranium at each anatomical landmark.
SKULL=StationLine([
 (1.486,-.069,-.064,.006),(1.489,-.08,-.047,.019),(1.494,-.086,-.035,.029),
 (1.501,-.09,-.011,.038),(1.51,-.09,.011,.048),(1.521,-.091,.032,.058),
 (1.534,-.094,.053,.064),(1.549,-.092,.069,.068),(1.566,-.091,.081,.071),
 (1.585,-.093,.09,.076),(1.601,-.092,.093,.076),(1.618,-.095,.095,.075),
 (1.636,-.094,.095,.076),(1.66,-.092,.09,.077),(1.68,-.085,.087,.074),
 (1.698,-.075,.079,.069),(1.715,-.056,.065,.056),(1.727,-.035,.051,.041),
 (1.735,-.014,.028,.021),(1.738,.004,.008,.003)])
BRIDGE=StationLine([
 (1.54,0,.009),(1.548,.003,.009),(1.553,.014,.009),(1.557,.022,.010),
 (1.562,.026,.011),(1.566,.026,.011),(1.574,.021,.010),
 (1.594,.013,.008),(1.611,.008,.01),(1.622,.004,.013),(1.636,0,.016)])

def bell(x):
    return exp(-x*x)

def shade(rgb,scale,shift=(0,0,0)):
    return sum(int(clamp(((rgb>>b)&255)*scale+c,0,255))<<b for b,c in zip((16,8,0),shift))

class Portrait:
    def __init__(self,person):
        self.w=w=person.w
        self.k=k=person.kind
        self.rng=Random(37130+k*61)
        self.woman=k%2==0
        self.age=[0,.19,.91,.72,.24,.31,.52][k]
        self.chin=[0,1.012,.842,1.048,.823,1.043,.888][k]
        self.breadth=[0,.976,.947,1.025,.941,1.062,.992][k]
        self.cheek=[0,.0036,.0032,.0042,.0052,.0043,.0055][k]
        self.nose=[0,1.02,.92,1.1,.851,.897,.838][k]
        self.nostrils=1.168 if k>4 else 1
        self.pupil=[0,.0316,.0307,.0321,.0305,.0337,.031][k]
        self.lips=[0,.024,.0222,.0253,.0229,.0274,.0249][k]
        self.mouth=1.533+(.0001 if self.woman else -.0007)+self.age*.0006
        self.smile=[0,.00096,.0011,.00031,.00183,.0011,.00161][k]
        skin=person.palette['Skin']
        hair=person.palette['Hair']
        lip=shade(skin,.796,(13,-3,-1))
        if self.woman:lip=shade(skin,.755,(18,-9,3))
        mats={'Temple':shade(skin,.891,(4,-1,0)),'Skin light':shade(skin,1.035),
              'Lid':shade(skin,.91,(6,-4,0)),'Fold':shade(skin,.74,(6,-4,0)),
              'Lip':lip,'Lip glow':shade(lip,1.121),'Lip shade':shade(lip,.75),'Lip line':shade(lip,.51),
              'Canal':shade(skin,.562),'Lash':shade(hair,.566),'Brow':shade(hair,.722),
              'Undercoat':shade(hair,.794),'Hair sun':shade(hair,1.111,(2,1,0)),'Hair shade':shade(hair,.864),
              'Hair mid':shade(hair,1.044,(3,1,1)),'Iris':[0,0x526653,0x4C6570,0x4C3021,0x667040,0x42241B,0x533627][k],
              'Pupil':0x151619,'Sclera':0xB0A191,'Catchlight':0xF9EEE1,
              'Jewellery':0xC19A5C,'Rim':0x423629,'Inside ear':shade(skin,.796,(4,-8,0))}
        for name,value in mats.items():
            w.paint(name,value,.02,.56,compact='VertexCloth')
    def form(self,z):
        f,b,width=SKULL(z)
        width*=self.breadth*mix(self.chin,1,ease((z-1.511)/.062))
        return f,b,width
    def front(self,y,z):
        front,back,width=self.form(z)
        a=abs(y)
        s=clamp(a/width)
        # A flatter facial plane than the occiput. A separate jaw curve
        # follows the angle from the chin to the ear.
        mid=mix(front,back,.487)
        x=mix(front,mid,1-sqrt(max(0.,1-s**2.39)))
        eye=a-self.pupil
        x+=.0053*bell(eye/.0215)*bell((z-1.6)/.0139)
        x-=.0032*bell((eye+.002)/.022)*bell((z-1.616)/.0086)
        x-=self.cheek*bell((eye-.008)/.019)*bell((z-1.576)/.018)
        x+=.00156*bell((eye-.009)/.013)*bell((z-1.547)/.017)
        x+=.0027*bell((a-.061)/.016)*bell((z-1.61)/.017)
        x-=.0022*bell((a-.009)/.014)*bell((z-1.536)/.012)
        x+=.0016*bell(y/.004)*bell((z-1.544)/.009)
        x+=.0011*bell((a-self.lips)/.004)*bell((z-self.mouth)/.005)
        x+=.0013*bell(a/.016)*bell((z-1.518)/.005)
        x-=.0022*bell(a/.018)*bell((z-1.503)/.0085)
        height,r=BRIDGE(z)
        x-=height*self.nose*bell(y/(r*self.nostrils))
        x-=.0084*bell((a-.0117*self.nostrils)/.0058)*bell((z-1.555)/.0066)
        x+=.0021*bell((a-.0077*self.nostrils)/.0027)*bell((z-1.5526)/.0024)
        x+=self.age*.0018*bell((a-.017+(z-1.552)*.451)/.0028)*bell((z-1.543)/.022)
        return x
    def p(self,y,z,offset=0):
        return V((self.front(y,z)-offset,y,z))
    def skull(self):
        w=self.w
        heights=sorted({*SKULL.x,*[round(x,6) for x in steps(45,1.491,1.623)],1.548,1.551,1.554,1.559,1.562})
        # Denser front topology supports a continuous nasal profile, the
        # outer eye corners and the change of plane above the cheekbone.
        outline=[i*pi/80 for i in range(-40,41)]+[pi*.5+i*pi/24 for i in range(1,24)]
        rows=[]
        for z in heights:
            f,b,width=self.form(z)
            row=[]
            for a in outline:
                y=width*sin(a)
                if cos(a)>-1e-5:
                    x=self.front(y,z)
                else:
                    x=mix(f,b,.487)-(b-f)*.513*cos(a)
                row.append((x,y,z))
            rows.append(row)
        w.grid('Cranium and facial planes',rows,'Skin',True)
        w.patch('Under chin',rows[0],'Skin')
        w.patch('Crown',rows[-1],'Skin',invert=True)
        for s in (-1,1):
            # Ear concha, outer helix, antihelix and lobe.
            x=.002
            y=self.breadth*.0755
            z=1.582
            w.egg('Auricle',(x,s*y,z),(.018,.012,.033),'Skin',13,8,(0,.24,0))
            w.egg('Concha',(x-.0008,s*(y+.0107),z+.001),(.0095,.0029,.018),'Inside ear',11,5,(0,.178,0))
            w.pipe('Helix',[(x+dx,s*(y+dy),z+dz) for dx,dy,dz in [
              (-.011,.008,.011),(-.009,.008,.021),(.003,.009,.029),
              (.013,.009,.027),(.017,.009,.017),(.016,.01,.004),(.01,.01,-.011),(-.002,.007,-.021)]],
               [.0018,.0027,.003,.0033,.0034,.0032,.0027,.0021],'Skin light',6)
            w.pipe('Antihelix',[(x+dx,s*(y+.0133),z+dz) for dx,dz in
              [(-.004,-.009),(.003,-.002),(.007,.005),(.005,.013),(.001,.019)]],
              [.0013,.0019,.0025,.0019,.0011],'Skin',5)
            if self.woman:
                w.egg('Ear stud',(-.005,s*(y+.01),1.559),(.0037,.0031,.0039),'Jewellery',9,5)
            # Rim and recession underneath the wing of the nose.
            pts=[]
            for a in angles(12):
                u=.0084*self.nostrils+.0039*cos(a)
                zz=1.5521+.00114*sin(a)+.00031*cos(a)
                pts.append(self.p(s*u,zz,.00086))
            w.patch('Naris',pts,'Canal',self.p(s*.0084*self.nostrils,1.5521,.001))
            contour=[self.p(s*(.0128*self.nostrils+t*.0047),1.552+.007*t,.00058) for t in steps(5)]
            w.pipe('Nasal crease',contour,[.00012,.00032,.00038,.00039,.00028,.00003],'Fold',4)
    def eye(self,s):
        w=self.w
        half=.0141*self.breadth
        c=self.pupil
        h=1.6+(.0009 if self.woman else -.0005)+.00039*s
        width=.00472-.00074*self.age
        def rim(u):
            return max(0,1-u*u)**.743
        def border(u,upper):
            d=rim(u)*(1-.137*u)
            return h+.00093*u + (width if upper else -.00312)*d
        def cornea(u,z,offset=0):
            y=(c+half*u)*s
            x=self.front(y,z)
            eye=.00247*rim(u)*max(.2,1-((z-h)/.0091)**2)
            return (x-.00079-eye-offset,y,z)
        def contour(t,upper,offset=0):
            return cornea(t,border(t,upper),offset)
        w.grid('Sclera',[[cornea(t,mix(border(t,False),border(t,True),v))
                           for v in steps(5)] for t in steps(20,-1,1)],'Sclera',invert=s>0)
        for radius,material,d in [(.00583,'Brow',.00011),(.00517,'Iris',.00019),(.00262,'Pupil',.00028)]:
            rows=[]
            for t in steps(14,-.998,.998):
                u=(radius*t-.00027)/half
                z=radius*sqrt(max(0,1-t*t))
                lo=max(h-z-.00026,border(u,False)+.00004)
                hi=min(h+z-.00026,border(u,True)-.00004)
                if lo<hi:
                    rows.append([cornea(u,mix(lo,hi,v),d) for v in steps(5)])
            w.grid('Iris '+material,rows,material,invert=s>0)
        w.egg('Sky in the eye',cornea(.12*s,h+.00194,.00045),(.00032,.00079,.00069),'Catchlight',7,4)
        for upper in (False,True):
            if upper:w.bind('09  |  Eyelids','Blink'+('L' if s<0 else 'R'))
            ridges=[]
            for u in steps(20,-1,1):
                y=s*(c+half*u)
                z=border(u,upper)
                off=(.00914 if upper else -.00425)*(.212+.788*rim(u))
                a=V(contour(u,upper,.00039))
                b=self.p(y,z+off,-.00066)
                row=[a]
                for t in (.26,.57,.84):
                    p=a.lerp(b,t)
                    if upper:
                        p.x=min(p.x,self.front(y,p.z)-.001)
                    p.x-=sin(pi*t)*(.00083 if upper else .00039)
                    row.append(p)
                ridges.append(row+[b])
            w.grid('Upper eyelid' if upper else 'Lower eyelid',ridges,'Lid' if upper else 'Skin',invert=(s>0)==upper)
            pts=steps(16,-.989,.989)
            w.pipe('Lash line' if upper else 'Water line',[contour(t,upper,.0008) for t in pts],
                   [(.00073 if upper else .00033)*(.16+.84*rim(t)) for t in pts],'Lash' if upper else 'Fold',5)
            w.bind('08  |  Head','Head')
        for height,mat,r in [(.0096,'Fold',.00027),(-.0084,'Temple',.00024)]:
            pts=steps(10,-.913,.937)
            w.pipe('Lid fold',[self.p(s*(c+t*half*1.14),h+height*(.278+.68*rim(t)),.00141)
                   for t in pts],[r*rim(t) for t in pts],mat,4)
        # Brows are tapered locks rather than uniformly thick cylinders.
        def arch(t):
            return 1.613+(.0021 if self.woman else 0)+.00401*sin(t*pi)-.00142*t+.00052*s
        pts=steps(14)
        w.grid('Eyebrow',[[self.p(s*(.014+.0398*t),arch(t)+v*(.00289-(.00066 if self.woman else 0))*
              (.33+.69*sin(pi*t)**.54)*(1-.56*t),.00104) for v in (-1,0,1)] for t in pts],'Brow',invert=s>0)
        for i in range(13):
            t=i/14
            y=s*(.014+.0398*t)
            z=arch(t)
            w.pipe('Brow hair',[self.p(y,z-.0018,.00122),self.p(y+s*.002,z+.0008,.00151),
                    self.p(y+s*.0049,z+.0024-.0031*t,.00132)],[.00017,.00039,.00005],'Lash' if i%4 else 'Hair',4)
        if self.age>.49:
            for j in range(2):
                w.pipe('Smile crease',[self.p(s*(c+.0121+t*.012),h-.0022-.0032*j-t*(.002+.003*j),.00065)
                        for t in steps(6)],[.0001,.00031,.0004,.00041,.00031,.0002,.00001],'Temple',4)
    def lips_shape(self):
        w=self.w
        def line(t):
            return self.mouth+self.smile*t*t+.00027*sin(5*t+.384)+.00023*bell((abs(t)-.319)/.139)
        scale=(1.15 if self.woman else .904)*(1.12 if self.k>4 else 1)
        pts=steps(26,-.991,.991)
        for upper in (True,False):
            rows=[]
            for t in pts:
                y=self.lips*t
                z=line(t)
                fullness=(1-t*t)**.78
                d=((.00343+.0015*bell((abs(t)-.27)/.18)) if upper else -.0057)*scale*fullness
                rows.append([self.p(y,z+d*a,.00023+fullness*(.00151*(1-a)+.00111*sin(pi*a)))
                         for a in steps(5)])
            w.grid('Vermilion',rows,'Lip' if upper else 'Lip glow',invert=upper)
        w.pipe('Cupid line',[self.p(t*self.lips,line(t),.00046+.00158*(1-t*t)**.78) for t in pts],
           [.00008+.00024*(1-t*t) for t in pts],'Lip line',5)
    def glasses(self):
        if self.k not in (2,3,6):return
        w=self.w
        z=1.6013
        material='Rim' if self.k==3 else 'Jewellery'
        r=.00162 if self.k==3 else .00103
        for s in (-1,1):
            ring=[]
            for a in angles(28):
                u=self.pupil+.0247*power(cos(a),.624 if self.k==3 else .879)
                ring.append((-.1089+.0045*cos(a),s*u,z+.019*power(sin(a),.78)))
            w.pipe('Rim',ring,r,material,6,True)
            w.pipe('Temple',[(ring[0][0],ring[0][1],z+.005),(-.103,s*.065,z+.006),
                     (-.088,s*.073,z+.006),(-.017,s*.082,z+.007),(.013,s*.082,z-.004)],r,material,6)
            w.egg('Hinge',(-.104,s*.06,z+.006),(.0024,.0049,.0022),'Jewellery',8,4)
        w.pipe('Bridge',[(-.11451-.00063*(1-u*u),.0103*u,z+.0024+.0043*(1-u*u))
                    for u in steps(8,-1,1)],r,material,6)


    def hair(self):
        w,k=self.w,self.k
        cap=k==3
        long=k in (4,6)
        crown=[0,1.76,1.749,1.74,1.753,1.754,1.76][k]
        puff=[0,.007,.004,.002,.013,.008,.014][k]
        def scalp(a,t,d=0):
            front=ease((cos(a)+.18)/1.069)
            base=mix(1.54,1.655,front)+.0031*sin(4*a+.421*k)+.0018*cos(7*a)
            if k in (3,5):base+=.005
            if long:base-=(.095 if k==6 else .057)*(1-front)**1.138
            z=mix(base,crown,t)
            zv=z-(crown-1.738)*ease((z-1.635)/.105)
            zv=max(1.573 if long else 1.552,zv)
            f,b,width=self.form(zv)
            y=width*sin(a)
            x=self.front(y,zv) if cos(a)>0 else mix(f,b,.487)-(b-f)*.513*cos(a)
            r=(.0026+puff*(.36+.64*ease(t*4.32))) * (1-.76*ease((t-.815)/.185))
            if long:
                r+=.0045*sin(7*a+4*t)+.0016*cos(17*a-3*t)
                r+=.0081*(1-front)*bell((z-1.567)/.057)
                if k==6:r+=.0045*cos(13*a+11*t)
            # Continuous combed waves keep strands attached all the way
            # from the roots to the crown, including under grazing light.
            weight=(.55+.45*ease(t*7))*(1-ease((t-.805)/.19))
            if k==5:
                r+=weight*(.00333*sin(a*22+5*t)*cos(51*t+3*a)+.0023*sin(a*14+21.4*t)
                    +.00178*sin(34*a+62*t)*sin(13*a-17*t))
                z+=.00178*sin(a*18+1.33)*cos(t*38)*t
            elif k!=3:
                if k==1:phase=a-.92*t+.082*sin(4.7*t)-.086*sin(a*2)
                elif k==2:phase=a-.143*sin(a)*sin(pi*t)
                elif k==4:phase=a-.241*t-.073*sin(8*t+3*a)
                else:phase=a+.108*sin(a)*sin(7*t+2*a)+.041*sin(13*t+4*a)
                amp=.71 if k==2 else 1.21 if long else 1
                r+=amp*weight*(.0016*cos(24*phase)+.0011*cos(13*phase+1.13)
                     +.00064*sin(41*phase+.61)+.00063*cos(5*phase))
                if k==1:
                    r+=.005*weight*bell((a-.34)/.75)
                elif k==6:
                    r-=.004*weight*bell(sin(a+.18*t)/.109)
            return V((x-(r+d)*cos(a),y+(r+d)*sin(a),z+d*.552*t))
        stations=[sin(1.52*u) for u in steps(12 if cap else 34 if k==5 else 23)]
        cross=angles(44 if cap else 120)
        rows=[[scalp(a,t) for a in cross] for t in stations]
        w.grid('Root and crown',rows,'Hair',True)
        w.patch('Crown',rows[-1],'Hair',(.009,0,crown+.0009),True)
        w.grid('Hairline undercut',[rows[0],[scalp(a,.006,-.013) for a in cross]],'Undercoat',True)
        def shade_for(j):
            return ['Hair','Hair mid','Hair','Hair shade','Hair','Hair sun','Hair mid','Hair'][j%8]
        if k==2:
            w.egg('Chignon',(.109,.006,1.645),(.052,.057,.058),'Hair shade',18,12)
            for j in range(12):
                a=tau*j/12
                w.pipe('Twist',[(.109+.052*cos(t),.006+.057*cos(a+t*.51)*sin(t),1.645+.059*sin(a+t*.51)*sin(t))
                        for t in steps(9,.161,pi-.339)],[.0018,.003,.006,.008,.009,.009,.008,.006,.004,.0018],
                        shade_for(j),6)
            w.ring('Hair band',(.082,.005,1.645),(1,0,0),.052,.005,'Scarf',22,5)
        elif k==3:
            w.egg('Cloth cap',(.002,0,1.695),(.108,.094,.067),'Trim',24,12,exponent=.827)
            w.egg('Visor',(-.098,0,1.661),(.074,.085,.0073),'Trim',24,6,(0,-.116,0),.843)
            w.egg('Button',(.005,0,1.761),(.008,.009,.005),'Stud',10,5)
            for a in angles(6):
                w.pipe('Felled seam',[(.002+.1088*power(cos(a)*sin(t),.827),.095*power(sin(a)*sin(t),.827),
                     1.695+.0676*power(cos(t),.827)) for t in steps(11,.061,1.979)],.00155,'Coat',4)
            w.pipe('Peak trim',[(-.099-.0745*cos(t),.0849*sin(t),1.661-.0076*cos(t))
                  for t in steps(18,-pi/2,pi/2)],.0012,'Coat',5)
        if long:
            # Tapered overlapping locks frame both ears. The final row is
            # offset from the shoulder to let a turning head clear the coat.
            for s in (-1,1):
                for i in range(8):
                    a=.881+i*.096
                    points=[]
                    for t in steps(10):
                        p=scalp(s*(a+.22*t),.624*(1-t),.0016)
                        p.z-=t*t*(.046+.019*sin(i*1.336))
                        p.x+=.004*sin(6.7*t+i*.91)
                        p.y+=s*(.0028*sin(2.77*t)+.0029*cos(8*t+i*1.12))
                        points.append(p)
                    w.pipe('Loose lock',points,[.001,.003,.004,.006,.007,.007,.006,.005,.003,.001,.00034],
                           shade_for(i),7)
        if k in (1,3,5):
            for s in (-1,1):
                w.pipe('Sideburn',[(x,s*y*self.breadth,z) for x,y,z in
                     [(-.019,.076,1.635),(-.026,.073,1.612),(-.026,.071,1.582)]],
                     [.009,.0059,.0034],'Hair shade',7)
            if k==3:
                for s in (-1,1):
                    for j in range(20):
                        u=j/20
                        w.pipe('Moustache',[self.p(s*(.0011+u*.017+t*.0061),1.547-.0056*u-t*.00723+.0013*sin(6*u),.0018)
                            for t in steps(3)],[.00046,.00091,.00071,.00013],shade_for(j),4)
    def build(self):
        self.w.bind('08  |  Head','Head')
        self.skull()
        self.lips_shape()
        self.eye(-1)
        self.eye(1)
        self.glasses()
        self.w.bind('10  |  Coiffure','Head')
        self.hair()
