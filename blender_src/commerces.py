"""Fittings of the Langeais shop rows. Dimensions in the survey edge frame."""
from mansart import *
from faubourg import Front

FUMEE=0x5c6366
PAPIER=0xf5f2e7
ENCRE=0x292c33
METAL=0x909598
GRES=0xa79d89
RUBIS=0x742f38
PARCHEMIN=0xe6d7b6

class Commerce(Mansart):
    def baie(self,f,x,w,top,frame,leaves,entry=None,stock='bureau',sill=.246,step=.074,z=None,posts=False):
        if z is None:z=f.ground(x)+step
        h=top-z
        f.gap(x,z,w,h)
        with self.local(z=z):
            shop=Front(self,stock,dict(length=f.w,outline=[(0,f.w,0,h)],ground=[0,0]))
            shop.bay(x,w,h,frame,leaves,entry,0.,sill,.071,stock,posts=posts,rail=.061)
        self.threshold(x,z,w)
        return z

    def bandeau(self,x,z,w,h,col,text,ink=PAPIER,letters=None,y=-.086,edge=False):
        self.block(x,y,z,w,.135,h,'paint',col,ch=.014,axis=1)
        if edge:
            self.block(x,y-.04,z+h*.5+.013,w+.204,.297,.073,'iron',mod(col,.744))
            self.block(x,y,z-h*.5,w+.08,.183,.042,'paint',mod(col,.68))
        if text:
            self.lettering(text,x,y-.071,z,*(letters or (min(w*.855,len(text)*h*.365),h*.536)),ink)

    def lame(self,x,z,w,h,c,text,ink=PAPIER,vertical=False):
        y=-w*.5-.176
        self.block(x,y,z,.112,w,h,'paint',c,ch=.017,axis=0)
        for t in (z-h*.314,z+h*.331):
            self.block(x,-.143,t,.049,.309,.042,'iron',FONTE)
            self.block(x,-.038,t,.127,.074,.127,'iron',FONTE,ch=.007)
        if self.low or not text:return
        for sign in (-1,1):
            with self.local(x+.059*sign,y,z,sign*pi/2):
                if vertical:
                    pitch=.858*h/len(text)
                    for i,ch in enumerate(text):
                        self.lettering(ch,0,0,pitch*((len(text)-1)*.5-i),min(.68*pitch,w*.71),pitch*.807,ink)
                else:self.lettering(text,0,0,0,.853*w,min(.83*h,w/len(text)*1.3),ink)

    def battants(self,f,x,z,w=1.179,h=2.156,c=NACRE,fold=.16,rail=True,style='table',r=0.,closed=False):
        f.window(x,z,w,h,'persienne' if closed else 'croisee',c,style,r)
        if fold and not closed:
            for s in (-1,1):
                a=x+s*(w*.5+fold*.39)
                with self.local(a,-.117,z,ang=s*(-.31 if fold>.34 else -.62)):
                    self.block(0,.0,h*.5,fold,.058,h,'paint',c)
                    if self.low:continue
                    for y in (.069,h*.5,h-.072):self.slab(0,-.033,y,fold-.017,.047,mod(c,.685))
                    for y in np.arange(.133,h-.119,.039):
                        self.slab(0,-.031,y,fold-.026,.019,mod(c,.496))
        if rail:
            self.rail(x,-.184,z+.002,w+.129,.483 if rail is True else rail,FONTE,True)
            if not self.low:
                for s in (-1,1):
                    self.block(x+s*(w*.5+.053),-.097,z+.066,.036,.232,.033,'iron',FONTE)
    def rideau(self,x,z,w,h,c=0xa2a39f,y=-.054):
        self.block(x,y,z+h*.5,w,.092,h,'iron',c)
        self.block(x,y-.048,z+h-.042,w+.131,.258,.133,'iron',mod(c,.854))
        self.block(x,y-.05,z+.042,w+.068,.059,.079,'iron',mod(c,.685))
        if self.low:return
        for v in np.arange(.099,h-.075,.064):
            self.slab(x,y-.048,z+v,w,.018,mod(c,.533),'iron')
            self.slab(x,y-.049,z+v+.019,w,.009,mod(c,1.3),'iron')
        for s in (-1,1):
            self.block(x+s*w*.5,y-.029,z+h*.5,.073,.113,h,'iron',mod(c,.76))
    def affiche(self,x,y,z,w,h,head,tail,c,ink=PAPIER):
        if self.low:return
        self.slab(x,y,z,w,h,c,'piece')
        self.lettering(head,x,y-.002,z+h*.345,w*.749,min(h*.111,w*.109),ink)
        for i,k in enumerate([.81,.68,.776]):
            self.slab(x,y-.003,z+h*(.234-i*.043),w*k,.014,ink)
        self.slab(x,y-.003,z-h*.064,w*.821,h*.327,mod(c,1.48),'piece',.77)
        self.lettering(tail,x,y-.004,z-h*.339,w*.675,min(h*.186,w*.115),ink)
    def annonces(self,x,y,z,w,h,n,m,brand=0x318e99):
        # Wire-hung listings in the real estate windows. No photo textures.
        if self.low:return
        for i in range(n):
            t=x+w*((i+.5)/n-.5)
            b=w/n-.042
            for s in (-1,1):self.slab(t+s*b*.411,y+.008,z,.009,h+.355,0x939894)
            for j in range(m):
                a=z+h*((j+.5)/m-.5)
                d=h/m-.036
                self.slab(t,y,a,b,d,0xe5e2dd)
                self.slab(t,y-.003,a+d*.397,b*.96,d*.14,brand)
                self.slab(t,y-.004,a+d*.059,b*.9,d*.473,
                     self.rng.choice([0x6a7561,0x626963,0x7393ad,0x748c88]),'piece',.59)
                cw=b*self.rng.uniform(.31,.67)
                self.slab(t,y-.005,a,cw,d*.211,0xc3b192)
                self.slab(t,y-.006,a+d*.124,cw*1.14,d*.1,FUMEE)
                for k in range(2):self.slab(t-b*.119,y-.002,a-d*(.258+k*.107),b*.67,.016,FUMEE)
    def applique(self,x,z,reach=.737,light=0xdfbd8a):
        self.block(x,-.061,z-.133,.119,.124,.63,'iron',FONTE,ch=.021)
        self.beam((x,-.021,z),(x,-reach,z),.045,'iron',FONTE)
        self.beam((x,-.068,z-.368),(x,-reach*.877,z),.036,'iron',FONTE)
        self.lathe(x,-reach,[(z-.083,.068),(z+.026,.103),(z+.152,.156)],'iron',FONTE,4,pi*.25)
        self.lathe(x,-reach,[(z+.142,.15),(z+.484,.215)],'lampes',light,4,pi*.25)
        self.lathe(x,-reach,[(z+.48,.248),(z+.533,.22),(z+.629,.043),(z+.687,.016)],'iron',FONTE,4,pi*.25)
        if self.low:return
        for t in np.arange(4)*pi*.5+pi*.25:
            self.beam((x+.152*cos(t),-reach+.152*sin(t),z+.143),
                      (x+.224*cos(t),-reach+.224*sin(t),z+.498),.021,'iron',FONTE)
        for i in range(1,5):
            self.block(x,-reach*i/6,z-i*.018,.021,.027,i*.056,'iron',FONTE)
