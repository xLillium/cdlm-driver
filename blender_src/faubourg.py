"""Street-level stone and joinery, in metres in the façade's local frame.

The front lies on y=0. Positive y goes into the building. Negative y is the
street. Each frontage owns its own openings. Wall strips are tessellated only
in the remaining area, so shop displays and entrance reveals are real spaces.
"""
from landmark_lib import *
import random
from pathlib import Path
UV=json.loads((Path(__file__).parent/'gambetta_text.json').read_bytes())
MATS.update({
 'type':(None,1,0xffffff,.72,0.),
 'vitrine':(None,1,0xffffff,.079,.17),
 'lampes':(None,1,0xffffff,.32,.0),
 'piece':(None,1,0xffffff,.63,.03),
 'nuit':(None,1,0xffffff,.32,.03),
 'tissu':(None,1,0xffffff,.88,.0),
})
BLANC=0xefe9d9
CRAIE=0xe6d7bf
LIN=0xbeb8ac
CLAIR=0xddd8cc
FER=0x343233
ZINC=0x817e7b
LAITON=0xc5a775
CIEL=0x8cabbc
BLEU=0x23485c
BLEUNUIT=0x193649
BASALTE=0x333637
BORD=0x79594b
BRUN=0x62362e
BORDEAUX=0x67332f
VERRE=0x302c28
R=random.Random(59931)
class Rue(Scene):
    def mat(self,key):
        if key in self.mats:return self.mats[key]
        m=super().mat(key)
        m.use_backface_culling=False
        if key!='type' or self.low:return m
        nt=m.node_tree;link=nt.links.new
        im=nt.nodes.new("ShaderNodeTexImage")
        im.image=bpy.data.images.load(str(BUILD/'landmark_textures/facades-type.png'),check_existing=True)
        im.location=(-320,60)
        step=nt.nodes.new('ShaderNodeMath');step.operation='ROUND'
        step.location=(45,50)
        link(im.outputs['Alpha'],step.inputs[0]);link(step.outputs[0],nt.nodes['Principled BSDF'].inputs['Alpha'])
        return m
    def label(self,key,x,d,z,w,h,col=BLANC,ang=0):
        if self.low:return
        left,bottom,right,top=UV[str(key)]
        with self.local(x,d,z,ang):
            self.put([(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[(0,1,2,3)],
                'type',col,[[(left,bottom),(right,bottom),(right,top),(left,top)]])
    def slab(self,x,y,z,w,h,col,mat='matte',tone=None):
        # Front-only trim, normally recessed inside a wall.
        if w<.001 or h<.001:return
        p=[(x-w/2,y,z-h/2),(x+w/2,y,z-h/2),(x+w/2,y,z+h/2),(x-w/2,y,z+h/2)]
        if tone:col=[mod(col,tone),mod(col,tone),tint(col),tint(col)]
        self.put(p,[(0,1,2,3)],mat,col)
    def curve(self,path,d,width,col=FER):
        # One strip through a scrolled ironwork centreline. Geometry keeps the
        # hand-forged profile legible below the pixel width of a round tube.
        pts=[];faces=[]
        for i,(x,z) in enumerate(path):
            a=path[max(i-1,0)];b=path[min(i+1,len(path)-1)]
            u,v=b[0]-a[0],b[1]-a[1]
            ratio=width*.5/max(.0001,math.hypot(u,v))
            pts.extend([(x+v*ratio,d,z-u*ratio),(x-v*ratio,d,z+u*ratio)])
            if i:faces.append((2*i-2,2*i,2*i+1,2*i-1))
        self.put(pts,faces,'iron',col)
    def strip(self,x,d,z,w,h,col,mat='paint',rr=.018):
        self.block(x,d,z,w,rr,h,mat,col)
    def rail(self,x,y,z,w,h=.79,c=FER,fancy=True):
        if self.low:
            self.slab(x,y,z+h/2,w,h*.71,mod(c,1.2),'iron')
            return
        self.block(x,y,z+h,w+.038,.049,.043,'iron',c,ch=.007)
        self.block(x,y,z+.042,w,.034,.029,'iron',c)
        for t in (x-w/2,x+w/2):
            self.block(t,y,z+h*.5,.033,.039,h,'iron',c)
        if fancy:
            divisions=max(1,round(w/.53));a=w/divisions
            self.slab(x,y-.019,z+h-.101,w,.016,c,'iron')
            for i in range(divisions):
                p=x-w*.5+a*(i+.5)
                self.slab(p,y-.021,z+h*.5,.018,h-.041,c,'iron')
                for s in (-1,1):
                    # two symmetric, counter-wound scrolls
                    for top in (False,True):
                        cz=z+(.66*h if top else .29*h)
                        ox=p+s*.231*a
                        points=[]
                        for t in span(0,1.,11):
                            angle=-pi+.2+1.66*pi*t
                            radius=1-.6*t
                            points.append((ox+s*.221*a*radius*cos(angle),cz+(-1 if top else 1)*h*.185*radius*sin(angle)))
                        self.curve(points,y-.027,.018,c)
                if i:self.slab(p-a/2,y-.027,z+h*.50,.016,h-.05,c,'iron')
        else:
            for t in span(x-w/2,x+w/2,max(2,int(w/.36))):
                self.slab(t,y-.023,z+h*.5,.016,h-.04,c,'iron')
            a=x-w/2;b=x+w/2
            self.curve([(a,z+.06),(b,z+h-.042)],y-.018,.019,c)
            self.curve([(b,z+.06),(a,z+h-.042)],y-.018,.019,c)
    def panel(self,x,y,z,w,h,c,mat='paint',deep=True):
        # Mitred sunken panel and its fine edge highlights.
        b=min(.049,w*.139,h*.13)
        self.strip(x,y,z,w,h,mod(c,.68),mat)
        if w<.10 or h<.12 or self.low:return
        if deep:
            for s in [-1,1]:
                self.strip(x+s*(w-b)*.5,y-.018,z,b,h,c,mat,.029)
                self.strip(x,y-.019,z+s*(h-b)*.5,w-2*b,b,mod(c,1-.08*s),mat,.025)
        self.slab(x,y-.014,z,w-2.6*b,h-2.6*b,c,mat)
    def pot(self,x,y,z,r,h,c):
        self.lathe(x,y,[(z,r*.66),(z+h*.077,r*.69),(z+h*.926,r*.967),(z+h*.93,r),(z+h,r),(z+h,r*.886),(z+h*.853,r*.84)],'matte',c,n=14)
        self.lathe(x,y,[(z+h*.91,r*.879),(z+h*.928,r*.878)],'matte',0x3c3029,n=14)
    def lantern(self,x,y,z,h=.61,arm=.42):
        r=h*.294
        if self.low:return
        self.beam((x,y,z+h*.20),(x,y+arm,z+h*.34),.034,'iron',FER,sides=7)
        self.lathe(x,y,[(z-.61*h,.018),(z-.57*h,.035),(z-.52*h,.025),(z-.44*h,r*.63),(z-.4*h,r*.69)],'iron',FER,n=4,phase=pi/4,soft=False)
        self.lathe(x,y,[(z-h*.406,r*.669),(z+h*.26,r)],'lampes',0xf3dbba,n=4,phase=pi/4,soft=False)
        self.lathe(x,y,[(z+.25*h,r*1.14),(z+.295*h,r*1.14),(z+.51*h,r*.19),(z+.576*h,.011)],'iron',FER,n=4,phase=pi/4,soft=False)
        for i in range(4):
            t=i*pi/2+pi/4;dx=cos(t)*r;dy=sin(t)*r
            self.beam((x+dx*.69,y+dy*.69,z-h*.43),(x+dx*1.01,y+dy*1.01,z+h*.27),.017,'iron',FER)

# Half widths, front and back depths and forward set of a dressmaker's form,
# in metres above the display floor.
HOMME=[(.62,.196,.146,.150,0),(.80,.194,.142,.148,0),(.97,.190,.136,.142,0),(1.06,.184,.130,.136,0),
       (1.20,.170,.118,.122,0),(1.33,.186,.129,.126,0),(1.45,.200,.131,.127,.002),(1.53,.203,.114,.116,.006),
       (1.575,.190,.094,.102,.010),(1.615,.142,.077,.087,.013),(1.645,.092,.067,.075,.015),(1.665,.070,.062,.068,.015)]
FEMME=[(.62,.196,.158,.160,0),(.80,.190,.150,.156,0),(.97,.181,.136,.146,0),(1.06,.170,.122,.135,0),
       (1.20,.127,.094,.098,0),(1.30,.146,.114,.103,0),(1.39,.163,.139,.107,.001),(1.47,.168,.118,.104,.004),
       (1.545,.168,.088,.093,.008),(1.585,.142,.072,.082,.011),(1.62,.088,.060,.067,.013),(1.645,.062,.054,.059,.013)]


class Etalage:
    """Dressed shop window: linen forms, tailored clothes, folded stock and a rail."""
    SAISON={True:[('veste',0x34466b,0xe4dfd2,0x6e343b),('manteau',0xa58d6c,0x6a2830,None),
                  ('maille',0x3e6350,0xd8c9a8,0x6e343b),('veste',0x7b6852,0xb9c8d6,0x33543f),
                  ('manteau',0x3f4552,0xd2c6af,None)],
            False:[('robe',0x86303b,0xd9c7a2,None),('tailleur',0xd8cdb9,0x3d4d69,None),
                   ('manteau',0x8297a8,0xe2d9c8,None),('robe',0x3d5e50,0xb98e56,None),
                   ('tailleur',0x945f48,0xd6c8ae,None),('maille',0xc9a79c,0x6d6f78,0x86303b)]}
    LAINES=[0x34466b,0xa58d6c,0x6e343b,0xd9cfbd,0x4a4c53,0x44614f,0x8297a8,0x945f48,0x7b6852]

    def __init__(self,S,w,d,h,key,homme):
        self.S,self.w,self.d,self.h,self.homme=S,w,d,h,homme
        self.R=random.Random(key)
        self.fold=lambda t,z:0.

    # --- geometry ------------------------------------------------------
    def loft(self,rings,mat,col,shade=None,ends=(True,True)):
        """Closed cloth or turned skin through equal rings, smooth along its length."""
        n=len(rings[0]);base=tint(col)
        verts=[p for r in rings for p in r]
        cols=[mod(base,shade(i,j)if shade else 1.)for i in range(len(rings))for j in range(n)]
        faces=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)for i in range(len(rings)-1)for j in range(n)]
        smooth=range(len(faces))
        if ends[0]:faces.append(tuple(range(n))[::-1])
        if ends[1]:faces.append(tuple(range(len(verts)-n,len(verts))))
        self.S.put(verts,faces,mat,cols,smooth=smooth)

    def oval(self,x,y,z,a,b,n=12,p=2.,phase=0.):
        return [(x+a*self.power(cos(t),p),y+b*self.power(sin(t),p),z)for t in span(phase,tau+phase,n,False)]

    @staticmethod
    def power(v,p):return math.copysign(abs(v)**(2/p),v)

    def girth(self,z):
        rows=self.table
        z=min(max(z,rows[0][0]),rows[-1][0])
        k=next(i for i in range(len(rows)-1)if z<=rows[i+1][0])
        q=[rows[min(max(k+j,0),len(rows)-1)]for j in (-1,0,1,2)]
        s=(z-q[1][0])/(q[2][0]-q[1][0]);out=[]
        for c in range(1,5):
            step=q[2][0]-q[1][0]
            m=[(q[j+1][c]-q[j-1][c])/(q[j+1][0]-q[j-1][0])*step if q[j+1][0]>q[j-1][0] else 0 for j in (1,2)]
            out.append((2*s**3-3*s*s+1)*q[1][c]+(s**3-2*s*s+s)*m[0]+(3*s*s-2*s**3)*q[2][c]+(s**3-s*s)*m[1])
        return out

    def skin(self,t,z,lift=0.):
        a,front,back,set_=self.girth(z)
        s=sin(t);lift+=self.ease+self.fold(t,z)
        b=front if s<0 else back
        return ((a+lift)*self.power(cos(t),2.25),set_+(b+lift)*self.power(s,2.25),z)

    def on(self,x,z,lift=0.):
        """Point of the garment's front above a tailor's mark."""
        a=self.girth(z)[0]+self.ease+lift
        for _ in range(3):
            c=max(-1.,min(1.,x/a))
            t=-math.acos(self.power(c,2/2.25*2)if c else 0.)
            a=self.girth(z)[0]+self.ease+lift+self.fold(t,z)
        return self.skin(t,z,lift)

    def patch(self,rows,lift,col,mat='tissu',m=3,thick=.011,shade=None):
        """Cloth cut to edges (left, right, height), turned under at every side."""
        n=m+1;outer=[];inner=[];base=tint(col);cols=[]
        for i,row in enumerate(rows):
            l,r,z=row[:3];z2=row[3]if len(row)>3 else z
            for j in range(n):
                u=j/m;h=lift(u,i/(len(rows)-1))if callable(lift)else lift
                x=l+(r-l)*u;v=z+(z2-z)*u
                outer.append(self.on(x,v,h));inner.append(self.on(x,v,h-thick))
                cols.append(mod(base,shade(u,i/(len(rows)-1))if shade else 1.))
        k=len(outer);faces=[];smooth=[]
        for i in range(len(rows)-1):
            for j in range(m):
                a=i*n+j;quad=(a,a+1,a+n+1,a+n)
                smooth.append(len(faces));faces.append(quad)
                faces.append(tuple(q+k for q in quad[::-1]))
        rim=[*range(n),*(i*n+m for i in range(1,len(rows))),*range(k-2,k-n-1,-1),*(i*n for i in range(len(rows)-2,0,-1))]
        for a,b in zip(rim,rim[1:]+rim[:1]):faces.append((b,a,a+k,b+k))
        self.S.put(outer+inner,faces,mat,cols+[mod(c,.86)for c in cols],smooth=smooth)

    def band(self,path,a,b,col,mat='tissu',n=6,p=3.,closed=False,shade=None,tilt=0.):
        """Collar, belt or scarf swept round the form; a is depth and b is height."""
        rings=[];k=len(path)
        for i,(x,y,z) in enumerate(path):
            q=path[(i+1)%k]if closed or i<k-1 else path[i]
            o=path[i-1]if closed or i else path[i]
            dx,dy=q[0]-o[0],q[1]-o[1];l=math.hypot(dx,dy);nx,ny=dy/l,-dx/l
            f=1. if closed else min(1.,.35+min(i,k-1-i)*.65)
            ring=[]
            for t in span(0,tau,n,False):
                u,v=a*self.power(cos(t),p),b*f*self.power(sin(t),p)
                u-=tilt*v
                ring.append((x+nx*u,y+ny*u,z+v))
            rings.append(ring)
        if closed:
            verts=[q for r in rings for q in r];base=tint(col)
            faces=[(i*n+j,i*n+(j+1)%n,(i+1)%k*n+(j+1)%n,(i+1)%k*n+j)for i in range(k)for j in range(n)]
            self.S.put(verts,faces,mat,[mod(base,shade(i,j)if shade else 1.)for i in range(k)for j in range(n)],smooth=range(len(faces)))
        else:self.loft(rings,mat,col,shade)

    # --- the form ------------------------------------------------------
    def stand(self,floor,hem,brass):
        S=self.S;wood=self.R.choice([0x5d3f29,0x7a5636,0x3b2a20])
        if self.homme:
            S.lathe(0,0,[(floor-.004,.150),(floor+.011,.152),(floor+.021,.139),(floor+.031,.052),(floor+.062,.024)],'piece',wood,n=20)
        else:
            for t in (-pi/2,pi/6,pi*5/6):
                S.beam((cos(t)*.022,sin(t)*.022,floor+.135),(cos(t)*.158,sin(t)*.158,floor+.009),.021,'piece',wood,sides=6)
            S.lathe(0,0,[(floor+.092,.017),(floor+.108,.032),(floor+.158,.032),(floor+.176,.017)],'piece',wood,n=10)
        S.lathe(0,0,[(floor+.05,.0125),(hem+.05,.0125)],'bronze'if brass else 'piece',LAITON if brass else wood,n=8)
        S.lathe(0,0,[(floor+.19,.019),(floor+.222,.019)],'bronze',LAITON,n=8)
        # Linen neck, brass ferrule and the turned cap of a tailor's bust.
        z=self.table[-1][0];r=self.table[-1][1]-.006
        S.lathe(0,.014,[(z-.05,r+.004),(z+.018,r-.004),(z+.071,r-.007)],'tissu',0xd8c8a9,n=16,aspect=.93)
        S.lathe(0,.014,[(z+.066,r),(z+.076,r)],'bronze',LAITON,n=16,aspect=.93)
        S.lathe(0,.014,[(z+.074,r-.007),(z+.085,.036),(z+.097,.015),(z+.112,.023),(z+.128,.026),(z+.143,.020),(z+.153,.006)],
                'bronze'if brass else 'piece',LAITON if brass else wood,n=12)

    def shell(self,col,low,high,rows,n=28,shade=None):
        """Garment body with its own drape and the shade that settles in it."""
        z=span(low,high,rows)
        angles=[*span(-pi/2,pi*1.5,n,False)]
        def tone(i,j):
            t=angles[j];v=z[i]
            arm=abs(cos(t))**6*(1 if v<1.5 else 0)
            dip=max(-1.,min(1.,self.fold(t,v)*130))
            return (.93-.23*arm+.22*dip)*(shade(t,v)if shade else 1.)*(.80 if i==0 else 1.)
        self.loft([[self.skin(t,v)for t in angles]for v in z],'tissu',col,tone)

    def sleeve(self,s,col,end=.985,r=1.,cuff=None):
        R=self.R;a=self.table[7][1]if self.homme else self.table[8][1]
        path=[(-.040,.012,1.590,.022),(-.017,.009,1.582,.049),(.004,.006,1.552,.064),(.017,.004,1.49,.068),(.026,.004,1.40,.063),
              (.034,.002,1.31,.060),(.040,-.004,1.225,.057),(.043,-.013,1.15,.054),(.043,-.024,1.07,.050),(.041,-.033,end,.046)]
        phase=R.uniform(0,tau);n=12;rings=[]
        for i,(u,y,z,q) in enumerate(path):
            if not self.homme:q*=.88;z-=.012
            ring=[]
            for t in span(0,tau,n,False):
                # Diagonal breaks gather on the inner elbow.
                k=.0085*math.exp(-((z-1.20)/.15)**2)*sin(z*74+t*1.6*s+phase)+.0016*sin(z*39+2*t+phase)if 1<i<len(path)-1 else 0
                ring.append((s*(a+u)+(q*r+k)*cos(t),y+(q*r*1.10+k)*sin(t),z))
            rings.append(ring)
        self.loft(rings,'tissu',col,lambda i,j:(.93 if i%2 else 1.0)*(.76 if cos(tau*j/n)*s<-.6 and i>2 else 1.))
        x=s*(a+.041)
        if cuff:self.loft([self.oval(x,-.034,z,.036*r,.040*r,n)for z in (end+.02,end-.013)],'tissu',cuff)
        else:self.loft([self.oval(x,-.033,z,.048*r*q,.052*r*q,n)for z,q in ((end+.050,.99),(end+.046,1.035),(end-.002,1.02))],
                       'tissu',mod(tint(col),.93))

    def nape(self,lift,z,open_,n=13,drop=0.):
        """Round the back of the neck from one side of the opening to the other."""
        a,front,back,y=self.girth(self.table[-1][0])
        out=[]
        for t in span(-pi/2+open_,pi*1.5-open_,n):
            u=max(0.,-sin(t))
            out.append(((a+lift)*cos(t),y+((front if sin(t)<0 else back)+lift)*sin(t),z-drop*u))
        return out

    # --- clothes -------------------------------------------------------
    def revers(self,col,vee,high,wide):
        """Shirt opening, rolled lapels, notched collar and one lapped front."""
        n=8;neck=.052 if self.homme else .045
        for s in (-1,1):
            rows=[]
            for v in span(0,1,n):
                z=vee+(high-vee)*v
                inner=.004+(neck-.004)*v**.86
                broad=wide*max(.10,min(1.,(v/.64)**.72))if v<.66 else wide*.50
                rows.append((s*inner,s*(inner+broad),z,z+(.012 if v<.66 else -.008)*min(1,v*3)))
            self.patch(rows,lambda u,v:.0125-.0035*u,col,m=3,thick=.012,shade=lambda u,v:1.09-.09*u)
        self.band(self.nape(.013,high+.014,.52,13,.018),.0055,.021,mod(tint(col),1.05),tilt=.34)

    def buttons(self,x,zs,col,r=.019):
        for z in zs:
            p=self.on(x,z,.007);q=self.on(x,z,.0125)
            self.S.beam(p,(p[0],q[1],p[2]),r,'piece',col,sides=10)

    def lapped(self,col,low,high):
        self.patch([(-.013,.105,z)for z in span(low,high,8)],lambda u,v:.0065-.0085*u,col,m=3,thick=.010)

    def pocket(self,x,z,w,h,col,lift=.0068):
        self.patch([(x-w/2,x+w/2,z-h/2),(x-w/2-.001,x+w/2+.001,z),(x-w/2,x+w/2,z+h/2)],lift,col,m=3)

    def drape(self,gain,waist=1.20,m=5):
        a,b,c=(self.R.uniform(0,tau)for _ in range(3))
        def fold(t,z):
            pull=math.exp(-((z-waist)/.11)**2)
            low=max(0.,waist-z)
            return gain*(.65*pull*sin(z*62+3*sin(t+a)+b)+min(1.,low*3.2)*sin(m*t+a+low*1.4)+.35*sin(2*t+z*17+c))*min(1.,max(0.,(1.60-z)*9))
        self.fold=fold

    def veste(self,col,shirt,tie):
        self.ease=.011;self.drape(.0068)
        low=.955 if self.homme else 1.02
        self.shell(col,low,1.652 if self.homme else 1.632,12)
        for s in (-1,1):self.sleeve(s,col,cuff=shirt)
        vee,high=(1.285,1.634)if self.homme else(1.265,1.614)
        self.lapped(col,low+.004,vee+.014)
        neck=.066
        self.patch([(-neck*v**.8-.004,neck*v**.8+.004,vee+(high+.008-vee)*v)for v in span(0,1,8)],.0045,shirt,m=4,
                   shade=lambda u,v:.82+.18*min(1,abs(u-.5)*-2.2+1.5))
        z=self.table[-1][0]
        self.band(self.nape(.006,z+.012,.16,13,.012),.0045,.020,shirt,tilt=.12)
        if tie:
            width=lambda v:.0165+.011*(1-v)
            self.patch([(-width(v),width(v),vee+.006+(high-.030-vee)*v)for v in span(0,1,7)],.0098,tie,m=2,thick=.008,
                       shade=lambda u,v:1.12 if int(v*13)%2 else .92)
            self.patch([(-.013,.013,high-.034),(-.019,.019,high-.012),(-.021,.021,high+.002)],.0165,tie,m=2,thick=.014)
        self.revers(col,vee,high,.082 if self.homme else .066)
        self.buttons(0,(vee-.012,vee-.112),0x4a372a)
        for s in (-1,1):self.pocket(s*(.112 if self.homme else .095),1.108,.118 if self.homme else .092,.043,mod(tint(col),.96))
        if self.homme:
            self.pocket(.112,1.452,.076,.013,mod(tint(col),.94))
            self.patch([(.090,.134,1.455),(.093,.131,1.468),(.104,.112,1.483)],.0062,shirt,m=2,thick=.008)

    def ceinture(self,z,col,buckle=True,height=.017):
        path=[self.skin(t,z,.0075)for t in span(-pi/2,pi*1.5,24,False)]
        self.band(path,.0045,height,col,'piece',closed=True)
        if buckle:
            p=self.on(0,z,.0145)
            for k in (-1,1):
                self.S.block(p[0],p[1],z+k*.0195,.046,.006,.006,'bronze',LAITON)
                self.S.block(p[0]+k*.020,p[1],z,.006,.006,.033,'bronze',LAITON)

    def manteau(self,col,knit,_):
        self.ease=.019;self.drape(.0125,1.19,6)
        self.shell(col,.655,1.655 if self.homme else 1.634,16)
        for s in (-1,1):self.sleeve(s,col,.975,1.10)
        vee,high=(1.300,1.634)if self.homme else(1.285,1.612)
        self.lapped(col,.660,vee+.014)
        self.patch([(-.066*v**.8-.004,.066*v**.8+.004,vee+(high+.008-vee)*v)for v in span(0,1,8)],.0045,knit,m=5,
                   shade=lambda u,v:.86+.14*(round(u*5)%2))
        # Folded roll neck, set inside the coat collar.
        z=self.table[-1][0]
        loop=[(x,y,z+.020)for x,y,_ in self.nape(.002,z,0,23)[:-1]]
        self.band(loop,.010,.027,knit,closed=True,shade=lambda i,j:1.05 if i%2 else .87)
        self.revers(col,vee,high,.100 if self.homme else .080)
        self.ceinture(1.195,mod(tint(col),.86)if self.homme else 0x5a3b28,True,.021)
        self.buttons(.046,(1.075,.955,.835),0x3b2a20,.024)
        self.buttons(-.046,(1.075,.955,.835),0x3b2a20,.024)
        for s in (-1,1):self.pocket(s*.125,1.055,.030,.145,mod(tint(col),.95),.0075)

    def maille(self,col,scarf,stripe):
        self.ease=.014;self.drape(.0105,1.10,4)
        self.shell(col,1.012,1.640 if self.homme else 1.618,11)
        for s in (-1,1):self.sleeve(s,col,1.0,1.04)
        path=[self.skin(t,1.004,-.001)for t in span(-pi/2,pi*1.5,36,False)]
        self.band(path,.006,.030,col,closed=True,shade=lambda i,j:1.04 if i%2 else .78)
        # A tartan lambswool scarf, crossed once below the throat.
        a,front,back,y=self.girth(self.table[-1][0])
        loop=[((a+.030)*cos(t),y+((front if sin(t)<0 else back)+.028)*sin(t),self.table[-1][0]-.004+.024*sin(t))
              for t in span(-pi/2,pi*1.5,24,False)]
        self.band(loop,.024,.036,scarf,n=8,p=2.3,closed=True,shade=lambda i,j:.80+.24*(i%3>0)*(1 if j%4 else .8))
        dark=tint(stripe)
        for s,low,lift in ((-1,1.245,.012),(1,1.300,.021)):
            rows=[(s*(.010+.026*v)-.037,s*(.010+.026*v)+.037,1.625+(low-1.625)*v)for v in span(0,1,11)]
            self.patch(rows,lift,scarf,m=4,thick=.010,shade=lambda u,v:(.86 if int(v*11)%3==1 else 1.03)*(.91 if .3<u<.6 else 1))
            for v in (.70,.84):
                z=1.625+(low-1.625)*v;x=s*(.010+.026*v)
                self.patch([(x-.0372,x+.0372,z),(x-.0372,x+.0372,z+.014)],lift+.0022,dark,m=4,thick=.010)
            p=s*.036
            for k in range(7):
                q=self.on(p-.033+k*.011,low+.004,lift-.005)
                self.S.beam(q,(q[0],q[1],q[2]-.028),.0044,'tissu',scarf,sides=5)

    def jupe(self,col,top,hem,flare,pleats=16,swell=.72):
        """Knife pleats held by a waistband and opening towards the hem."""
        n=pleats*4;rows=span(0,1,5);rings=[];step=(0,.75,1.,.30)
        for v in rows:
            z=top+(hem-top)*v;w=v**swell
            a=.133+flare*w;b=.106+flare*.93*w;amp=.0025+.0165*v
            rings.append([((a+amp*step[j%4])*cos(t),(b+amp*step[j%4])*sin(t),z)for j,t in enumerate(span(-pi/2,pi*1.5,n,False))])
        self.loft(rings[::-1],'tissu',col,lambda i,j:(.70,.93,1.05,.86)[j%4])

    def robe(self,col,belt,_):
        self.ease=.006;self.drape(.0022,1.26,4)
        self.jupe(col,1.212,.675,.128)
        self.shell(col,1.190,1.560,7)
        # Wide boat neck and small set-in sleeves over the linen form.
        ease=self.ease;fold=self.fold
        self.fold=lambda t,z:0.;self.ease=.0015
        self.shell(0xd8c8a9,1.535,1.643,3,22)
        self.ease,self.fold=ease,fold
        self.band([self.skin(t,1.559,.0005)for t in span(-pi/2,pi*1.5,28,False)],.0045,.008,mod(tint(col),.90),closed=True)
        for s in (-1,1):
            x=self.table[8][1]
            self.loft([self.oval(s*(x+u),.006,z,q,q*1.12,14)for u,z,q in ((-.045,1.558,.025),(-.022,1.553,.045),(.004,1.520,.056),(.018,1.465,.058),(.026,1.405,.057),(.026,1.397,.053))],
                      'tissu',col,lambda i,j:.90 if i==5 else 1.)
        self.ceinture(1.208,belt,True,.019)

    def tailleur(self,col,skirt,_):
        self.table=FEMME
        # Hung from the hip, so the jacket closes cleanly over the pleats.
        self.jupe(skirt,1.085,.690,.104,swell=1.)
        self.veste(col,0xe6ded0,None)

    # --- stock ---------------------------------------------------------
    def folded(self,x,y,z,w,d,n):
        """Knitwear stacked with its rounded folds towards the pavement."""
        for k in range(n):
            t=self.R.uniform(.034,.046);c=self.R.choice(self.LAINES);dx=self.R.uniform(-.006,.006)
            rows=((0,.965),(.30,1.),(.50,.972),(.72,1.),(1,.955))
            self.loft([self.oval(x+dx,y,z+t*v,w*.5*q,d*.5*q,16,6.)for v,q in rows],'tissu',c,
                      lambda i,j:.66 if i in (0,2) else 1.)
            z+=t+.0012
        return z

    def hatbox(self,x,y,z):
        S=self.S;c,trim=self.R.choice([(0xd9c7a2,0x6e343b),(0x44614f,0xd9c7a2),(0x34466b,LAITON)])
        S.lathe(x,y,[(z,.122),(z+.002,.124),(z+.118,.124)],'piece',c,n=24)
        S.lathe(x,y,[(z+.110,.127),(z+.112,.129),(z+.152,.129),(z+.155,.126)],'piece',c,n=24)
        S.lathe(x,y,[(z+.052,.1255),(z+.054,.1268),(z+.072,.1268),(z+.074,.1255)],'tissu',trim,n=24)
        return z+.155

    def hat(self,x,y,z,col):
        rows=((0,.128,.150),(.004,.132,.156),(.009,.128,.151),(.013,.092,.112),(.022,.079,.099),(.070,.074,.094),(.095,.066,.086),(.103,.048,.066),(.099,.018,.036))
        self.loft([self.oval(x,y,z+q,b,a,20)for q,a,b in rows],'tissu',col)
        self.band([(px,py,z+.031)for px,py,_ in self.oval(x,y,0,.0985,.0785,20)],.0035,.010,0x35302d,closed=True)

    def handbag(self,x,y,z,col):
        dark=mod(tint(col),.86)
        self.loft([self.oval(x,y,z+q,a,b,20,5.)for q,a,b in ((0,.108,.043),(.008,.118,.050),(.075,.115,.047),(.140,.103,.036),(.156,.096,.027))],'piece',col)
        S=self.S;f=y-.052
        S.prism([(x-.107,z+.153),(x-.112,z+.084),(x-.080,z+.066),(x+.080,z+.066),(x+.112,z+.084),(x+.107,z+.153)],f-.004,f+.013,'piece',dark,axis=1)
        S.block(x,f-.008,z+.076,.026,.007,.020,'bronze',LAITON)
        arc=[(x+.066*cos(t),y,z+.150+.098*sin(t))for t in span(0,pi,8)]
        for a,b in zip(arc,arc[1:]):S.beam(a,b,.0105,'piece',dark,sides=6)

    def shoes(self,x,y,z,col):
        S=self.S
        for s in (-1,1):
            c=x+s*.062
            rows=((-.142,.012,.024),(-.132,.030,.034),(-.105,.041,.043),(-.060,.043,.055),(-.015,.036,.074),(.030,.031,.090),(.085,.034,.098),(.118,.030,.094),(.131,.015,.080))
            rings=[[(c+a*self.power(cos(t),2.6),y+v,z+.017+b*.5+b*.5*self.power(sin(t),2.6))for t in span(0,tau,12,False)]for v,a,b in rows]
            self.loft(rings,'piece',col)
            self.loft([[(c+q*cos(t)*(.043 if sin(t)<.3 else .036),y-.004+q*.142*sin(t),z+h)for t in span(0,tau,18,False)]for h,q in ((0,.985),(.002,1.),(.017,1.),(.0185,.98))],'piece',0x3a2a20)
            S.beam((c-.018,y-.022,z+.093),(c+.018,y-.022,z+.093),.006,'piece',0x2b211b,sides=6)
            S.beam((c-.018,y+.002,z+.101),(c+.018,y+.002,z+.101),.006,'piece',0x2b211b,sides=6)

    def card(self,x,y,z,col):
        """Season card on a small oak easel; the drawing is a cut paper coat."""
        S=self.S;H=.262;W=.186
        for u in (-1,1):
            S.block(x+u*W*.5,y,z+H*.5+.012,.016,.018,H,'piece',0x7a5636)
            S.block(x,y,z+.012+(H if u>0 else 0),W+.016,.018,.016,'piece',0x7a5636)
        S.block(x,y+.002,z+H*.5+.012,W-.014,.006,H-.014,'piece',0xe8dfcd)
        S.prism([(x-.040,z+.066),(x+.040,z+.066),(x+.028,z+.142),(x+.043,z+.196),(x+.012,z+.214),(x,z+.198),(x-.012,z+.214),(x-.043,z+.196),(x-.028,z+.142)],y-.0055,y+.001,'piece',col,axis=1)
        for k,q in ((0,.102),(1,.066)):S.block(x,y-.003,z+.050-k*.013,q,.005,.0035,'piece',0x4a4038)
        S.beam((x,y+.012,z+.21),(x,y+.105,z+.006),.012,'piece',0x5d3f29,sides=6)

    def rail(self,y,z,left,right):
        """Clothes seen edge on, every hanger carrying its own cut and weight."""
        S=self.S;R=self.R
        S.beam((left,y,z),(right,y,z),.026,'iron',0x7b6a4e,sides=10)
        for u in (left+.035,right-.035):S.beam((u,y,.032),(u,y,z),.024,'iron',0x7b6a4e,sides=8)
        x=left+.12;palette=R.sample(self.LAINES,5)
        while x<right-.10:
            if R.random()<.10:x+=.13;continue
            t=R.uniform(.019,.030);hem=R.choice([.92,.98,.78,1.02]);c=R.choice(palette);p=R.uniform(0,tau);reach=R.uniform(.186,.214)
            rows=((-.052,.40,.18),(-.074,.88,.58),(-.108,1.,.95),(-.36,1.02,1.),(hem-z,1.12,1.04))
            rings=[]
            for q,a,b in rows[::-1]:
                rings.append([(px+.007*sin(6*(py-y)/reach+p+q*4)*min(1,-q*4),py,pz)for px,py,pz in self.oval(x,y,z+q,t*a,reach*b,10,2.6)])
            self.loft(rings,'tissu',c,lambda i,j:.80 if i==0 else(1.05 if j%2 else .88))
            S.beam((x,y,z-.055),(x,y,z+.017),.005,'iron',0xb7b0a5,caps=False)
            x+=R.uniform(.072,.092)

    def spots(self):
        """Low-voltage track behind the transom, one adjustable head per form."""
        S=self.S;y=.355;z=self.h-.062
        S.block(0,y,z,self.w-.14,.024,.020,'iron',0x3a3937)
        reach=min(self.w*.5-.13,.86)
        for s in (-1,1):
            u=s*reach
            S.beam((u,y,z-.006),(u,y,z-.046),.010,'iron',0x3a3937,sides=8)
            a,b=Vector((u,y-.030,z-.044)),Vector((u-s*.018,y+.052,z-.098))
            S.beam(a,b,.056,'iron',0x3a3937,sides=14)
            # Keep the lens apart from the ceiling pendant that lights the bay.
            n=(b-a).normalized()
            S.beam(b-n*.004,b+n*.003,.045,'lampes'if reach>.70 else 'piece',0xffe2b4,sides=14)

    def dress(self,count):
        S=self.S;w=self.w;front,top=.166,.306
        # Two waxed oak steps with a brass nosing; the forms stand on the upper.
        S.block(0,.313,(front+.031)*.5,w-.13,.306,front-.031,'piece',0x7d5d40,ch=.006,axis=0)
        S.block(0,.768,(top+.031)*.5,w-.13,.604,top-.031,'piece',0x7d5d40,ch=.006,axis=0)
        for y,z in ((.158,front),(.464,top)):S.block(0,y,z-.013,w-.126,.007,.009,'bronze',LAITON)
        looks=self.SAISON[self.homme];first=self.R.randrange(len(looks))
        for i in range(count):
            u=(i+.5)*w/count-w*.5
            cut,col,second,third=looks[(first+i)%len(looks)]
            self.table=HOMME if self.homme else FEMME
            with S.local(u,.745,0,ang=self.R.uniform(.06,.19)*(-1 if u>0 else 1)):
                hem={'veste':.955,'manteau':.655,'maille':.975,'robe':.675,'tailleur':.69}[cut]
                self.stand(top,hem,self.R.random()<.5)
                getattr(self,cut)(col,second,third)
        self.props(front-.002,count)
        self.rail(self.d-.36,1.735,-w*.5+.13,w*.5-.13)
        self.spots()

    def props(self,z,count):
        R=self.R;w=self.w
        slots=[(i+1)*w/count-w*.5 for i in range(count-1)] or [0]
        slots+=[-w*.5+.27,w*.5-.27] if w>1.7 else [w*.5-.24]
        kinds=['stack','card','shoes','box','stack']if self.homme else ['bag','stack','box','card','bag']
        k=R.randrange(len(kinds))
        for i,u in enumerate(sorted(slots)):
            kind=kinds[(k+i)%len(kinds)];y=.315
            if kind=='stack':self.folded(u,y,z,.255,.235,R.choice((3,4)))
            elif kind=='card':self.card(u,y-.03,z,R.choice(self.LAINES))
            elif kind=='shoes':self.shoes(u,y-.01,z,R.choice((0x7a4a2b,0x4a2c1f)))
            elif kind=='bag':self.handbag(u,y,z,R.choice((0x7c4a2c,0x6d2a30,0x34353a)))
            else:
                t=self.hatbox(u,y,z)
                self.hat(u,y,t,R.choice((0x4a4c53,0x7b6852,0xa58d6c)))


class Front:
    def __init__(self,S,name,site):
        self.S=S;self.name=name;self.site=site
        self.W=site['length']
        self.H=min(min(a,b) for l,r,a,b in site['outline'])
        self.relief=[]
        self.tint=.97
        self.facing='stone'
    def ground(self,x):
        d=self.site['ground']
        return float(np.interp(x,np.linspace(.05,self.W-.05,len(d)),d))
    def cut(self,x,z,w,h,depth=.193,c=.89,liner='mineral',sill=True):
        S=self.S
        a=x-w*.5;b=x+w*.5;l=z;u=z+h
        assert -.012<a and b<self.W+.012,(self.name,'beyond façade',a,b,self.W)
        assert h>.06 and w>.05
        self.relief.append((a,b,l,u))
        if depth<.003:return
        # Return jambs, soffit and threshold. The stone returns are shaded
        # towards the back, leaving no paper-thin or unsupported apertures.
        for j in [a,b]:
            S.block(j,.5*depth,.5*(u+l),.024,depth+.003,h+.022,liner,c,
                vary=lambda X,Y,Z: max(.45,1-.51*Y/depth))
        # Project the soffit lip beyond the facade. Set the ceiling back
        # behind that edge, leaving its depth and the room height intact.
        S.block(x,.5*depth-.003,u,w+.01,depth+.006,.021,liner,mod(c,.70))
        if sill:S.block(x,depth*.5,l,w+.017,depth+.015,.021,liner,c)
    def finish(self,plinth=True,course=True,pipe=True):
        S=self.S;W=self.W;H=self.H;mat=self.facing
        S.section('02 · Tuffeau et enduits',self.name+' · maçonnerie')
        # Break wall strips at the edges of all holes and the surveyed eaves.
        Rf=self.relief;lo=-.75
        for sl,sr,sy,ey in self.site['outline']:
            if sr-sl<.0009:continue
            def top(x):return lin(sy,ey,(x-sl)/(sr-sl))+.012
            cuts=sorted({sl,sr}|{t for row in Rf for t in row[:2] if sl<t<sr})
            for a,b in zip(cuts,cuts[1:]):
                if b-a<.0005:continue
                q=(a+b)*.5
                holes=sorted((l,u) for left,right,l,u in Rf if left<q<right)
                def write_wall(l,r,cap=False):
                    al,bl=top(a),top(b)
                    if min(al,bl)<l+.001:
                        if max(al,bl)<=l+.001:return
                    h1,h2=min(al,r),min(bl,r)
                    p=[(a,0,l),(b,0,l),(b,0,max(l+.001,h2)),(a,0,max(l+.001,h1))]
                    def lum(x,z):
                        v=max(0,z-self.ground(x))
                        shade=.68+.32*min(v/1.65,1)
                        if v>3:shade*=min(1,.70+max(0,top(x)-v)*.42)
                        return mod(self.tint,shade)
                    if min(h1,h2)>l+.001:
                        self.wall(p,mat,[lum(x,z) for x,y,z in p])
                    elif max(h1,h2)>l+.01:
                        m=lin(a,b,(l-h1)/(h2-h1))
                        p=[(a,0,l),(m,0,l),(a,0,h1)] if h1>l else [(m,0,l),(b,0,l),(b,0,h2)]
                        self.wall(p,mat,[lum(x,z) for x,y,z in p])
                k=lo
                for l,u in holes:
                    if l-k>.002:write_wall(k,l)
                    k=max(k,u)
                write_wall(k,40,True)
                if plinth:
                    e=min(.42,*[e[0] for e in holes],1.)
                    if e>-.08:
                        self.base_course(a,b,e)
        if course and H>4.1:
            self.eaves()
        if pipe and not S.low and H>2:
            self.pipe(W-.077 if pipe==True else float(pipe))
    def pipe(self,x):
        S=self.S;H=self.H
        S.lathe(x,-.116,[(-.33,.059),(.77,.059),(.80,.069),(.83,.069),(.85,.052),(H-.36,.052),(H-.24,.070),(H-.18,.078)],'iron',ZINC,n=9)
        for k in np.arange(.71,H-.12,1.82):
            S.lathe(x,-.116,[(k-.025,.069),(k+.025,.069)],'iron',0x535250,n=8)
            S.block(x,-.048,k,.163,.115,.024,'iron',0x645f5a)
    def base_course(self,a,b,e):
        self.S.block(.5*(a+b),-.012,(e-.45)/2,b-a,.036,e+.45,'damp',.92)
    def wall(self,points,mat,colour):
        self.S.put(points,[tuple(range(len(points)))],mat,colour)
    def eaves(self):
        S=self.S;H=self.H;W=self.W
        for dz,out,h,c in [(-.30,.060,.16,.926),(-.172,.104,.09,.91),(-.095,.148,.063,.95)]:
            S.block(W/2,-out*.5,H+dz,W+.018,out+.01,h,'mineral',c)
    def band(self,h,w=.106,d=.09,c=.97):
        self.S.block(self.W/2,-d*.5,h,self.W+.011,d+.007,w,'mineral',c,ch=.006)
    def plate(self,n,x,z=3.12):
        if self.S.low:return
        self.S.block(x,-.037,z,.233,.071,.156,'paint',BLEUNUIT,ch=.007)
        self.S.label(n,x,-.075,z,.067 if int(n)<10 else .133,.098)
    def quoins(self,x,upper=None,off=.316):
        hh=upper if upper else self.H-.26
        for i in range(math.ceil(hh/.326)):
            h=hh/math.ceil(hh/.326)
            w=off*(1 if i%2 else 1.48)
            self.S.block(w/2 if x==0 else self.W-w/2,-.028,i*h+h/2,w,.073,h-.004,'stone',.86+R.random()*.14)
    def shade(self,x,z,w,h,c,kind='slat',side=0):
        S=self.S
        if side:
            with S.local(x+side*(w*.5+.043),-.073,z,ang=-side*(.56 if kind=='half' else .034)):
                self.leaf(side*w*.25,0,0,w*.486,h,c,kind)
        else:
            self.leaf(x-w*.25,.014,z,w*.491,h,c,kind)
            self.leaf(x+w*.25,.014,z,w*.491,h,mod(c,.92),kind)
    def leaf(self,x,d,z,w,h,c,kind):
        S=self.S
        S.block(x,d,z+h*.5,w,.054,h,'paint',c,ch=.006)
        if S.low:return
        if kind in ('slat','half','louvre'):
            n=1 if kind=='louvre' else 2
            for i in range(n):
                low=h*i/n+.062;high=h*(i+1)/n-.056
                if kind=='louvre':low=h*.67
                S.slab(x,d-.028,z+(low+high)*.5,w-.090,high-low,mod(c,.36),'paint')
                for j in np.arange(low+.014,high,.054):
                    S.slab(x,d-.033,z+j,w-.093,.031,mod(c,1.04),'paint')
        else:
            for u in (-.299,-.10,.10,.299):S.slab(x+w*u,d-.028,z+h*.5,.009,h,mod(c,.35),'paint')
        for u in [.14,.846]:
            if kind=='bois':S.block(x,d-.041,z+h*u,w+.01,.034,.058,'paint',mod(c,.88))
            if kind=='iron':S.block(x,d-.04,z+h*u,w*.79,.025,.032,'iron',FER)


    def glazing(self,x,y,z,w,h,col,mat,tone=None,dormer=False):
        self.S.slab(x,y,z,w,h,col,mat,tone)
        return False

    def window(self,x,z,w=1.05,h=1.70,c=CLAIR,shutter=None,bar=0,grid=3,arc=0.,trim=.12,
               pediment=False,blind=False,volet=None,depth=.217):
        S=self.S
        self.cut(x,z,w,h,depth)
        d=depth-.03
        l=x-w*.5;r=x+w*.5
        solid=shutter in ('slat','closed','bois','louvre','iron')
        if not solid:
            # Ebonised or pale timber, real muntins and graded, dark glass.
            glass=R.choice([0x3e4543,0x344351,0x333333,0x423e39,0x3d474e,0x2d3e4c])
            mapped=self.glazing(x,d+.016,z+.5*h,w+.022,h+.023,glass,'nuit' if R.random()>.48 else 'glass',.33)
            if not S.low:
                if blind:
                    v=R.choice([.12,.28,.96,.8])
                    S.slab(x,d-.003,z+h*(1-v*.5),w,h*v,0xccc6c0)
                    for a in np.arange(z+h-h*v,z+h,.042):
                        S.slab(x,d-.011,a,w,.008,0x988a83)
                elif R.random()>.42:
                    # A split curtain catches a thin strip of reflected skylight.
                    for side in (-1,1):
                        for k in range(5):
                            width=w*.036
                            q=x+side*(w*.464-width*k)
                            # Maintain the street's seeded night schedule even when
                            # the curtain is part of the projected room.
                            shade=mod(0x877b73,.52+.32*R.random())
                            if not mapped:S.slab(q,d+.012,z+h*.5,width,h*.935,shade,'matte',.55)
                for pos in (l+.032,r-.032,x):
                    S.block(pos,d-.008,z+h*.5,.071 if pos==x else .074,.064,h,'paint',c)
                for a in span(.038,h-.044,grid):
                    S.strip(x,d-.023,z+a,w,.069 if a<.07 or a>h-.069 else .032,c,'paint',.043)
                if grid>3:
                    for side in (-1,1):S.strip(x+side*w*.25,d-.018,z+h*.5,.026,h,c,'paint')
                if shutter:
                    for q in (-1,1):self.shade(x,z,w,h,volet or c,shutter,q)
        else:
            S.slab(x,d,z+.5*h,w,h,0x352f30,'matte')
            self.shade(x,z,w,h,volet or c,shutter)
        self.surround(x,z,w,h,trim,arc,c,pediment)
        if not S.low and bar:
            S.rail(x,-.197,z+.023,w+.171,.69 if bar==1 else .82,FER if bar!=3 else LIN,bar!=1)
            for s in (-1,1):
                S.block(x+s*(w*.5+.086),-.094,z+(.71 if bar==1 else .84),.038,.222,.037,'iron',FER)
    def surround(self,x,z,w,h,trim,arc,c,pediment):
        S=self.S;l=x-w*.5;r=x+w*.5
        S.block(x,-.063,z-.063,w+.224,.264,.141,'mineral',.88,ch=.011)
        if not S.low:
            S.block(x,-.049,z-.136,w+.147,.176,.049,'mineral',.67)
            if trim>0:
                for t in (l-trim*.47,r+trim*.47):
                    S.block(t,-.024,z+h/2,trim,.065,h+.05,'stone',.981,ch=.004)
                    S.slab(t+math.copysign(trim*.369,x-t),-.06,z+h*.5,.014,h,.73,'mineral')
                if arc<=.01:
                    S.block(x,-.028,z+h+trim*.665,w+2.03*trim,.073,trim*1.35,'stone',1.,ch=.006)
                    if pediment:
                        S.block(x,-.102,z+h+trim*1.55,w+2.9*trim,.21,.091,'mineral',.88,ch=.008)
                        S.block(x,-.063,z+h+trim*1.85,w+2.2*trim,.117,.127,'mineral',.96)
                else:self.voute(x,z+h,w,arc,trim,c,False)
    def voute(self,x,z,w,drop,trim,c,fill=True):
        S=self.S
        n=6 if S.low else 12
        if fill:S.block(x,.027,z+.013,w,.025,.048,'stone',1.)
        # Segmental lintel with radiating voussoirs, wedge-shaped keys.
        for i in range(n):
            def corner(f,outer=0.):
                xloc=(f-.5)*(w+2*outer*trim)
                return (x+xloc,z+outer*trim-((f-.5)*2)**2*drop)
            a=i/n;b=(i+1)/n
            shape=[corner(a),corner(b),corner(b,1),corner(a,1)]
            S.prism(shape,-.065,.145,'mineral',.82+.17*R.random(),1)
            if not S.low:
                p=corner(a);q=corner(a,1)
                S.curve([p,q],-.066,.006,0xa99f8c)
    def stair(self,x,w,z,steps):
        S=self.S
        s0=self.ground(x)
        for i in range(steps):
            t=(steps-i)*.289
            top=lin(s0,z,(i+1)/steps)
            S.block(x,-t*.5+.009,s0-.205+(top-s0)*.5,w+.128,t+.06,top-s0+.41,'mineral',.88,ch=.021)
            S.block(x,-t+.006,top-.037,w+.147,.121,.078,'stone',.918,ch=.012)
    def frame(self,x,w,z,h,arc,c):
        S=self.S
        if arc:self.voute(x,z+h,w,arc,.17,c)
        if not S.low:
            for a in (-1,1):
                S.block(x+a*(w*.5+.086),-.012,z+h*.5,.175,.064,h,'stone',.97)
            if not arc:S.block(x,-.029,z+h+.099,w+.37,.086,.2,'stone',.98,ch=.008)
    def door(self,x,w=1.02,h=2.49,c=BRUN,z=None,style='raised',d=.169,arc=0,transom=.32,steps=0):
        S=self.S
        if z is None:z=self.ground(x)+.078
        self.cut(x,z,w,h,d)
        if steps>0:self.stair(x,w,z,steps)
        self.frame(x,w,z,h,arc,c)
        if style=='gate':
            S.block(x,d,z+h*.5,w,.036,h,'paint',mod(c,.64))
            if S.low:return
            for i in range(round(w/.135)):
                part=w/round(w/.135)
                S.block(x-w*.5+part*(i+.5),d-.033,z+h*.5,part-.005,.042,h-.013,'paint',mod(c,.80+.24*R.random()))
            self.gate_fittings(x,d,z,h,c)
            return
        S.block(x,d+.016,z+h*.5,w,.062,h,'paint',c)
        if S.low:return
        f=d-.021
        clear=h-transom
        if transom>.11:
            S.slab(x,f,z+h-transom*.5,w-.096,transom-.077,VERRE,'glass')
            for g in (-.166,.16):S.strip(x+g*w,f-.005,z+h-transom*.5,.018,transom,c)
        pairs=2 if w>1.45 else 1
        for i in range(pairs):
            span=w/pairs;u=x-w*.5+span*(i+.5)
            if style=='bois':
                for t in np.arange(u-span*.5+.047,u+span*.49,.133):
                    S.slab(t,f,z+clear*.5,.009,clear,mod(c,.38))
            else:
                S.panel(u,f,z+.36,span*.812,.489,c)
                if style in ('vitre','grille'):
                    gw=span-.183;gh=clear-.85
                    S.slab(u,f,z+.734+gh*.5,gw,gh,0x343b40,'glass',.37)
                    S.strip(u,f-.022,z+.734+gh*.5,.032,gh,c)
                    if style=='vitre':
                        for j in (1,2):S.strip(u,f-.016,z+.734+gh*j/3,gw,.027,c)
                    else:
                        for k in (-1,1):
                            v=u+k*gw*.243
                            S.strip(v,f-.024,z+.734+gh*.5,.017,gh,FER,'iron')
                            for turn in (-1,1):
                                path=[(v+gw*.182*cos(t*pi*4),z+.734+gh*(.53+.47*t*turn)) for t in np.linspace(0,1,18)]
                                S.curve(path,f-.043,.016,c)
                else:
                    for k in (-1,1):S.panel(u+k*span*.204,f,z+.695+(clear-.77)*.5,span*.367,clear-.789,c)
            self.pull(u,f,z,span)
    def gate_fittings(self,x,d,z,h,c):
        S=self.S
        S.block(x,d-.078,z+h/2,.063,.071,h,'paint',c)
        S.block(x-.111,d-.108,z+1.12,.04,.031,.18,'bronze',LAITON)
        S.block(x+.218,d-.111,z+.86,.316,.044,.054,'iron',FER)
    def pull(self,u,f,z,span):
        S=self.S
        S.block(u-.29*span,f-.047,z+1.018,.035,.045,.243,'bronze',LAITON,ch=.005)
        S.block(u-.29*span+.039,f-.101,z+1.07,.129,.054,.03,'bronze',LAITON,ch=.009)
        S.block(u,f-.068,z+.709,.297,.044,.037,'bronze',LAITON)
    def auvent(self,x,z,w,depth,c,label=None,text=BLANC,light=False):
        S=self.S
        fall=min(.61,.11+depth*.247)
        hx=w*.5
        S.block(x,-.225,z,w+.148,.232,.149,'iron',0x635f55,ch=.036)
        if S.low:count=1
        else:count=max(3,round(w/.57))
        for i in range(count):
            l=x+(i/count-.5)*w;r=l+w/count
            color=mod(c,1+R.uniform(-.041,.039))
            S.prism([(-.24,z),(-depth,z-fall),(-depth,z-fall-.027),(-.24,z-.027)],l,r,'tissu',color,0)
            if not S.low and i>0:S.beam((l,-.23,z+.005),(l,-depth,z-fall+.005),.007,'tissu',mod(c,.86))
        S.block(x,-depth,z-fall-.104,w,.048,.215,'tissu',c,ch=.007)
        S.block(x,-depth-.024,z-fall-.201,w,.008,.009,'tissu',mod(c,1.27))
        if not S.low:
            for t in (x-hx+.09,x+hx-.09):
                S.beam((t,-.211,z-.41),(t,-depth+.04,z-fall-.067),.034,'iron',0x878580)
                S.beam((t,-.225,z-.39),(t,-depth*.64,z-fall*.70-.026),.025,'iron',0x99978c)
            if label:S.label(label,x,-depth-.028,z-fall-.109,min(3.21,w*.86),.151,text)
    def board(self,x,z,w,h,c,label,tc=BLANC,scale=.77,d=-.189,rebate=True):
        S=self.S
        S.block(x,d+.084,z,w,.16,h,'paint',c,ch=.012)
        if not S.low and rebate:
            for v in [-1,1]:S.block(x,d+.033,z+v*(h*.5-.021),w+.018,.136,.049,'paint',mod(c,1+v*.12),ch=.008)
        if label:S.label(label,x,d-.012,z,w*scale,h*.456,tc)
    def placard(self,x,z,w,h,bg,key,c=BLANC,d=.0):
        S=self.S
        S.block(x,d,z,w,.034,h,'paint',bg,ch=.009)
        S.label(key,x,d-.022,z,w*.832,h*.68,c)
    def blade(self,x,z,w,h,color,key,vertical=False):
        S=self.S
        if S.low:return
        S.block(x,-w*.5-.09,z+h*.5+.084,.052,w+.31,.052,'iron',FER)
        S.block(x,-.078,z+h*.5,.074,.129,.63,'iron',FER)
        with S.local(x,-w*.5-.238,z,pi/2):
            S.block(0,0,0,w,.096,h,'paint',color,ch=.016)
            for angle in [0,pi]:
                with S.local(ang=angle):
                    if vertical:
                        inc=(h-.16)/len(key)
                        for i,j in enumerate(key):
                            S.label(j,0,-.054,(len(key)*.5-i-.5)*inc,w*(.203 if j=='I' else .51),inc*.834)
                    else:S.label(key,0,-.054,0,w*.739,min(h*.50,w*.397))
            for u in (-w*.38,w*.38):S.block(u,0,h*.5+.04,.018,.018,.137,'iron',FER)


    def bay(self,x,w,h=2.62,c=BLEU,n=4,door=None,z=None,plinth=.41,recess=.07,stock='cafe',
            base=None,posts=True,rail=.081,light=False):
        S=self.S
        if z is None:z=max(.023,self.ground(x)+.024)
        left=x-w/2;right=x+w/2
        if isinstance(door,int):door=[door]
        if door==None:door=[]
        if isinstance(n,int):n=[w/n]*n
        else:n=[w*k/sum(n) for k in n]
        room=R.uniform(1.72,2.38)
        # Recessed display windows, angled returns into shop entries and
        # weatherproof stone floor reaching the actual street threshold.
        self.cut(x,z,w,h,room,.52,'mineral')
        S.block(x,-.018,(z-.46)*.5,w+.08,.261,z+.46,'mineral',.77,ch=.013)
        S.slab(x,room+.009,z+h*.5,w+.025,h+.045,0x58483b,'piece',.38)
        S.block(x,room*.5,z+.013,w,room,.036,'matte',0x584b46)
        if S.low:
            S.slab(x,.09,z+h*.5,w,h,0x333532,'glass')
            for j in span(left,right,len(n)):S.strip(j,.026,z+h*.5,.087,h,c)
            S.block(x,.015,z+plinth*.5,w+.023,.104,max(.071,plinth),'paint',c)
            return
        S.block(x,room*.5+.007,z+h-.009,w,room-.014,.023,'piece',0x8e8070)
        if posts:
            for j,s in [(left,-1),(right,1)]:
                q=j+s*.045
                S.block(q,-.031,z+h*.5,.20,.223,h+.069,'paint',c,ch=.017)
                S.panel(q,-.146,z+h*.55,.151,h*.711,c)
                for k,v,b in [(.10,.24,.209),(.252,.25,.067),(h-.084,.247,.137),(h+.006,.31,.05)]:
                    S.block(q,-.066,z+k,v,.245,b,'paint',mod(c,.94 if k<.2 else 1.15),ch=.013)
        t=left
        for i,width in enumerate(n):
            centre=t+width*.5
            entry=i in door
            # Door panel set back behind adjacent display faces.
            depth=recess+(.328 if entry else 0)
            threshold=.13 if entry else plinth
            j=c if base==None or entry else base
            if threshold>.025:
                S.panel(centre,depth-.037,z+threshold*.5,width-.014,threshold,j)
            S.slab(centre,depth,z+.5*(h+threshold),width,h-threshold,CIEL,'vitrine')
            if i==0:S.block(t,depth-.023,z+h*.5,rail,.102,h,'paint',c)
            S.block(t+width,depth-.023,z+h*.5,rail,.102,h,'paint',c)
            S.block(centre,depth-.027,z+h-.038,width,.082,.073,'paint',c)
            S.block(centre,depth-.023,z+threshold,width,.085,.057,'paint',c)
            if entry:
                for s in (-1,1):
                    edge=centre+s*width*.5
                    S.block(edge,recess+.139,z+h*.5,.043,.363,h,'paint',mod(c,.83))
                    S.block(edge,recess-.018,z+h*.5,rail+.018,.136,h,'paint',c,ch=.011)
                    S.block(edge-s*.061,depth-.064,z+h*.475,.051,.056,h*.93,'paint',c)
                S.block(centre,depth-.01,z+h-.347,width,.108,.071,'paint',c)
                S.block(centre+width*.319,depth-.097,z+1.12,.032,.029,.39,'bronze',LAITON)
                for v in (.948,1.29):S.block(centre+width*.319,depth-.058,z+v,.041,.117,.032,'bronze',LAITON)
                S.slab(centre,room-.012,z+1.091,width*.82,2.14,0x2d2823)
            else:
                if light:S.block(centre,depth-.034,z+h-.411,width,.092,.046,'paint',c)
                S.block(centre,room-.094,z+h-.401,width*.96,.17,.045,'matte',0x745a41)
                S.block(centre,.78,z+h-.118,.153,.153,.074,'lampes',0xffd898,ch=.018)
                self.stock(centre,z,width,room,h,stock,threshold)
            t+=width
        if stock=='cafe':
            S.block(x,room-.279,z+.525,w-.21,.423,1.05,'piece',0x473634)
            S.block(x,room-.331,z+1.072,w-.157,.512,.061,'matte',0x302724)
    def stock(self,x,z,w,d,h,kind,sill):
        S=self.S
        with S.local(x,0,z):
            if kind in ('cafe','vins','beaute','local','fromagerie','boucher','boulanger','pause'):
                small=kind in ('local','beaute')
                food=kind in ('fromagerie','boucher','boulanger','pause')
                if food:
                    S.block(0,.82,.526,w-.042,.699,.93,'piece',0x85694d,ch=.022)
                    S.block(0,.809,1.015,w-.023,.761,.077,'iron',0xb7b0a5)
                    S.block(0,1.165,1.249,w-.027,.039,.461,'matte',0x654732)
                    for k in range(2):
                        v=.969+.035*k
                        S.block(0,.655+.28*k,v,w-.044,.271,.068,'piece',0x604e3c)
                        for i in range(max(1,round(w/.26))):
                            u=-w*.5+(i+.5)*w/round(w/.26)
                            if kind=='fromagerie':
                                S.lathe(u,.649+.28*k,[(1.052+.05*k,.102),(1.132+.05*k,.106)],'piece',
                                    R.choice([0xd4ad60,0xe3ce98,0xb38a5b]),n=8)
                            else:
                                S.block(u,.655+.28*k,1.073+.057*k,.195,.213,.088,'piece',
                                    R.choice([0xb0664a,0xd18e62,0x975338,0xcca669]),ch=.032)
                for i in range(2 if food else 3):
                    a=d-.27 if kind!='vins' else .74
                    H=(1.34 if food else 1.083 if kind=='cafe' else .45)+i*(.385 if food or kind=='cafe' else .55)
                    S.block(0,a,H,w-.067,.354,.047,'piece',0x9a8061)
                    if kind=='cafe' or kind=='vins':
                        count=max(1,int(w/.161))
                        for j in range(count):
                            if R.random()>.87:continue
                            u=(j+.5)*w/count-w*.5
                            c=R.choice([0x293628,0x454b29,0x604333,0x344237,0x5d4031])
                            S.lathe(u,a-.013,[(H+.024,.043),(H+.208,.046),(H+.244,.019),(H+.30,.019)],'glass',c,n=6)
                            S.slab(u,a-.062,H+.124,.077,.101,R.choice([0xc3b79a,0x847465,0xe7d1aa]),'piece')
                            S.slab(u,a-.035,H+.28,.033,.055,0x812d27,'paint')
                    else:
                        count=max(1,int(w/.163))
                        for j in range(count):
                            u=(j+.5)*w/count-w*.5;v=R.uniform(.092,.216)
                            S.block(u,a,H+v*.5+.021,min(.134,w*.82/count),.115,v,'piece',
                                R.choice([0xb89c68,0x8d685d,0x9d8b7b,0xaaa79c,0x636657,0xb9a892]))
                if small:
                    S.block(0,.695,.32,w-.18,.491,.64,'piece',0xd1bb9d)
                    S.block(0,.72,.68,w-.134,.52,.057,'matte',0x8b7c63)
            elif kind in ('robes','divine','coiffure'):
                count=max(1,int(w/.76))
                # One draw per form keeps the neighbouring shops' sequence.
                for _ in range(count):R.choice(range(7))
                Etalage(S,w,d,h,f'{self.name} {x:.2f}',
                        homme=kind=='coiffure' and x>self.W*.62).dress(count)
            elif kind=='galerie':
                S.block(0,.598,.504,w*.816,.401,.924,'piece',0x8c806c,ch=.016)
                for i in span(-w*.26,w*.27,2):
                    H=R.uniform(.26,.41)
                    S.lathe(i,.63,[(.962,.09),(1.04,.119),(.96+H*.66,.077),(.96+H,.056)],'glass',
                        R.choice([0x7bb5bb,0x8b603e,0x818171]),n=9)
                S.block(0,d-.081,1.661,w*.674,.05,.80,'paint',0xb59860)
                S.slab(0,d-.113,1.659,w*.62,.73,0x8e9984,'piece')
            else:
                S.block(0,.92,.452,w-.121,.652,.799,'piece',0x777066)
                S.block(0,.939,.881,w-.086,.751,.072,'piece',0xc2b39c)
                S.block(-.018,1.091,1.175,.439,.052,.25,'matte',0x333638)


    def lucarne(self,x,y,z,w=1.44,h=1.72,frame=0x9b8a78,style='renaissance',shutter=False):
        S=self.S
        with S.local(x,y,z):
            c=.967;stem=w*.65
            S.block(0,.881,h*.50,w,1.96,h,'stone',.972,ch=.012)
            # Slate cheeks and recessed, leaded dormer, set above the cornice.
            for s in [-1,1]:
                S.block(s*w*.50,.927,h*.5,.019,1.795,h-.037,'slate',.92)
            S.block(0,-.071,.029,w*1.12,.32,.113,'mineral',.901,ch=.015)
            S.block(0,-.098,.124,w*1.052,.273,.096,'mineral',.932,ch=.009)
            self.glazing(0,-.105,h*.505,stem,h*.785,0x263344,'glass',.69,dormer=True)
            for s in [-1,1]:
                u=s*stem*.5
                S.block(u,-.142,h*.51,w*.059,.082,h*.792,'paint',frame)
                v=s*w*.42
                S.block(v,-.161,h*.51,w*.151,.175,h*.814,'mineral',.976,ch=.016)
                if style=='renaissance' and not S.low:
                    for j in (-1,0,1):
                        S.slab(v+j*w*.039,-.251,h*.51,.012,h*.701,0x998e7c)
                    for step in [.111,h-.15]:
                        S.block(v,-.196,step,w*.206,.175,.125,'mineral',.97,ch=.014)
            for i,t in enumerate(span(.133,h-.123,4 if shutter else 3)):
                S.block(0,-.129,t,stem,.081,.038 if i in (1,2) else .055,'paint',frame)
            S.block(0,-.138,h*.5,.063,.071,h*.82,'paint',frame)
            if shutter:
                for s in (-.25,.25):S.block(s*stem,-.138,h*.5,.028,.041,h*.81,'paint',frame)
            S.block(0,-.069,h-.006,w*1.12,.494,.141,'stone',.928,ch=.008)
            if style=='shed':
                S.block(0,.831,h+.123,w*1.31,2.528,.121,'slate',.966,skew=.061)
                for dx in span(-w*.536,w*.536,8):
                    S.beam((dx,-.407,h+.081),(dx,.597,h+.127),.043,'oak',.731)
                return
            rise=w*(.376 if style=='renaissance' else .282)
            S.prism([(-.561*w,h+.051),(.561*w,h+.051),(0,h+rise+.061)],-.218,1.796,'mineral',1.,1)
            for s in [-1,1]:
                u=s*w*.611
                v=rise+.123
                S.prism([(u,h+.063),(0,h+v),(0,h+v+.048),(u,h+.111)],-.312,2.129,'slate',.841,1)
                S.beam((u,-.213,h+.022),(0,-.213,h+v-.019),.131,'mineral',.92,depth=.104)
                if style=='renaissance':
                    S.lathe(s*w*.513,-.098,[(h+.036,.066),(h+.221,.065),(h+.376,.012)],'mineral',.934,8)
            S.block(0,-.221,h+.083,w*1.13,.207,.097,'mineral',.937,ch=.007)
    def brisis(self,left,right,z0,z1,front=-.315,inset=-.023,mat='slate'):
        S=self.S
        # A steep, slate-clad apron over the LiDAR envelope. Its triangular
        # end returns fill the narrow space up to the party wall.
        if right-left<.01:return
        S.prism([(front,z0),(inset,z1),(inset+.303,z1-.052),(inset+.297,z0)],left,right,mat,.938,0)
        S.block((left+right)*.5,front,z0,right-left,.135,.093,'iron',0x696b6b,ch=.011)
        S.block((left+right)*.5,front+.037,z0-.091,right-left,.151,.093,'mineral',.781)
    def oeil(self,x,y,z,r):
        S=self.S
        S.beam((x,y+.081,z),(x,y-.059,z),r*2.15,'iron',0x686865,sides=22)
        S.beam((x,y-.057,z),(x,y-.077,z),r*1.72,'glass',0x233145,sides=22)
        for t in (0,1):
            S.block(x,y-.092,z,r*1.851 if t else .042,.032,.034 if t else r*1.851,'iron',ZINC)
        if not S.low:
            S.curve([(x+cos(t)*r*1.26,z+sin(t)*r*1.26)for t in span(-.18,pi+.18,14)],y-.117,.057,ZINC)
            S.lathe(x,y,[(z+r*1.056,.059),(z+r*1.433,.072),(z+r*1.71,.016)],'iron',ZINC,n=7)
        S.block(x,y,z-r*1.101,r*3.1,.38,.064,'iron',0x736e67)
