"""Léon Boyer, from the corner by rue Descartes to the southern bus stops.

Fixed survey profiles in releve_boyer.json. Joinery and signs are visual
interpretations. Furniture behind the shopfronts is illustrative.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from bourg import *
from faubourg import Front

STOCK=releve('boyer')
OR='01 · Côté boulangerie'
SU='02 · Retour sud'
ES='03 · Maisons du marché'
DE='04 · Rue Descartes'
GARANCE=0x822334
GRISBLEU=0x65727f

def display(f,x,z,w,h,col,leaves,door,stock):
    S=f.S
    f.gap(x,z,w,h)
    with S.local(z=z):
        shop=Front(S,stock,dict(length=f.w,outline=[(0,f.w,0,h)],ground=[0,0]))
        shop.bay(x,w,h,col,leaves,door,.0,.341,.026,stock,rail=.054)
    S.threshold(x,z,w)

def boulangerie(S,f):
    x=3.651;w=3.488;z=f.ground(x)+.221;h=2.695
    display(f,x,z,w,h,GARANCE,[2.263,1.121],1,'boulanger')
    with S.local(x,0,z):
        S.panel(0,-.116,h+.272,w+.368,.593,GARANCE)
        S.block(0,-.172,h+.622,w+.495,.421,.214,'paint',GARANCE,ch=.014,axis=0)
        S.lettering('Artisan Boulanger Pâtissier',0,-.155,h+.251,w-.36,.226,0xe9b86c)
        for k in (-1,1):
            S.block(k*(w/2+.033),-.087,h*.497,.21,.23,h,'paint',GARANCE)
        front=-1.882
        S.prism([(-.218,h-.022),(front,h-.375),(front,h-.412),(-.218,h-.064)],-w/2,w/2,'tissu',0xe8c777,0)
        S.block(0,front,h-.527,w,.037,.254,'tissu',0xd7b56e)
        S.block(0,front,h-.379,w+.07,.077,.068,'paint',IVOIRE)
        S.block(0,-.231,h-.02,w+.198,.22,.115,'paint',GARANCE)
        if S.low:return
        S.lettering('Le Palais Gourmand',0,front-.022,h-.507,1.721,.143,0x714931)
        for side in (-1,1):
            a=side*(w/2-.078)
            S.beam((a,-.187,h-.131),(a*.652,-1.066,h-.272),.038,'iron',NACRE)
            S.beam((a*.652,-1.066,h-.272),(a,front,h-.425),.038,'iron',NACRE)
            S.beam((a,-.263,h-.339),(a,-.41,h-.16),.048,'iron',DORE)
        for j in range(7):
            S.lathe((j-3)*.505,-.269,[(h+.495,.032),(h+.524,.043)],'lampes',0xffd08e,8)
        # Backlit counter, price tickets, rows of sliced loaves and baguettes.
        for i in range(8):
            u=-1.533+i*.24
            S.beam((u,1.248,1.195),(u+.06,1.523,1.99+.08*sin(i)),.095,'piece',0xe9ba7b,sides=8)
            S.slab(u,.553,1.04,.106,.066,IVOIRE,'piece')
        for q in (-1.6,-.54,-.411):
            S.block(q,1.782,1.722,.043,.039,1.73,'lampes',0xfed48a)
        for i,(u,v,c) in enumerate([(-1.37,.926,0xe7d59e),(-1.09,.811,0xaea680),(-.37,.55,0xb7d4be)]):
            S.slab(u,.014,v,.257,.363,c,'piece')
            S.slab(u,.013,v+.116,.226,.041,0xc05b42)
            for k in range(3):S.slab(u,.013,v+.039-.036*k,.13+.02*i,.009,OMBRE)
        S.panel(-w*.5-.056,-.229,1.453,.243,1.398,0xdc982e)
        S.lettering('B',-w*.5-.056,-.266,1.996,.122,.136,GARANCE)
        for j in range(8):S.slab(-w*.5-.056,-.266,1.763-j*.109,.135,.009,GARANCE)
    # Enamel projecting blade has lettering on both approaches.
    S.block(2.121,-.53,4.876,.143,.608,2.597,'paint',0x252326,ch=.01)
    for k in (3.756,6.072):
        S.block(2.121,-.308,k,.066,.661,.049,'iron',FONTE)
    if S.low:return
    for s in (-1,1):
        with S.local(2.121+s*.078,-.53,4.876,s*pi/2):
            for i,t in enumerate('BOULANGER'):
                S.lettering(t,0,0,1.004-.247*i,.146,.172,0xe3c587)
    S.block(1.121,-.426,3.54,.136,.812,.211,'paint',NACRE)
    S.beam((1.12,-.866,3.076),(1.12,-1.182,4.512),.148,'paint',0xb64f33,sides=10)
    S.block(1.121,-1.012,3.812,.184,.307,.307,'paint',GARANCE,ch=.043)
    S.lettering('B',1.121,-1.17,3.812,.125,.169,DORE)
    S.block(5.52,-.092,z+1.123,.207,.035,.224,'paint',0x25457e)

def boulange(S):
    with S.lot(STOCK,328362,OR,'29 · Angle nord',.962,.826,sides=(1,)) as f:
        f.ashlar=1.09;f.bands=[1.762]
        f.rangee([2.162,7.143],2.332,'ff',1.118,1.661)
        for x in (2.162,7.143):
            S.grille(x,-.154,2.21,1.381,.911,NACRE)
            f.window(x,f.ground(x)+.29,1.228,1.55,'barreau',NACRE,'simple')
        f.door(4.41,1.008,2.024,'fer',0x19262f,29,step=.05,trim='simple')
        f.cap=.327
        for x in (2.14,7.22):S.velux(x,.923,5.698,.627,.445,.414)
        side=STOCK[328362]['walls'][1]
        with S.edge(side[0],side[-1]) as l:
            r=Elevation(S,side,.89)
            r.cap=0;r.bands=[1.761];r.ashlar=.94
            r.rangee([2.12,5.161,8.82],2.36,'vfv',1.017,1.495,NACRE,'cadre')
            r.rangee([2.12,8.82],.27,'bb',1.017,1.42,NACRE,'simple')
            r.door(5.16,1.018,2.091,'bois',0x36413f,step=.082)
            r.make()
    for n,no in [(328359,27),(328357,25)]:
        pastry=n==328359
        with S.lot(STOCK,n,OR,str(no)+' · '+('Le Palais Gourmand' if pastry else 'Maison jumelle'),.89 if pastry else 1.014,.772) as f:
            f.ashlar=1.036 if pastry else -1
            f.bands=[2.726,3.053]
            f.rangee([1.267,4.307],3.338,'pp' if pastry else 'vo',1.245,2.336,NACRE,'pilastre')
            for x in (.184,f.w-.192):
                S.chaine(x,-.089,3.123,.283,3.57,.14,.933)
                S.course(x,-.086,6.325,.28,[(.083,.076,1.),(.125,.098,.824),(.165,.102,.902)])
            for x in (1.267,4.307):
                if not S.low:
                    for k in (-1,0,1):S.fleur(x+.291*k,-.087,5.783,.106,6)
            S.epi(f.w/2,1.669,9.487)
            S.velux(f.w/2,.894,8.53,1.38,.517,.534)
            if pastry:
                f.door(.896,1.015,2.828,'bois',0x713720,27,r=.086,step=.248)
                boulangerie(S,f)
            else:
                f.door(4.331,1.071,2.873,'bois',0x814729,25,r=.102,step=.168)
                f.window(1.263,-.47,1.186,2.316,'croisee',NACRE,'cadre',.106)
                S.lantern(.173,-.027,3.261)
    with S.lot(STOCK,328356,OR,'23 · Porte de remise',1.006,.842) as f:
        f.ashlar=0;f.bands=[2.024,2.326]
        f.rangee([1.831,5.653],2.933,'vv',1.168,2.367,NACRE,'table')
        f.window(1.828,-.474,1.438,1.728,'croisee',NACRE,'simple')
        f.garage(5.29,2.875,2.87,NACRE,'imposte')
        S.meter(.436,-.039,-.97,.45,.664)
        S.souche(4.937,4.796,10.195,.745,.616)
    with S.lot(STOCK,327543,OR,'21 · Grande porte cintrée',.927,.809) as f:
        f.ashlar=1.184;f.bands=[1.876,2.211]
        f.rangee([1.413,4.66,7.583,9.689,11.502],2.737,'vvvpp',1.208,2.274)
        f.rangee([1.413,4.66,6.631],-.752,'pvv',1.277,1.949,NACRE,'simple')
        f.door(8.42,1.155,2.743,'panneau',0x4e1b28,21,step=.037,trim='simple')
        f.garage(11.053,2.703,2.614,0xdedbd4,'lames',.348)
        S.pipe(9.419,0,-1.683,6.61,.37,FONTE)
        S.velux(2.96,1.49,7.6,.65,.967,.88)
        S.souche(.487,2.313,9.79,.537,.981)
    with S.lot(STOCK,327540,OR,'19 · Retour de la place',.975,.807) as f:
        f.ashlar=1.01;f.bands=[1.848,2.162]
        f.rangee([1.332,4.331,7.292],2.831,'vvo',1.332,2.401)
        f.garage(1.539,2.449,3.13,0x542628,'panneau')
        f.window(4.257,-1.041,1.32,2.13,'persienne',NACRE,'simple')
        f.door(6.896,1.102,2.926,'fer',0x35423f,19,step=.137,trim='simple')
        S.souche(7.882,3.189,9.843)
        for x in (3.912,7.191):S.velux(x,1.427,7.64,.658)


def sud(S):
    with S.lot(STOCK,327539,SU,'17 · Maison d’angle',1.002,.854) as f:
        f.ashlar=1.041;f.bands=[1.836,2.14]
        f.rangee([1.397,4.264,7.352,9.201],2.826,'hovv',1.255,2.344,NACRE,'table')
        f.rangee([1.398,7.349,9.202],-1.026,'ppv',1.276,2.195,NACRE,'simple')
        f.door(4.278,1.023,2.923,'fer',0x273b37,17)
        S.souche(.487,3.319,9.891)
        for t in (1.42,5.886,8.802):S.velux(t,1.239,7.523,.763,.712,.882)
    with S.lot(STOCK,327538,SU,'15 · Logis bas',.798,.744,'wash') as f:
        f.ashlar=0;f.mat='crepi';f.cap=.32
        f.window(2.592,-1.109,1.021,1.847,'croisee',NACRE,'cadre')
        z=f.door(4.271,.94,2.466,'bois',NOYER,15,step=.169)
        for s in (-1,1):
            t=4.271+s*.713
            S.beam((t,-.046,z+.766),(t,-.36,z+.526),.043,'iron',FONTE,sides=8)
        S.souche(.688,2.721,5.271,.357,.664,1.773,False,1)
    with S.lot(STOCK,327534,SU,'13 · Ancienne boutique',.756,.784,'wash') as f:
        f.mat='wash';f.cap=0;f.ashlar=0
        f.gap(2.38,-2.36,4.112,2.661)
        S.block(2.387,.223,-1.037,4.212,.105,2.731,'paint',0x253349)
        for t in (1.143,2.478,3.784):
            S.panel(t,.121,-1.111,1.227,2.326,0x694734)
            if S.low:continue
            for i in range(7):
                S.slab(t-.428+i*.15,.073,-1.1,.008,2.133,0x4c3227)
        S.panel(2.356,-.156,.561,4.29,.571,0x9ca9a5)
        S.lettering('Chauffage   Électricité',2.389,-.207,.573,3.962,.291,0x8e2533)
        S.panel(2.43,-.072,2.288,1.418,1.925,0x46534a)
        S.slab(2.43,-.109,2.289,.877,1.411,.66,'rubble')
    for n,no in [(327532,11),(327537,9)]:
        with S.lot(STOCK,n,SU,str(no)+' · Pan coupé',.94,.76) as f:
            f.ashlar=.948;f.bands=[.775]
            f.rangee([1.432,3.856] if no==11 else [1.476],1.427,'v',1.096,1.944)
            if no==11:f.door(3.887,1.,2.46,'bois',NOYER,11)
            f.window(1.425,-1.836,1.275,1.904,'battant',0x684d40)
            if no==9:
                S.souche(1.884,3.855,8.8,.455,.78)
                with S.edge(STOCK[n]['ring'][-1],(0,0)) as l:
                    S.course(l/2,-.01,4.24,l,[(.117,.263,.93),(.278,.112,.95)])
                    for x in (1.717,4.844,8.239):
                        for dz in (-1.786,1.462):
                            S.slab(x,-.018,dz+.878,1.102,1.821,0x384043,'glass')
                            S.volet((x,dz,1.11,1.796),-.096,NACRE,True)
                            S.block(x,-.068,dz-.053,1.247,.228,.147,'mineral',.927)

def ouest(S):
    with S.lot(STOCK,328850,DE,'31 · Façade aux pilastres',.955,.795,sides=(3,)) as f:
        f.ashlar=1.181;f.bands=[2.931];f.pipe=False
        f.rangee([1.668,5.792,9.486],3.601,'vvo',1.219,2.117,NACRE,'pilastre')
        f.door(5.812,1.029,2.732,'verre',NOYER,31)
        f.window(9.482,.819,1.251,1.715,'battant',IVOIRE,'simple')
        for x in (.235,f.w-.281):
            S.pilastre(x,0,3.217,3.511,.385)
        S.souche(9.766,3.211,10.671,.675,.613,2.,True)
        S.block(1.92,-.149,1.043,2.464,.161,1.307,'iron',0x343c40)
        S.slab(1.92,-.231,1.044,2.393,1.19,BLANC)
        S.lettering('AFFICHAGE LIBRE',1.92,-.234,1.534,1.705,.127,FONTE)
        for i,k in enumerate([0x6a462e,0xc1b461,0xe06f52,0x4d637d,0x92b7b7]):
            x=1.001+i*.463
            S.slab(x,-.233,.912,.433,.813,k)
            for j in range(3):S.slab(x,-.236,.624+j*.041,.282,.017,NACRE)
        side=STOCK[328850]['walls'][3]
        with S.edge(side[0],side[-1]) as l:
            r=Elevation(S,side,.908)
            r.bands=[2.94];r.rangee([1.679,4.271],3.711,'vv',1.185,2.043,NACRE,'pilastre')
            r.rangee([1.679,4.271],.636,'fv',1.182,1.812)
            r.make()
    for no,n in [(33,328851),(35,328852)]:
        with S.lot(STOCK,n,DE,str(no)+' · Lucarne rampante',.89 if no==33 else .829,.833) as f:
            f.ashlar=0;f.mat='crepi';f.cap=.266
            mid=f.w/2
            f.door(4.056,.961,2.504,'respect',NACRE,no,step=.062)
            f.window(1.877,.69 if no==33 else 1.36,1.327,2.227,'garde' if no==33 else 'clos',FONTE if no==33 else NACRE,'cadre')
            f.window(2.184,4.498,1.115,1.988,'croisee' if no==33 else 'clos',NACRE,'cadre')
            S.prism([(-.027,7.625),(-.027,9.472),(2.994,10.958),(2.994,9.841)],mid-.72,mid+.72,'slate',.904,0)
            S.block(mid,1.324,9.493,1.674,3.319,.153,'slate',.815,axis=0,skew=.485)
            for s in (-1,1):
                S.block(mid+s*.576,-.243,9.256,.112,.433,.196,'mineral',.947,axis=0,skew=.464)
            S.chaine(mid,-.141,7.841,1.347,1.586,.24,1.)
            S.vitrage(mid,-.184,7.955,.993,1.29,cols=1,rows=1)
            S.souche(.347,4,13.153,.588,.893,2.217,True)

def hotel(S,f):
    col=GRISBLEU
    for x,w,entrance in [(2.19,3.72,[1]),(6.801,3.647,[0])]:
        z=max(f.ground(x-w/2),f.ground(x+w/2))+.029
        display(f,x,z,w,2.22-z,col,[1.,1.55,1.] if x<4 else [1.06,1.461,1.161],entrance,'cafe')
    S.panel(4.5,-.106,2.542,8.98,.759,col)
    S.block(4.499,-.12,2.944,9.103,.274,.087,'paint',mod(col,1.28))
    S.lettering('Hôtel   Restaurant   Bar du Marché',4.517,-.178,2.563,7.511,.277,0xddd8c9)
    for x in (.181,4.524,8.817):
        w=.41 if x==4.524 else .269
        S.block(x,-.086,1.045,w,.247,3.351,'paint',col,ch=.02)
        S.panel(x,-.214,1.124,w-.04,2.037,col)
    S.panel(4.517,-.247,1.191,.667,1.079,0x909897)
    S.slab(4.517,-.286,1.191,.51,.813,0xefe9dc)
    S.lettering('MENU',4.517,-.287,1.463,.295,.073,FONTE)
    for k in range(8):S.slab(4.517,-.289,1.343-k*.06,.311+.059*sin(k),.013,0x484441)
    for x in (.214,8.788):
        for i in range(3):S.slab(x+.078*(i-1),-.237,2.601,.032,.416,0x9babb0)

def balcon(S,x,z,w,d=.742,c=0x203438):
    S.block(x,-d*.463,z-.098,w+.18,d+.118,.183,'mineral',.846,ch=.017,axis=0)
    S.grille(x,-d,z,w,.929,c,True)
    for s in (-1,1):
        with S.local(x+s*w/2,-d*.5,z,s*pi/2):
            S.grille(0,0,0,d,.93,c,True)
        a=x+s*(w/2-.224)
        S.prism([(-.028,z-.201),(-.029,z-.726),(-d*.36,z-.628),(-d*.85,z-.293),(-d*.855,z-.198)],a-.103,a+.103,'mineral',.806,0)
        if not S.low:S.fleur(a,-d*.708,z-.316,.11,7)

def pediment(S,x,z,w,h):
    S.prism([(x-w/2,z),(x,z+h),(x+w/2,z)],-.112,.124,'mineral',.948,1)
    S.course(x,-.103,z-.137,w,[(.069,.052,.848),(.147,.084,.962)])
    for s in (-1,1):
        for d,b,t in ((.126,.077,.747),(.197,.103,.974)):
            S.beam((x+s*w*.518,-d,z-.011),(x,-d,z+h+.033),b,'mineral',t)
        if not S.low:
            for i in range(1,5):S.fleur(x+s*w*i*.068,-.12,z+h*.26,h*(.139-i*.012),6)
    S.fleur(x,-.145,z+h*.446,h*.218,8)

def est(S):
    with S.lot(STOCK,328993,ES,'18 · Bar du Marché',.968,.827) as f:
        f.ashlar=1.09
        f.rangee([1.745,5.441,7.503],3.243,'fvp',1.224,2.117,NACRE,'table')
        hotel(S,f)
        S.souche(3.35,3.55,11.551,.712,1.254,2.857,False,3)
        S.souche(.625,3.79,10.891,.466,.887)
        for t in (1.66,6.661):S.velux(t,1.21,7.783,.667)
    with S.lot(STOCK,328992,ES,'16 · Logis du marché',.924,.819) as f:
        f.bands=[2.141];f.ashlar=1.186
        f.rangee([1.191,3.355],2.96,'ff',1.219,2.174,NACRE,'table')
        f.door(2.726,1.026,2.254,'bois',NOYER,16,step=.088)
        f.rangee([1.02,3.911],-.416,'ff',.783,1.896,NACRE,'simple')
    with S.lot(STOCK,328990,ES,'14 · Trois travées sur trois niveaux',.948,.833) as f:
        f.bands=[1.776];f.ashlar=1.151
        f.rangee([1.667,5.327,7.965],4.872,'orr',1.203,1.805,FONTE,'simple')
        f.rangee([1.667,5.327,7.965],2.183,'fff',1.226,2.113,NACRE,'cadre')
        f.rangee([1.667,7.965],-.38,'ff',1.219,1.952,NACRE,'simple')
        f.door(5.33,1.167,2.469,'panneau',0x2d353a,14,step=.034,trim='simple')
        S.grille(1.667,-.109,4.873,1.302,.615,FONTE)
        S.velux(4.973,1.011,8.782,.945,.809,.691)
        for x in (.202,9.201):S.souche(x,3.836,13.512,.467,.794,2.81)
        S.aerial(.381,3.637,11.715,2.02)
    with S.lot(STOCK,328988,ES,'12 · Balcon filant et modillons',1.022,.799) as f:
        f.ashlar=1.208;f.bands=[1.065,4.346]
        f.base=1.09;f.dado=f.base
        f.rangee([1.793,8.024],1.558,'ll',1.332,2.224,OUTREMER,'cadre')
        f.window(4.823,1.571,1.227,2.314,'croisee',NACRE,'pilastre',.532)
        f.rangee([1.773,8.024],5.141,'hh',1.275,2.34,FEUILLE,'cadre')
        f.window(4.817,4.989,1.386,2.604,'ouvert',NACRE,'pilastre')
        S.grille(4.9,-1.028,1.397,9.78,.959,0x26373e,True)
        S.block(4.899,-.447,1.267,9.795,1.193,.265,'mineral',.976,ch=.01)
        with S.local(y=-.957):
            socle=Elevation(S,[(0.,0.,1.161),(f.w,0.,1.161)],.948)
            socle.ashlar=0;socle.mat='crepi';socle.pipe=False;socle.cap=0
            socle.rangee([1.793,8.024],-.701,'lf',1.245,1.748,0x263344,'simple')
            socle.door(4.807,1.093,2.386,'fer',0x212e35,12,step=.033,trim='simple')
            socle.make()
            S.obstacle(0,f.w,0,.993,-2.61,1.307,'Soubassement')
            for x in (.064,f.w-.064):
                S.block(x,.508,-.667,.131,1.006,3.683,'crepi',.967)
        balcon(S,4.847,1.392,2.189,1.317)
        balcon(S,4.847,4.934,2.239,1.107)
        pediment(S,4.817,7.966,2.234,.485)
        for t in (1.773,8.024):
            for i in range(-2,3):S.fleur(t+.257*i,-.058,7.701,.209-.022*abs(i),7)
        S.souche(8.81,3.744,13.108,.372,.748,2.69,True)
        S.lantern(.056,-.069,4.641)
    with S.lot(STOCK,328986,ES,'10 · Fronton sculpté',.984,.866) as f:
        f.ashlar=1.114;f.bands=[2.019]
        f.window(1.179,-1.026,1.186,2.119,'croisee',NACRE,'cadre')
        f.window(6.768,-.975,1.223,2.147,'croisee',NACRE,'cadre')
        f.door(4.054,1.143,2.813,'verre',NOYER,10,.558,.073)
        f.rangee([1.173,6.739],2.432,'vv',1.258,2.584,NACRE,'cadre')
        f.window(4.05,2.433,1.32,2.665,'croisee',NACRE,'pilastre')
        pediment(S,4.053,6.785,4.397,1.18)
        S.course(4.053,-.074,5.575,2.034,[(.114,.062,.76),(.127,.119,.906),(.201,.09,.953)])
        for k in (-1,1):
            S.pilastre(4.062+k*1.52,-.018,2.345,3.908,.341)
            S.course(4.056+k*1.282,-.042,1.014,1.41,[(.095,.048,.791),(.114,.077,.942)])
            for j in range(5):S.fleur(4.052+k*2.801+(j-2)*.267,-.072,5.249,.191 if j==2 else .135,7)
        S.velux(4.958,1.18,7.711,.681,.83,.65)
    with S.lot(STOCK,328987,ES,'8 · Courte travée',.956,.831) as f:
        f.cap=.344;f.bands=[.309]
        f.rangee([1.264,4.941],1.007,'vo',1.133,1.543,NACRE,'cadre')
        f.door(1.297,1.159,2.189,'verre',NOYER,8,step=.06)
        f.garage(4.491,3.091,2.213,NACRE,'imposte')
        S.souche(5.128,3.317,7.053,.64,.819,2.224,True)
    with S.lot(STOCK,328989,ES,'4 et 6 · Maisons basses',.931,.784) as f:
        f.cap=.324;f.bands=[-.041]
        f.rangee([1.255,4.126,6.631,9.242],.712,'vvvf',1.029,1.552,NACRE,'cadre')
        f.door(1.368,.987,2.194,'verre',NOYER,6,step=.088)
        f.garage(4.148,2.431,2.088,0xb7b9b8,'imposte')
        f.garage(8.098,4.074,2.181,GRISBLEU,'imposte')
        S.souche(5.713,3.2,6.955,.617,.829,2.213,True)
        for t in (3.313,8.881):S.velux(t,1.275,4.472,.848,1.102,.978)

def build(low):
    S=Bourg('halles_boyer',[196.,45.,-231.],181,low)
    boulange(S)
    sud(S)
    ouest(S)
    est(S)
    S.finish('Place Léon Boyer. Façades maçonnées et toitures sur les emprises IGN. Vitrines et baies estimées depuis la rue. Arrières et intérieurs interprétés.')

if __name__=='__main__':
    build(False)
    build(True)
