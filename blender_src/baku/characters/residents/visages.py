"""Anatomical block-in, solid coiffures, and sculpt recipes."""
from resident_kit import *
from coiffure import swept_hair
from vehicle_portrait import Portrait, SKULL, shade

class Visage(Portrait):
    def __init__(self,person):
        super().__init__(person)
        k=self.k
        self.chin=[0,.976,.926,1.013,.882,1.02,.931][k]
        self.cheek=[0,.0048,.0041,.0045,.0067,.0053,.0061][k]
        self.smile=[0,.0027,.0034,.0016,.0043,.0027,.0023][k]
        self.nose=[0,1.059,.948,1.15,.85,.803,.904][k]
        self.nostrils=[0,1.05,.95,1.085,.924,1.291,1.102][k]
        self.zscale=[0,.94,.909,.922,.936,.955,.92][k]
        self.mouth+=[0,-.0004,.0008,-.0012,.0007,-.0006,.0001][k]
        self.jaw=[0,-.0011,-.00092,.00043,-.0012,-.00062,-.0006][k]
        self.sunk=[0,.0002,.0014,.0015,-.0011,-.0001,.0006][k]
        self.iris=[0,0x54796d,0x668299,0x65432c,0x64713f,0x553126,0x67452b][k]
        for m,rgb in [('Iris',self.iris),('Sclera',0xcfc0ac),('Brow',shade(person.palette['Hair'],.62)),
                         ('Catchlight',0xfff9f0),('Rim',0x563323),('Jewellery',0xc69e65)]:
            w=self.w
            w.coats[m]=(linear(rgb),.07,.42,0,0)
            w.materials[m].diffuse_color=(*linear(rgb),1)
            w.materials[m].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*linear(rgb),1)

    def form(self,z):
        f,b,width=super().form(z)
        width+=self.jaw*bell((z-1.523)/.018)
        # Plane beneath the chin turns upward toward the angle of the jaw.
        f-=([0,.002,-.001,.0035,-.0004,.0016,.0003][self.k])*bell((z-1.506)/.019)
        b+=.004*bell((z-1.644)/.052)
        return f,b,width

    def front(self,y,z):
        a=abs(y)
        c=self.pupil
        x=super().front(y,z)
        x+=self.sunk*bell((a-.047)/.0135)*bell((z-1.548)/.019)
        x-=.0024*bell((a-.027)/.012)*bell((z-1.565)/.016)
        x-=.0024*bell((a-.020)/.014)*bell((z-1.531)/.014)
        x+=.0012*bell((a-.013)/.007)*bell((z-1.52)/.0038)
        x+=.0018*bell((a-.027)/.006)*bell((z-1.532)/.006)
        x-=.00165*bell((a-.0042)/.0025)*bell((z-1.543)/.007)
        x-=.0019*bell((a-.0114*self.nostrils)/.0053)*bell((z-1.5566)/.0058)
        x+=.0025*bell((a-.0089*self.nostrils)/.0036)*bell((z-1.5526)/.0027)
        x-=.0022*bell(y/.004)*bell((z-1.5528)/.004)
        x+=.0012*bell((a-.007)/.0037)*bell((z-1.568)/.0072)
        x-=.0021*bell((a-.038)/.0146)*bell((z-1.619)/.0083)*(1.12 if not self.woman else .65)
        x+=.0012*bell((a-c)/.017)*bell((z-1.6)/.0102)
        x+=.0015*bell((a-.055)/.008)*bell((z-1.602)/.009)
        x-=.00145*bell((a-c)/.018)*bell((z-1.589)/.0047)
        x+=self.age*.0017*bell((a-c+.001)/.017)*bell((z-1.585-.16*(a-c))/.0022)
        x-=.0009*sin(37*y+1.6*self.k)*bell((z-1.557)/.021)
        return x

    def skull(self):
        w,k=self.w,self.k
        heights=sorted({*SKULL.x,*[round(x,6) for x in steps(42,1.491,1.636)],1.548,1.551,1.554,1.559,1.562,1.565,1.645})
        outline=[i*pi/72 for i in range(-36,37)]+[pi*.5+i*pi/20 for i in range(1,20)]
        rows=[]
        soft=k in (1,2,4,6)
        for z in heights:
            f,b,width=self.form(z)
            row=[]
            for a in outline:
                y=width*sin(a)
                if cos(a)>-1e-5:
                    x=self.front(y,z)
                else:
                    x=mix(f,b,.487)-(b-f)*.513*cos(a)
                zz=z-.0 if z<=1.621 else 1.621+self.zscale*(z-1.621)
                # Angled mandibular ramus, distinct jowl fullness with age.
                zz+=.004*ease((abs(y)-.028)/.036)*bell((z-1.515)/.02)
                if soft and z<1.594:
                    # Add fullness to both sides of the mandible while
                    # keeping the entire cornea, eyelid and lip rig fixed.
                    amt={1:.046,2:.099,4:.128,6:.075}[k]
                    fade=ease((1.594-z)/.049)
                    y*=1+amt*fade*(.75+.39*bell((z-1.511)/.024))
                    zz+=amt*.069*ease((1.548-z)/.062)
                    if cos(a)>0:
                        cheek=bell((abs(y)-.039)/.023)*bell((z-1.55)/.032)
                        x-=fade*(.0036*cheek+.0013*bell((abs(y)-.023)/.012)*bell((z-1.541)/.019))
                row.append((x,y,zz))
            rows.append(row)
        skull=w.grid('Facial planes',rows,'Skin',True)
        w.patch('Under chin',rows[0],'Skin')
        w.patch('Crown',rows[-1],'Skin',invert=True)
        for s in (-1,1):
            # Keep the blink margin and tear duct clear of the bone-plane strokes.
            def draw(op,r,amount,coords):
                w.cut(skull,op,r,amount,[self.p(s*a/1000,b/1000) for a,b in coords])
            draw('clay',13,1.14 if not self.woman else .65,[(13,1617),(26,1619),(41,1618),(51,1614)])
            draw('crease',9,.93,[(11,1615),(21,1613),(35,1612),(47,1611)])
            draw('ridge',19 if soft else 15,.57 if soft else 1.9,[(29,1574),(41,1578),(54,1582),(59,1583)])
            draw('clay',21 if soft else 17,.68 if soft else 1.26,[(30,1567),(39,1572),(46,1574)])
            draw('crease',10,.19 if soft else .57+self.age*.72,[(17,1558),(22,1547),(27,1535),(28,1527)])
            draw('clay',17,.68,[(17,1506),(33,1512),(49,1523),(61,1534)])
            draw('clay',10,1.1,[(4,1565),(6,1561),(11,1557)])
            draw('crease',5,.74,[(15*self.nostrils,1553),(17*self.nostrils,1556),(15*self.nostrils,1560)])
            draw('ridge',5,.46,[(4,1548),(5,1542),(6,1539)])
            draw('crease',6,.79,[(self.lips*1000-1,1534),(self.lips*1000+3,1530)])
            if self.age>.42:
                draw('crease',5,.54,[(19,1590),(30,1586),(40,1586),(50,1589)])
                draw('ridge',6,.7,[(26,1588),(37,1589),(43,1591)])
                for j in range(3):
                    draw('crease',5,.48*self.age,[(3,1627+6*j),(17,1629+6*j),(31,1628+6*j),(40,1627+6*j)])
            self.ear(s)
            pts=[]
            for a in angles(16):
                u=.0084*self.nostrils+.0041*cos(a)
                zz=1.5525+.00131*sin(a)+.00031*cos(a)
                pts.append(self.p(s*u,zz,.00122))
            w.patch('Naris',pts,'Canal',self.p(s*.0084*self.nostrils,1.5524,.00152),invert=s>0)
            w.line('Alar crease',[self.p(s*(.0128*self.nostrils+t*.0047),1.552+.007*t,.00059) for t in steps(5)],'Fold',[.0001,.00031,.0004,.0004,.00026,.00004])
        w.cut(skull,'clay',14,.41 if soft else 1.56,(-.094,0,1.503))
        w.cut(skull,'crease',8,.23 if soft else .81,[self.p(y,1.518) for y in steps(7,-.014,.014)])
        w.cut(skull,'ridge',8,.72,[self.p(0,z) for z in steps(6,1.561,1.594)])
        w.cut(skull,'smooth',.030*1000,290,(-.095,0,1.557),preserve_volume=True)

    def ear(self,s):
        w=self.w
        y=self.breadth*.0755
        def p(x,d,z): return V((.002+.001*x,s*(y+.001*d),1.582+.001*z))
        rim=curve([p(x,d,z) for x,d,z in [(-12,6,13),(-9,8,24),(1,10,30),(12,12,29),(18,13,20),
                     (18,14,9),(14,13,-4),(8,11,-14),(1,10,-26),(-8,7,-28),(-12,6,-21),(-11,6,-9),(-14,6,4)]],2,True)
        c=p(-2,3,-2)
        rows=[[q.lerp(c,t)+V((0,s*offset*.001,0)) for q in rim] for t,offset in [(.21,-14),(0,-5),(.015,-1),(.083,1),(.215,1.4),(.31,-.5),(.51,-1),(.78,-2),(.96,-3)]]
        ob=w.grid('Pinna',rows,'Skin',True,invert=s<0)
        w.line('Antihelix',curve([p(-5,9,-14),p(4,12,-5),p(8,12,5),p(6,12,12),p(1,11,19)],2),'Skin light',[.001,.0017,.002,.0021,.0022,.0023,.0021,.0018,.0006],5)
        w.line('Crus',[p(6,12,9),p(3,10,12),p(-4,8,14)],'Skin',.0018,5)
        w.line('Tragus',[p(-12,6,-3),p(-8,10,0),p(-10,9,5)],'Skin',[.0026,.004,.0021],6)
        w.cut(ob,'crease',8,1.7,[p(2,7,-7),p(2,6,0),p(-4,7,5)])
        if self.woman:w.disc('Earring',p(-6,9,-22),(0,s,0),.0035,.0031,'Jewellery',10,.00065)

    def eye(self,s):
        w=self.w
        start=len(w.objects)
        # Reuse the five independent cornea islands with the new profile.
        super().eye(s)
        for ob in w.objects[start:]:
            name=ob.name.split('.')[0]
            if name in ('Sclera','Iris Brow','Iris Iris','Iris Pupil','Sky in the eye'):
                center=w.centers['Head']
                for v in ob.data.vertices:
                    v.co.x=max(v.co.x,-.09197-center.x)
            if name=='Upper eyelid':
                # The rolled margin projects in front of the wet dome even at full closure.
                for i,v in enumerate(ob.data.vertices):
                    u=i//5/10-1
                    v.co.x-=max(0,1-u*u)*[.00068,.00158,.00256,.0013,0][i%5]
                rows=coord_rows(w,ob,5)
                w.grid('Lid margin',[[r[0],r[0]+V((.0008,0,-.0002))] for r in rows],'Lid',invert=s<0)
            if name=='Lash line':
                for i,v in enumerate(ob.data.vertices):
                    v.co.x-=.00077*max(0,1-(i//5/8-1)**2)
        # Delicate tear trough shading in the transition into the malar pad.
        pts=steps(14,-.96,.98)
        w.line('Orbital rim',[self.p(s*(self.pupil+u*.016),1.591+.0029*u+.0028*u*u,.00075) for u in pts],
               'Temple',[.0005*max(.015,1-u*u) for u in pts])

    def glasses(self):
        w,k=self.w,self.k
        if k not in (2,3,6):return
        for s in (-1,1):
            mat='Rim' if k==3 else 'Jewellery' if k==2 else 'Stud'
            h=.018 if k==2 else .015 if k==3 else .0146
            rim=.00184 if k==3 else .00093
            def pos(a):
                q=power(cos(a),.89 if k==2 else .62)
                u=self.pupil+.0248*q
                return V((-.105+.0062*q,s*u,1.600+h*power(sin(a),.86 if k==2 else .69)+.0018*q))
            w.line('Eyewire',[pos(a) for a in angles(32)],mat,rim,6,True)
            w.line('Temple',[pos(.23),(-.098,s*.061,1.607),(-.083,s*.070,1.607),(-.017,s*.080,1.611),(.012,s*.081,1.604),(.021,s*.08,1.594)],mat,rim+.00032,6)
            w.line('Nose pad',[pos(pi*1.04),(-.107,s*.009,1.599),(-.101,s*.009,1.593)],'Jewellery',.0014,5)
            w.box('Hinge',(-.098,s*.059,1.607),(.005,.007,.0037),'Jewellery',.0006,seg=1)
        w.line('Keyhole bridge',[(-.111+.0004*u*u,.0096*u,1.603+.0039*(1-u*u)) for u in steps(9,-1,1)],mat,rim,6)

    def lock(self,points,width,deep,normal,j,mat=None,incise=True,sub=3):
        w=self.w
        ps=curve(points,sub)
        rows=[]
        for i,p in enumerate(ps):
            t=i/(len(ps)-1)
            d=(ps[min(i+1,len(ps)-1)]-ps[max(i-1,0)]).normalized()
            a=(p-V((.004,0,1.621))).normalized() if normal is None else V(normal)
            n=(a-d*a.dot(d)).normalized()
            u=n.cross(d)
            f=(.36+.68*sin(pi*t)**.54)*(1-.79*ease((t-.69)/.335))
            row=[]
            for x,y in [(-1,0),(-.82,.65),(-.54,.9),(-.21,.82),(.16,1.03),(.53,.79),(.85,.51),(1,0),(.32,-.58),(-.49,-.65)]:
                row.append(p+(.001*f)*(width*x*u+deep*y*n))
            rows.append(row)
        m=mat or ['Hair','Hair mid','Hair shade','Hair','Hair mid','Hair','Hair sun','Hair'][j%8]
        ob=w.grid('Combed lock',rows,m,True,invert=True)
        ob['strand_width']=10
        if incise:
            w.cut(ob,'crease',max(3.9,width*.35),min(1.63,deep*.27),[r[3] for r in rows[:-2]])
            w.cut(ob,'ridge',max(3.3,width*.36),min(1.24,deep*.22),[r[5] for r in rows[:-1]])
        return ob

    def hair(self):
        w,k=self.w,self.k
        if k in (1,2,4,6):
            return swept_hair(self)
        crown=1.729 if k==3 else 1.735
        def scalp(a,t):
            f=ease((cos(a)+.18)/1.07)
            base=mix(1.541,1.655,f)+.0034*sin(4*a+.421*k)+.0023*cos(7*a)
            if k in (3,5):base+=.008+.015*(1-f)
            if k==5:base+=.007*bell((abs(atan2(sin(a),cos(a)))-.86)/.27)+.004*sin(3*a)
            z=mix(base,crown,t)
            upper=ease((z-1.627)/(crown-1.628))
            zv=max(1.552,z+(1.737-crown)*upper)
            ff,b,width=self.form(zv)
            y=width*sin(a)
            x=self.front(y,zv) if cos(a)>0 else mix(ff,b,.487)-(b-ff)*.513*cos(a)
            r=[0,.009,.006,.003,.007,.0038,.008][k]
            r*=.39+.61*ease(t*5)
            r+=.0024
            if k==5:
                r*=.27+.79*ease((z-1.584)/.079)
                r+=.0027*sin(43*a+19*t)*cos(68*t+4*a)+.0023*cos(18*a+28*t)*sin(67*a-19*t)
            r*=1-.91*ease((t-.813)/.19)
            return V((x-r*cos(a),y+r*sin(a),z))
        cross=angles(40 if k==3 else 106 if k==5 else 78)
        rows=[[scalp(a,sin(1.555*t)) for a in cross] for t in steps(11 if k==3 else 26 if k==5 else 17)]
        root=w.grid('Root and crown',rows,'Hair',True)
        w.patch('Whorl',rows[-1],'Hair',(.006,0,crown+.0009),True)
        w.grid('Tapered hairline',[rows[0],[p.lerp(V((.006,0,p.z+.019)),.29) for p in rows[0]]],'Undercoat',True)
        for j,a in enumerate(angles(23 if k!=5 else 40)):
            for op,shift,amp in [('crease',0,1.55),('ridge',.082,1.9)]:
                path=[scalp(a+shift+(.62 if k==1 else .126)*t+.06*sin(j+6*t),t) for t in steps(13,.03,.881)]
                w.cut(root,op,8 if k!=5 else 6,amp*(.58 if k==5 else 1),path)
        for s in (-1,1):
            if k in (1,3,5):
                self.lock([(-.021,s*.073*self.breadth,1.648),(-.026,s*.074*self.breadth,1.621),(-.027,s*.07*self.breadth,1.598),
                     (-.029,s*.067*self.breadth,1.58)],8,4,(0,s,0),3)
        if k==3:
            self.cap()
            for s in (-1,1):
                for j in range(9):
                    u=j/9
                    self.lock([self.p(s*(.001+u*.016+.006*t),1.547-.0054*u-.0078*t+.0013*sin(6*u),.0014)
                             for t in steps(3)],1.55,1.2,(-1,0,0),j,incise=False,sub=1)

    def cap(self):
        w=self.w
        def crown(a,t):
            r=cos(pi*.5*t)**.88*(1+.13*sin(t*pi*1.89))+.004
            return V((-.018+.044*t-.119*r*cos(a),.092*r*sin(a),1.655+.082*sin(pi*.5*t)**.79-.021*cos(a)*(1-t)))
        rows=[[crown(a,t) for a in angles(48)] for t in steps(14)]
        cap=w.grid('Eight panel tweed',rows,'Coat',True)
        for a in angles(8):
            line=[crown(a,t) for t in steps(14,.03,.966)]
            w.cut(cap,'crease',10,2.4,line)
            w.cut(cap,'ridge',15,1.65,[crown(a+.144,t) for t in steps(10,.02,.94)])
            w.line('Wool fell',line,'Trim', .00126)
        w.grid('Hatband',[[p+V((.006*cos(a),-.005*sin(a),h)) for a,p in zip(angles(48),rows[0])] for h in (-.009,.008)],'Trim',True)
        peak=[[(-.051-(.054+.055*t)*cos(a),.087*sin(a),1.652-.010*t-.015*sin(a)**2) for a in steps(30,-1.47,1.47)] for t in steps(6)]
        w.grid('Curved peak',peak,'Trim',invert=True)
        w.line('Bound peak',peak[-1],'Coat',.0024,6)
        w.disc('Wool button',(.026,0,1.738),(0,0,1),.0085,.005,'Trim',14,.002)
