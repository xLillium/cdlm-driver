"""Langeais limestone dormers, zinc-lined mansards and tiled returns."""
from bourg import *


def persiennes(S,x,z,w,h,paint,state,folded=False):
    """Paired leaves on pintles. Narrow piers take bi-fold persiennes."""
    closed=state=='c'
    leaf=(w-.018)/2
    for side in (-1,1):
        moving=state in ('l','r') and side==(-1 if state=='l' else 1)
        # A folded pair can unfold across its own opening without sweeping
        # through the adjacent window. Keep the ironwork on the street face.
        folded_back=folded and not (moving or closed)
        width=leaf/2 if folded_back else leaf
        inward=closed or moving
        direction=-side if inward else side
        angle=side*(1.07 if state=='l' else .79) if moving else 0
        hinge=side*(w/2+(-.006 if inward else .024))
        y=-.181 if not closed else -.021
        with S.local(x+hinge,y,z+.035,angle):
            u=direction*width/2
            height=h-.07
            if S.low:
                l,r=u-width/2,u+width/2
                S.put([(l,0,0),(r,0,0),(r,0,height),(l,0,height)],
                      [(0,1,2,3)],'paint',mod(paint,.76))
                continue
            if folded_back:
                S.block(u,.036,height/2,width-.007,.036,height-.008,'paint',mod(paint,.64))
            S.block(u,0,height/2,width,.04,height,'paint',mod(paint,.36))
            rail=.047 if folded_back else .062
            for k in (-1,1):
                S.block(u+k*(width-rail)/2,-.032,height/2,rail,.035,height,'paint',paint)
            for t in (.055,height*.44,height-.055):
                S.block(u,-.033,t,width-2*rail,.036,.11,'paint',paint)
            # Tilt each slat into the dark rebate. The backing closes the
            # shadow gaps, so a blade only needs its exposed broad face.
            for a,b in ((.11,height*.44-.055),(height*.44+.055,height-.11)):
                count=round((b-a)/.085)
                l=u-width/2+rail-.002
                r=u+width/2-rail+.002
                for i in range(count):
                    lo=lin(a,b,i/count)
                    hi=lin(a,b,(i+1)/count)-.011
                    S.put([(l,-.049,lo),(r,-.049,lo),(r,-.019,hi),(l,-.019,hi)],
                          [(0,1,2,3)],'paint',[tint(paint)]*2+[mod(paint,.61)]*2)
            for t in (.16,height-.16):
                S.block(0,-.013,t,.033,.096,.119,'iron',FONTE)
                S.block(u*.74,-.055,t,width*.77,.016,.034,'iron',FONTE)
            if not inward:
                # S-shaped forged stay on a pin fixed back to the wall.
                a=u*1.59
                S.block(a,.061,.006,.025,.268,.039,'iron',FONTE)
                path=[(.019,-.046),(.044,-.066),(.023,-.091),(-.019,-.08),
                      (-.031,-.04),(.028,.052),(.017,.091),(-.026,.103),(-.043,.073)]
                v=[(a+side*dx,-.067,dz) for dx,dz in path]
                for p,q in zip(v,v[1:]):S.beam(p,q,.017,'iron',FONTE,caps=False)
        if not S.low and not closed:
            for t in (.195,h-.195):
                S.block(x+hinge,-.089,z+t,.048,.193,.054,'iron',FONTE)


def voile(S,x,y,z,w,h,drop):
    """Pleated curtains in the gap between the opaque glass and casements."""
    if S.low:return
    for side in (-1,1):
        verts=[]
        for i in range(9):
            t=i/8
            a=x+side*w*(.446-.243*t)
            b=x+side*w*(.446-.167*t)
            depth=y+.005*(i%2)
            verts.extend([(a,depth,z+h-.042),(b,depth,z+h*(1-drop+.117*t*t))])
        faces=[(k,k+1,k+3,k+2)[::-side] for k in range(0,16,2)]
        S.put(verts,faces,'matte',
              [mod(0xb9b5a7,.62 if i%2 else .92) for i in range(9) for _ in range(2)])


class Mansart(Bourg):
    def lucarne(self,x,y,z,w=1.316,h=1.747,typ='fronton',col=NACRE):
        """Pierced dormers. No slate surface crosses the aperture."""
        width=w+.474
        with self.local(x,y,z):
            for s in (-1,1):
                a=s*(w/2+.116)
                self.chaine(a,-.08,0,.233,h+.112,.451,.995)
                self.prism([(.179,.042),(.179,h+.122),(1.389,h+.12),(1.408,h-.21)],
                            a-.104,a+.104,'slate',.842,0)
                if self.low:continue
                if typ in ('sculpte','rond'):
                    self.chaine(a,-.163,0,.146,h+.08,.137,.917)
                    self.course(a,-.131,h-.117,.14,[(.052,.083,.792),(.105,.077,.959),(.128,.065,.887)])
                    for k in range(3):self.slab(a+(k-1)*.031,-.165,h*.491,.011,h-.518,0x928979)
                    self.prism([(a,-.017),(a+s*.473,-.014),(a+s*.33,.235),(a,.47)],-.132,.279,'mineral',.967,1)
            self.chaine(0,-.061,-.099,width,.166,.534,.859)
            if typ in ('ferme','platFerme'):
                self.volet((0,.037,w,h),.052,col,False)
            else:
                self.vitrage(0,.176,.041,w,h-.014,cols=2,rows=2,c=0x46525c,f=col,t=.061)
            self.block(0,.553,h+.061,width+.078,1.321,.142,'mineral',.98,ch=.014,axis=0)
            if typ in ('plat','platFerme'):
                self.block(0,.506,h+.153,width+.108,1.324,.067,'iron',0x6a7072)
                return
            head=h+.162
            if typ=='rond':
                self.prism([(width*.5*cos(t),head+.387*sin(t)) for t in span(0,pi,15)],
                           -.127,.812,'mineral',.987,1)
                self.arc(0,-.237,head,width*.5-.056,.358,.096,.134,'mineral',.906,seg=13)
                return
            peak=head+.412
            self.prism([(-width/2,head-.07),(0,peak),(width/2,head-.07)],-.161,.864,'mineral',.99,1)
            self.course(0,-.103,head-.071,width,[(.087,.041,.849),(.142,.05,.996)])
            for s in (-1,1):
                self.beam((s*(width/2+.083),-.188,head),(0,-.188,peak+.026),.094,'mineral',.885)
                self.quad((0,-.217,peak+.081),(s*(width/2+.116),-.217,head+.023),
                        (s*(width/2+.116),1.724,head+.023),(0,1.724,peak+.081),'slate',.884)
                if not self.low:
                    self.beam((s*(width/2-.078),-.166,head+.012),(0,-.166,peak-.083),.029,'mineral',.777)

    def paris(self,l,r,top,vent,lon=8.674,rise=3.831,broken=1.913,run=.706,peak=None,
              mat='slate',tile=.84,width=1.128,back=0,close=True):
        """Roof in façade frame. First slope has physical cutouts."""
        if peak is None:peak=.498*lon
        p=[(-.166,top),(run,top+broken),(peak,top+rise),
           (lon-run,top+broken-.198),(lon+.172,top)]
        last=l
        for v in vent:
            x,typ,*sizes=v if isinstance(v,tuple) else (v,'fronton')
            w=sizes[0] if sizes else width
            spanX=w*.5+.068
            if x+spanX>r+.001 or x-spanX<last-.001:raise ValueError((l,r,vent,x,last))
            if x-spanX-last>.001:
                self.quad((last,*p[0]),(x-spanX,*p[0]),(x-spanX,*p[1]),(last,*p[1]),mat,tile)
            last=x+spanX
            self.lucarne(x,-.018,top+.033,w,broken-.187,typ)
        if r>last+.001:self.quad((last,*p[0]),(r,*p[0]),(r,*p[1]),(last,*p[1]),mat,tile)
        for a,b in zip(p[1:],p[2:]):
            self.quad((l,*a),(r,*a),(r,*b),(l,*b),mat,tile)
            self.beam((l,*a),(r,*a),.082,'iron',0x80817c)
        # Raise the verge above the slate. The underside still lands on
        # the eaves and the two roof slopes pass underneath the coping.
        verge=[p[0],*((y,z+.024) for y,z in p),p[-1]]
        for x in (l,r):self.prism(verge,x-.018,x+.018,'stone',.873,0)
        if not self.low:
            self.gutter(l,r,-.162,top+.004)
            if back:
                for x in np.linspace(l+.95,r-.946,back):
                    self.velux(x,lon-.52,top+broken*.675,-broken/run,.812,1.112)
        if close:
            self.block((l+r)*.5,lon-.084,top*.5-.87,r-l,.27,top+1.764,'stone',.958)
            if not self.low:
                length=max(1,int((r-l)/3.35))
                for i in range(length):
                    x=l+(r-l)*(i+.5)/length
                    with self.local(x,lon+.119,ang=pi):
                        for z in (.748,top-3.193):
                            self.vitrage(0,.015,z,1.035,1.847,cols=2,rows=2)
                            self.chaine(0,-.113,z-.124,1.264,.122,.254,.92)

    def pignon(self,x,d,base,eave,material='stone',tone=.871):
        self.block(x,d*.5,(base+eave)/2,.224,d,eave-base,material,tone)

    def cornice_front(self,w,z,c=.984):
        self.course(w/2,0,z-.428,w-.136,[(.041,.055,.707),(.076,.137,.964),(.139,.052,.877),
                                         (.168,.068,.813),(.239,.096,.981),(.251,.031,.826)],c)

    def seuil(self,x,y,z,w=1.21,h=2.541,col=0x644331):
        self.vitrage(x,y,z,w,h,cols=2,rows=4,c=0x343b40,f=col,t=.076)
        self.block(x,y-.033,z+.151,w,.063,.33,'paint',col)
        if not self.low:
            self.block(x+w*.348,y-.117,z+1.066,.034,.041,.282,'iron',DORE)
