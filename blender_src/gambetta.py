"""Rue Gambetta, the Place Pierre de Brosse corner to the Roumer.

Editable façade assemblies, each modelled from the street sequence. Real
lettering is redrawn in our type atlas. Interior fittings are interpretations.
Run with -- --courses to measure sills and rainwater pipes, then run
patine.py with the project Python and rebuild this file in Blender.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from faubourg import *
from taille import GambettaFront,detail
import seuils
DATA=json.loads((Path(__file__).parent/'gambetta_site.json').read_bytes())
NAMES={
 'patisserie':'Pâtissier · Chocolatier','rabelais':'Maison de Rabelais','pignon':'Pignon de la pâtisserie',
 'cave':'Porte surélevée et cave','vert':'Ancienne boutique vert sauge','assurances':'Assurances',
 'apostrophe':'Apostrophe','banque':'LCL','balcon':'Balcon de pierre','galerie':'Galerie du Château',
 'robes':'Prêt-à-porter','divine':'Atelier','boucher':'Maison De Loof','porche':'Porte charretière',
 'cafe':'Café du Château','fromagerie':'La Vallée des Fromagers','tourelle':'Retour rue Anne de Bretagne',
 'vins':'Maison des Vins','beaute':'Feel Beauty','beauterive':'Feel Beauty · aile',
 'onze':'Nº 11','halles':'Au Coin des Halles','passage':'Angle des Halles','pause':'Pause Gourmande',
 'retour':'Vers les Halles','boulanger':'Boulangerie','coiffure':'Duo Coiffure',
 'roumer':'Rive de la Roumer','pavillon':'Pavillon','concierge':'La Conciergerie','pavillonrue':'Escalier de la Conciergerie'
}


def console(S,x,y,z,reach):
    """Scroll brace under the existing arm, rolled back at the wall plate."""
    S.block(x,y,z-.087,.086,.07,.391,'iron',FER,.012)
    path=[(.86,0),(.63,-.044),(.36,-.164),(.21,-.19),(.115,-.153),
          (.101,-.085),(.195,-.06),(.238,-.107)]
    pts=[(x,y-reach*t,z+v) for t,v in path]
    for a,b in zip(pts,pts[1:]):
        S.beam(a,b,.025,'iron',FER,.028,caps=False)
    S.block(x,y-reach*.235,z-.11,.041,.046,.048,'iron',0x534D45)


class GambettaStreet(Rue):
    def __init__(self,*args):
        super().__init__(*args)
        self.jambs=set()

    def block(self,x,y,z,dx,dy,dz,mat,col=1.,*args,**kwargs):
        # Both adjoining shop doors request the same painted centre jamb.
        # Keep a single solid without moving either threshold or glass panel.
        if mat=='paint' and dz>2 and dx<.12:
            key=tuple(round(q,5) for q in (*self.world(x,y,z),self.angle,dx,dy,dz))
            if key in self.jambs:return
            self.jambs.add(key)
        super().block(x,y,z,dx,dy,dz,mat,col,*args,**kwargs)

    def lantern(self,x,y,z,h=.61,arm=.42):
        super().lantern(x,y,z,h,arm)
        if not self.low and arm>.4:
            console(self,x,y+arm,z+h*.34,arm)


class StreetFront(GambettaFront):
    # Keep both strands above the 3.94 m band at Pause and between the
    # 3.342 m cornice and the 3.552 m sill at Coiffure.
    CABLE={'boulanger':3.48,'pause':4.065,'coiffure':3.457,'divine':3.69,
           'robes':3.758,'boucher':3.43,'porche':3.358,'cafe':3.865,'galerie':3.549}
    GUTTERS=GambettaFront.DENTILS|{'pause','boulanger','coiffure','halles','rabelais','patisserie'}

    def __init__(self,S,name,site):
        super().__init__(S,name,site)
        self.dormers=[]

    def lucarne(self,x,y,z,w,*args,**kwargs):
        # Stone apron in Front.lucarne is 1.12 times the opening width.
        self.dormers.append((x-.56*w,x+.56*w))
        super().lucarne(x,y,z,w,*args,**kwargs)

    def lucarne_rue(self,x,y,z,width,height):
        # Paired lights have a zinc sill projecting 37 mm at each end.
        half=.5*width+.037
        self.dormers.append((x-half,x+half))
        super().lucarne_rue(x,y,z,width,height)

    def cables(self,h):
        S=self.S
        anchors=span(.194,self.W-.189,max(2,round(self.W/2.63)))
        # Step down after the butcher's canopy, before the lower right sill.
        if self.name=='boucher':anchors=[.194,2.77,5.55,6.21,self.W-.189]
        last=None
        for i,x in enumerate(anchors):
            z=h+.006*sin(i*2.7+self.seed)
            if self.name=='boucher' and x>6:z-=.081
            S.block(x,-.006,z,.048,.016,.079,'iron',0x53504C)
            S.lathe(x,-.021,[(z-.036,.018),(z-.025,.019),(z-.011,.013),
                             (z+.011,.013),(z+.025,.019),(z+.036,.018)],
                    'paint',0xB1A898,8)
            if last:
                a,b=last
                for j in range(2):
                    sag=.011+.003*cos(self.seed+i)+j*.004
                    # A continuous matte jacket 24 mm off the wall. Clip the
                    # ends into each porcelain spool without exposed joints.
                    pts=[];faces=[]
                    for t in (0,.25,.5,.75,1):
                        centre=lin(b,z,t)-sag*4*t*(1-t)+.011-j*.022
                        r=.0065-j*.001
                        k=len(pts)
                        for theta in span(0,tau,6,False):
                            pts.append((lin(a+.005,x-.005,t),-.024+r*cos(theta),centre+r*sin(theta)))
                        if k:
                            for l in range(6):
                                u,v=k+l,k+(l+1)%6
                                faces.append((u-6,v-6,v,u))
                    sides=range(len(faces))
                    faces.extend([tuple(reversed(range(6))),tuple(range(len(pts)-6,len(pts)))])
                    S.put(pts,faces,'matte',0x413E39,smooth=sides)
            last=x,z

    @detail('12 · Réseaux et zinc')
    def services(self):
        S=self.S
        if S.measures is not None:return
        h=self.CABLE.get(self.name)
        if h and not S.low:self.cables(h)
        # A rake or a mansard already carries its own verge.
        if self.name not in self.GUTTERS:return
        a,b,lo,hi=max(self.site['outline'],key=lambda t:t[1]-t[0])
        H=min(lo,hi) if self.name in ('coiffure','halles') else self.H
        if self.name not in ('coiffure','halles'):a,b=0,self.W
        # Terminate each run with its own cap 26 mm shy of the apron.
        # Skip unusably short offcuts at the party wall (Maison De Loof).
        for left,right in sorted(self.dormers):
            if left-a>.3:self.gutter(a,left,H)
            a=max(a,right)
        if b-a>.3:self.gutter(a,b,H)

    def gutter(self,a,b,H):
        S=self.S
        if S.low:
            S.block((a+b)*.5,-.261,H-.073,b-a-.052,.272,.128,'iron',0x6A7073)
            return
        count=max(3,round((b-a)/1.07))
        # Folded zinc with a bright rolled nose, dull belly and a shallow
        # fall to the outlet. The heel embeds in the last cornice bed.
        profile=[(-.188,.044,.77),(-.21,-.054,.58),(-.278,-.107,.46),
                 (-.363,-.079,.75),(-.394,.006,.93),(-.409,.018,1.23),
                 (-.39,.039,1.11),(-.368,.027,.75),(-.31,-.045,.38),(-.21,.044,.46)]
        verts=[];faces=[];cols=[];n=len(profile)
        for i in range(count+1):
            t=i/count
            x=lin(a+.026,b-.026,t)
            drop=.019*cos(self.seed+i*1.41)-.041*t*(1-t)
            z=H-.038+drop
            for y,dz,c in profile:
                verts.append((x,y,z+dz))
                cols.append(mod(0x858882,c*(.86+.136*sin(i*1.57+self.seed))))
            if i:
                k=i*n
                for j in range(n):
                    u,v=k+j,k+(j+1)%n
                    faces.append((u-n,v-n,v,u))
            if 0<i<count:
                S.beam((x,-.093,H-.341),(x,-.341,z-.078),.039,'iron',0x575955,.044)
                S.block(x,-.286,z-.106,.046,.17,.029,'iron',0x515459)
        faces.extend([tuple(reversed(range(n))),tuple(range(count*n,(count+1)*n))])
        S.put(verts,faces,'iron',cols)

    def pipe(self,x):
        if self.name=='cave':return super().pipe(x)
        S=self.S;H=self.H
        # Keep the cast-iron boot and outlet at the measured station. Only
        # the upper neck offsets to meet the mouth of the gutter.
        S.lathe(x,-.116,[(-.33,.059),(.77,.059),(.80,.069),(.83,.069),(.85,.052),
                         (H-.539,.052)],'iron',0x777876,n=9)
        end=-.31 if self.name in self.GUTTERS else -.174
        S.beam((x,-.116,H-.555),(x,end,H-.242),.107,'iron',ZINC,sides=8)
        S.lathe(x,end,[(H-.279,.061),(H-.214,.068),(H-.158,.093),(H-.088,.096)],'iron',ZINC,n=8)
        for i,k in enumerate(np.arange(.71,H-.56,1.82)):
            k+=.039*sin(self.seed+i)
            S.lathe(x,-.116,[(k-.043,.062),(k-.027,.074),(k+.027,.074),(k+.038,.061)],
                    'iron',0x535250,n=8)
            S.block(x,-.048,k,.163,.115,.024,'iron',0x645f5a)
            S.block(x-.063,-.159,k,.049,.058,.039,'iron',0x504B44)

    def blade(self,x,z,w,h,color,key,vertical=False):
        super().blade(x,z,w,h,color,key,vertical)
        if self.S.low:return
        top=z+h*.5+.084
        # The brace sits above the hanging sign so it clears the lettering.
        S=self.S
        S.block(x,-.042,top+.078,.096,.095,.349,'iron',FER,.011)
        S.beam((x,-.067,top+.203),(x,-w-.145,top),.032,'iron',FER)
        S.beam((x,-w-.22,top),(x,-w-.314,top+.059),.034,'iron',FER)
        S.lathe(x,-w-.314,[(top+.029,.023),(top+.071,.046),(top+.137,.009)],'iron',FER,7)

    @detail('05 · Volets')
    def shade(self,x,z,w,h,c,kind='slat',side=0):
        if self.S.low or z<3 or self.name in ('galerie','assurances'):
            return super().shade(x,z,w,h,c,kind,side)
        # An upper leaf rests on its own hinges. Closed pairs retain their
        # dark backing, with just one leaf cracked open at the meeting stile.
        for s in ([side] if side else [-1,1]):
            pivot=w*.5+(.043 if side else -.008)
            angle=.18+.127*sin(self.seed+3.1*x+s)
            if not side:angle*=.52 if s<0 else .07
            if kind=='half':angle+=.37
            sign=s if side else -s
            with self.S.local(x+s*pivot,-.089 if side else -.019,z+.006*s,ang=-sign*angle):
                self.leaf(sign*w*.247,0,0,w*.486,h-.015,mod(c,.94 if s>0 else 1.),kind)
                for t in (.144,.846):
                    self.S.block(sign*.091,-.039,h*t,.211,.019,.032,'iron',0x5E5851)

    def surround(self,x,z,w,h,trim,arc,c,pediment):
        super().surround(x,z,w,h,trim,arc,c,pediment)
        if self.S.low or z<3 or w<.64:return
        width=min(2*min(x,self.W-x)-.02,w+.233)
        self.S.block(x,-.218,z-.051,width+.034,.066,.055,'mineral',.82,.011,0)
        self.S.block(x,-.191,z-.084,width-.031,.064,.026,'mineral',.42)

    def quoins(self,x,upper=None,off=.316):
        super().quoins(x,upper,off)
        if self.S.low:return
        height=upper or self.H-.26
        count=math.ceil(height/.326)
        h=height/count
        for i in range(2,count,3):
            w=off*(1 if i%2 else 1.48)
            self.S.block(w/2 if x==0 else self.W-w/2,-.067,h*(i+.5),w-.014,
                         .023+.008*cos(i+self.seed),h-.022,'stone',.916,.008,1)


def nord(f):
    S=f.S;k=f.name;W=f.W;m=W*.5
    def top(label=None):S.section('03 · Linteaux et étages',label or NAMES[k]+' · étage')
    if k in ('rabelais','patisserie'):
        a=k=='rabelais'
        c=BLEUNUIT if a else 0x223e4e
        x=m-.11 if a else m+.17;w=W-(.839 if a else .914)
        f.bay(x,w,2.77 if a else 2.98,c,[.9,1,1.05,1.15] if a else 4,[1,2] if a else None,z=.036,stock='boulanger',plinth=.33 if a else .63)
        f.board(x,2.924 if a else 3.22,w+.397,.438 if a else .584,c,'rabelais' if a else 'patisserie',BLANC,.49 if a else .843,-.26)
        for t in (x-w/2-.048,x+w/2+.048):
            for j in np.arange(-.115,.12,.048):
                S.block(t+j,-.183,2.618 if a else 2.886,.021,.063,.151,'paint',0x70858c)
        f.auvent(x,2.79 if a else 2.98,w+.177,1.46 if a else 1.76,0xa99c92,'glacier' if a else None)
        top()
        if a:
            f.band(3.627,.155,.145);f.band(3.775,.084,.219)
            f.window(m-.14,4.228,1.29,1.92,CLAIR,grid=2,trim=.126)
            f.band(4.182,.114,.146)
            for x in [.65,W-.69]:
                S.block(x,-.063,5.291,.314,.144,2.21,'stone',.96)
                for j in np.arange(-.092,.133,.067):S.block(x+j,-.146,5.174,.018,.041,1.92,'mineral',.75)
                for v in [4.041,6.273,6.36]:S.block(x,-.10,v,.418,.235,.097,'mineral',.96)
            f.quoins(1,3.535,.256)
        else:
            f.window(m+.48,3.872,1.221,2.068,0x483a35,bar=1,grid=3,trim=.13)
            S.lantern(.495,-.644,4.15,.84,.617)
        f.finish(False,True,False)
        return
    if k=='pignon':
        f.door(m-.20,1.09,2.12,0x89887d,z=.142,transom=.62,steps=1)
        f.window(m-.21,2.266,1.155,1.381,LIN,grid=4,trim=.079)
        f.band(3.785,.083,.237);f.band(3.942,.206,.161)
        f.band(4.092,.077,.251)
        for x in (.974,2.57,4.39):
            S.block(x,-.144,3.57,.14,.245,.31,'mineral',.825)
            S.block(x,-.147,3.733,.19,.276,.074,'mineral',.949)
        top()
        for u,w in [(1.437,.951),(3.979,1.183)]:
            f.window(u,4.29,w,1.846,0xb7b2a8,grid=4,trim=.13)
        f.band(4.195,.132,.135);f.quoins(0,3.69,.327)
        f.brisis(0,W,7.049,7.699)
        f.lucarne(2.443,-.082,7.529,1.67,1.791,0x64594e)
        f.finish(True,True,False)
        return
    if k=='cave':
        f.facing='stone';f.tint=(1.,.945,.849)
        f.door(.765,1.012,2.287,0x99978f,z=1.008,steps=5,arc=.31,style='bois',transom=0)
        f.window(3.14,1.729,1.312,1.75,0x665d54,'open',grid=3,arc=.121,volet=0x9c9b95)
        for x in (2.12,2.728):
            f.vent(x,.346,.32,.419,.27)
            S.slab(x,.244,.546,.349,.471,0x261f1b)
        f.door(4.16,1.124,1.889,0x79776d,z=-.579,style='bois',arc=.296,transom=0)
        top()
        for x,w,z,h in [(.69,.489,4.65,.84),(3.11,1.21,4.576,1.71),(4.612,.286,5.11,.496)]:
            f.window(x,z,w,h,0x665e58,grid=3,arc=.124,trim=.07)
        f.window(2.241,8.245,.979,1.596,0x60615c,grid=3,arc=.102,trim=.068)
        f.window(.506,7.878,.376,.569,0x524a42,grid=2,arc=.091,trim=.05)
        for t in (0,1):
            S.beam((1.984,-.081,10.36+t*.60),(2.36,-.081,10.89-t*.55),.059,'iron',0x63564d)
        f.finish(False,False,.112)
        return
    if k=='vert':
        c=0x749267
        f.bay(2.06,3.458,2.556,c,[.6,.6,1.06,.6,.62],2,z=.121,stock='bureau',plinth=.51)
        f.board(2.06,2.879,3.771,.48,c,None)
        for i in [0,1,3,4]:
            v=.331+[.313,.897,2.548,2.573,3.169][i]
            S.slab(v,.024,2.161,.527,.803,0xaba9a4,'paint')
            if not S.low:
                for t in np.arange(1.796,2.575,.056):S.slab(v,.014,t,.535,.013,0x635f59)
        S.block(2.07,.116,1.414,.689,.048,.826,'paint',0x222849)
        f.placard(2.07,1.72,.69,.189,0xf6c131,'louer',0x151515,.074)
        f.door(4.553,.799,2.513,CLAIR,z=.084,style='vitre',transom=0)
        f.plate(24,W-.274,3.385)
        S.lantern(.18,-.935,4.557,.772,.894)
        top();f.band(3.219,.114,.128)
        f.window(2.413,3.832,1.128,1.779,CLAIR,'slat',pediment=True)
        f.lucarne_rue(2.64,.054,6.965,1.178,1.669)
        f.finish(True,True)
        return
    if k=='assurances':
        c=0x43454b
        f.bay(m,W-.401,2.569,c,[1.15,.97,1.12,.286,.765],1,z=.09,stock='bureau',plinth=.382)
        f.board(m,2.836,W-.111,.451,0x2d313b,None)
        f.placard(1.02,2.954,1.739,.17,0xc3c5cd,'assurances',BLEUNUIT,-.245)
        f.placard(1.02,2.80,1.739,.151,0xa9abb3,'placements',BLEUNUIT,-.237)
        for i,t in enumerate([0x174684,0x248159,0xc14129]):
            x=W-1.715+i*.58;z=3.111
            with S.local(x,-.339,z):
                S.beam((0,-.076,0),(0,.14,0),.494,'paint',t,sides=16)
                S.label('mma1' if i<2 else 'mma3',0,-.079,0,.276,.236)
        S.slab(.76,.028,1.68,.754,.849,0xae3037)
        S.slab(2.939,.027,1.137,.591,.702,0xb4bd47)
        top()
        f.window(m,3.799,1.217,2.025,CLAIR,'half',2,trim=.193,pediment=True)
        f.finish(True,True)
        return
    if k=='apostrophe':
        f.facing='wash';f.tint=0xf5dbc8
        f.door(1.252,2.094,2.754,0x885136,z=.137,style='gate',d=.857)
        for z in np.arange(2.53,2.936,.088):S.block(1.24,-.034,z,2.232,.119,.078,'iron',0x6d696b)
        f.plate(20,1.24,2.671)
        x=4.549;w=3.886
        f.bay(x,w,2.535,0xe5d6be,[.79,.941,1.54,.627],1,plinth=.116,stock='local',rail=.044)
        f.board(x,2.756,w+.259,.52,0xe5d1b3,'apostrophe',0x4c3021,.47)
        S.label('local',3.015,-.09,2.021,.68,.193,0x43332a)
        top()
        f.band(3.273,.069,.061)
        f.window(3.41,3.628,1.024,1.381,0xada18d,'bois',1)
        f.band(5.631,.114,.072)
        f.window(3.393,6.515,.956,1.179,LIN,bar=1,grid=2,trim=.145)
        f.finish(False,False)
        return
    if k=='banque':
        c=0x686b78
        f.door(.692,.844,2.579,0x625e61,style='grille',transom=.079)
        f.plate(18,7.595,2.009)
        f.bay(4.49,5.923,2.728,c,[1,.907,1.871,.876,.69],4,z=.12,stock='bureau',posts=False,plinth=.069,rail=.055)
        S.block(3.419,.005,1.42,3.914,.097,2.681,'paint',c)
        S.panel(2.101,-.073,1.394,1.,2.528,0x71747e)
        for t in (1.36,3.95,6.477,7.579):S.block(t,-.074,1.388,.168,.184,2.92,'matte',0xd3c6b6)
        S.block(3.277,-.136,1.366,.615,.252,1.051,'iron',0xc4c6c1,ch=.033)
        S.slab(3.277,-.267,1.387,.484,.791,0x292c36,'glass')
        S.slab(3.277,-.271,1.704,.394,.153,0x4c5562,'nuit')
        S.block(3.277,-.337,1.063,.347,.219,.079,'iron',0xa3a5a9)
        S.label('express',3.277,-.062,2.324,.841,.127)
        f.board(4.651,3.022,6.36,.648,0xc9bdaf,None,rebate=False)
        f.facing_panel('fascia')
        if not S.low:seuils.bank(S)
        f.placard(6.928,3.039,.762,.58,0x192466,'banque',0xf1ba4a,-.213)
        f.blade(1.839,3.171,.746,.65,0x1e2859,'banque')
        top();f.tint=.806
        for t in [2.91,5.179]:
            f.window(t,3.964,1.037,1.817,0x747988,'louvre',pediment=True)
        S.lantern(7.617,-.797,4.276,.761,.77)
        S.block(3.857,-.064,8.326,.088,.11,1.16,'mineral',.686)
        S.block(3.857,-.078,7.657,.137,.16,.214,'mineral',.665)
        f.finish(True,False)
        return
    if k=='balcon':
        f.window(2.225,.691,2.082,2.231,0xb6aea7,'louvre')
        f.window(5.983,.732,1.041,2.209,LIN,'louvre')
        f.door(8.271,1.68,2.60,0xb8b3ac,z=.077,style='grille',transom=.1)
        f.plate(16,7.14,2.418)
        top()
        for x in [2.24,5.974]:
            f.window(x,4.01 if x<4 else 4.65,1.19,2.237 if x<4 else 1.781,CLAIR,'slat' if x<4 else None,0 if x<4 else 3,grid=3)
        f.window(8.136,4.367,1.052,1.748,0x90a7ac,'half')
        f.band(7.228,.211,.152)
        f.band(7.388,.102,.276)
        f.brisis(.0,7.244,7.514,9.283)
        f.oeil(2.061,-.19,8.175,.356)
        f.oeil(5.979,-.19,8.175,.341)
        S.block(2.245,-.401,3.878,3.313,.82,.238,'mineral',.757,ch=.022)
        S.block(2.245,-.419,4.012,3.403,.855,.093,'stone',.923,ch=.011)
        f.facing_panel('balcony')
        S.rail(2.24,-.821,4.036,3.288,.917,0x797872)
        for j in [1.029,1.725,2.762,3.449]:
            S.prism([(-.68,3.789),(.10,3.789),(.10,3.276),(-.21,3.302),(-.25,3.589),(-.61,3.626)],j-.094,j+.094,'mineral',.82,0)
        for j in [.62,3.858]:
            with S.local(j,-.41,4.03,pi*.5):S.rail(0,0,0,.80,.935,ZINC,False)
        f.finish()
        return
    if k=='galerie':
        c=0x2c455c;x=1.994
        f.bay(x,3.148,2.591,c,[.812,.953,1.465],1,z=.066,stock='galerie',plinth=.376)
        f.board(x,2.934,3.378,.531,c,None)
        S.label('galerie',x,-.209,2.987,2.873,.186)
        S.label('art',x+.748,-.211,2.812,.97,.088)
        f.auvent(x+.269,2.767,3.539,1.182,0xe7dcd0)
        f.door(4.411,.954,2.672,0x574e50)
        top()
        for x in [1.213,3.638]:f.window(x,3.818,.924,1.86,0x80999d,'half')
        f.lucarne_rue(2.982,.132,6.746,1.261,1.876)
        f.finish()
        return
    if k in ('robes','divine'):
        a=k=='divine';c=0x767882 if a else 0x5c5b61
        m=W*.50 if a else W*.561
        w=W-.412 if a else W-1.461
        if not a:f.door(.582,.834,2.847,0x4a464b)
        f.bay(m,w,2.64,c,[1.8,1,1.9] if a else [2.1,1.24,1.1,1.832],1,plinth=.115,stock=k,posts=False,rail=.033)
        f.board(m,2.94,w+.316,.642,c,None,rebate=False)
        if a:
            S.beam((m,-.264,2.95),(m,-.165,2.95),.71,'paint',0xede9da,sides=20)
            S.label('divine',m,-.268,3.00,.567,.156,BLEU)
            S.label('atelier',m+.098,-.268,2.837,.286,.071,BLEU)
        else:
            S.label('robes',m-.48,-.205,3.055,1.525,.216,0x302525)
            S.label('shopping',m-.48,-.205,2.831,1.694,.145,0x2c2d30)
            f.placard(m+1.092,2.96,1.373,.371,0xa85960,'gaelle',0xf2e5d6,-.226)
            S.block(m,-.637,3.431,w+.516,1.395,.128,'iron',0x71716b,ch=.012)
            for x in (m-w*.5,m+w*.5):
                S.beam((x,-.129,3.054),(x,-1.23,3.398),.053,'iron',FER)
        f.auvent(m,2.62,w+.148,.995,0xcfc5bb)
        top()
        for t in ([m] if a else [2.826,6.698]):f.window(t,4.18,1.111,1.872,0xd1cdc4,blind=True)
        if not a:
            S.lantern(W-.203,-.781,4.371,.78,.705)
            f.stack(5.14,2.27,8.35,11.353,.91,1.014)
        f.finish()
        return


    if k=='boucher':
        c=0x433d3a;x=2.754;width=5.068
        f.bay(x,width,2.573,c,[1.923,1.176,.987],2,plinth=.197,stock=k,posts=False,rail=.041)
        f.board(x,2.841,width+.376,.62,0x423e3d,'boucher',0xd1ad72,.917)
        f.auvent(x,2.619,width+.24,1.183,0x817573,'maison',0xe8cfa2)
        f.marquise(x,width+.30)
        for t in (x-2.546,x-1.10,x+.309,x+1.661,x+2.528):
            S.beam((t,-1.23,3.281),(t,.027,3.334),.054,'iron',FER,depth=.073)
        S.block(x,-1.23,3.281,width+.378,.071,.085,'iron',FER)
        f.blade(5.346,5.291,.486,2.046,BORDEAUX,'TRAITEUR',True)
        f.door(7.374,2.99,2.794,0x704036,z=.046,style='gate')
        S.block(7.236,-.083,2.956,3.58,.229,.264,'oak',0x7f7169,ch=.035)
        f.facing_panel('carriage')
        f.facing_panel('lintel')
        f.plate(10,5.683,3.136)
        top();f.window(x+.13,3.646,1.219,2.091,0x674537,trim=.117)
        f.window(7.016,3.585,1.002,1.895,0x57332b,bar=1)
        f.lucarne(8.285,-.13,6.62,1.055,1.54,0x514539,'shed')
        f.finish(False,True,False)
        return
    if k=='porche':
        f.door(1.47,1.08,2.252,0x61473a,z=.084,style='grille',transom=.41)
        S.block(.312,-.076,1.21,.328,.156,.211,'paint',0xb6aba6)
        S.slab(.312,-.155,1.25,.214,.022,BASALTE)
        f.window(.968,3.658,1.017,1.886,0x523329,bar=1)
        f.finish()
        return
    if k=='cafe':
        c=0x174664
        f.door(.674,.80,2.473,0x6a584e)
        f.plate(8,.657,2.723)
        x=5.064;w=7.49
        f.bay(x,w,2.882,c,[1.1,1.12,1,1,1.08,1.08,1.14],[2,3],z=.055,plinth=.446,stock='cafe',light=True)
        f.board(x,3.262,7.994,.924,c,'cafe',BLANC,.921,-.297)
        for q in [1.357,4.956,8.739]:
            S.panel(q,-.171,2.553,.293,.471,c)
            S.block(q,-.126,1.337,.241,.287,2.683,'paint',c,ch=.017)
        for q in np.arange(1.43,8.81,1.786):
            S.beam((q,-.167,3.731),(q,-.529,3.811),.039,'iron',FER)
            S.block(q,-.523,3.751,.139,.118,.089,'iron',0x827c73,ch=.015)
            S.block(q,-.53,3.699,.115,.106,.019,'lampes',0xffe6c6)
        S.lantern(W-.179,-.818,4.616,.754,.755)
        top()
        for i,u in enumerate([1.414,4.475,7.62]):
            f.window(u,4.105,.994,1.77,0x535454,'half' if i in (0,2) else None,grid=3,volet=0xb6b1a9)
        f.lucarne(3.793,-.165,6.55,1.238,1.79,0xd7d1bd,'shed',True)
        f.stack(.56,2.76,8.21,10.971,.759,.92)
        f.finish(False,True,False)
        return
    raise KeyError(k)

def sud(f):
    S=f.S;k=f.name;W=f.W;m=W*.5
    def top():S.section('03 · Linteaux et étages',NAMES[k]+' · étage')
    if k=='fromagerie':
        f.door(1.126,1.202,3.096,0x6f3026,z=-.048,style='bois',transom=.384,steps=1)
        for u in [3.39,5.63]:
            f.window(u,1.287,1.082,2.219,0x743c30,grid=4,trim=.121)
        for u in [4.1,5.227]:
            S.slab(u,-.055,.27,.25,.259,0x352624)
        f.bay(8.586,2.709,2.644,0x453731,[1.866,.931],1,z=.28,plinth=.27,stock=k,posts=False,rail=.058)
        S.block(8.628,-.363,.045,2.918,.742,.229,'mineral',.712,ch=.023)
        S.block(8.618,-.188,.192,2.835,.455,.175,'stone',.868,ch=.015)
        f.board(8.586,2.94,2.948,.526,0x66432c,'fromagerie',0xead8ae,.94,-.231,False)
        S.label('vallee',8.404,-.167,2.528,2.23,.118,CRAIE)
        S.block(8.686,-.129,3.391,3.418,.311,.347,'oak',0xb8aea7,ch=.019)
        for i in [3.373,5.65,8.585]:
            wd=3.331 if i>7 else 1.316
            if i<7:
                for j in range(5):S.block(i-wd/2+(j+.5)*wd/5,-.029,3.046,wd/5-.004,.086,.311,'mineral',.80+.185*R.random())
        f.quoins(1,3.744,.438)
        f.band(4.222,.238,.137)
        f.band(4.381,.09,.181)
        top()
        for u in [3.39,8.42]:
            f.window(u,5.036,1.291,1.925,0x853929,grid=4,trim=.109)
        S.beam((5.835,-.083,5.676),(5.835,.01,5.676),.364,'mineral',.919,depth=.564,sides=18)
        S.beam((5.835,-.092,5.676),(5.835,.01,5.676),.278,'matte',0x3c3931,depth=.384,sides=18)
        f.band(5.021,.113,.118);f.band(7.617,.156,.13)
        # Recessed reddish herringbone bay between the two lucarnes, with
        # pale oak studs. The lower edge follows the observed steep brisis.
        for l,r in [(0,2.214),(9.449,W)]:
            f.brisis(l,r,7.752,9.382)
        S.block(5.928,.487,8.885,3.713,1.426,2.407,'brick',.947)
        S.block(5.928,.351,10.036,3.818,1.243,.146,'slate',.744)
        S.block(5.928,-.187,7.786,3.787,.24,.135,'oak',0xb7bbb8)
        wood=0xbeb29f
        for t in (4.456,4.935,5.403,6.476,6.946,7.412):
            S.block(t,-.277,8.911,.117,.157,2.225,'paint',wood,ch=.009)
        for t in (4.461,4.929,6.476,6.945):
            for i in range(12):
                h=7.833+i*.168;diff=.153 if t in (4.461,6.476) else -.153
                S.beam((t+.03,-.246,h+max(-diff,0)),(t+.438,-.246,h+max(diff,0)),.033,'mineral',.871,depth=.038)
        for t in [7.938,8.464,9.912]:
            S.block(5.937,-.297,t,3.431,.142,.094,'paint',wood)
        S.slab(5.937,-.231,9.184,.924,1.251,BORDEAUX,'paint')
        f.glazing(5.937,-.248,9.173,.831,1.046,0x344351,'glass',dormer=True)
        for q in (-.143,.143):S.strip(5.933+q,-.267,9.173,.046,1.128,BORDEAUX)
        for q in (-.243,.0,.244):S.strip(5.937,-.286,9.173+q,.89,.048,BORDEAUX)
        for u in [3.39,8.42]:
            S.block(u,-.055,8.264,2.279,.339,1.202,'stone',.96,ch=.021)
            f.lucarne(u,-.174,8.772,2.211,1.958,0x6e3327,'pignon',True)
        f.finish(True,False,.098)
        return
    if k=='tourelle':
        f.quoins(0,4,.359)
        f.window(1.50,1.034,1.08,1.957,0x66392b,grid=4)
        f.window(1.50,4.167,1.116,1.769,0x66392b,grid=4)
        f.band(3.895,.238,.131)
        f.band(6.041,.192,.185)
        f.finish()
        return


    if k=='vins':
        f.bay(1.919,3.126,2.911,LIN,[1.297,1.169],z=-.121,plinth=.32,stock='vins',posts=False,rail=.044,recess=.047)
        f.bay(6.309,4.432,2.707,0xdbd6c9,[1.851,1.34,.981],2,z=.064,plinth=.069,stock='vins',posts=False,recess=.154,rail=.044)
        f.door(9.772,1.342,2.611,0x804124,style='grille',z=.287,steps=1,transom=.154)
        for t in (3.844,8.802,10.963):
            S.block(t,-.028,1.513,.281,.157,3.01,'mineral',.95)
        S.label('vins',6.449,-.064,3.345,5.072,.314,0x2d2822)
        f.band(3.886,.145,.096)
        top()
        for i,x in enumerate([1.422,4.062,6.726,9.475]):
            f.window(x,4.391,1.118,2.138,0xbfb8af,'slat' if i<2 else 'open',3,grid=3,arc=.083,trim=.167,volet=0xe0dacf)
            S.block(x,-.074,6.905,1.661,.166,.188,'mineral',.93)
            S.block(x,-.138,7.043,1.869,.249,.133,'stone',.927)
            if i in (0,3):
                S.block(x,-.193,6.898,.153,.149,.246,'mineral',.88,ch=.028)
        f.band(7.409,.163,.178)
        f.band(8.577,.236,.238)
        for pos in np.arange(.206,W-.118,.203):
            S.block(pos,-.13,8.345,.101,.24,.239,'stone',.916)
        for t in [4.069,6.963]:
            f.lucarne(t,.038,8.966,1.574,1.942,0x857d74,'renaissance',True)
        f.finish(True,True,.078)
        return
    if k in ('beaute','beauterive'):
        core=k=='beaute';c=0x143d36
        f.bay(m,W-.093,2.533,0x70462c,[1.608,1.21,1.452] if core else 1,1 if core else None,z=.013,plinth=.053,
              stock='beaute',posts=False,recess=.24,rail=.045)
        f.board(m,2.985,W+.011,.891,c,None,rebate=False)
        S.block(m,-.058,2.455,W,.185,.126,'oak',0xdf9d6c)
        if core:
            S.label(k,m+.393,-.206,3.058,2.568,.318,BLANC)
            S.label('ariane',m+.271,-.206,2.831,.848,.071,BLANC)
            f.plate(13,3.686,3.702)
        top()
        if core:
            for x in [1.134,2.496]:
                f.window(x,4.068,1.037,1.825,0x355058,'bois',2,trim=.095)
        else:
            f.window(.889,3.987,1.127,1.93,0x3e555a,'open',2,volet=0x33515a)
            f.window(.883,7.034,1.046,1.779,0x3e5353,'bois')
        f.finish(False,False,not core)
        return
    if k=='onze':
        f.door(1.967,.982,2.432,0xa69884,style='grille')
        f.plate(11,1.947,2.81)
        for q in [4.42,5.391]:
            f.window(q,.879,.716,1.608,0x968e7b,'bois',0,trim=.077)
        f.band(3.121,.146,.119)
        top()
        f.window(2.416,3.474,1.034,1.603,0xb7ae9a,'louvre',1,arc=.085)
        f.window(4.786,3.562,1.037,1.587,0xb2aa9a,'louvre',1,arc=.084)
        f.window(3.827,6.337,.83,1.106,0x928571,grid=4,trim=.134)
        f.finish(True,False)
        return
    if k=='halles':
        xs=[1.36,4.549,7.011,9.713,12.611]
        c=0xb9b4ac
        for i,x in enumerate(xs):
            if i==2:
                f.door(x,1.582,2.917,c,z=.15,steps=1,style='grille',transom=.022)
                f.auvent(x,2.962,1.704,.593,0x4e4743,'halles')
                for t in [5.733,8.295]:
                    S.lantern(t,-.304,2.344,.819,.325)
                    S.block(t,-.086,1.449,.553,.114,.878,'oak',0xdeaf7b,ch=.019)
                    S.slab(t,-.15,1.471,.464,.757,0xd1c4aa)
                    S.label('menu',t,-.161,1.75,.377,.074,BASALTE)
                    if not S.low:
                        for j in range(10):
                            a=R.uniform(.192,.375)
                            S.slab(t,-.152,1.196+j*.048,a,.011,0x665145)
            else:
                f.window(x,.622,1.362,2.133,c,'closed' if i>2 else None,grid=3,trim=.133)
        S.label('restaurant',2.93,-.016,1.776,1.198,.138,0x413029)
        S.label('jardin',2.93,-.016,1.51,1.239,.146,0x413029)
        S.label('coin',11.183,-.016,1.802,.851,.141,0x3c2a22)
        S.label('deshalles',11.183,-.016,1.598,1.061,.154,0x3c2a22)
        f.quoins(0,6.24,.311);f.quoins(1,6.24,.311)
        f.blade(W-.197,3.838,.426,1.957,0x343a42,'RESTAURANT',True)
        top()
        f.band(3.321,.207,.141);f.band(3.507,.103,.188)
        for i,x in enumerate(xs):f.window(x,3.843,1.24,2.126,0x958d82,'closed' if i>=3 else None,2,grid=3,trim=.136,pediment=True)
        f.finish(True,True,.08)
        return
    if k in ('passage','retour'):
        a=k=='passage'
        if a:
            f.quoins(1)
            f.window(4.01,1.408,.652,.481,0x938778,grid=2)
            f.window(4.01,4.082,.718,1.333,0x837864,grid=4)
            f.board(8.099,3.072,4.847,.643,0x56434a,'halles',0xaa8880,.75,-.126,False)
        else:
            f.facing='wash';f.tint=.837
            S.lantern(.79,-.938,3.62,.789,.932)
            f.window(10.23,1.483,1.018,.682,0x949493,grid=2)
        f.finish(True,True,False)
        return


    if k=='pause':
        c=0x424e5b
        f.door(1.206,1.176,2.733,0x754533,style='grille',transom=.419)
        f.bay(4.96,3.664,2.794,c,[1.36,1.1,1.36],1,z=.082,plinth=.268,stock=k,light=True)
        for t in (2.718,7.199):
            S.panel(t,-.126,1.46,.762,2.686,c)
            S.slab(t,-.171,1.579,.52,2.068,0xa6406a)
            S.label('sucre',t,-.176,1.795,.426,.129)
            S.label('sale',t,-.176,1.394,.31,.141)
            S.slab(t,-.177,1.601,.438,.189,0x434d5b)
            for q in [.92,1.19,2.02,2.32]:
                S.slab(t,-.178,q,.303,.098,0xc17c4d)
            for j in np.arange(.71,2.61,.111):
                if abs(j-1.534)>.81:S.slab(t,-.18,j,.262,.011,BLANC)
        f.board(4.961,3.131,5.348,.829,c,k,BLANC,.565,-.273)
        f.plate(3,4.954,3.722)
        f.band(3.887)
        top()
        for x in (1.413,4.013,6.42):f.window(x,4.386,1.032,2.069,LIN,'slat' if x>2 else 'open',2 if x<2 else 0)
        f.finish(False)
        return
    if k=='boulanger':
        f.bay(m,4.031,2.6,0x65524b,[.93,1.413,1.558],0,z=.048,stock=k,plinth=.443,posts=False)
        f.board(m,2.971,4.131,.53,0x938a84,k,0xb0353a,.939)
        f.auvent(m,2.683,4.094,.491,0x4c4648)
        f.plate(5,m,3.653)
        f.facing='wash'
        top();f.band(3.84,.113,.103)
        f.window(m,4.387,1.091,1.973,CLAIR,'open',2)
        f.finish(True,True,.081)
        return
    if k=='coiffure':
        f.bay(m,W-.894,2.56,0x797984,[2.011,1.317,1.023,1.03,1.494,2.019],[2,3],z=.055,
              stock=k,posts=False,plinth=.073,rail=.05)
        for x in (3.913,8.094):
            S.block(x,-.027,1.291,.824,.154,2.606,'paint',0xb7a063)
        f.board(m,2.807,W-.631,.431,0x5d6371,k,0xdecd81,.319,rebate=False)
        for t,a in [('dame',2.45),('homme',9.939),('junior',m)]:
            S.label(t,a,-.103,2.064,1.149,.169,BLANC)
        f.band(3.191)
        f.band(3.31,.064,.148)
        top()
        for t in [1.971,4.826,7.71,10.555]:
            f.window(t,3.727,1.071,1.756,0x888d90,None,grid=2,trim=.126)
            S.block(t,-.028,5.439,1.108,.081,.086,'paint',0x97918a,ch=.009)
        f.finish(True,True)
        return
    if k=='roumer':
        f.window(3.522,3.737,.944,1.604,0x7d8b98,'open')
        f.board(1.841,3.425,2.998,.836,0x4b4c52,'coiffure',0x978879,.72,-.161)
        f.finish(True,False,False)
        return
    if k=='pavillon':
        f.quoins(0,5.693,.26);f.quoins(1,5.693,.255)
        f.placard(m,2.571,1.611,1.089,0x7d776d,'halles',d=-.091)
        S.slab(m,-.116,2.563,1.606,1.074,0x767669)
        S.label('concierge',m,-.122,2.938,1.423,.154)
        S.label('restaurant',m,-.122,2.631,.932,.112)
        S.label('terrasse',m,-.122,2.392,.849,.126)
        f.finish(True,True,False)
        return
    if k=='pavillonrue':
        f.door(1.512,1.054,2.464,0x8a8680,z=.698,steps=4,transom=.571,style='vitre')
        for q in [4.354,7.878]:f.window(q,1.246,1.102,1.918,0x797164,grid=3)
        f.window(1.636,3.69,1.166,1.51,0x81786e,bar=1,pediment=True)
        f.brisis(.06,W,5.286,5.729)
        f.quoins(0);f.quoins(1);f.finish()
        return
    if k=='concierge':
        f.quoins(0);f.quoins(1)
        for q in [1.698,8.876]:f.window(q,1.073,1.218,2.014,0x72685a,grid=3)
        f.door(4.941,1.531,2.862,0x3c3934,style='vitre',z=.265,steps=2)
        S.label('concierge',5.786,-.052,3.869,4.273,.442,0x5f5a51)
        S.label('bar',9.582,-.058,3.871,.924,.31,0x605952)
        for i,k in enumerate('BRASSERIE'):S.label(k,10.304,-.057,3.53-i*.261,.152,.176,0x504b42)
        f.band(4.891,.139,.154)
        f.brisis(0.,W,4.978,6.019)
        f.lucarne(5.409,-.196,4.955,1.406,1.197,0xa39c92)
        S.lantern(.656,-.661,3.401,.721,.62)
        f.finish()
        return
    raise KeyError(k)

def build(low,measure=False):
    S=GambettaStreet('gambetta',low)
    S.details={}
    S.rooms=[]
    S.measures={} if measure else None
    if measure:
        # Exercise the actual opening and cornice layout without making
        # any meshes or reading the images that are about to be drawn.
        S.put=lambda *args,**kw:None
        S.section=lambda *args,**kw:None
    elif not low:
        S.paint=json.loads((Path(__file__).parent/'patine_layout.json').read_bytes())
    R.seed(59931)
    ox,oy,oz=DATA['origin']
    for i,(k,p) in enumerate(DATA['facades'].items()):
        with S.local(*(c-o for c,o in zip(p['origin'],DATA['origin'])),ang=p['angle']):
            S.section('01 · Boutiques et portes',NAMES[k])
            f=StreetFront(S,k,p)
            (nord if i<15 else sud)(f)
            f.services()
            f.finish_details()
    if measure:
        cuts=BUILD/'patine_cuts.json'
        cuts.write_text(json.dumps(S.measures,ensure_ascii=False,indent=2),encoding='utf-8')
        print('COURSES',cuts,len(S.measures))
        return
    S.write({'localENU':[ox,oy,oz],'survey':'Panoramax • atchisson • juin 2026. Volumes et arases IGN BD TOPO / LiDAR HD.',
        'buildingFaces':len(DATA['facades']),'shops':NAMES,
        **({} if low else {'stonework':S.details,'rooms':S.rooms,'facing':S.paint['size']})})
if __name__=='__main__':
    if '--courses' in sys.argv:build(False,True)
    else:build(False);build(True)
