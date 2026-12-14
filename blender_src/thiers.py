"""Paired shop fronts, Rue Thiers. Street left and right from the square."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from commerces import *
from halles_boyer import pediment

STOCK=releve('thiers')
INDIGO=0x203e6e
ARDOISE=0x45535e
CROIX=0x6fff7b
COPPER=0xb08a5a
OUEST='01 · Côté poste'
NORD='02 · Angle de la rue Rabelais'
EST='03 · Côté commerces'
TOURS='04 · Vers la rue de Tours'

class Thiers(Commerce):
    def gauche(self):
        with self.lot(STOCK,327744,OUEST,'Agence immobilière',.94,.846) as f:
            f.bands=[3.339];f.dentils=False;f.ashlar=.97
            for x in [1.32,4.429,7.684]:
                self.battants(f,x,3.717,1.267,2.139,0xb7b9b1,.199,.411,'pilastre')
            c=0x454947
            self.baie(f,4.197,7.346,2.131,c,[2.583,2.503,1.187,.919],2,'bureau',.091)
            self.bandeau(4.197,2.596,7.714,.89,c,'')
            self.lettering('SQUARE HABITAT',3.298,-.167,2.727,3.451,.257,PAPIER)
            self.lettering('L’AGENCE IMMOBILIÈRE DU CRÉDIT AGRICOLE',3.33,-.166,2.422,3.672,.092,PAPIER)
            for x in (4.356,6.617,9.742):self.slab(x,-.089,1.093,.104,3.42,c)
            self.annonces(1.863,.022,1.107,2.056,1.897,4,4)
            self.annonces(4.395,.022,1.107,2.104,1.897,4,4)
            for i,t in enumerate([0x17898a,0xd66c57,0xecc268]):
                self.slab(1.092+.101*i,-.168,2.649,.073,.331-i*.043,t)
            self.lame(7.962,2.996,.713,.678,c,'SQUARE')
            f.door(8.984,1.082,2.608,'verre',0x886047,r=.195)
            self.souche(1.237,4.372,10.392,.641,.843,3.312)
        with self.lot(STOCK,327742,OUEST,'Barbier · store rayé',.867,.719) as f:
            f.mat='crepi';f.ashlar=0;f.dentils=False;f.cap=.207
            for i,x in enumerate((1.484,3.579,7.108,9.009)):
                self.battants(f,x,3.666,1.263,1.548,0xb3b4b1,.142,False,'simple',closed=i>=2)
            f.garage(1.759,2.692,2.612,0xe0dfda,'imposte')
            f.door(3.964,1.024,2.594,'fer',0x253034,trim='simple')
            c=0x576a7a
            z=self.baie(f,7.397,5.401,2.141,c,[2.105,.99,2.051],1,'salon',.552)
            self.bandeau(7.399,2.574,5.551,.655,0xcac0b4,None)
            self.lettering('SALON   BARBIER',5.942,-.026,1.664,1.224,.117,IVOIRE)
            for i in range(37 if not self.low else 1):
                n=37 if not self.low else 1
                a=4.577+5.643*i/n
                self.quad((a,-.162,2.328),(a,-1.403,2.008),(a+5.643/n,-1.403,2.008),
                          (a+5.643/n,-.162,2.328),'tissu',[INDIGO,NACRE,0x557c9c,NACRE][i%4])
            self.block(7.399,-1.386,1.991,5.741,.081,.064,'iron',NACRE)
            if not self.low:
                for i in range(37):
                    self.slab(4.577+5.643*(i+.5)/37,-1.417,1.944,5.643/37,.112,
                              [INDIGO,NACRE,0x557c9c,NACRE][i%4],'tissu')
                for t in (5.781,9.1):
                    self.block(t,1.719,z+1.395,1.125,.197,1.513,'iron',0x604638,ch=.032)
                    self.slab(t,1.611,z+1.417,.947,1.213,0x738a8d,'glass')
                    self.lathe(t,.878,[(z+.086,.298),(z+.18,.136),(z+.523,.114)],'iron',METAL,12)
                    self.block(t,.851,z+.582,.817,.576,.171,'piece',RUBIS,ch=.053)
                    self.block(t,.697,z+.899,.661,.189,.532,'piece',0x572e28,ch=.063)
                    for s in (-1,1):
                        self.block(t+s*.371,.884,z+.84,.081,.51,.092,'iron',FUMEE)
            for s in (-1,1):
                x=7.398+s*2.636
                self.beam((x,-.037,1.774),(x,-1.381,2.004),.027,'iron',NACRE)
            self.lathe(9.772,.039,[(1.127,.067),(1.777,.068)],'paint',NACRE,12)
            if not self.low:
                self.lathe(9.772,.037,[(1.751,.047),(1.806,.077),(1.882,.07),(1.933,.034)],'lampes',PAPIER,12)
                for j in range(6):
                    a=1.135+.105*j
                    self.beam((9.706,-.019,a),(9.821,-.019,a+.089),.039,'paint',0xb5363d if j%2 else INDIGO)
            self.souche(2.396,3.573,10.816,.653,.891,3.198)
        with self.lot(STOCK,327741,OUEST,'Maison aux petites baies',.933,.757) as f:
            f.bands=[2.725];f.dado=-.09;f.ashlar=1.216
            for i,x in enumerate((1.196,4.393,7.376)):
                self.battants(f,x,3.08,.807,1.773,0x675341,.164,False,'cadre',closed=i==2)
                self.lucarne(x,.122,6.311,.81,1.079,'fronton',FUMEE)
            f.door(.783,.994,2.164,'bois',0x453126,trim='simple')
            f.door(4.312,1.149,2.262,'verre',0x574232,trim='cadre')
            f.rangee((2.605,6.342,7.557),.531,'fbb',.651,1.347,0x4c3f32,'simple')
            self.slab(1.797,-.126,1.121,.412,.264,0xcac6bb)
            self.applique(8.391,3.423,1.08)
        with self.lot(STOCK,327739,OUEST,'Le Reinitas · Tabac Presse',.984,.816) as f:
            f.ashlar=1.644;f.bands=[3.156,3.96];f.dado=.02
            for i,x in enumerate((2.091,5.47,8.739,12.715)):
                self.battants(f,x,4.392,1.383,2.538,0xbabbaf,.141,.233,'pilastre')
                if i in (0,3):pediment(self,x,7.398,1.889,.342)
            for x in (.249,10.771,14.517):self.pilastre(x,-.015,3.602,4.247,.324)
            f.window(2.141,.732,1.052,1.769,'clos',0x979d9c,'simple')
            f.door(5.031,1.579,2.032,'panneau',0x84939d,8,r=.572,step=.327)
            for j in range(7):
                t=pi*(j+.5)/7
                self.beam((5.031,.057,2.176),(5.031+.756*cos(t),.056,2.176+.54*sin(t)),.031,'paint',0x85919a)
            self.block(3.368,-.212,1.116,.579,.384,.574,'paint',0xe8a932,ch=.061,axis=1)
            self.slab(3.368,-.412,1.237,.416,.049,ENCRE)
            self.lettering('LA POSTE',3.368,-.412,1.022,.343,.066,0x28588f)
            c=0x16387e
            f.garage(8.378,3.937,2.645,c)
            self.rideau(8.378,.071,3.811,2.398,0x777e81)
            self.bandeau(8.382,2.889,3.479,.635,0xcdcbc4,'Le Reinitas',c,(2.668,.356))
            self.block(8.378,-.201,2.492,4.074,.391,.099,'paint',NACRE)
            self.affiche(10.591,-.182,1.597,.443,1.657,'SPORT','LOTO',c)
            for t in (6.419,10.34):self.block(t,-.074,1.24,.104,.206,2.669,'paint',c)
            self.lame(5.972,3.627,.489,1.486,0xad3129,'TABAC',IVOIRE,True)
            self.lame(6.179,3.568,.441,1.392,0xe4b52f,'PRESSE',ENCRE,True)
            self.lame(8.128,3.794,.688,.633,RUBIS,'LOTO')
            self.lame(9.321,3.92,.574,.426,INDIGO,'FDJ')
            f.garage(12.81,3.214,2.581,0x39464d,r=.496,trim='cadre')
            self.panel(12.81,-.011,.653,3.086,1.684,0x424d53)
            self.rail(12.81,-.072,1.534,3.123,.932,0x41494b)
            if not self.low:
                for s in (-1,1):
                    for j in range(3):
                        self.curve([(12.81+s*(.243+.506*j+.22*(1-.76*t)*cos(8*t)),
                                2.682-.049*j*j+.18*(1-.76*t)*sin(8*t)) for t in span(0,1,18)],-.069,.029,0x5e675f)
            self.souche(12.833,4.639,13.269,.645,.821,2.233)

    def nord(self):
        with self.lot(STOCK,327743,NORD,'Pharmacie',.976,.77) as f:
            f.ashlar=1.177;f.dentils=False;f.bands=[3.742]
            for i,x in enumerate((1.767,3.892,6.042,8.243)):
                self.battants(f,x,4.013,1.129,1.932,0x354250,.175,.427,'table',closed=i==2)
            for x in (2.189,7.994):self.lucarne(x,.142,7.708,1.024,1.167,'fronton',FUMEE)
            col=0x5b6468
            self.baie(f,2.966,3.746,2.649,0xd1cab9,[1.039,1.787,.92],None,'local',.098)
            self.baie(f,7.064,3.207,2.649,0xb8b8b2,[.693,1.239,.781],1,'local',.077)
            self.bandeau(4.877,3.093,8.214,.694,col,'')
            self.lettering('PHARMACIE',3.004,-.161,3.106,2.654,.304,0xd3dad4)
            self.lettering('well & well',7.144,-.161,3.093,1.653,.224,PAPIER)
            self.affiche(3.964,.021,1.427,1.038,1.933,'CAUDALIE','PARIS',0xb1856e)
            self.affiche(5.166,-.023,1.576,.62,1.851,'BIENVENUE','PHARMACIE',0x444648)
            self.affiche(8.134,.013,1.477,.79,1.685,'SANTÉ','BEAUTÉ',0x31524c)
            self.lame(3.157,4.292,.819,.352,0x304c35,'PHARMACIE')
            self.block(7.434,-.346,4.57,.097,.695,.126,'iron',FONTE)
            for t in (0,1):
                w,h=((.163,.463) if not t else (.463,.163))
                self.block(5.047,-.173,3.085,w,.052,h,'lampes',CROIX)
                self.block(7.437,-.891,4.672,.168,2.143*w,2.143*h,'iron',ENCRE)
                for s in (-1,1):
                    self.block(7.437+s*.088,-.891,4.672,.017,2.143*w-.057,2.143*h-.051,'lampes',0x38c951)
                    self.block(7.437+s*.105,-.891,4.672,.017,2.143*w-.152,2.143*h-.161,'lampes',0xadfba7)
            z=f.ground(9.733)
            self.lathe(9.733,-.473,[(z,.201),(z+.132,.214),(z+.177,.162),(z+.643,.172),
                (z+.82,.194),(z+.964,.116),(z+1.013,.044)],'paint',0xb63227,11)
            self.slab(9.733,-.667,z+.638,.242,.077,0xe5b63b)
        with self.lot(STOCK,327746,NORD,'Bijouterie du Château',1.092,.826,sides=(1,)) as f:
            f.ashlar=1.371;f.bands=[3.21,6.266];f.dentils=False
            for i,x in enumerate((1.669,4.412,7.215)):
                for j,z in enumerate([3.694,6.692]):
                    self.battants(f,x,z,1.194,1.872,0xd9d3c7,.109,.347,'table')
                    if j:pediment(self,x,z+2.274,1.462,.168)
                if i==1:
                    f.door(x,1.46,2.696,'respect',NACRE,r=.198)
                else:
                    f.window(x,.744,1.329,1.798,'noir',NACRE,'cadre')
                    self.block(x,.009,.816,1.186,.042,.154,'piece',RUBIS)
                    if not self.low:
                        for k in range(5):self.lathe(x+(k-2)*.215,.024,[(.886,.059),(1.019,.067),(1.071,.03)],'piece',PARCHEMIN,6)
                with self.local(x,0,2.523):
                    for j in range(5):
                        a=pi*.5*j/5;b=pi*.5*(j+1)/5
                        p=lambda t:(-.781*sin(t),.447*cos(t))
                        self.quad((-.976,*p(a)),(-.976,*p(b)),(.976,*p(b)),(.976,*p(a)),'tissu',0x632633)
                    self.block(0,-.766,.022,1.962,.04,.235,'tissu',0x632633)
                    self.lettering(('BIJOUTERIE','du CHÂTEAU','HORLOGERIE')[i],0,-.793,.017,1.373,.154,IVOIRE)
            path=STOCK[327746]['walls'][1]
            with self.edge(path[0],path[-1]) as w:
                g=Elevation(self,path,.973);g.bands=[3.21,6.266];g.dentils=False
                for a in (1.592,4.463):
                    for z in (3.647,6.784):self.battants(g,a,z,1.258,1.89,0xb9bdb9,.199,.324)
                self.bandeau(w*.5,5.896,w-.131,.61,RUBIS,'BIJOUTERIE du CHÂTEAU',PAPIER,(w-.491,.328))
                g.make()
            self.souche(4.516,4.315,12.79,.432,.919,2.339,True)
            with self.local(9.067,1.674):
                self.zone(rectangle(-.033,5.621,-.941,1.782))
                for x in (.287,5.033):
                    self.chaine(x,-.34,.067,.572,2.418,.594,.912)
                    self.course(x,.189,2.427,.571,[(.091,.142,.871),(.146,.136,.948)])
                    self.lathe(x,.006,[(2.652,.131),(2.817,.167),(2.924,.117),(3.046,.028)],'mineral',.964,10)
                self.rail(2.671,-.067,.178,4.275,1.863,0x303c35)
                for j in range(25):
                    x=.631+j*.168
                    k=2.236+.369*sin(pi*j/24)
                    self.block(x,.018,(k+.21)*.5,.023,.023,k-.21,'iron',0x34433d)
                    self.lathe(x,.019,[(k,.017),(k+.042,.04),(k+.134,.009)],'iron',0x736344,5)
                self.obstacle(0,5.351,-.226,.267,-.149,2.731,'Portail de la cour')
                self.shrub(4.915,.892,.104,.733,1.963,.897,0,True)
        with self.lot(STOCK,327545,NORD,'Banque populaire',1.034,.77) as f:
            f.dentils=False;f.ashlar=1.286;f.bands=[4.193]
            for x in (3.114,6.143):self.battants(f,x,4.571,1.342,1.902,0xaab3aa,.487,.322,'cadre',.169)
            c=0x595b51
            self.block(4.353,-.046,2.079,8.824,.081,3.584,'paint',c)
            self.vitrage(2.17,-.211,1.102,3.666,1.912,0.,3,1,0x455754,c)
            self.panel(5.501,-.187,1.607,1.128,2.603,c)
            self.slab(5.501,-.259,1.982,.941,1.382,0x39464a,'glass',.69)
            self.bandeau(4.398,3.483,8.813,.786,c,'BANQUE    POPULAIRE',0x1d3368,(5.848,.242),y=-.181,edge=True)
            self.lame(.31,5.451,.681,.749,0x244d97,'BANQUE')
            self.applique(4.564,4.653,.81)
            self.block(6.831,-.247,1.581,.801,.319,1.138,'iron',0xb6b8b5,ch=.054)
            self.slab(6.831,-.412,1.707,.497,.412,0x283439)
            self.slab(6.831,-.413,1.327,.351,.052,0x323631)
            self.slab(4.269,-.201,1.089,.289,1.387,INDIGO)
            self.souche(2.363,5.124,13.07,.426,.714,2.89)
        with self.lot(STOCK,327542,NORD,'Logis et Orcom',.914,.864) as f:
            f.bands=[4.146];f.ashlar=.732;f.dentils=False
            for x in (2.058,4.986):
                self.battants(f,x,4.536,1.224,2.136,PERLE,.294,.136,'table',.151)
            self.baie(f,1.83,3.261,3.145,PERLE,[2.034,1.12],1,sill=.817)
            self.lettering('orcom',1.308,-.032,2.337,1.404,.338,INDIGO)
            f.window(4.757,1.179,1.237,2.012,'persienne',PERLE,'cadre')
            f.door(7.148,1.021,2.615,'panneau',NACRE)
            self.bandeau(5.856,2.191,.619,.824,NACRE,'orcom',INDIGO)
            self.souche(4.318,4.913,13.631,.598,.724,2.21,True)

    def droite(self):
        with self.lot(STOCK,327589,EST,'Studio Le Miroir',.875,.784) as f:
            f.ashlar=0;f.mat='crepi';f.cap=.242;f.bands=[2.854]
            for i,x in enumerate((2.088,4.981,7.948,11.248)):
                self.battants(f,x,3.319,1.229,2.117,0xd4d0c3,.14,.351,'cadre',closed=i in (0,2))
            f.rangee((1.897,4.369),.328,'bb',1.148,1.869,FUMEE,'simple')
            c=0x187769
            self.baie(f,9.413,6.014,2.121,0x405554,[2.497,1.107,2.326],1,'local')
            self.bandeau(9.43,2.642,6.477,.863,0xe3e2d7,None)
            self.bandeau(9.48,2.699,3.665,.619,c,'FUJIFILM',PAPIER,(2.671,.29),-.186)
            self.bandeau(9.45,2.154,6.492,.384,c,'STUDIO  •  PHOTO  •  PHOTOGRAPHE',IVOIRE,(5.22,.169),-.142)
            self.lame(11.247,3.63,.852,1.077,c,'FUJIFILM')
            self.lettering('studio  le  miroir',3.31,-.096,2.481,4.426,.373,ENCRE)
            if not self.low:
                for j in range(37):self.slab(6.521+j*.159,-.009,1.021,.023,2.065,0x373d3b)
            self.souche(3.987,5.762,11.859,.636,.898,2.831,True)
        with self.lot(STOCK,327586,EST,'Audilab',.874,.819) as f:
            f.cap=.224;f.ashlar=0
            c=0x56545e
            self.baie(f,2.766,4.569,2.223,0x7d7b80,[1.38,1.252,1.84],1,'local',.119)
            self.bandeau(2.777,2.537,4.722,.716,c,None)
            self.lettering('Audilab',1.457,-.158,2.569,1.468,.383,PAPIER)
            self.lettering('Centre de correction auditive',3.673,-.157,2.437,2.271,.142,IVOIRE)
            self.slab(2.788,-.161,2.199,4.703,.084,0x52aad0)
            self.affiche(4.229,.029,1.079,1.15,1.931,'BILAN AUDITIF','GRATUIT',0x5c90ac)
            self.lame(.249,2.481,.651,.538,c,'Audilab',0x61b8cf)
            self.battants(f,1.327,3.323,1.002,1.836,0x465b73,.34,False,'cadre')
            f.gap(3.899,3.051,2.613,2.355)
            self.block(3.881,.828,4.236,2.869,.18,2.695,'crepi',.697)
            self.block(3.871,.412,3.015,2.725,1.019,.091,'mineral',.833)
            self.volet((3.735,3.113,1.441,1.968),.641,0x454954,False,True)
            for z in (3.423,3.691):self.block(3.886,-.091,z,2.681,.04,.055,'iron',FONTE)
            for j in range(12):self.block(5.056,.322,3.187+j*.127,.053,.832,.067,'oak',0xb89977)
        with self.lot(STOCK,327585,EST,'Concept Optique',.957,.844) as f:
            f.dentils=False;f.bands=[3.04]
            for x in (1.997,4.932):self.battants(f,x,3.448,1.263,1.992,0xdad7cc,.172,.31,'table',.228)
            self.baie(f,3.493,6.023,2.059,0x323234,[2.261,1.284,2.281],1,'bureau',.318)
            self.bandeau(3.505,2.543,6.447,.88,0x323337,'')
            self.slab(3.511,-.159,2.513,6.241,.662,0xb38a5d)
            self.lettering('Concept Optique',3.465,-.163,2.494,4.785,.416,0x242833)
            # Projecting pair of spectacles is visible in both directions.
            self.block(5.397,-.824,3.913,.075,1.711,.078,'iron',FONTE)
            for side in (-1,1):
                with self.local(5.397+side*.036,-.959,3.596,side*pi*.5):
                    for x in (-.43,.43):
                        self.curve([(x+.361*cos(t),.223*sin(t)) for t in span(0,tau,28)],0,.087,ENCRE)
                    self.slab(0,0,.062,.197,.082,ENCRE)
            if not self.low:
                for x in (1.494,5.357):
                    for j in range(4):
                        self.block(x,.53,.444+.379*j,1.775,.381,.042,'piece',0xb3a282)
                        for k in range(6):
                            self.slab(x+(k-2.5)*.255,.247,.519+.379*j,.171,.071,ENCRE)
                for k in range(5):self.beam((.931+k*1.272,-.082,3.014),(.931+k*1.272,-.443,3.129),.047,'iron',FUMEE)
            self.souche(2.454,3.191,10.119,.472,.74,2.184)
        with self.lot(STOCK,327584,EST,'Assurances et porte cochère',.971,.841) as f:
            f.bands=[3.311];f.dentils=True;f.ashlar=.976
            for i,x in enumerate((2.194,5.524,8.489,11.657,14.682)):
                self.battants(f,x,3.703,1.318,2.053,NACRE,.148,.427,'pilastre' if i in (0,4) else 'table')
            f.garage(2.083,3.006,2.975,0xd0be9b,'panneau',trim='cadre')
            for i in (-1,1):self.panel(2.083+.719*i,.039,.591,1.283,.913,0xcbbb9d)
            f.gap(5.389,.639,1.139,1.746)
            self.vitrage(5.389,.096,.639,1.139,1.746,0,1,1,VITRE,INDIGO)
            self.affiche(5.389,.014,1.677,.82,.955,'Assurances','Services financiers',INDIGO)
            self.baie(f,10.473,7.687,2.427,0x193965,[2.756,1.352,1.299,2.218],1)
            self.bandeau(10.462,2.922,7.589,.681,0xd3cfc0,None)
            self.lettering('Allianz',8.259,-.166,2.909,2.012,.378,0x1e4282)
            self.lame(13.78,3.304,.772,.675,INDIGO,'Allianz')
            self.affiche(7.762,.026,1.331,1.263,1.663,'Allianz','LANGEAIS',INDIGO)
            self.affiche(12.606,.026,1.349,1.334,1.632,'Votre agence','Allianz',0x507491)
            f.door(15.391,1.117,2.514,'verre',0x524335,r=.133)
            self.souche(2.812,4.43,11.183,.668,.883,2.292)
            self.souche(12.362,4.552,11.411,.478,.781,2.82,True)
        with self.lot(STOCK,327583,EST,'Maison aux lucarnes',.891,.79) as f:
            f.bands=[3.397];f.ashlar=0;f.mat='crepi'
            f.door(1.054,1.067,2.52,'fer',0x46534a,9,step=.173)
            for x in (2.976,5.459):
                f.window(x,.673,1.06,1.779,'croisee',NACRE,'simple')
                self.battants(f,x,3.792,1.202,2.106,NACRE,.144,.336,'table')
                self.lucarne(x,.093,7.793,1.228,1.387,'fronton')
                self.rail(x,-.342,7.638,1.643,.711,FONTE)
                self.block(x,-.166,7.571,1.838,.617,.131,'mineral',.986)
            self.souche(5.962,3.45,12.436,.536,.749,2.423,True)

    def tours(self):
        with self.lot(STOCK,327579,TOURS,'Cabinet immobilier',.962,.752) as f:
            f.bands=[3.444];f.dentils=False;f.ashlar=.892
            for i,x in enumerate((1.788,4.173,6.799)):
                self.battants(f,x,3.862,1.174,2.074,0xd3d1bf,.134,.427,'table',closed=i==1)
            c=0x304c47
            self.baie(f,4.008,6.98,2.629,c,[2.681,1.319,2.801],1,sill=.302)
            self.bandeau(4.012,2.984,7.404,.597,c,'VINCI   IMMOBILIER',PAPIER,(3.964,.247),edge=True)
            self.slab(4.012,-.196,2.723,7.21,.067,0xab4434)
            self.annonces(1.986,.01,1.46,2.411,1.933,4,4,c)
            self.annonces(6.094,.01,1.469,2.424,1.951,4,4,c)
            self.souche(6.49,3.621,11.419,.697,.937,2.194)
        with self.lot(STOCK,327576,TOURS,'Devanture vert sauge',.869,.811) as f:
            f.bands=[3.469];f.cap=.207;f.ashlar=.752
            for i,x in enumerate((1.574,4.149)):
                self.battants(f,x,3.983,1.184,2.083,PERLE,.15,.336,'cadre')
                self.rideau(x,4.494+.662*i,1.179,1.583-.662*i,0xcac9c0,.092)
            c=0x596152
            self.baie(f,2.983,5.165,2.716,c,[1.079,1.306,1.534,1.239],1,'bureau',.573,posts=True)
            self.bandeau(2.984,3.051,5.396,.647,c,'',edge=True)
            for x in (1.136,3.842,4.961):
                self.slab(x,-.027,1.483,.762,1.55,0x65655b,'piece',.77)
            self.souche(1.329,4.845,12.172,.488,.937,2.112,True)
        with self.lot(STOCK,327575,TOURS,'Commerce du carrefour',.973,.74) as f:
            f.bands=[3.205]
            for x in (1.646,4.527):self.battants(f,x,3.716,1.248,1.961,0xaaa18d,.166,.174,'table')
            self.lucarne(3.553,.17,7.209,1.104,1.158,'fronton',FONTE)
            self.baie(f,3.079,5.421,2.476,0xb7b6ac,[2.697,1.164,.902,.824],2,'pause',.192)
            self.bandeau(3.046,2.853,5.593,.623,0xc3b9a2,'')
            for j in range(3):
                x=1.077+j*.811
                self.slab(x,.015,.887,.826,.687,0x77432c)
                for k in range(7):
                    y=.72+.336*self.rng.random()
                    self.beam((x-.321+.099*k,.014,y),(x-.321+.099*k,-.007,y),.22,'piece',
                                  (0xaa633c,0xcfac68,0x7b873a)[k%3],sides=9)
        with self.lot(STOCK,327570,TOURS,'Maison aux frontons sculptés',.936,.758,sides=(len(STOCK[327570]['walls'])-1,)) as f:
            f.bands=[3.331];f.ashlar=.942
            for x in (1.231,4.729):
                self.battants(f,x,3.951,1.312,2.281,0x694136,.08,.292,'pilastre')
                pediment(self,x,6.826,1.865,.371)
                self.fleur(x,-.182,6.886,.142,7)
            f.door(1.242,1.141,2.926,'panneau',0x542a21,step=.252)
            f.window(4.666,.912,1.268,1.985,'croisee',NACRE,'simple')
            path=STOCK[327570]['walls'][-1]
            with self.edge(path[0],path[-1]) as w:
                g=Elevation(self,path,.982);g.bands=[4.266];g.cap=.248
                g.garage(w*.5,2.673,3.178,0x955734,r=.326,trim='cadre')
                g.window(w*.5,5.004,1.272,2.086,'clos',0xc7c0b5,'table')
                g.make()
                self.lucarne(w*.513,.024,8.831,.911,1.049,'platFerme',NACRE)
        with self.lot(STOCK,327574,TOURS,'Retour rue de Tours',.974,.771) as f:
            f.cap=.216;f.ashlar=1.092;f.bands=[2.868]
            for x in (1.311,4.825,8.045):
                f.window(x,3.406,.87,1.423,'croisee',NACRE,'cadre')
                self.lucarne(x,.135,5.856,1.04,1.057,'fronton',FUMEE)
            f.door(1.312,.886,2.147,'bois',0x5c4d42,step=.058)
            f.rangee((4.841,8.108),1.132,'vp',1.086,1.417,NACRE,'cadre')

def build(low):
    S=Thiers('thiers',[208.,41.45,-118.],148,low)
    S.gauche()
    S.nord()
    S.droite()
    S.tours()
    S.finish('Rue Thiers, de l’office de tourisme au carrefour Rabelais. Contours et toits IGN. Devantures et enseignes interprétées depuis la rue, intérieurs et retours estimés.')

if __name__=='__main__':
    build(False)
    build(True)
