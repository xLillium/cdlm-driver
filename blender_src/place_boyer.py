"""Furniture and street trees on Place Léon Boyer, Langeais.

The pedestrian strip on Rue Rabelais is higher than the adjacent stalls.
The paving and road contacts are generated in scripts/boyer.py.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from avenue import Avenue
from pierre import *
from boyer_site import F,ARBRES,GLOBES

METAL=0x304240
ALU=0x878a85
CREME=0xf5eddc
TEXTE=0xf5f2e7
ENCRE=0x344249

class Mobilier(Avenue):
    grid_path='bourg_sol'

    def corbeille(self,x,y):
        z=self.terrain(x,y)
        self.lathe(x,y,[(z-.079,.146),(z+.083,.19),(z+.729,.23)],'matte',0x171d1c,14)
        self.obstacle(x-.186,x+.186,y-.187,y+.187,z-.071,z+.832,'Corbeille')
        if self.low:return
        for t in span(0,tau,22,False):
            self.beam((x+.187*cos(t),y+.187*sin(t),z),(x+.266*cos(t),y+.266*sin(t),z+.846),.033,'iron',0x283130)
        for h,r in [(.041,.197),(.166,.212),(.779,.266)]:
            self.lathe(x,y,[(z+h-.022,r),(z+h+.015,r)],'iron',METAL,24)

    def borne(self,x,y,h=.874):
        z=self.terrain(x,y)
        r=.051
        profile=[(-.166,.058),(h,.049)] if self.low else [(-.166,.064),(.071,.061),(h-.062,.048),(h-.039,.055),(h,.049),(h+.013,.033)]
        self.lathe(x,y,[(z+t,w) for t,w in profile],'iron',0x515955,5 if self.low else 9)
        self.obstacle(x-r,x+r,y-r,y+r,z-.122,z+h,'Borne')

    def banc(self,x,y,t):
        z=self.terrain(x,y)
        with self.local(x,y,z,t):
            self.obstacle(-.894,.894,-.296,.228,-.21,.897,'Banc')
            for k in (-1,1):
                u=.623*k
                self.beam((u,-.222,-.101),(u,-.122,.392),.071,'iron',METAL,.059)
                self.beam((u,.209,-.101),(u,.087,.4),.072,'iron',METAL,.059)
                self.beam((u,-.246,.39),(u,.196,.39),.057,'iron',METAL,.072)
                self.beam((u,.165,.365),(u,.263,.893),.054,'iron',METAL,.052)
                if self.low:continue
                for l in (-1,1):
                    self.block(u,l*.207,-.038,.106,.131,.119,'iron',METAL,ch=.011)
                    path=[(u,.151*l,.209),(u,.218*l,.293),(u,.221*l,.345),(u,.164*l,.382)]
                    for a,b in zip(path,path[1:]):self.beam(a,b,.025,'iron',METAL)
            self.block(0,.01,.34,1.314,.031,.047,'iron',METAL)
            for i in range(4):
                self.block(0,-.214+.114*i,.439,1.813,.109,.055,'oak',(.714,.575,.498),ch=.007,axis=0)
            for i in range(2):
                v=.165+i*.029
                self.block(0,v,.631+i*.161,1.818,.055,.139,'oak',(.735,.58,.43),ch=.008,axis=0)
                if self.low:continue
                for u in (-.623,.623):self.slab(u,v-.03,.631+i*.161,.022,.023,0xa9a090,'iron')

    def globe(self,x,y,z,r):
        n=6 if self.low else 11
        self.lathe(x,y,[(z+r*sin(t),r*cos(t)) for t in span(-1.266,1.514,n)],'lampes',0xe8e8d9,9 if self.low else 16)
        self.lathe(x,y,[(z-r*1.5,r*.197),(z-r*1.13,r*.43),(z-r*.98,r*.557),(z-r*.881,r*.543)],'iron',METAL,12)

    def bouquet(self,x,y):
        z=self.terrain(x,y)
        with self.local(x,y,z):
            self.obstacle(-.143,.143,-.143,.143,-.21,4.52,'Candélabre')
            self.lathe(0,0,[(-.2,.142),(.081,.174),(.17,.142),(.296,.128),(.993,.106),(1.05,.118),
                              (1.157,.081),(3.277,.062),(3.343,.113),(3.592,.09),(3.64,.133),(3.681,.081),
                              (3.943,.053),(4.116,.114)],'iron',METAL,14)
            if not self.low:
                for i in range(12):
                    t=i*pi/6
                    self.beam((.13*cos(t),.13*sin(t),.179),(.102*cos(t),.102*sin(t),.964),.019,'iron',METAL)
            self.globe(0,0,4.291,.242)
            for t in (0,pi*.5,pi,pi*1.5):
                with self.local(ang=t):
                    self.globe(.747,0,3.892,.228)
                    if self.low:
                        self.beam((0,0,3.459),(.756,0,3.638),.041,'iron',METAL)
                        continue
                    path=[(.053,3.599),(.216,3.679),(.404,3.61),(.58,3.45),(.708,3.441),(.74,3.58)]
                    self.curve(path,0,.048,METAL)
                    self.curve([(.07,3.267),(.231,3.403),(.39,3.461),(.472,3.446),(.567,3.398),(.663,3.341),(.721,3.364),(.73,3.411)],0,.037,METAL)
                    self.curve([(.207+.124*cos(a),3.248+.126*sin(a)) for a in span(1.33,6.52,17)],.001,.032,METAL)
                    for a,b in zip(path,path[1:]):
                        self.beam((a[0],.011,a[1]),(b[0],.011,b[1]),.033,'iron',METAL,.043)

    def stop(self,x,y,t):
        z=self.pole(x,y,2.553,.035,0x69716f)
        with self.local(x,y,z+2.335,t):
            for d,r,c in [(-.061,.337,0xe8e7d8),(-.097,.312,0xb72421)]:
                self.prism([(r*cos(a+pi/8),r*sin(a+pi/8)) for a in span(0,tau,8,False)],d,d+.035,'paint',c,1)
            self.lettering('STOP',0,-.103,0,.471,.163,TEXTE)

    def information(self,x,y,t):
        z=self.terrain(x,y)
        with self.local(x,y,z,t):
            self.obstacle(-.964,.951,-.187,.187,-.146,2.79,'Information')
            self.block(0,0,1.356,1.806,.229,2.855,'paint',ENCRE,.044,1)
            self.block(.811,0,2.703,.287,.248,.747,'paint',ENCRE,.024)
            self.lettering('i',.819,-.134,2.863,.066,.247,TEXTE)
            self.lettering('Ville',-.667,-.127,2.658,.147,.079,TEXTE)
            self.lettering('de',-.641,-.127,2.568,.092,.057,TEXTE)
            self.lettering('LANGEAIS',-.032,-.129,2.611,.952,.148,TEXTE)
            self.lettering('www.langeais.fr',-.007,-.131,.277,.718,.084,TEXTE)
            self.frame(0,-.133,.399,1.427,2.053,.052,.109,0x535f5b)
            self.slab(0,-.123,1.412,1.324,1.957,0xecdcb8,'matte',.804)
            if self.low:return
            for sign in (-1,1):
                for i in range(4):
                    x=sign*(.482-.081*(i%2));h=.71+.378*i
                    c=[0xb44c2d,0x497e7f,0xe89939,0x567c47][i]
                    self.curve([(x-.064*sign,.474),(x,.77),(x-.174*sign,h-.182),(x,h)],-.136,.026,0x4a7642)
                    for a in span(0,tau,8,False):self.disk(x+.107*cos(a),-.142,h+.108*sin(a),.067,c)
                    self.disk(x,-.151,h,.071,0xf4ca70)
            self.lettering('JARDINS',0,-.154,2.201,.919,.161,0xb24035)
            self.lettering('en fleurs',0,-.154,2.009,.76,.151,0x327979)
            self.slab(0,-.146,1.353,.831,.547,0xeab040)
            self.lettering('LANGEAIS',0,-.155,1.435,.664,.094,ENCRE)
            self.lettering('CONCOURS',0,-.155,1.287,.572,.063,ENCRE)
            self.slab(0,-.145,.534,1.046,.058,CREME)

    def abri(self,x,y,ang,top,tail,line,w=3.275):
        z=self.terrain(x,y)
        with self.local(x,y,z,ang):
            frame=0x323d40
            # Thin transparent sheets are supported by the same metal frame
            # as the timetable board. The opening faces the carriageway.
            for s in (-1,1):
                u=(w-.08)*.5*s
                self.block(u,0,1.116,.094,.133,2.638,'paint',frame,.008)
                self.block(u,-.529,2.16,.038,1.009,.041,'iron',frame)
                self.block(u,-.529,.289,.039,1.041,.039,'iron',frame)
                self.obstacle(u-.043,u+.043,-1.03,.04,-.24,2.439,'Abri')
                if self.low:continue
                with self.local(u,-.532,0,pi/2):
                    self.slab(0,0,1.225,1.035,1.89,0xb7d3dd,'vitrine')
                    for h in (1.078,1.322):self.slab(0,.002,h,1.028,.012,0xcacacc)
            self.block(0,0,2.278,w,.121,.296,'paint',frame,ch=.011)
            self.block(0,0,.309,w,.061,.064,'iron',frame)
            self.obstacle(-w*.5,w*.5,-.05,.044,-.172,2.427,'Abri')
            self.block(0,-.669,2.462,w+.078,1.481,.145,'paint',frame,ch=.018,axis=0)
            self.block(0,-.697,2.385,w-.114,1.333,.023,'paint',0xb7bbb4)
            self.block(0,-.364,.493,1.671,.337,.078,'oak',(.764,.694,.578),ch=.018,axis=0)
            self.obstacle(-.85,.85,-.553,-.164,-.113,.531,'Banc')
            for u in (-.576,.576):
                self.block(u,-.363,.143,.047,.061,.671,'iron',frame)
                self.block(u,-.361,.421,.046,.319,.058,'iron',frame)
            if self.low:return
            for i in (-1,1):
                self.slab(i*w*.248,0,1.272,w/2-.068,1.989,0xb0cfd3,'vitrine')
            for h in (1.078,1.322):self.slab(0,-.016,h,w-.065,.013,0xcacacc)
            self.block(-.74,-.046,1.496,.68,.054,.912,'paint',ENCRE)
            self.slab(-.74,-.077,1.492,.637,.882,0xe3e1cf)
            self.slab(-.742,-.079,1.867,.636,.089,0x405585)
            for i in range(10):
                self.slab(-.788,-.081,1.754-i*.046,.467,.011,0x829193)
            self.curve([(-.98,1.201),(-.78,1.232),(-.63,1.173),(-.57,1.231),(-.501,1.28)],-.085,.012,0x4562a3)
            self.panneau(1.116,-.853,2.734,.595,.667,0x343973,0x474f50,.011)
            self.slab(1.116,-.886,2.876,.546,.295,0xf6f0dc)
            self.slab(1.116,-.889,2.792,.546,.126,0xcfa8b5)
            self.lettering('Rémi',1.112,-.892,2.951,.267,.098,0x225b7b)
            self.lettering(line,1.116,-.895,2.796,.096,.073,CREME)
            self.lettering(top,1.116,-.89,2.631,.444,.069,TEXTE)
            self.lettering(tail,1.116,-.89,2.526,min(.42,len(tail)*.055),.067,TEXTE)

    def annonce(self,x,y,t,w):
        z=self.pole(x,y,2.44)
        with self.local(x,y,z+2.071,t):
            for r,d,c in [(w*.617,-.058,0xb7231c),(w*.477,-.069,TEXTE)]:
                self.prism([(r*cos(a),r*sin(a)) for a in (pi*.5,pi*7/6,pi*11/6)],d,d+.02,'paint',c,1)
            if self.low:return
            for i in range(3):
                a=tau*i/3
                p=[(.119*cos(t),.056+.119*sin(t)) for t in span(a,a+1.482,10)]
                self.curve(p,-.072,.022,FONTE)
                self.curve([p[-2],(.138*cos(a+1.342),.056+.138*sin(a+1.342)),p[-1]],-.075,.026,FONTE)

    def minute(self,x,y,t,w):
        z=self.pole(x,y,2.285)
        with self.local(x,y,z+2.106,t):
            self.panneau(0,-.053,0,w,.55)
            self.lettering('P',-.031,-.094,0,.228,.366,TEXTE)
            self.panneau(0,-.052,-.436,.61,.298,TEXTE,ALU,.019)
            self.lettering('ARRÊT MINUTE',0,-.091,-.394,.486,.057,FONTE)
            self.lettering('15 min',0,-.092,-.493,.19,.055,FONTE)

def square(S):
    S.section('Place Léon Boyer','Trottoir de la rue Rabelais')
    S.zone(rectangle(-26.382,13.55,-76.616,-19.477))
    S.zone(rectangle(-20.724,13.56,-19.62,14.438))
    for u,v,h,r in ARBRES:
        z=S.terrain(u,-v)
        S.tree(u,-v,z-.011,h,r,0)
        S.block(u,-v,z+.016,.968,1.156,.069,'damp',(.74,.568,.343))
        if S.low:continue
        for i in range(4):
            t=pi*i/2
            with S.local(u,-v,z,t):
                S.block(0,.527,.034,1.084,.092,.084,'damp',.869)
    for v in (32.134,47.509,57.436):
        S.banc(11.309,-v,pi/2)
    S.corbeille(11.293,-26.994)
    S.section('Place Léon Boyer','Candélabres à cinq globes')
    for u,v in GLOBES:S.bouquet(u,-v)
    S.section('Place Léon Boyer','Panneau municipal et signalétique')
    S.information(10.773,-77.814,-.372)
    S.section('Place Léon Boyer','Point d’arrêt Rémi et plan de ligne')
    S.abri(10.996,-62.257,pi/2,'Place Léon','Boyer','TF')
    S.minute(-19.061,-31.993,pi,.589)
    S.annonce(12.249,-59.487,pi,.667)
    S.corbeille(9.116,-77.847)
    S.interdit(9.707,-78.028,-.419,2.323,'park',True,'2 h',.281)
    S.stop(12.672,-26.292,-pi/2)
    S.interdit(11.126,-26.72,pi,2.221,'park',True,'2 h',.288)
    for x,y in [(8.978,-76.973),(10.058,-76.896),(11.859,-77.226)]:
        S.borne(x,y,.693)
    S.section('Place Léon Boyer','Potelets des arcades et du foyer')
    for u in (-14.463,-12.149,-9.438,-6.32,-3.39,-.315,3.216,6.743,9.921):
        if abs(u)<3.171:continue
        h={-14.463:7.126,-12.149:10.868,-9.438:12.418,-6.32:13.344}.get(u,13.703)
        S.borne(u,h,.811)
    for v in (-12.62,-9.968,-7.446,-4.764,-2.131,.396,2.893,5.403,7.902,10.402,12.598,15.954,17.92):
        S.borne(12.829 if v<16.1 else 12.06,-v,.807)
    for v in (-3.81,-.633,2.536,6.195,9.41,12.836,15.93):
        S.borne(-15.59 if v>12.01 else -15.089-.057*v,-v,.834)
    S.borne(-14.153,-17.942,.809)

def build(low):
    S=Mobilier('boyer',[199.,44.,-229.],197,low)
    with S.house([],F.x,F.z,45.,math.degrees(F.angle)):square(S)
    S.finish('Alignement de neuf arbres le long du parking, bancs, mobilier et signalétique. Implantations des candélabres ajustées aux retours LiDAR. Dimensions, ferronnerie et affiche municipale interprétées.')

if __name__=='__main__':
    build(False)
    build(True)
