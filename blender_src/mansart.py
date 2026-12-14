"""Langeais limestone dormers, zinc-lined mansards and tiled returns."""
from bourg import *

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
