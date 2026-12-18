"""Panel cuts, revere rolls, scarf wraps, leather goods and hardware."""
from resident_kit import *

class Couture:
    def __init__(self,person):
        self.w=w=person.w
        self.k=k=person.kind
        self.f=k%2==0
        self.hem=h=[0,.939,.867,.923,.906,.97,.931][k]
        waist=[0,.146,.132,.163,.126,.146,.142][k]
        hem_width=[0,.167,.185,.179,.18,.16,.172][k]
        hem_depth=[0,.126,.141,.129,.135,.119,.13][k]
        self.block=StationLine([(h,.004,hem_depth,hem_width),(h+.013,.004,hem_depth+.004,hem_width+.003),
            (1.002,.005,.118,waist+.017),(1.048,.007,.109,waist),(1.092,.007,.113,waist+.004),
            (1.16,.007,.119,waist+.007),(1.228,-.001,.124,.153 if self.f else .163),
            (1.284,-.006,.132,.159 if self.f else .171),(1.352,-.005,.126,.161 if self.f else .177),
            (1.397,-.002,.109,.177 if self.f else .188),(1.427,.001,.094,.185 if self.f else .193),
            (1.45,.002,.083,.162),(1.472,.004,.068,.107),(1.485,.005,.054,.062)])
        w.bind('01  |  Torso','Hips')
        self.body()
        self.collar()
        self.front()
        if k in (2,4,6):self.scarf()
        if k==1:self.pack()
        if k in (2,4):self.bag()

    def point(self,z,a,lift=0):
        k=self.k
        center,d,b=self.block(z)
        co=cos(a)
        si=sin(a)
        front=max(0,co)
        breast=(.009 if self.f else .003)*bell((z-1.304)/.053)*bell((abs(si)-.441)/.34)*front
        ripples=(.0032*cos(5*a+11*z)+.0023*cos(9*a-7*z)+.0016*sin(14*a-z*8))*ease((1.472-z)/.08)
        if k==5:ripples+=.0077*bell((z-1.039)/.035)+.0041*cos(15*a)*bell((z-1.025)/.056)
        if k in (2,4):ripples+=.0047*bell((z-1.074)/.019)+.0036*cos(10*a+.47)*bell((z-.945)/.066)
        if k==6:ripples+=.00345*sin(146*z+3.4*cos(2*a)+.58*sin(a*7))
        q=ripples+lift
        return V((center-(d+q)*power(co,.84)-breast,(b+q)*power(si,.84),
             z+.0037*sin(3*a+.47*k)*bell((z-self.hem)/.049)-.005*front**4*bell((z-self.hem)/.042)))

    def at(self,z,y=0,d=.004,back=False):
        width=self.block(z)[2]
        a=np.arcsin(power(clamp(y/width,-.999,.999),1/.84))
        return self.point(z,pi-a if back else a,d)

    def stripe(self,name,pairs,mat,dim=.003,n=4,back=False):
        rows=[]
        for z,lo,hi,d in pairs:
            rows.append([self.at(z,mix(lo,hi,t),d+dim*sin(pi*t),back) for t in steps(n)])
        return self.w.grid(name,rows,mat,invert=(lo>hi)!=back),rows

    def body(self):
        w,k,h=self.w,self.k,self.hem
        zs=sorted(set([h,h+.006,h+.017,h+.021]+steps(48 if k!=6 else 68,h+.025,1.485)))
        rows=[[self.point(z,a) for a in angles(40)] for z in zs]
        coat=w.grid('Shell | back and fronts',rows,'Coat',True)
        hem=[rows[0],[p+V((.004*cos(a),-.004*sin(a),.002)) for a,p in zip(angles(40),rows[0])],
             [self.point(h+.019,a,-.005) for a in angles(40)]]
        w.grid('Turned hem',hem,'Trim',True,invert=True)
        w.line('Hem stitch',rows[1],'Trim',.00135,4,True)
        if k in (2,5,6):
            lo,hi=(1.017,1.06) if k==2 else (h,h+.046)
            band=[[self.point(z,a,.005+.0013*cos(48*a)) for a in angles(64)] for z in steps(4,lo,hi)]
            w.grid('Belt' if k==2 else 'Rib knit waistband',band,'Trim',True)
            w.line('Binding',band[0],'Coat',.00176,4,True)
            w.line('Binding',band[-1],'Coat',.00176,4,True)
            if k==2:
                p=self.at(1.038,-.014,.013)
                w.buckle('Belt buckle',p,(0,.032,0),(0,0,.022),r=.003)
                for s in (-1,1):
                    self.stripe('Belt carrier',[(z,.083*s-.008,.083*s+.008,.009) for z in steps(5,1.008,1.067)],'Coat')
        # Back yoke and darts take up surplus cloth at the waistband.
        for s in (-1,1):
            for j,(z,a,b,loss) in enumerate([(1.091,.23,1.53,.022),(1.149,.38,1.75,-.088),
                    (1.248,.57,1.67,.092),(1.31,1.18,1.73,-.039),(1.347,1.02,1.66,.067),
                    (1.113,1.71,2.77,.079),(1.158,1.29,2.72,-.042),(1.256,1.67,2.63,-.097),
                    (1.369,1.28,2.41,.054),(h+.042,.69,1.65,.048)]):
                z+=.012*sin(s*4.57+j+k)
                for op,d,amp in [('crease',0,4.7),('ridge',.022,5.4)]:
                    path=[self.point(z+loss*(t-.5)-.014*sin(pi*t)+d,s*mix(a,b,t)) for t in steps(10)]
                    w.cut(coat,op,27,amp*(.76+.18*sin(3*j+k)),path)
            for a in (.62,1.153,2.47):
                path=[self.point(z,s*(a+.081*cos(22*z))) for z in steps(13,h+.015,1.1)]
                w.cut(coat,'ridge',24,3.8,path)
            if k in (2,4,6):
                seam=[self.at(z,s*(.066+.023*bell((z-1.344)/.172)),.003,True) for z in steps(18,h+.015,1.421)]
                w.line('Princess seam',seam,'Trim',.00158)
                w.cut(coat,'crease',14,3.5,seam)
            if k==4:
                path=[self.at(z,s*(.064+.019*bell((z-1.277)/.109)),.002) for z in steps(14,.984,1.303)]
                w.cut(coat,'crease',17,3.2,path)
                w.line('Waist dart',path,'Trim',.00144)
        w.line('Yoke',[self.at(1.36-.012*cos(26*y),y,.004,True) for y in steps(22,-.15,.15)],'Trim',.002)
        w.line('Centre back',[self.at(z,0,.003,True) for z in steps(21,h+.034,1.352)],'Coat',.0019)

        for s in (-1,1):
            # Pocket mouth with folded return and a piping roll.
            ps=[self.at(1.021+.102*t,s*(.082+.046*t),.007) for t in steps(10)]
            w.strap('Slant welt',ps,(0,s,-.34),'Trim',.009,.003)
            w.line('Welt lip',[p+V((-.003,s*.006,0)) for p in ps],'Coat',.0022)

    def collar(self):
        w,k=self.w,self.k
        w.bind('02  |  Collar','Neck')
        neck=[]
        for h in steps(13,1.439,1.581):
            t=(h-1.439)/.142
            radius=.045+.034*(1-ease(t*2.7))+.007*ease((t-.58)*2.5)
            row=[]
            for a in angles(30):
                r=radius+.004*bell((abs(sin(a))-.52-t*.35)/.16)+.003*max(0,cos(a))**7*bell((h-1.499)/.013)
                row.append((.009-r*cos(a),r*sin(a),h))
            neck.append(row)
        muscle=w.grid('Sternomastoid',neck,'Skin',True)
        for s in (-1,1):
            w.cut(muscle,'ridge',14,3.1,[(-.041,.014*s,1.473),(-.029,.03*s,1.5),(-.012,.045*s,1.538)])
        if k==5:
            # Rib-knit stand curves from the neckline to the skin, with the
            # two front returns meeting the upper end of the zip tape.
            ribs=[]
            for t in steps(9):
                gap=.053+.27*ease(t)
                row=[]
                for a in steps(88,gap,tau-gap):
                    neck=.056+.027*(1-t)**1.68+.0012*cos(32*a)
                    f=max(0,cos(a))**3
                    z=1.451+.052*t-(.011+.008*t)*f
                    # Follow the forward slope of the throat down to the tape.
                    neck+=f*(.009+.004*sin(pi*t))
                    row.append(V((.002+.005*t-neck*cos(a),neck*sin(a),z)))
                ribs.append(row)
            w.grid('Harrington rib',ribs,'Trim')
            w.grid('Zip facing',[[a+V((.003,0,0)),b+V((.003,0,0))]
                     for a,b in [(r[0],r[-1]) for r in ribs]],'Shirt')
            for i in [0,-1]:
                w.line('Zip edging',[r[i]+V((-.001,0,0)) for r in ribs],'Stud',.00135,5)
            edge=[row[0] for row in ribs[:-1]]+ribs[-1]+[row[-1] for row in ribs[-2::-1]]
            w.line('Collar welt',edge,'Coat',.0021,5)
            lining=[V((.006+(p.x-.006)*.79,p.y*.79,p.z-.006)) for p in edge]
            w.grid('Collar return',[edge,lining],'Trim')
            w.line('Knitted seam',ribs[2],'Trim',.0016,5)
            w.bind('01  |  Torso','Hips')
            return
        collar=[]
        for t in steps(7):
            row=[]
            for a in angles(40):
                r=.093-.018*t+.0025*sin(6*a)*sin(pi*t)
                if k==1:r+=.006*t
                z=1.427+.071*t-.022*max(0,cos(a))**3+(-.003 if k==1 else -.006)*t
                row.append((.001-r*cos(a),1.061*r*sin(a),z))
            collar.append(row)
        w.grid('Stand',collar,'Trim' if k in (1,5) else 'Shirt',True)
        w.line('Rolled neck binding',collar[-1],'Coat' if k in (1,5) else 'Shirt',.003,5,True)
        w.grid('Inner stand',[collar[-1],[(.001-.049*cos(a),.049*sin(a),p[2]-.01) for p,a in zip(collar[-1],angles(40))]],'Shirt',True)
        w.bind('01  |  Torso','Hips')

    def pocket(self,s,z,h,width):
        w=self.w
        y=s*.079
        ps=[]
        for t in steps(10):
            wd=width*(.79+.21*ease(t*7))
            ps.append((z+t*h,y-wd,y+wd,.0048))
        _,p=self.stripe('Bellows pocket',ps,'Coat',.004,6)
        w.line('Double needle stitch',[r[0] for r in p[::-1]]+p[0][1:]+[r[-1] for r in p[1:]],'Trim',.00135)
        self.stripe('Pocket pleat',[(a,y-.007,y+.007,.009) for a,*_ in ps],'Coat',.002,2)
        flap=[]
        for t in steps(4):
            flap.append([self.at(z+h-.03+.042*t-.012*(1-abs(u))*(1-t),y+u*(width+.004),.013+.003*sin(pi*t)-.003*u*u) for u in steps(8,-1,1)])
        w.grid('Pointed pocket flap',flap,'Coat')
        w.line('Flap edge',flap[0],'Trim',.00154)
        w.button(self.at(z+h-.022,y,.018),.0058)

    def front(self):
        w,k=self.w,self.k
        z0=[0,1.291,1.18,1.286,1.174,1.424,1.231][k]
        if k==5:
            self.stripe('Zip tape',[(z,-.008,.008,.004) for z in steps(36,self.hem+.004,1.445)],'Trim',.002)
            for s in (-1,1):w.line('Zip teeth',[self.at(z,s*.002,.0072) for z in steps(33,self.hem+.012,1.443)],'Stud',.00154)
            pull=self.at(1.432,0,.013)
            w.buckle('Zip slider',pull,(0,.0056,0),(0,0,.013),'Stud',.0018)
            return
        placket=.013 if k not in (2,4) else .043
        self.stripe('Overlapping front',[(z,-placket,placket,.004) for z in steps(25,self.hem+.007,z0+.005)],'Coat',.0027)
        w.line('Placket stitch',[self.at(z,placket,.006) for z in steps(22,self.hem+.009,z0)],'Trim',.00173)
        for z in steps(4 if k in (1,3) else 3,self.hem+.049,z0-.028):
            for y in ([-.048,.048] if k in (2,4) else [0]):
                if abs(z-1.04)>.032 or k!=2:w.button(self.at(z,y,.009),.0085 if k in (2,4) else .0074)
        for s in (-1,1):
            if k in (1,3):
                self.pocket(s,1.225 if k==1 else 1.218,.108,.042)
                if k==3:self.pocket(s,1.002,.128,.047)
            inset=[]
            for t in steps(20):
                z=mix(z0,1.48,t)
                half=.006+.054*ease(.923*t)
                inset.append((z,0,s*half,.005))
            self.stripe('Inset pullover',inset,'Shirt',.0017)
            # Curved revers with a stepped gorge and a rolled outer edge.
            cut=[]
            if k in (1,3):
                stations=[(z0,.003,.022),(1.374,.041,.067),(1.424,.049,.075),(1.457,.048,.083),(1.476,.043,.063)]
            else:
                stations=[(z0,.003,.014),(1.224,.013,.046),(1.317,.036,.089),(1.38,.049,.113),
                      (1.399,.051,.081),(1.406,.05,.106),(1.44,.048,.091),(1.472,.037,.064)]
                if k==6: stations=[(z0,.003,.017),(1.342,.04,.063),(1.41,.049,.078),(1.471,.044,.071)]
            for a,b in zip(stations,stations[1:]):
                for t in steps(max(2,round((b[0]-a[0])/.013)))[:-1]:
                    z,l,r=[mix(i,j,t) for i,j in zip(a,b)]
                    cut.append((z,s*l,s*r,.0097))
            ob,rows=self.stripe('Notched lapel',cut,'Coat' if k in (2,4) else 'Trim',.0087,6)
            w.line('Pick stitch',[r[-1] for r in rows],'Trim',.00167)
            w.line('Lapel roll',[r[0] for r in rows],'Coat',.00255)
            w.cut(ob,'ridge',12,2.4,[r[2] for r in rows])
            if k==3:
                _,rs=self.stripe('Folded pointed collar',[(z,s*a,s*b,.015) for z,a,b in [
                  (1.36,.073,.076),(1.388,.062,.088),(1.418,.051,.104),(1.452,.048,.088),(1.475,.041,.073)]],'Coat',.0064)
                w.line('Collar piping',[r[-1] for r in rs],'Trim',.0019)

    def scarf(self):
        w,k=self.w,self.k
        w.bind('02  |  Collar','Neck')
        scarf=[]
        for t in steps(22):
            row=[]
            for a in angles(54):
                f=max(0,cos(a))
                phase=13*t+1.6*sin(a+.7*k)+.33*sin(4*a)
                r=.093+.023*sin(pi*t)+.0104*cos(phase)+.0024*cos(9*a+3*t)+.0035*sin(4*a+5*t)
                z=1.415+.09*t-.062*f**2*(1-t)-.019*cos(a+.8)*sin(t*pi)+.012*sin(a-.55)-.025*f*t
                r+=.011*(1-t)
                row.append(V((-.008-.052*(1-t)-r*cos(a),r*sin(a),z)))
            scarf.append(row)
        ob=w.grid('Folded cashmere',scarf,'Scarf',True)
        return_row=[V((-.003-.049*cos(a),.048*sin(a),p.z-.014)) for p,a in zip(scarf[-1],angles(54))]
        w.grid('Cowl return',[scarf[-1],return_row],'Scarf',True)
        for j in (3,10,17):
            path=[scarf[clamp(j+round(2.42*sin(2*a+k)),0,22)][i] for i,a in enumerate(angles(54))]
            w.cut(ob,'crease',12,3.8,path)
            w.cut(ob,'ridge',13,3.9,[p+V((0,0,.011)) for p in path])
        w.line('Framed selvedge',scarf[0],'Scarf',.0024,4,True)
        w.bind('01  |  Torso','Hips')
        tail=[]
        end={2:1.209,4:1.17,6:1.23}[k]
        for t in steps(24):
            z=mix(end,1.423,t)
            y=mix(.038,-.016,t)+.008*sin(pi*t*1.35+.4*k)
            row=[]
            for u in steps(14,-1,1):
                lift=.036+.0086*cos(2.26*pi*u+.97*t)+.005*sin(4*t+u*3)
                pt=self.at(z+.013*u*(1-t),y+u*(.044-.009*t),lift)
                pt.x+=.056*ease((t-.65)/.35)
                row.append(pt)
            tail.append(row)
        ob=w.grid('Scarf fall',tail,'Scarf')
        for j in [3,8,12]:
            w.cut(ob,'crease',13,3.94,[r[j] for r in tail])
            w.cut(ob,'ridge',12,3.16,[r[j-2] for r in tail])
        for r in tail[1:4:2]:
            w.line('Woven stripe',[p-V((.003,0,0)) for p in r],'Stitch',.00152)
        for i,p in enumerate(tail[0]):
            w.line('Twisted fringe',[p,p+V((-.002,.002*sin(i),-.012)),p+V((0,.003*sin(i),-.021-.004*cos(3*i)))],'Scarf',[.0024,.0018,.00102])

    def pack(self):
        w=self.w
        for s in (-1,1):
            ps=[self.at(z,s*y,.019) for z,y in [(1.112,.144),(1.179,.136),(1.234,.128),(1.302,.122),(1.364,.122),
                 (1.404,.124),(1.433,.118),(1.454,.106)]]
            ps=curve(ps+[(-.049,s*.107,1.471),(.007,s*.108,1.47),(.059,s*.11,1.465),(.095,s*.105,1.433),(.135,s*.099,1.398)],2)
            ps=curve([(.126,s*.108,1.106),(.073,s*.145,1.102),(.0,s*.164,1.099),ps[0]],2)[:-1]+ps
            w.strap('Padded shoulder',ps,(0,s,0),'Bag',.018,.0064)
            for d in (-1,1):w.line('Piped leather',[p+V((-.001,.015*d,.001)) for p in ps],'Strap',.00172)
            p=self.at(1.215,s*.13,.027)
            w.buckle('Webbing adjuster',p,(0,.019,0),(0,0,.016),'Stud',.0021)
            w.line('Chest keeper',[p+V((0,-.013,0)),p+V((0,.013,0))],'Strap',.003)
        w.bind('03  |  Satchel','Chest')
        w.strap('Grab handle',curve([(.145,-.048,1.386),(.147,-.046,1.437),(.154,0,1.45),(.147,.046,1.437),(.145,.048,1.385)],3),(1,0,0),'Strap',.012,.004)
        self.leatherwork((.165,0,1.229),(.15,.267,.35),True)

    def bag(self):
        w=self.w
        self.leatherwork((.126,.118,.968),(.093,.163,.182),False)

    def leatherwork(self,center,size,pack):
        w=self.w
        x,y,z=center
        d,b,h=size
        def pos(a,c,lift=0):
            return V((x+d*.5+lift,y+b*a,z+h*c))
        case=w.box('Canvas body',center,size,'Bag',.031 if pack else .023,seg=4)
        if pack:
            w.box('Outside pocket',pos(0,-.18,.012),(.053,.21,.139),'Strap',.022,seg=3)
            w.line('Pocket zip',[pos(q,.00-.071*q*q,.04) for q in steps(14,-.357,.357)],'Bag',.003)
            w.buckle('Zip pull',pos(.244,-.022,.043),(0,.006,0),(0,0,.016),'Stud')
            w.box('Boot leather',pos(0,-.407,-.042),(.114,.27,.069),'Strap',.023,seg=2)
        curves=[]
        for t in steps(10):
            row=[]
            for a in steps(14,-1,1):
                row.append(pos(.427*a,.431-.322*t+.073*a*a*t,.005+.004*cos(3*a)))
            curves.append(row)
        # Continue the flap around a rolled top into the back seam.
        arc=[]
        for t in steps(4,0,.98):
            arc.append([pos(.427*a, .431+.084*cos(pi*.5*t),-.024+.032*sin(pi*.5*t)+.002*cos(3*a)) for a in steps(14,-1,1)])
        w.grid('Flap return',[[pos(.427*a,.48,-d*.68) for a in steps(14,-1,1)]]+arc+[curves[0]],'Strap')
        flap=w.grid('Saddle flap',curves,'Strap')
        w.cut(flap,'ridge',21,3.2,[q[4] for q in curves])
        w.line('Rolled edge',curves[-1],'Bag',.0021)
        for u in ([-.251,.251] if pack else [0]):
            ps=[pos(u,t,.013+.029*(1-ease((t+.061)/.15)) if pack else .013) for t in steps(9,-.097,.351)]
            w.strap('Buckle tab',ps,(0,1,0),'Bag',.014,.0041)
            w.buckle('Brass frame',pos(u,.091,.022 if pack else .018),(0,.016,0),(0,0,.018),r=.0026)
            w.disc('Rivet',pos(u,.272,.017),(1,0,0),.005,.004,'Brass',9,0)



def fit_strap(w):
    # The supporting surface has to include the final sculpted scarf folds,
    # its piping, and the lapel rolls. The satchel sits under the arm.
    from mathutils.bvhtree import BVHTree
    verts,faces=[],[]
    for ob in w.objects:
        if ob.parent.name not in ('Hips','Neck') or ob.name.startswith(('Canvas','Saddle','Flap','Buckle','Rolled edge')):
            continue
        base=len(verts)
        verts.extend(v.co+w.centers[ob.parent.name] for v in ob.data.vertices)
        faces.extend([base+i for i in f.vertices] for f in ob.data.polygons)
    surface=BVHTree.FromPolygons(verts,faces)
    # A smooth normal field turns continuously from the side seam up the
    # chest, over the shoulder and down the back, without changing frames.
    guides=[
        ((.097,.157,1.032),(.35,1,0)),((.035,.157,1.048),(0,1,0)),
        ((-.033,.148,1.074),(-.46,.86,0)),((-.092,.107,1.121),(-.83,.56,0)),
        ((-.143,.057,1.182),(-1,.11,0)),((-.168,.004,1.25),(-1,0,0)),
        ((-.159,-.048,1.315),(-1,-.12,0)),((-.124,-.097,1.367),(-1,-.31,.16)),
        ((-.09,-.128,1.408),(-.85,-.37,.47)),((-.051,-.134,1.442),(-.49,-.29,.87)),
        ((.001,-.128,1.464),(0,-.27,1)),((.053,-.115,1.451),(.49,-.26,.87)),
        ((.092,-.088,1.411),(.87,-.25,.4)),((.121,-.046,1.341),(1,-.19,.08)),
        ((.128,.01,1.26),(1,.02,0)),((.116,.074,1.164),(1,.35,0)),
        ((.092,.125,1.047),(1,.67,0))]
    sub=9
    path=curve([p for p,n in guides],sub)
    normals=curve([n for p,n in guides],sub)
    offsets=np.linspace(-.0115,.0115,9)
    samples=[]
    axes=[]
    for i,(p,n) in enumerate(zip(path,normals)):
        n.normalize()
        tangent=path[min(i+1,len(path)-1)]-path[max(0,i-1)]
        across=n.cross(tangent).normalized()
        axes.append(across)
        row=[]
        for u in offsets:
            q=p+across*float(u)
            hit=surface.ray_cast(q+.105*n,-n,.187)[0]
            row.append((hit-q).dot(n) if hit is not None else 0.)
        samples.append(row)
    samples=np.array(samples)
    def smooth(a,n):
        a=a.copy()
        for _ in range(n):
            a[1:-1]=.25*a[:-2]+.5*a[1:-1]+.25*a[2:]
        return a
    # Fit the leather across its width, then form a tensioned curve tangent
    # to the outermost cloth. Span tiny creases instead of copying each bump.
    slope=smooth(np.clip(samples@offsets/(offsets@offsets),-.62,.62),12)
    limit=(samples-slope[:,None]*offsets).max(1)
    lift=limit.copy()
    for _ in range(70):
        lift=np.maximum(limit,smooth(lift,1)-.00016)
    # Round off changes in slope where the strap runs off a raised fold.
    # A thin clearance allowance is enough for triangle interpolation.
    # Minimize bending energy subject to the sampled support constraints.
    # This eases over the edge of a scarf without a kink at first contact.
    for _ in range(220):
        bend=np.diff(lift,n=2)
        lift=np.maximum(limit,lift-.054*np.diff(np.pad(bend,2),n=2)-.000008)
    lift+=.00086
    rows=[]
    inlay=[]
    for i,(p,n,a) in enumerate(zip(path,normals,axes)):
        u=(a+n*float(slope[i])).normalized()
        v=(n-a*float(slope[i])).normalized()
        c=p+n*float(lift[i]+.00225)
        if i<sub:c=c.lerp(path[0],(1-i/sub)**2)
        elif i>len(path)-sub:c=c.lerp(path[-1],(1-(len(path)-1-i)/sub)**2)
        rows.append([c+.012*power(cos(t),.51)*u+.00225*power(sin(t),.51)*v for t in angles(8)])
        inlay.append([c+.009*q*u+(.0027+.00061*(1-q*q))*v for q in (-1,0,1)])
        if i==sub*5:
            buckle=(.014*u,.016*u.cross(v))
    # Check the swept triangles between samples too. Locally ease the
    # underside away from any narrow piping falling between consecutive rays.
    quads=[(i*8+j,i*8+(j+1)%8,(i+1)*8+(j+1)%8,(i+1)*8+j)
           for i in range(len(path)-1) for j in range(8)]
    for attempt in range(20):
        swept=BVHTree.FromPolygons([q for r in rows for q in r],quads)
        contact={a//8 for a,b in swept.overlap(surface)}
        if not contact:break
        for i,(r,patch) in enumerate(zip(rows,inlay)):
            distance=min(abs(i-j-.5) for j in contact)
            if distance>5:continue
            move=normals[i]*(.00067*bell(distance/2.5))
            for q in r+patch:q+=move
    assert not contact, (w.kind,contact)
    w.bind('01  |  Torso','Hips')
    w.grid('Cross-body strap',rows,'Bag',True,invert=True)
    w.grid('Leather centre',inlay,'Strap')
    w.buckle('Slide',inlay[sub*5][1]+normals[sub*5]*.0022,*buckle)
