"""Southern side of Place du 14 Juillet and corner with Rue Falloux.

Limestone party façades, the bank, restaurant and glazed terrace. Street
side detail is a visual reconstruction, the table settings are illustrative.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from mansart import *
from halles_boyer import pediment
from juillet_site import J,BASE

STOCK=releve('juillet')
FER=0x303b39
VIF=0xbf322b
CRAIE=0xe0d4bd
GRIS=0x5e676a
ROW='01 · Maisons de la place'
BANQUE='02 · Agence'
RESTO='03 · La Fringale'

class Place(Mansart):
    def front(self,n,title,centres,doors,shutters,dormers,tone=.976):
        with self.lot(STOCK,n,ROW,title,tone,.729) as f:
            w=f.w
            f.ashlar=1.177 if n in (327676,327679,327681) else 0
            f.bands=[3.207];f.dado=.777;f.dentils=False
            f.pipe=n!=327678
            f.rangee(centres,4.137,shutters,1.311,2.053,NACRE,'cadre')
            for j,x in enumerate(centres):
                self.grille(x,-.116,4.131,1.412,.482,FER,n in (327677,327678,327679))
                if j in doors:
                    width=1.567 if n in (327678,327679,327677) else 1.101
                    z=f.door(x,width,2.294,'fer',0x665143 if n in (327678,327677) else 0x787e77,
                             step=.463,r=.171 if n==327677 else 0.)
                    if n in (327677,327678):
                        self.chaine(x,-.162,2.932,2.214,.289,.293,.928)
                        for s in (-1,1):
                            self.chaine(x+s*1.041,-.146,.312,.264,2.682,.236,.974)
                            self.chaine(x+s*1.147,-.228,2.446,.134,.21,.115,.777)
                        if n==327678:pediment(self,x,3.319,2.335,.536)
                        else:
                            for t in (0.,.051):
                                self.arc(x,-.173,3.189,1.216+t,.409+t,.051,.172,'mineral',.939)
                else:
                    f.window(x,1.042,1.31,1.927,'croisee' if j%3!=2 else 'persienne',NACRE,'cadre')
                    if n not in (327676,327681):self.grille(x,-.151,1.045,1.434,.509,FER,True)
                    self.slab(x,-.064,.43,.847,.371,0x29302f,'matte')
                    if not self.low:
                        for k in range(-4,5):self.slab(x+.091*k,-.073,.434,.014,.361,0x534f49)
            self.coteaux(f,dormers,n)
            if n==327676:
                for j,col in enumerate((0x284362,0x386766,0xd1ae7b)):
                    self.panel(3.806,-.137,2.697-.281*j,.436,.243,col)
                self.lantern(.119,-.312,3.158)
            if n==327677:
                self.panel(5.099,-.187,3.185,.826,.208,FER)
                self.lettering('1875',5.099,-.212,3.182,.664,.149,NACRE)

    def coteaux(self,f,dormers,n):
        for x,t in dormers:self.lucarne(x,-.237,f.top-.008,1.189,1.739,t)
        if n!=327682:
            x=f.w-.72
            self.souche(x,3.906,13.418,.561,1.145,3.621,True)
            if n in (327676,327681):self.epi(1.292,4.649,12.611)
        if n in (327679,327676):self.aerial(1.026,4.236,12.281,2.19)

    def banque(self):
        with self.lot(STOCK,327681,BANQUE,'Crédit Agricole',.945,.768,sides=(3,)) as f:
            f.ashlar=.978;f.bands=[3.364];f.dado=.768
            q=[1.793,5.23,8.782]
            f.rangee(q,4.168,'vvv',1.281,2.093,NACRE,'cadre')
            self.coteaux(f,[(x,'platFerme') for x in q],327681)
            for x in q:
                s=x==q[1]
                z=.614 if s else 1.029
                h=2.239 if s else 1.817
                f.gap(x,z,2.339,h,.154)
                self.voussure(x,z,2.339,h,.154,'cadre')
                self.vitrage(x,.169,z,2.339,h,.154,2 if s else 3,1,c=0x314046,f=0x47483d,t=.074)
                if s:self.threshold(x,z,2.376)
                else:
                    self.chaine(x,-.127,.85,2.713,.188,.328,.913)
                    self.block(x,.106,1.441,2.29,.032,.176,'paint',0x637b70)
                    self.slab(x,.081,1.578,2.239,.04,0xa86653)
            self.panel(5.279,-.138,3.678,9.843,.487,GRIS)
            self.lettering('CRÉDIT AGRICOLE',5.217,-.195,3.678,5.956,.264,IVOIRE)
            self.block(.609,-.542,3.136,.116,.759,.647,'paint',NACRE)
            for side in (-1,1):
                with self.local(.614+side*.067,-.555,3.148,side*pi/2):
                    self.lettering('CA',0,-.013,.051,.547,.244,0x1e6654)
                    self.slab(0,-.012,-.131,.452,.037,0xb53539)
            for x in (.202,10.657):
                self.chaine(x,-.103,-.012,.352,7.263,.188,1.)
                if not self.low:self.bossage(x-.169,x+.169,-.104,.616,7.27,pas=.367,lit=.017,large=0)
            side=STOCK[327681]['walls'][3]
            with self.edge(side[0],side[-1]) as L:
                # The south wall of the terrace steps down behind the bank.
                self.quad((0,0,-1.876),(L,0,-1.876),(L,0,7.928),(0,0,3.727),'stone',.916)
                for a,b in zip(side,side[1:]):
                    i=math.dist(a[:2],side[0][:2]);k=math.dist(b[:2],side[0][:2])
                    self.quad((i,0,2.88),(k,0,2.88),(k,0,b[2]),(i,0,a[2]),'stone',.932)

    def brasserie(self):
        self.section(RESTO,'Maison d’angle et enseigne')
        # North front looks onto the kiosk. Right turns along Rue Falloux.
        with self.edge((5.792,-16.391),(-2.64,-16.176)) as w:
            f=Elevation(self,[(0.,0.,6.918),(w,0.,6.918)],.935)
            f.bands=[3.18];f.ashlar=1.065;f.dado=.343;f.cap=.24
            f.rangee([1.511,4.137,6.821],3.741,'hhp',1.16,1.887,FER,'cadre')
            f.window(7.429,.617,1.014,1.911,'clos',NACRE,'simple')
            c=3.625;b=4.91
            f.gap(c,-.144,b,2.844)
            self.vitrage(c,.063,-.143,b,2.79,cols=4,rows=1,c=0x35433e,f=FER,t=.088)
            self.block(c,-.043,.208,b,.121,.675,'paint',FER)
            self.block(c,-.071,2.311,b,.115,.075,'paint',FER)
            self.panel(c,-.142,2.983,b+.041,.791,0xaa2b27)
            self.lettering('La Fringale',c,-.192,2.96,2.831,.341,NACRE)
            f.make()
            self.solid([(0,.031),(w,.031),(w,10.931),(2.109,10.931)],-1.751,7.568,'La Fringale')
            self.zone(rectangle(-.459,w+.61,-.94,10.9))
            self.stripwall(2.109,w,10.74,-1.523,6.918,'stone',.892,.184)
            self.pignon(w-.036,10.814,-1.517,6.9)
            # Hipped slate roof and two brick-topped stacks visible
            # from the crossing, copper seam at the rue Falloux return.
            p=[(-.166,-.191,6.919),(w+.163,-.191,6.919),(w+.163,11.02,6.919),(1.916,11.02,6.919)]
            a=(w/2,3.051,9.528);b=(w/2,7.932,9.528)
            for ring in ([p[0],p[1],a],[p[1],p[2],b,a],[p[2],p[3],b],[p[3],p[0],a,b]):
                self.panel3(ring,'slate',.799)
            for i,t in enumerate(p):self.beam(t,a if i<2 else b,.075,'iron',TOLE)
            self.beam(a,b,.098,'iron',TOLE)
            self.epi(*a);self.epi(*b)
            for x,y in [(7.697,2.324),(7.661,8.951),(3.029,7.282)]:
                self.souche(x,y,10.16,.711,1.159,3.651,True)
                self.block(x,y,7.788,.735,1.186,2.387,'wash',.743)
            with self.edge((2.109,10.936),(0,0)) as l:
                f=Elevation(self,[(0,0,6.917),(l,0,6.917)],.973)
                f.cap=.251;f.bands=[3.237];f.ashlar=1.046
                f.rangee([2.043,5.264,8.516],.649,'fff',1.315,1.857,NACRE,'simple')
                f.rangee([2.043,5.264,8.516],3.773,'phh',1.313,1.916,FER,'cadre')
                f.make()
                self.panel(l-.378,-.093,4.565,.39,3.135,NACRE)
                for k,t in enumerate('PIZZERIA'):self.lettering(t,l-.378,-.126,5.863-k*.371,.214,.259,MARC)
        self.veranda()

    def table(self,x,y,z,rot,folded=False):
        with self.local(x,y,z,rot):
            self.block(0,0,.761,.684,.672,.058,'paint',0xccc6af,ch=.021)
            self.lathe(0,0,[(-.059,.279),(.061,.227),(.103,.057),(.769,.037)],'iron',FER,10)
            for s in (-1,1):
                with self.local(.604*s,0,ang=-s*pi*.5):
                    self.block(0,0,.439,.414,.416,.054,'paint',VIF,ch=.018)
                    self.block(0,.188,.701,.446,.044,.249,'paint',VIF,ch=.057,axis=1)
                    if self.low:continue
                    for a in (-1,1):
                        for b in (-1,1):
                            self.beam((a*.194,b*.211,-.019),(a*.16,b*.152,.447),.026,'iron',VIF,sides=6)
                        self.beam((a*.199,.171,.442),(a*.188,.191,.726),.025,'iron',VIF,sides=6)
                    for j in range(3):self.slab(0,.163,.684+j*.052,.312,.008,0x762920)
            if folded:
                self.lathe(0,0,[(.779,.029),(1.23,.037),(1.523,.17),(1.716,.103),(2.358,.286),(2.627,.093),(2.78,.036)],'tissu',0x977762,9)
                self.lathe(0,0,[(1.673,.129),(1.771,.126)],'paint',0x483a35,10)
                for k in range(7):
                    a=tau*k/7
                    self.beam((.116*cos(a),.116*sin(a),1.719),(.277*cos(a),.277*sin(a),2.364),.036,'tissu',0x785f4a)
            elif not self.low:
                self.block(0,.181,.856,.094,.084,.144,'matte',0x875741)
                self.lathe(0,.181,[(.93,.034),(1.014,.077)],'matte',0x405e39,7)

    def verriere(self,a,b,n,entry=False):
        with self.edge(a,b) as l:
            self.block(l/2,.016,3.126,l+.047,.189,.863,'paint',FER)
            self.block(l/2,-.057,3.58,l+.123,.341,.113,'iron',0x3e4946)
            self.block(l/2,.034,.17,l,.159,.593,'paint',FER)
            self.block(l/2,.023,2.272,l,.117,.074,'paint',FER)
            for i in range(n+1):
                self.block(i*l/n,0,1.565,.079,.161,3.131,'paint',FER)
                if i==n:continue
                x=(i+.5)*l/n
                self.slab(x,-.022,1.592,l/n,2.245,0x89a1a1,'vitrine' if not self.low else 'glass')
                self.panel(x,-.071,.207,l/n-.069,.48,FER)
                if entry and i==n//2:
                    self.lettering('ENTRÉE',x,-.06,1.595,.567,.115,IVOIRE)
                    self.block(x+.33,-.111,1.157,.034,.062,.409,'iron',GRIS)
            for x in [l*.243,l*.746]:
                self.lettering('La Fringale',x,-.092,3.036,2.024,.353,VIF)
                self.block(x,-.102,3.382,.438,.191,.075,'paint',NOYER)
                self.block(x,-.137,3.337,.353,.145,.024,'lampes',0xffcc98)

    def veranda(self):
        self.section(RESTO,'Véranda, mobilier et terrasse')
        with self.local(-10.131,-24.352,-.034):
            w=7.748;d=7.691
            self.zone(rectangle(-2.341,w+.21,-.831,d+.891))
            self.obstacle(0,w,0,d,-.62,3.687,'Véranda')
            self.block(w/2,d/2,.031,w,d,.108,'wash',.787)
            self.block(w/2,d/2,3.57,w+.172,d+.102,.133,'iron',0x454947)
            top=(w*.48,d*.499,4.478)
            corners=[(0,0,3.608),(w,0,3.608),(w,d,3.608),(0,d,3.608)]
            for j in range(4):
                a=corners[j];b=corners[(j+1)%4]
                self.panel3([a,b,top],'iron',0x46534f)
                self.beam(a,top,.061,'iron',TOLE)
            self.stripwall(0,w,0,-.478,3.512,'wash',.787)
            self.block(w,.5*d,1.68,.083,d,3.738,'wash',.817)
            self.verriere((0,d),(0,0),7,True)
            self.verriere((w,d),(0,d),6)
            if not self.low:
                for x in [1.451,3.929,6.042]:
                    for y in [1.306,3.439,5.785]:
                        self.table(x,y,.083,pi*.5)
                        self.lathe(x,y,[(2.861,.157),(2.907,.244),(3.129,.042),(3.548,.016)],'lampes',0xfad38f,8)
                self.block(4.022,.588,.65,6.721,.862,1.263,'oak',.783)
            for y in (1.139,2.972,4.877,6.631):
                x=-.877
                self.table(x,y,self.terrain(x,y)+.036,pi*.5)
            self.obstacle(-1.154,-.481,.282,7.398,-.276,.915,'Tables')
        with self.local(-18.848,-17.949):
            z=self.terrain(0,0)
            self.block(0,0,z+.073,4.007,4.576,.174,'oak',.781)
            for x in (-1.096,1.062):
                for y in (-1.034,1.058):self.table(x,y,z+.142,0,abs(y-x)<.4)
            self.railing((-1.962,2.257),(1.965,2.257),z+.138,.884,0x7d7462)
            self.obstacle(-1.884,1.901,-2.214,2.268,z-.17,z+1.141,'Terrasse')

def build(low):
    S=Place('fringale',[229.,BASE,28.],173,low)
    S.front(327676,'Hôtel particulier', [1.697,5.16,8.625],[1],'vvv',[(1.697,'fronton'),(6.991,'fronton')],.861)
    S.front(327677,'Porte à refends',[1.941,5.099,8.408],[1],'vvo',[(2.031,'fronton'),(8.278,'fronton')],.991)
    S.front(327678,'Fer forgé et lucarnes',[1.326,3.746],[0],'vo',[(1.511,'rond'),(3.783,'fronton')],.979)
    S.front(327679,'Retour central',[1.565,3.984],[],'vv',[(1.563,'fronton')],.972)
    S.front(327680,'Maison blanche',[1.871,5.137,8.445],[1],'vvv',[(1.871,'fronton'),(8.445,'plat')],1.018)
    S.banque()
    S.front(327682,'Angle de la rue Falloux',[1.164,3.098],[0],'pv',[],.933)
    with S.house([327683],J.x,J.z,BASE,-53.28):S.brasserie()
    S.finish('Contre-allée, maisons à brisis et lucarnes, banque, La Fringale et sa véranda vitrée. Toitures recalées sur IGN, mobilier de terrasse estimé.')

if __name__=='__main__':
    build(False)
    build(True)
