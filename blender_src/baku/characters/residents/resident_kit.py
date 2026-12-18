"""Cutting patterns in Langeais workshop axes. Brush sizes are in millimetres."""
from vehicle_tools import *
from vehicle_coachwork import StationLine
from vehicle_tailor import Tailor
from vehicle_people import Rig
from math import atan2, exp
from collections import defaultdict

def bell(t):
    return exp(-t*t)

class Workshop(Tailor):
    # Skip the legacy mitten and keep the shared inseam and elbow layout.
    def mesh(self,name,pts,faces,mat,**kw):
        if self.pattern:
            if self.part.startswith('Hand'): return
            return super().mesh(name,pts,faces,mat,**kw)
        return Forge.mesh(self,name,pts,faces,mat,**kw)

    def cut(self,ob,op,size,amount,pts,**extra):
        if isinstance(ob,str): ob=bpy.data.objects[ob]
        brush=dict(op=op,radius=size*.001,strength=amount*.001,**extra)
        if isinstance(pts[0],(int,float)): brush['at']=list(pts)
        else: brush['curve']=[list(p) for p in pts]
        self.brushes[ob.name].append(brush)

    def line(self,name,ps,m,r=.0012,n=4,loop=False):
        return self.pipe(name,ps,r,m,n,loop)

    def plate(self,name,ps,delta,m,r=.001):
        return self.prism(name,ps,delta,m,r,1)

    def strap(self,name,points,across,mat,width=.012,h=.0035,n=8):
        ps=[V(p) for p in points]
        rows=[]
        for i,p in enumerate(ps):
            d=(ps[min(i+1,len(ps)-1)]-ps[max(i-1,0)]).normalized()
            a=V(across)
            u=(a-a.dot(d)*d).normalized()
            v=d.cross(u)
            rows.append([p+width*power(cos(t),.67)*u+h*power(sin(t),.67)*v for t in angles(n)])
        return self.grid(name,rows,mat,True,invert=True)

    def buckle(self,name,center,u,v,material='Brass',r=.0019):
        c,a,b=V(center),V(u),V(v)
        rim=[c+a*x+b*y for x,y in [(-.8,-1),(.8,-1),(1,-.72),(1,.72),(.8,1),(-.8,1),(-1,.72),(-1,-.72)]]
        self.line(name,rim,material,r,6,True)
        self.line('Tongue',[c-a,c+a],material,r,5)

    def button(self,p,r=.008,mat='Heel'):
        x,y,z=p
        self.disc('Horn button',p,(-1,0,0),r,.0038,mat,12,.00072)
        self.disc('Inlaid centre',(x-.002,y,z),(-1,0,0),r*.68,.0005,'Bag',9,0)
        self.line('Crossover thread',[(x-.0023,y-.0019,z-.0005),(x-.0028,y+.0019,z+.0005)],'Stitch',.00066)

class TailoredRig(Rig):
    def weights(self,key,z,lateral):
        r=super().weights(key,z,lateral)
        # Keep the lid margin moving with Blink, anchoring the upper fold.
        if key.startswith('Blink'):
            w=np.clip((1.6148-z)/.0076,0,1)
            r[:,2]*=w*w*(3-2*w)
        if key.startswith('Hand'):
            mask=z>.817
            r[mask,1]=self.names.index('Fore'+key[-1])
            t=np.clip((z[mask]-.817)/.039,0,1)
            r[mask,2]=t*t*(3-2*t)
        if key.startswith('Thigh'):
            mask=z<.15
            r[mask,0]=self.names.index('Foot'+key[-1])
            r[mask,1]=self.names.index('Calf'+key[-1])
            t=np.clip((z[mask]-.077)/.073,0,1)
            r[mask,2]=t*t*(3-2*t)
        return r

def coord_rows(w,o,n):
    pts=[v.co.copy()+w.centers[o.parent.name] for v in o.data.vertices]
    return [pts[i:i+n] for i in range(0,len(pts),n)]

def dress_limbs(person):
    w,k=person.w,person.kind
    # Pattern starts from the original rig's common seat and armhole blocks.
    w.pattern=True
    person.limbs()
    w.pattern=False
    for ob in list(w.objects):
        part=ob.parent.name
        leg=part.startswith('Thigh')
        s=1 if part.endswith('R') else -1
        center=w.centers[part]
        if not (leg or part.startswith('Upper')): continue
        for v in ob.data.vertices:
            p=v.co+center
            if leg:
                taper=[0,.97,.90,1.04,.87,.94,.94][k]
                fac=mix(taper,1,ease((p.z-.592)/.207))
                p.x=p.x*fac-.004*bell((p.z-.49)/.05)
                p.y=s*(.099+(abs(p.y)-.099)*fac)
                if ob.name.startswith('Ankle'):
                    # The sock tucks inside the boot opening below the turned cuff.
                    t=ease((.125-p.z)/.051)
                    p.y=s*(.099+(abs(p.y)-.099)*(1-.31*t))
                    p.x*=1-.32*t
                if k in (1,2,4,6): p.z+=.021*ease((.204-p.z)/.132)
            else:
                fac=[0,1.04,1.04,1.075,.98,1.09,1][k]
                p.x*=fac
                p.y=s*(.199+(abs(p.y)-.199)*fac+.006*bell((p.z-1.144)/.194))
                p.z-=.009*ease((p.z-1.35)/.09)
                if k in (1,3,5):
                    # Trim the outer sleeve only. Keep the inside buried in
                    # the armhole and the rest-pose joint exactly in place.
                    crown=ease((p.z-1.287)/.13)
                    flare=max(0,abs(p.y)-.187)
                    p.y-=s*.16*crown*flare
                    p.x*=1-.063*crown
                    p.z-=crown*((.0025 if k==5 else .005)+.15*flare+.009*ease(flare/.047))
            v.co=p-center
        if ob.name.startswith('Straight leg') or ob.name.startswith('Sleeve') and 'seam' not in ob.name:
            ribs=coord_rows(w,ob,24 if leg else 22)
            def surface(z,a):
                row=min(ribs,key=lambda r:abs(r[0].z-z))
                return row[round(a*len(row))%len(row)]
            # Paired ridges build cloth rolling out of the recessed fold.
            zones=([(.177,.048),(.224,-.06),(.273,.046),(.462,.053),(.495,-.04),(.537,.063),(.708,.055),(.778,-.066)]
                if leg else [(.918,.047),(.961,-.045),(1.04,.06),(1.082,-.073),(1.115,.044),(1.153,-.073),(1.224,.065),(1.318,-.077)])
            for j,(z,slope) in enumerate(zones):
                a=(.23 if leg or s==1 else -.23)+(.17 if j%3==0 else -.154)
                z+=.007*s*sin(5*j+k)
                if j in [3,5]: a=.025*s
                for op,d,amp in [('crease',0,4.1),('ridge',.018,5.6)]:
                    path=[surface(z+d+slope*t-.012*cos(pi*t),a+t*.34) for t in steps(9,-.51,.51)]
                    w.cut(ob,op,23 if leg else 21,amp*(.8+.2*sin(j+1.4*k)),path)
            if leg:
                outseam=[r[6] for r in ribs if .16<r[0].z<.86]
                w.bind('04  |  Legs '+part[-1],part)
                w.cut(ob,'crease',14,2.4,outseam)
                w.cut(ob,'ridge',16,1.8,[surface(z,.50) for z in steps(22,.24,.786)])
            else:
                w.cut(ob,'clay',49,4.0,surface(1.359,.29*s))
                w.cut(ob,'ridge',27,3.8,[surface(z,.64*s+.033*cos(16*z)) for z in steps(11,1.14,1.359)])
    for s,side in [(-1,'L'),(1,'R')]:
        w.bind('07  |  Hands '+side,'Hand'+side)
        hands(w,s)
        w.bind('05  |  Shoes '+side,'Foot'+side)
        shoes(w,s,k)

def hands(w,s):
    # The long axis of the palm is tilted into a shallow palmar arch.
    def p(x,y,z): return V((x*.001,s*y*.001,z*.001))
    rows=[]
    for z,x,wid,thick,c in [(751,-5,25,11,201),(760,-5,36,16,201),(773,-5,39.7,19,201.5),
             (785,-4,40,20,201),(798,-4,39,20,201),(813,-2,35,20,200),(825,0,31,19,200),
             (839,1,29,20,199),(856,0,28,21,199)]:
        row=[]
        for a in angles(24):
            u,v=power(cos(a),.78),power(sin(a),.81)
            row.append(p(x+wid*u,c+thick*v-4*u*u+1.6*cos(4*pi*u)*bell((z-774)/17),z+u*4))
        rows.append(row)
    palm=w.grid('Metacarpus',rows,'Skin',True,invert=s>0)
    w.patch('Palm crease',rows[0],'Skin',invert=s>0)
    w.cut(palm,'clay',25,3.6,p(-18,183,797))
    w.cut(palm,'crease',9,1.4,[p(-29,187,775),p(-8,180,789),p(23,183,795)])
    for j in range(4):
        x=-34+19.2*j
        w.cut(palm,'ridge',8,1.45,[p(x,220,774),p(.68*x,220,803),p(.45*x,219,818)])
    def digit(name,points,widths,normal):
        centers=[V(q) for q in points]
        rows=[]
        for i,c in enumerate(centers):
            t=(centers[min(len(centers)-1,i+1)]-centers[max(0,i-1)]).normalized()
            u=V(normal)
            u=(u-t.dot(u)*t).normalized()
            v=t.cross(u)
            r=widths[i]*.001
            rows.append([c+r*(u*.96*power(cos(a),.89)+v*power(sin(a),.88)) for a in angles(10)])
        ob=w.grid(name,rows,'Skin',True,invert=True)
        w.patch('Finger pad',rows[-1],'Skin')
        nail=[]
        for i,f in [(-5,.31),(-4,.61),(-3,.66),(-2,.41)]:
            c=centers[i]
            u=rows[i][0]-c
            v=rows[i][2]-rows[i][8]
            nail.append([c+u*(1.042-.22*q*q*f*f)+v*(q*f*.48) for q in (-1,0,1)])
        w.grid('Nail bed',nail,'Nail',invert=True)
        w.cut(ob,'ridge',7,1.1,rows[2][0])
        w.cut(ob,'crease',5,.68,[rows[4][9],rows[4][0],rows[4][1]])
    for j in range(4):
        x=-34+19.2*j
        tip=[704,699,709,728.7][j]
        end=[181,174,167,159.65][j]
        pts=[]
        for t in (0,.16,.29,.43,.48,.56,.68,.78,.85,.92,.975,1.014):
            pts.append(p(x-5*t+.9*sin(j+t*4),mix(202,end,t**2.5)+3.6*sin(pi*t),
                   mix(778+j,tip,t)))
        digit('Phalanges',pts,[m*(1-.035*j) for m in (10.4,10.1,9.7,9.5,9.9,9.2,8.7,8.9,8.4,8.1,6.8,3.1)],(0,s,0))
    digit('Opposable thumb',[p(*a) for a in [(-14,195,821),(-23,191,809),(-30,188,802),(-40,185,793),
        (-46,183,784),(-50,182,780),(-53,179,773),(-54,177,765),(-54,176,759),(-53,175,754),(-52,175,751)]],
        [16,19,18.5,15,13,13.2,12.6,11.8,10.5,8,4],(-1,.31*s,0))

def shoes(w,s,k):
    boot=k in (1,2,4,6)
    trainer=k==5
    instep=.153 if boot else .118
    last=StationLine([(-.178,.002,.032),(-.174,.024,.044),(-.157,.041,.054),(-.136,.05,.058),
      (-.108,.054,.066),(-.087,.053,.077),(-.066,.051,.097),(-.046,.048,instep-.016),
      (-.025,.046,instep),(.012,.045,instep+.001),(.053,.044,instep-.004),
      (.072,.035,instep-.013),(.084,.018,instep-.03),(.086,.003,.055)])
    def p(x,t,lift=0):
        width,h=last(x)
        return V((x,s*(.099+t*(width+lift)+.003*bell((x+.145)/.037)),.024+(h-.024)*sqrt(max(0,1-abs(t)**3.6))+lift))
    xs=sorted(set(last.x)|set(steps(14,-.178,.086)))
    def sole(z,d):
        row=[]
        for sign in (-1,1):
            for x in (xs if sign<0 else xs[::-1]):
                pt=p(x,sign,d)
                arch=.012*bell((x+.011)/.036)*ease((.024-z)/.014) if boot and -.077<x<.033 else 0
                pt.z=z+.008*ease((-x-.136)/.042)+arch
                row.append(pt)
        return row
    a,b,c,d=sole(.002,-.0012),sole(.006,.001),sole(.023,.002),sole(.027,.0009)
    w.patch('Tread',a,'Sole',invert=s>0)
    w.grid('Heel and outsole',[a,b],'Sole',True,invert=s>0)
    w.grid('Leather welt',[b,c,d],'Cream' if trainer else 'Heel',True,invert=s>0)
    w.line('Storm welt',sole(.025,.002),'Stitch' if k in (1,4,5) else 'Bag',.00126,4,True)
    shp=[-.999,-.978,-.915,-.78,-.56,-.27,0,.27,.56,.78,.915,.978,.999]
    upper=w.grid('Shoe last',[[p(x,t) for t in shp] for x in xs],'Shoe',invert=s<0)
    # Curved heel stays close the open last across the back quarters.
    w.grid('Heel counter',[[p(x,t,.0011) for t in shp] for x in (.064,.073,.08,.084)],'Shoe',invert=s<0)
    w.patch('Heel cap',[p(.086,t) for t in shp],'Shoe',invert=s<0)
    for x in (-.122,-.106):
        w.cut(upper,'crease',10,1.55,[p(x+.009*t*t,t) for t in steps(9,-.81,.87)])
    w.cut(upper,'clay',23,2.4,p(-.14,.36))
    w.line('Cap seam',[p(-.132-.008*t*t,t,.0011) for t in steps(13,-.992,.992)],'Heel' if not trainer else 'Cream')
    for v in (-1,1):
        w.line('Quarter seam',[p(x,v*t,.0013) for x,t in [(.063,.995),(.032,.965),(.024,.866),(.008,.76),(-.025,.74),(-.044,.98)]],'Bag' if not trainer else 'Cream',.0016)
        if k in (2,4,6):
            w.grid('Chelsea gusset',[[p(x+.007*u,v*t,.0025) for t in (.85,.965,.995)] for u,x in enumerate((-.024,-.009,.008))],'Heel',invert=s*v<0)
    if k in (1,3,5):
        w.grid('Padded tongue',[[p(x,t,.002) for t in (-.43,0,.43)] for x in steps(8,-.118,-.041)],'Shoe',invert=s<0)
        for v in (-1,1):
            w.line('Facing',[p(x,v*.575,.0027) for x in steps(8,-.114,-.042)],'Strap' if k!=3 else 'Bag',.0021)
            for j in range(4):
                x=-.108+j*.014
                w.disc('Eyelet',p(x,.509*v,.0028),(0,s*v*.31,1),.0035,.0014,'Eyelet',7,0)
                w.line('Waxed laces',[p(x+.012*t,v*(.51-1.02*t),.004+.0007*v) for t in steps(5)],'Lace' if k!=3 else 'Leather',.00176)
    if trainer:
        for i in range(2):
            w.line('Suede saddle',[p(x+.012*i,t,.0024) for x,t in [(-.094,.989),(-.058,.901),(-.033,.896),(-.012,.979)]],'Cream',.0036)
    if boot:
        w.strap('Heel loop',[(.065,s*.099,.102),(.082,s*.099,.145),(.073,s*.099,.165),(.054,s*.099,.142)],(0,1,0),'Bag',.009,.0025)
