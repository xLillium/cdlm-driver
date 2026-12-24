"""Frontage of Place du 14 Juillet and the cours behind the school.

The masonry passage is kept open through both sides, over the existing OSM
service way. The north wing and roof heights are referenced to the same IGN
ground returns as the forecourt. Interior corridors are not part of the map.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from mansart import *
from juillet_site import J,BASE

NOIR=0x323d40
FER=0x3c4744
PALE=0xeeeae0
PAINTS=(0x819589,0x8294a2,0xc3b89e,0x9ea4a3,0x8b9b8a,0xc5ac86)

class Ecole(Mansart):
    def bay(self,f,x,z,w,h,state,style,j,trim):
        f.gap(x,z,w,h)
        key=7*style+j+int(z>3)*3
        upper=z>3
        paint=mod(PAINTS[style],(.93,1.,.88,1.04)[key%4])
        if state=='c':
            self.slab(x,.243,z+h/2,w+.01,h+.012,0x293336,'glass')
        else:
            glass=(0x394751,0x54636a,0x354549,0x485152)[key%4]
            self.vitrage(x,.211,z,w,h,cols=2,rows=3,c=glass,f=NACRE,t=.056)
            if upper and key%3!=1:
                voile(self,x,.235,z,w,h,(.43,.79,.64,.31)[key%4])
        persiennes(self,x,z,w,h,paint,state,folded=style!=2)
        self.voussure(x,z,w,h,0,trim,.962)
        self.course(x,0,z-.148,w+.176,[(.155,.044,.67),(.253,.104,.938)])
        if self.low:return
        # A continuous drip and a splayed key above the recessed casement.
        self.block(x,-.211,z-.122,w+.461,.042,.042,'mineral',.702)
        t=z+h
        self.prism([(x-.094,t-.027),(x+.094,t-.027),(x+.155,t+.186),
                    (x-.155,t+.186)],-.146,.022,'mineral',.813,1)
        for side in (-1,1):
            self.block(x+side*(w/2-.025),.092,z+h/2,.055,.209,h,'mineral',.72)

    def garde(self,x,z,w,h,state):
        # Leaves pivot outside the guard. On moving bays the guard sits in
        # the embrasure, between the shutters and the wooden casement.
        y=-.094 if state=='o' else .067
        self.grille(x,y,z+.016,w-.055,h,FER)
        if not self.low and h>.45:
            for dx in (-.286,.286):
                for s in (-1,1):
                    self.curve([(x+dx+s*.132*sin(a),z+h*(.54+.356*cos(a)))
                                for a in span(0,pi,8)],y-.018,.023,FER)

    def lucarne(self,x,y,z,w=1.316,h=1.747,typ='fronton',col=NACRE):
        if typ=='platFerme':col=PAINTS[0]
        super().lucarne(x,y,z,w,h,typ,col)
        if self.low:return
        with self.local(x,y,z):
            # Hood, shadow fillet and ogee consoles beneath the drip.
            self.block(0,-.153,h+.073,w+.601,.247,.103,'mineral',.925,.013,0)
            self.block(0,-.201,h+.007,w+.514,.104,.044,'mineral',.602)
            for side in (-1,1):
                a=side*(w/2+.116)
                self.prism([(-.063,h-.349),(-.143,h-.314),(-.165,h-.154),
                            (-.239,h-.109),(-.239,h+.022),(-.053,h+.022)],
                           a-.084,a+.084,'mineral',.841,0)
                self.block(a,-.148,-.018,.203,.207,.168,'mineral',.814)
            if typ.startswith('plat'):
                self.block(0,-.145,h+.159,w+.673,.308,.061,'iron',0x626e74)
            else:
                self.prism([(-.113,h+.126),(.113,h+.126),(.154,h+.312),
                            (0,h+.398),(-.154,h+.312)],-.221,-.093,'mineral',.816,1)

    def cornice_front(self,w,z,c=.984):
        super().cornice_front(w,z,c)
        if self.low:return
        for x in span(.345,w-.345,round(w/.578)):
            self.prism([(-.042,z-.472),(-.136,z-.433),(-.211,z-.247),
                        (-.211,z-.106),(-.042,z-.106)],x-.082,x+.082,'mineral',.784,0)
        self.block(w/2,-.164,z-.127,w-.044,.09,.036,'mineral',.611)

    def rampe(self,x0,x1,y,z1,width=1.392,rail=FER):
        """Ramp in front of the entrance. Aim the lower edge at the actual TIN."""
        z0=self.terrain(x0,y)+.028
        run=x1-x0;grade=(z1-z0)/run
        a,b=sorted((x0,x1))
        # The 93 mm concrete cap finishes exactly at the walk plane.
        # Its drip edge projects past the masonry on both sides.
        l=z0+grade*(a-x0);r=z0+grade*(b-x0)
        self.prism([(a,z0-1.024),(b,z0-1.024),(b,r-.093),(a,l-.093)],
                   y-width/2+.014,y+width/2-.014,'mineral',.887,1)
        self.floor(rectangle(a,b,y-width/2,y+width/2),z0-grade*x0,grade,0.,'Rampe d’accès')
        self.prism([(a,l-.093),(b,r-.093),(b,r),(a,l)],y-width/2,y+width/2,'beton',.862,1)
        for s in (-1,1):
            t=y+width*s*.49
            for z in (.055,.497,.948):
                self.beam((x0,t,z0+z),(x1,t,z1+z),.046,'iron',rail,sides=8)
            for x in span(a,b,max(2,round(abs(run)/1.479))):
                self.block(x,t,z0+grade*(x-x0)+.447,.043,.043,1.05,'iron',rail)
            self.obstacle(a,b,t-.029,t+.029,z0-.222,z1+1.013,'Garde-corps de la rampe')

    def marche(self,x,z,w,landing=1.06,side=0,c=.886):
        g=self.terrain(x,-landing-.726)
        self.block(x,-landing*.463,(g+z)*.5-.243,w,landing+.133,max(.052,z-g+.454),'damp',c)
        self.block(x,-landing*.455,z-.046,w+.057,landing+.179,.092,'mineral',c)
        self.floor(rectangle(x-w/2,x+w/2,-landing,.195),z,name='Palier')
        n=max(1,int(round((z-g)/.161)))
        if z>g+.066:self.stair(x-w/2,x+w/2,-landing-.326*n,-landing,g,z,n,'mineral',.952,.144)
        for k in (-1,1):
            if k==side:continue
            u=x+k*(w/2-.064)
            self.block(u,-landing*.5,z+.421,.042,.042,.946,'iron',FER)
            self.block(u,-landing,z+.431,.044,.044,1.04,'iron',FER)
            for dz in (.477,.953):
                self.beam((u,0,z+dz),(u,-landing,z+dz),.043,'iron',FER,sides=8)
                self.beam((u,-landing,z+dz),(u,-landing-.31*n,g+dz),.043,'iron',FER,sides=8)
            self.block(u,-landing-.292*n,g+.45,.041,.041,.99,'iron',FER)

    def ecole(self,left,right,v0,v1,style,num,top,peak):
        with self.edge((left,-v0),(right,-v1)) as L:
            f=Elevation(self,[(0.,0.,top),(L,0.,top)],
                        (.946,(.959,.913,.861),.99,.88,(.951,.927,.874),.964)[style])
            f.mat='crepi';f.ashlar=0;f.cap=0;f.zinc=0x52636c
            f.dado=.026 if style in (0,1,2) else .312
            depth=[8.416,8.483,9.12,8.541,10.031,10.254][style]
            line0=None
            if style==0:
                # The passage opens at the very first dormer. The main pier
                # is left of the door line in the street photo.
                x=[1.983,4.629,7.001,9.33,11.718,14.094,16.449]
                a,b=.214,3.719
                self.porche(f,a,b,depth,top)
                line0=(a,b)
            elif style==1:
                x=np.linspace(1.38,L-1.481,num)
            elif style==2:x=[1.876,5.171,8.282,11.497,14.618]
            elif style==3:x=np.linspace(1.072,L-1.269,num)
            else:x=np.linspace(1.843,L-1.806,num)
            self.cornice_front(L,top)
            # Upper/lower bays in survey order. Open, left/right ajar,
            # closed, doorway or passage. No random sequence across LODs.
            layouts=[('oroooco','-codloo'),('looocoo','orodooo'),
                     ('orooo','oodoc'),('oloo','-ooo'),('oooro','dlood'),('ooool','doocd')]
            upper,lower=layouts[style]
            sills=[3.526,3.526,4.01,3.579,4.219,4.219]
            doorbase=[.038,.147,.079,.077,.81,.808]
            dz=doorbase[style];u=sills[style]
            trims='cadre' if style==2 else 'table'
            if style in (4,5):f.bands=[3.185];f.ashlar=1.484
            vents=[]
            for j,t in enumerate(x):
                broad=style==2 and j==2
                porte=lower[j]=='d'
                # Recessed windows. Each rail has an individual stop and cap.
                width=1.319 if style in (0,1,3) else 1.367
                wh=2.131 if style<4 else 2.161
                tall=porte and style<3
                low=u-.315 if tall else u
                self.bay(f,t,low,width,wh+u-low,upper[j],style,j,trims)
                if not tall:
                    self.garde(t,low,width,.594 if style in (0,2,4) else .472,upper[j])
                if broad:
                    from halles_boyer import pediment
                    pediment(self,t,6.53,2.104,.458)
                    self.course(t,0,3.79,1.504,[(.171,.082,.844),(.244,.083,.977)])
                    for k in range(7):
                        b=t+.217*(k-3)
                        self.lathe(b,-.169,[(3.965,.083),(4.031,.066),(4.182,.084),(4.401,.048),(4.512,.086)],'mineral',.969,9)
                    self.block(t,-.167,4.51,1.657,.223,.126,'mineral',.972)
                if tall and not broad:
                    self.chaine(t,-.634,low-.161,2.134,.161,.768,.855)
                    self.rail(t,-.592,low,1.843,.955,FER)
                    for sign in (-1,1):
                        with self.local(t+sign*.921,-.427,0,sign*pi/2):self.grille(0,0,low,.33,.955,FER)
                        self.block(t+sign*.921,-.37,low-.187,.146,.403,.244,'mineral',.822)
                if lower[j] not in '-d':
                    sill=[.731,.731,.76,.81,1.022,1.066][style]
                    self.bay(f,t,sill,width,2.163,lower[j],style,j,'cadre')
                    if style in (0,1):
                        self.garde(t,sill,width,.37,lower[j])
                        self.slab(t,-.044,-.298,.469,.245,0x55595a)
                        self.slab(t,-.047,-.298,.413,.178,0xb6b9ae)
                if porte:
                    ww=1.614 if broad else 1.146
                    f.gap(t,dz,ww,2.833 if style<=2 else 2.332)
                    self.seuil(t,.211,dz,ww,2.833 if style<=2 else 2.332,0x533428 if style in (0,2) else NOIR)
                    self.voussure(t,dz,ww,2.833 if style<=2 else 2.332,0.,'cadre')
                    if style==0:
                        self.marche(t,dz,1.977,.73)
                        self.numero(3,t,3.035)
                    elif style==1:
                        self.marche(t,dz,2.627,1.38,-1)
                        self.rampe(t-12.47,t-1.286,-.712,dz,1.295)
                        self.block(t,.157,1.861,.77,.056,.456,'paint',PALE)
                        self.lettering('ÉCOLE',t,.126,1.875,.481,.105,NOIR)
                    elif broad:
                        self.marche(t,dz,2.863,1.383,-1)
                        self.rampe(t-11.717,t-1.403,-.769,dz,1.329,0x747f7c)
                        self.panel(t+1.344,-.091,1.771,.572,2.21,0x384043)
                        self.lettering('LANGEAIS',t+1.344,-.129,2.423,.411,.079,PALE)
                        for k in range(6):self.slab(t+1.341,-.134,2.214-k*.148,.369,.021,PALE)
                    elif style==4 and j==4:
                        self.marche(t,dz,2.236,1.404,-1)
                        self.rampe(t-8.313,t-1.054,-.715,dz,1.287)
                        self.panel(t-1.29,-.153,3.386,2.569,.287,0x677076)
                        self.lettering('LA POSTE',t-1.29,-.193,3.403,1.338,.137,PALE)
                        self.beam((t-1.596,-.161,3.561),(t-1.596,-.716,3.561),.082,'iron',FER)
                        for s in (-1,1):
                            with self.local(t-1.596,-.668,3.578,ang=s*pi/2):
                                self.beam((0,-.045,0),(0,0,0),.553,'paint',NACRE,sides=20)
                                self.lettering('P',0,-.049,0,.187,.241,0x234576)
                    else:self.marche(t,dz,1.776,1.017)
                if style<2:
                    typ=('fronton' if j==3 else 'platFerme' if j==0 and style==0
                         else 'rond' if j==5 and style==1 else 'plat')
                elif style<4:typ='fronton' if style==2 else 'plat'
                elif j%2:continue
                else:typ='rond' if style==5 and j==2 else 'sculpte' if style==5 else 'fronton'
                vents.append((t,typ,1.307 if typ=='fronton' else 1.139 if style<=2 else 1.132))
            if style==2:
                for t in (L/2-1.602,L/2+1.602):
                    self.chaine(t,-.148,-.609,.196,top+.41,.203,.956)
                self.course(L/2,0,3.281,L-.07,[(.109,.083,.748),(.143,.117,.966)])
            if style==3:
                # Walk-through entry from the square. A small covered
                # corridor into the courtyard, separate from the vehicle way.
                a=.032;b=3.046
                f.gap((a+b)/2,-.946,b-a,3.872)
                start=.269
                cy=.5*(depth+start)
                self.block((a+b)/2,cy,3.041,b-a,depth-start,.226,'mineral',.815)
                self.block(b-.047,cy,1.236,.151,depth-start,3.64,'stone',.826)
                self.block(a+.069,cy,1.236,.145,depth-start,3.64,'stone',.867)
                self.panel((a+b)/2,-.146,3.245,b+.071,.376,0x909a96)
                self.lettering('ÉCOLE HENRY PELLET',(a+b)/2,-.206,3.233,2.742,.142,IVOIRE)
                self.block(1.463,depth-.283,1.161,2.842,.178,3.614,'paint',0x383c3c)
                self.obstacle(.114,b-.028,depth-.373,depth-.156,-.841,3.,'Porte sur cour')
                line0=(.155,2.982)
            f.make()
            self.paris(0,L,top,vents,depth,peak-top,2.131 if style>=4 else 1.925,
                       .653 if style<=1 else .798,tile=.784,back=4,close=not line0)
            if not self.low:
                self.beam((.016,depth*.498,peak+.036),(L-.016,depth*.498,peak+.036),
                          .129,'iron',0x919592,sides=8)
                t=L-.093
                self.lathe(t,-.12,[(top-.681,.068),(top-.529,.091),
                                   (top-.481,.091)],'iron',0x697980,8)
                self.lathe(t,-.12,[(f.ground(t)-.069,.084),(f.ground(t)+.827,.084),
                                   (f.ground(t)+.88,.096)],'iron',FER,8)
            if style==3:self.stripwall(2.921,L,depth-.17,-1.71,top,'stone',.891,.199)
            if style==0:self.pignon(.03,depth,-1.67,top)
            self.obstacle(line0[1] if line0 else 0,L,0,depth,-1.9,top,'Place du 14 Juillet')
            if line0:self.obstacle(0,line0[0],0,depth,-1.9,top,'Piédroit')
            if style in (0,1,3,5):self.lantern((x[-2]+x[-1])/2,-.394,3.754,.649,.448)

    def porche(self,f,a,b,d,top):
        mid=.5*(a+b);w=b-a;roof=2.561
        f.gap(mid,-1.476,w,roof+1.476)
        # Tie into the inner faces of the two cut walls. Continuing to
        # the street face would put three finishes at the same depth.
        front,back=.269,d-.213
        cy=.5*(front+back)
        self.block(mid,cy,roof+.112,w,back-front,.224,'mineral',.701)
        for x in (a-.081,b+.081):
            self.block(x,cy,.828,.162,back-front,3.648,'stone',.767)
        self.envelope(0,f.w,d-.213,-1.6,top,[(mid,-1.554,w,roof+1.554)],'stone',.906,.236)
        self.obstacle(a,b,0,d,roof,top,'Passage du Clos de la Fourche')
        self.block(mid,-.083,3.035,2.02,.049,.563,'paint',0x663831,ch=.016,axis=1)
        self.lettering('Promenade',mid,-.109,3.156,1.109,.139,0xe3dbc5)
        self.lettering('Clos de la Fourche',mid,-.109,2.938,1.894,.146,0xe3dbc5)
        if self.low:return
        for y in (1.45,d-1.71):
            self.block(mid,y,roof-.053,.685,.262,.111,'iron',FER)
            self.block(mid,y,roof-.12,.521,.169,.04,'lampes',0xe8c292)

    def assemble(self):
        # The line steps twice, at the projecting school doorway and
        # at the post office. Rear ridges have different heights.
        self.zone(rectangle(-89.887,2.658,10.674,24.126))
        rows=[
          (-89.792,-72.195,-12.394,-12.622,0,7,7.36,11.38,'Passage et premier escalier'),
          (-72.195,-54.607,-12.622,-12.926,1,7,7.36,11.41,'École élémentaire'),
          (-54.607,-38.173,-12.271,-12.483,2,5,8.514,12.139,'Pavillon des écoles'),
          (-38.173,-26.751,-13.271,-13.409,3,4,7.464,11.399,'Entrée sur cour'),
          (-26.751,-12.332,-13.409,-13.563,4,5,8.517,12.952,'La Poste'),
          (-12.332,2.16,-13.563,-13.724,5,5,8.542,12.978,'Angle rue Addi Ba')]
        for *p,name in rows:
            self.section('01 · Corps sur place',name)
            self.ecole(*p)
        self.section('02 · Couvertures','Souches, antennes et croupes')
        for x,y,z in [(-77.23,16.9,12.485),(-70.496,16.82,12.62),(-59.336,16.179,12.382),
                      (-54.962,16.439,12.247),(-38.098,16.71,12.474),(-34.29,17.92,12.699),
                      (-26.061,15.388,12.899),(-12.15,18.212,13.71),(-4.406,16.88,13.031)]:
            stone=x in (-70.496,-38.098,-26.061)
            self.souche(x,y,z,.514,.911,4.21,not stone,1 if x==-34.29 else 2)
            if not self.low:
                self.block(x,y,z-.122,.662,1.052,.083,'mineral',.839,.012)
                self.block(x,y,z-.357,.586,.977,.057,'iron',0x626665)
                if x!=-12.15:
                    for v in ([y] if x==-34.29 else [y-.22775,y+.22775]):
                        self.lathe(x,v,[(z+.228,.096),(z+.277,.127),(z+.314,.122)],
                                   'matte',0xb26848,10)
        self.aerial(-76.614,16.57,11.388,2.528)
        for x,y,d,w,h in [(-54.57,12.458,9.127,.19,8.537),(-38.19,12.522,9.017,.19,8.516),(-26.65,13.314,10.4,.225,8.543)]:
            self.block(x,y+d/2,h/2-.779,w,d,h+1.558,'stone',.927)
        self.section('03 · Préau et cours','Retour sur le jardin et bâtiments de cour')
        self.annexes()

    def annexes(self):
        # The double-fronted house continues along Rue Addi Ba. Its north
        # and south ridges run at a different angle from the bank of dormers.
        with self.edge((2.112,13.651),(5.586,32.218)) as L:
            f=Elevation(self,[(0.,0.,8.542),(L,0.,8.542)],.995)
            f.bands=[3.195];f.ashlar=1.264;f.cap=0
            axes=np.linspace(1.689,L-1.719,7)
            f.rangee(axes,4.269,'vvpvpvv',1.117,2.284,NACRE,'table')
            for k,x in enumerate(axes):
                if k in (2,4):
                    z=f.door(x,1.355,2.841,'fer',0x817e79,str(4-k//2),.093,step=.49)
                    self.chaine(x,-.027,z+2.764,1.433,.072,.088,.871)
                else:
                    z=.897
                    f.window(x,z,1.182,2.004,'croisee' if k!=3 else 'persienne',NACRE,'cadre',.117)
                    self.slab(x,-.059,.238,.607,.236,0x353a38)
                    for i in range(-2,3):self.slab(x+i*.102,-.062,.238,.015,.218,0x868884)
                self.chaine(x,-.149,2.909,.226,.336,.174,.973)
                self.fleur(x,-.167,3.126,.076,7)
            self.lantern(.291,-.295,3.712)
            f.make()
            self.cornice_front(L,8.542)
            # Only cut dormers into this pitch. The return wing starts
            # behind the first ridge and extends to the wrought iron gate.
            self.paris(0,L,8.542,[(t,'sculpte') for t in axes[::2]],8.497,4.297,2.208,.812,peak=4.18,close=False)
            self.pignon(L-.027,8.498,-1.318,8.543)
            self.stripwall(7.633,L,8.205,-1.775,8.562,'stone',.916,.256)
            self.obstacle(0,L,0,8.45,-1.46,8.559,'Rue Addi Ba')
            self.souche(14.773,3.715,13.208,.868,1.337,4.392,False,0)
        # Rear classrooms. Preserve the two open courts and the low gym.
        self.zone([(-52.104,20.262),(-41.225,20.492),(-41.354,50.392),(-52.556,50.242)])
        self.zone(rectangle(-26.966,-17.907,23.229,56.028))
        self.annexe((-52.264,21.191),(-52.204,49.683),10.442,3.874,7.198,8,True)
        self.annexe((-17.706,40.234),(-17.72,23.473),9.218,3.925,4.432,5,False)
        self.annexe((-17.706,55.437),(-17.706,40.234),9.221,3.516,4.455,5,False)
        self.annexe((-71.677,27.56),(-52.143,27.831),16.435,3.162,3.638,6,False)
        self.annexe((-92.656,56.553),(-51.913,47.188),4.397,2.365,2.725,12,False)
        self.annexe((-44.612,49.414),(-52.67,49.428),2.585,2.526,2.837,2,False)
        self.annexe((-27.1,52.919),(-26.1,57.483),8.43,3.076,3.435,2,False)

    def annexe(self,p,q,d,eave,ridge,n,full):
        with self.edge(p,q) as L:
            base=self.terrain(.467,-.207)-.949
            mat='stone' if full else 'crepi'
            self.block(L/2,d/2,(base+eave)/2,L,d,eave-base,mat,.919)
            self.obstacle(.025,L-.027,0,d,base,eave,'Bâtiment sur cour')
            self.zone(rectangle(.01,L-.016,0,d))
            slope=(ridge-eave)/(.5*d)
            self.saddle(.005,L-.003,0,d/2,d,ridge,slope,.844,'slate' if full else 'tray',
                        edge=.061,over=.179,end=True,trim=True)
            self.gutter(.031,L-.022,-.131,eave)
            if self.low:return
            for y,rot in [(0,0),(d,pi)]:
                with self.local(0 if not y else L,y,ang=rot):
                    for i in range(n):
                        x=L*(i+.5)/n;z=self.terrain(x,-.17)
                        w=min(2.42,L/n-.403)
                        if i==n//2:
                            self.vitrage(x,-.098,z+.027,1.591,2.34,cols=2,rows=2,c=0x46534d,f=0x6a726d)
                            self.chaine(x,-.157,z-.027,1.662,.123,.23,.849)
                        else:
                            hh=max(.596,min(eave-z-1.754,1.687))
                            self.vitrage(x,-.062,z+1.191,w,hh,cols=3,rows=2,c=0x5c6366,f=0xd6d8d1)
                            self.chaine(x,-.104,z+1.048,w+.142,.141,.184,.922)
                    self.pipe(.183,0,base,eave,.14)


def build(low):
    S=Ecole('pellet',[248.,BASE,-1.],202,low)
    with S.house([327595,327596,327597,327598,327599,327852],J.x,J.z,BASE,-53.28):S.assemble()
    S.finish('Place du 14 Juillet, école Henry Pellet, La Poste et passage vers le Clos de la Fourche. Altimétrie et plans de toiture IGN. Baies, volets, couvertures des annexes et accès interprétés.')

if __name__=='__main__':
    build(False)
    build(True)
