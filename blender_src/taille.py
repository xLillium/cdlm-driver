"""Linteaux, appuis et corniches of the Rue Gambetta street elevations.

X follows the street, Y points into the house, Z is height in metres.
The survey fixes the wall and every window cut. Projected profiles are
visual estimates, with restrained plainer variants on the older gables.
"""
from functools import wraps
from hashlib import sha256
import json
import seuils
from math import cos, sin, pi
from landmark_lib import Piece
from faubourg import Front, MATS, mod, tint, FER, R

MATS['patine'] = ('patine', 1., 0xD4C7AF, .79, .0)
MATS['taille'] = ('taille', 2.4, 0xD6CBB6, .79, .0)
for key in ('logis','veille'):
    MATS[key]=(None,1,0xffffff,.195,.04)

# Art direction per opening, left to right, among the visible panes.
# Indices follow the eight original sets in logis.py.
ROOMS={
    'boucher':(0,1),'coiffure':(0,3,4,5),'cafe':(5,2,6),
    'assurances':(6,),'halles':(4,3,0,6,3,5),'roumer':(5,),
    'cave':(7,4,5,1,0),'pignon':(6,1,0),'vins':(6,3,0,2),
    'rabelais':(2,7),'galerie':(1,5),'concierge':(4,1,3),
    'pause':(2,),'porche':(5,),'pavillonrue':(6,4,7)
}
BLOCK, BEAD, DENTIL, FLUTE, LEAF, CUT, SILL, COPING = range(8)


def tex(row, u, v):
    # Use the inner 100 texels. Adjacent strips are separated by gutters.
    return (u/2.4, (row*128+14+100*v)/1024)


def course(S, x, z, width, height, shape, row, shade=1., over=0., phase=0.):
    """Sweep a stone section horizontally, with bevelled end returns.

    Each point is (fraction of height, projection from wall, patina).
    Mitres widen towards the street. A continuous front UV follows the
    section. The concealed back and end caps sample plain cut stone.
    """
    assert width>.02 and height>.004 and min(v[1] for v in shape)>0
    base = [(0.,-.008,.54), *shape, (1.,-.008,.86)]
    points = []
    cols = []
    peak = max(v[1] for v in shape)
    for t,d,b in base:
        half = width*.5+over*max(d/peak,0)
        points.extend([(x-half,-d,z+t*height),(x+half,-d,z+t*height)])
        cols.extend([mod(shade,b)]*2)
    faces = []
    uv = []
    for j in range(len(base)):
        a,b = j*2,(j*2+2)%len(points)
        face = (a,a+1,b+1,b)
        faces.append(face)
        t0,d0,_ = base[j]
        t1,d1,_ = base[(j+1)%len(base)]
        if t1>t0 and j!=0:
            uv.append([tex(row,points[i][0]+phase,t) for i,t in zip(face,(t0,t0,t1,t1))])
        else:
            # Undersides are deliberately duller than the restrained arris.
            uv.append([tex(CUT,points[i][0],.22 if i in (a,a+1) else .79) for i in face])
    for side in range(2):
        cap = tuple(range(side,len(points),2))[::1 if side else -1]
        faces.append(cap)
        uv.append([tex(CUT,points[i][1],base[i//2][0]) for i in cap])
    S.put(points,faces,'taille',cols,uv)


def panel(S,x,z,w,h,near,far,row,shade,vertical=False,phase=0.,mitre=0.):
    """One block, front grain following the bed or turning up a jamb."""
    assert near>far and w>.005 and h>.005
    points = [(x+s*(w*.5+t*mitre),-d,z+t*h) for d in (near,far) for s,t in ((-1,0),(1,0),(1,1),(-1,1))]
    faces = [(0,1,2,3),(7,6,5,4),(0,4,5,1),(3,2,6,7),(0,3,7,4),(1,5,6,2)]
    def front(i):
        u,v=((0,0),(1,0),(1,1),(0,1))[i]
        return tex(row,(v*h if vertical else (u-.5)*w)+phase,(1-u) if vertical else v)
    uv = [[front(i) for i in faces[0]]]
    for i,face in enumerate(faces[1:]):
        span = w if i<3 else h
        uv.append([tex(CUT,a*span+phase,b) for a,b in ((0,0),(1,0),(1,1),(0,1))])
    S.put(points,faces,'taille',[tint(shade)]*4+[mod(shade,.7)]*4,uv)


# In profile, the sill has a sloping table, a drip, a small fillet and
# a rounded throat. Hood and cornice have different spans and shadows.
APPUI = [(0,.063,.52),(.11,.092,.66),(.21,.101,.75),(.29,.103,.75),
         (.46,.139,.88),(.53,.165,.92),(.57,.181,.69),(.64,.185,.64),
         (.65,.215,.91),(.86,.216,.96),(.91,.202,1.),(1,.018,1.)]
HOOD = [(0,.069,.57),(.084,.098,.78),(.18,.108,.83),(.25,.113,.92),
        (.35,.158,.82),(.52,.177,.97),(.58,.184,.88),(.58,.218,.76),
        (.70,.227,1.),(.85,.227,.98),(.94,.209,.97),(1,.019,.92)]
CORNICE = [(0,.084,.58),(.12,.106,.70),(.26,.148,.71),(.40,.159,.84),
           (.46,.167,.89),(.48,.231,.75),(.57,.245,.88),(.76,.248,.91),
           (.85,.287,.82),(.97,.287,.97),(1,.222,.88)]
BELT = [(0,.039,.65),(.16,.069,.75),(.25,.071,.79),(.47,.092,.83),
        (.58,.133,.82),(.83,.133,.95),(.94,.116,1.),(1,.012,.88)]


def detail(collection):
    """Keep edits local to one trade and elevation in the .blend file.
    Material batching for the game still happens across the whole street.
    """
    def decorate(method):
        @wraps(method)
        def draw(self,*args,**kwargs):
            S=self.S
            if S.low:
                return method(self,*args,**kwargs)
            if collection not in self.pieces:
                label=self.name+' · '+collection.split(' · ')[-1]
                self.pieces[collection]=Piece(S,collection,label)
            original=S.part
            S.part=self.pieces[collection]
            try:
                return method(self,*args,**kwargs)
            finally:
                S.part=original
        return draw
    return decorate


class GambettaFront(Front):
    # The first row is continuous across the gallery, butcher and café.
    # The other side has mostly plain beds with keyed lintels or a frieze.
    DENTILS = {'galerie','robes','divine','boucher','porche','cafe','vert','assurances'}
    HOODS = {'divine':DENTIL,'boucher':DENTIL,'porche':DENTIL,'cafe':BEAD,
             'assurances':FLUTE,'vert':DENTIL,'pause':LEAF,'boulanger':LEAF}
    FLUSH = {'balcon','galerie','robes','halles','fromagerie','cave','vins','beaute','beauterive'}
    TONES = {'banque':.77,'boucher':.94,'galerie':.93,'robes':.84,'cafe':1.,
             'divine':.86,'pignon':.98,'vert':.953,'balcon':1.,'halles':.974,
             'pause':1.,'coiffure':.919,'assurances':.966,'vins':.91}

    def __init__(self,S,name,site):
        super().__init__(S,name,site)
        self.tone = self.TONES.get(name,.944)
        self.seed = sum(ord(t) for t in name)*.3027
        self.windows = []
        self.ledges = []
        self.pieces = {}
        self.panes = 0
        self.record = dict(windows=0,hoods=0,dentils=0,keys=0,bands=0,shutters=0)
        if not S.low:
            S.details[name]=self.record
            if name in ('pause','onze'):
                self.facing='wash'
                self.tint=(1.,.992,.945)
            elif name in ('divine','robes','galerie'):
                self.tint=(.92,.887,.826)

    @detail('08 · Fenêtres habitées')
    def glazing(self,x,y,z,w,h,col,mat,tone=None,dormer=False):
        if self.S.low:
            return super().glazing(x,y,z,w,h,col,mat,tone,dormer)
        assert mat in ('glass','nuit') and w<3.72 and h<2.34
        choices=ROOMS.get(self.name)
        if dormer:
            index=7
        else:
            index=choices[self.panes%len(choices)] if choices else (int(self.seed*31)+self.panes*3)%7
            self.panes+=1
        flipped=(int(self.seed)+self.panes)%2
        code=index+flipped*8
        probe=len(self.S.rooms)
        self.S.rooms.append(dict(facade=self.name,room=index,mirrored=bool(flipped),
            lit=mat=='nuit',dormer=dormer,centre=[round(q,5) for q in self.S.world(x,y,z)],
            width=round(w,5),height=round(h,5)))
        # Signed distances from the centre in metres. A four-metre U
        # interval identifies the set without using an extra vertex stream.
        # The glTF writer converts Blender V to 1-V. A four-metre V
        # interval selects the reflection from this exact opening.
        xy=[(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]
        if tone:col=[mod(col,tone),mod(col,tone),tint(col),tint(col)]
        self.S.put([(x+u,y,z+v)for u,v in xy],[(0,1,2,3)],
            'veille' if mat=='nuit' else 'logis',col,[[(4*code+u,1+v-4*probe)for u,v in xy]])
        return True

    def finish(self,plinth=True,course=True,pipe=True):
        if not self.S.low:
            rain=(self.W-.077 if pipe is True else float(pipe)) if pipe and self.H>2 else None
            cuts=dict(pipe=rain,plinth=plinth,bands=self.ledges,windows=self.windows,
                      site=self.site,finish=self.facing)
            if self.S.measures is not None:
                self.S.measures[self.name]=cuts
                return
            self.chart=self.S.paint['walls'][self.name]
            digest=sha256(json.dumps(cuts,sort_keys=True).encode()).hexdigest()
            if self.chart['source']!=digest:
                raise ValueError(f"{self.name} has moved. Measure with --courses and repeat patine.py")
        super().finish(plinth,course,pipe)

    def finish_details(self):
        for part in self.pieces.values():
            if part.vertices:
                self.S.parts.append(part)
                # Disconnected panels have no intrinsic inside in BMesh.
                # Preserve the room axes and keep the normal of every stone
                # panel facing the street, including around cellar vents.
                part.finish(preserve_winding=all(k in ('logis','veille','patine') for k in part.materials))

    @detail('11 · Patines rapportées')
    def facing_panel(self,name):
        if self.S.low or self.S.measures is not None:return
        plan=self.S.paint
        inset=plan['insets'][name]
        assert inset['wall']==self.name
        a,b,W,H=inset['box']
        w0,h0=plan['size'];guard=plan['guard']
        x,y,z,w,h=inset['at']
        n=inset['boards']
        gap=.002 if n>1 else 0
        for i in range(n):
            l=i/n+gap/w
            r=(i+1)/n-gap/w
            st=[(l,0.),(r,0.),(r,1.),(l,1.)]
            pts=[(x+(u-.5)*w,y,z+(v-.5)*h) for u,v in st]
            uv=[((a+guard+u*(W-2*guard))/w0,(b+guard+v*(H-2*guard))/h0) for u,v in st]
            self.S.put(pts,[(0,1,2,3)],'patine',1.,[uv])

    def gate_fittings(self,x,d,z,h,c):
        if self.name!='boucher':
            return super().gate_fittings(x,d,z,h,c)
        seuils.carriage(self.S,x,d,z,h)

    def pull(self,u,f,z,span):
        if self.name!='cave':
            return super().pull(u,f,z,span)
        if z>0:seuils.knocker(self.S,u,f,z+1.252)

    def frame(self,x,w,z,h,arc,c):
        if self.S.low or self.name!='cave' or not arc:
            return super().frame(x,w,z,h,arc,c)
        self.portal(x,z,w,h,arc)

    @detail('10 · Seuils et soupiraux')
    def portal(self,x,z,w,h,arc):
        seuils.portal(self.S,x,z,w,h,arc,R.random)

    def pipe(self,x):
        if self.name!='cave':
            return super().pipe(x)
        self.abutment(x)

    @detail('10 · Seuils et soupiraux')
    def abutment(self,x):
        if self.S.low:return
        seuils.downpipe(self.S,x,self.site['outline'][0][2],self.ground(x))
        seuils.cellar(self.S)

    @detail('10 · Seuils et soupiraux')
    def stair(self,x,w,z,steps):
        if self.S.low:
            return super().stair(x,w,z,steps)
        seuils.stair(self,x,w,z,steps)

    @detail('10 · Seuils et soupiraux')
    def vent(self,x,z,w,h,depth):
        self.cut(x,z,w,h,0. if not self.S.low else depth)
        if not self.S.low:
            seuils.vents(self.S,x,z,w,h,depth)

    @detail('09 · Pierre de rue')
    def pigment(self,points,faces,tone):
        # Both maps use the same local datum on either side of every cut.
        # Let the baked slope mask follow the ground independently of the
        # opening tessellation, so no arbitrary triangle casts a dark wedge.
        plan=self.S.paint
        left,bottom,_,_=self.chart['box']
        scale=self.chart['ppm']
        W,H=plan['size']
        guard=plan['guard']
        uv=[((left+guard+scale*x)/W,(bottom+guard+scale*(z-plan['datum']))/H)
            for x,y,z in points]
        self.S.put(points,faces,'patine',tone,[[uv[i]for i in f] for f in faces])

    def wall(self,points,mat,colour):
        if self.S.low:
            return super().wall(points,mat,colour)
        shade=tuple(.54+.46*c for c in tint(self.tint))
        self.pigment(points,[tuple(range(len(points)))],shade)

    def base_course(self,a,b,e):
        if self.S.low:
            return super().base_course(a,b,e)
        # The projecting lip returns into the wall. Apply the same stone
        # in x and z, with a little extra shade at the street edge.
        p=[(x,-.03,z) for x,z in [(a,-.45),(b,-.45),(b,e),(a,e)]]
        self.pigment(p,[(0,1,2,3)],.85)
        # Only the very thin top and the two ends need their own mapping.
        points=p+[(x,.006,z) for x,y,z in p]
        self.S.put(points,[(3,2,6,7),(0,3,7,4),(1,5,6,2)],'mineral',.78)

    @detail('04 · Modénature')
    def eaves(self):
        if self.S.low:
            return super().eaves()
        # The two slate mansards already own their projecting eaves.
        if self.name in ('vins','balcon','pignon'):
            return super().eaves()
        S=self.S;W=self.W;H=self.H;tone=self.tone
        if self.name in ('halles','coiffure'):
            # The short rake above the party wall ends well below the eave.
            # Stop the return there instead of running it through the keys.
            start,stop,left,right=max(self.site['outline'],key=lambda t:t[1]-t[0])
            H=min(left,right)
            u=(start+stop)*.5
            width=stop-start-.006
            course(S,u,H-.455,width,.118,BELT,BEAD,tone,phase=self.seed)
            panel(S,u,H-.338,width,.161,.072,-.009,COPING,tone*.9,phase=self.seed)
            course(S,u,H-.193,width,.173,HOOD,BEAD,tone,phase=self.seed)
            return
        fancy=self.name in self.DENTILS
        course(S,W/2,H-.208,W-.006,.198,CORNICE if fancy else HOOD,COPING,tone,phase=self.seed)
        course(S,W/2,H-.483,W-.006,.104,BELT,BEAD,tone,phase=self.seed+.64)
        panel(S,W/2,H-.38,W-.007,.19,.078,-.01,COPING,tone*(.72 if fancy else .96),phase=self.seed)
        # Repeated blocks cast their own shadows under the cornice.
        if not fancy:
            return
        gap=.30 if self.name in ('galerie','cafe') else .258
        count=round(W/gap)
        stride=W/count
        for i in range(count):
            u=(i+.5)*stride
            if self.name=='cafe' and abs(u-3.793)<.67:continue
            if self.name=='boucher' and abs(u-8.285)<.562:continue
            v=tone*(.90+.06*cos(self.seed+i*2.7))
            panel(S,u,H-.354,stride*.481,.146,.181,.067,CUT,v,phase=u)
            self.record['dentils']+=1

    @detail('04 · Modénature')
    def band(self,h,w=.106,d=.09,c=.97):
        self.ledges.append((h-w*.5,d))
        if self.S.low or w<.099 or self.name in ('pignon','balcon','vins'):
            return super().band(h,w,d,c)
        shape=[(t,v*d/.133,b) for t,v,b in BELT]
        course(self.S,self.W/2,h-w*.5,self.W-.004,w,shape,BEAD,c,phase=self.seed)
        self.record['bands']+=1

    def posts(self,x,z,w,h,trim,flush=False):
        S=self.S
        for s in (-1,1):
            u=x+s*(w*.5+trim*.46)
            d=.028 if flush else .061
            panel(S,u,z,trim,h,d,-.008,BLOCK,self.tone,True,phase=self.seed+z)
            if not flush:
                # The fillet turns into the light, then recesses to the glass.
                u=x+s*(w*.5+trim*.13)
                panel(S,u,z,.029,h+.015,d+.015,d-.01,BEAD,self.tone*.85,True,z)
                if self.name in ('coiffure','boulanger','pause','cafe','boucher','porche','divine','assurances'):
                    panel(S,x+s*(w*.5+trim*.84),z,.024,h+.034,d+.01,d-.009,CUT,self.tone,True,z)

    def key(self,x,z,w,h,tone):
        # A low dropped keystone with two angled shoulders.
        panel(self.S,x,z-.046,w*.66,h+.058,.098,-.009,CUT,tone,mitre=w*.17)
        panel(self.S,x,z+h-.034,w+.022,.059,.115,.084,BEAD,tone*.96)
        self.record['keys']+=1

    def crown(self,x,top,w,trim,style):
        S=self.S
        tone=self.tone
        left=min(x,self.W-x)
        width=min(2*left-.084,w+2.42*trim)
        # Leave space for the projected eaves, even in the shallower bay.
        cap=min(self.H-top-.49,.756 if style==LEAF else .662 if style==FLUTE else .57)
        cap=max(.261,cap)
        rise=min(.164,cap*.31)
        stool=.091 if cap>.37 else .055
        apron=cap-rise-stool
        course(S,x,top-.009,width,.011+stool,BELT,BEAD,tone,over=.021)
        panel(S,x,top+stool,width-.042,apron+.016,.051,-.002,style if style in (FLUTE,LEAF) else CUT,tone*.955,phase=0.)
        if style in (DENTIL,FLUTE) and apron>.095:
            panel(S,x,top+cap-rise-.081,width+.032,.087,.118,.043,DENTIL,tone)
        if style==LEAF and apron>.18:
            for side in (-1,1):
                u=x+side*(width*.5-.045)
                panel(S,u,top+stool,.061,apron+.035,.083,.045,BEAD,tone,True,x)
        course(S,x,top+cap-rise,width+.07,rise,HOOD,BEAD,tone,over=.073,phase=x)
        self.record['hoods']+=1

    @detail('04 · Modénature')
    def surround(self,x,z,w,h,trim,arc,c,pediment):
        if self.S.low:
            return super().surround(x,z,w,h,trim,arc,c,pediment)
        self.windows.append((x,z,w,h))
        self.record['windows']+=1
        S=self.S;k=self.name;top=z+h;tone=self.tone
        width=min(2*min(x,self.W-x)-.02,w+(.403 if k=='halles' and z>3 else .233))
        # The top of the sill catches runoff from iron railings and
        # shutters. Leave the underside and the white surround separate.
        mark={'banque':.37,'halles':.58,'vins':.61,'balcon':.63,'coiffure':.763}.get(k,1.)
        appui=[(v,d,b*(mark if .53<=v<.92 else 1.)) for v,d,b in APPUI]
        course(S,x,z-.175,width,.185,appui,SILL,tone,over=.036,phase=self.seed+x)
        if trim<=0:return
        trim=min(trim,min(x,self.W-x)-w/2-.012)
        if trim<.022:return
        if k=='banque':
            # Blocks return only at the two upper corners on the old gable.
            for s in (-1,1):
                panel(S,x+s*(w*.5+.092),top-.42,.186,.644,.118,-.012,BLOCK,tone,True)
            panel(S,x,top,w+.438,.224,.103,-.012,COPING,tone,phase=x)
            self.key(x,top,.26,.218,tone*1.14)
            return
        self.posts(x,z,w,h-max(0.,arc-.039),trim,k in self.FLUSH)
        if arc>.01:
            self.voute(x,top,w,arc,trim,c,False)
            return
        if k in self.HOODS:
            self.crown(x,top,w,trim,self.HOODS[k])
            return
        depth=.035 if k in self.FLUSH else .069
        panel(S,x,top,w+2*trim,trim*1.17,depth,-.006,CUT,tone,phase=self.seed)
        if k in ('halles','balcon','fromagerie'):
            # Radiating stone joints above the lintels, with a pronounced
            # key over the bay on axis with the Halles restaurant entrance.
            n=7 if w>1.3 else 5
            for i in range(1,n):
                u=i/n-.5
                a=w+trim;b=w+trim*2.8
                q=u*a
                pts=[(x+q-.004,-depth-.003,top+.001),(x+q+.004,-depth-.003,top+.001),
                     (x+u*b+.005,-depth-.003,top+trim*1.17),(x+u*b-.005,-depth-.003,top+trim*1.17)]
                S.put(pts,[(0,1,2,3)],'matte',0x907e68)
            if k=='halles' and abs(x-7.011)<.01:self.key(x,top,.313,.207,tone)
        elif k in ('coiffure','pignon','rabelais'):
            course(S,x,top+.002,w+.175,.071,BELT,BEAD,tone)

    @detail('05 · Volets')
    def shade(self,x,z,w,h,c,kind='slat',side=0):
        if self.S.low:
            return super().shade(x,z,w,h,c,kind,side)
        if side and self.name=='assurances':
            # Hinged pair of narrow, partially folded persiennes at the
            # left reveal, with the two right leaves pulled closed.
            S=self.S
            width=w*.25-.015
            with S.local(x+side*(w*.5-.014),-.033,z+.014,ang=side*(.379 if side<0 else .03)):
                self.leaf(-side*.5*width,0,0,width,h-.03,c,'slat')
                with S.local(-side*width,0.,0.,ang=-side*(.869 if side<0 else .076)):
                    self.leaf(-side*width*.5,0.,0.,width,h-.03,mod(c,.946),'slat')
            self.record['shutters']+=2
            return
        if side and self.name=='galerie':
            # Blue board shutters, almost drawn on one side and folded just
            # off the front on the other. The pivot stays in the reveal.
            S=self.S
            projection=.28 if (x<2)==(side<0) else .62
            angle=side*projection
            with S.local(x+side*(w*.5-.022),-.031,z+.014,ang=angle):
                a=w*.478
                u=-side*a*.5
                col=0x94b6bf if side<0 else 0x87a9b5
                S.block(u,0,h*.5,a,.036,h-.043,'paint',col,ch=.006)
                for j in range(1,5):
                    S.slab(-side*a*j*.20,-.021,h*.50,.009,h-.048,mod(col,.47),'paint')
                for t in (.112,.883):
                    S.block(u,-.023,h*t,a*.962,.012,.026,'iron',mod(col,.852))
                    S.beam((0,-.041,h*t-.046),(0,-.041,h*t+.044),.024,'iron',FER,sides=6)
                    for p in (.19,.42,.71):
                        S.slab(-side*a*p,-.032,h*t,.013,.013,FER,'iron')
            self.record['shutters']+=1
            return
        return super().shade(x,z,w,h,c,kind,side)

    def leaf(self,x,d,z,w,h,c,kind):
        super().leaf(x,d,z,w,h,c,kind)
        if self.S.low:return
        if self.name=='cave' and kind=='open':
            seuils.shutter(self.S,x,d,z,w,h,c)
        if kind=='louvre' and self.name in ('balcon','banque'):
            for v in (-.25,0,.25):
                self.S.slab(x+v*w,d-.032,z+.335*h,.007,h*.642,mod(c,.48),'paint')
            self.S.block(x,d-.039,z+h*.673,w*.96,.029,.035,'paint',mod(c,.79))

    @detail('05 · Volets')
    def blind_roll(self,x,z,w,col):
        # Scalloped valance and folded canvas at the salon, behind the
        # original stone reveal. Eight to ten shallow folds per light.
        S=self.S
        for i in range(5):
            S.block(x,.042-i*.011,z-i*.024,w-.046,.046,.026,'tissu',mod(col,.55+.077*i))
        n=round(w/.123)
        span=(w-.064)/n
        for j in range(n):
            u=x+(j-(n-1)*.5)*span
            line=[(u+span*(t*.25-.50),-.033,z-.144-.035*sin(t*pi/4)) for t in range(5)]
            points=[(a,b,z-.106) for a,b,_ in line]+line
            S.put(points,[(i,i+5,i+6,i+1) for i in range(4)],'tissu',mod(col,.885))

    def window(self,x,z,w=1.05,h=1.70,c=0xddd8cc,shutter=None,bar=0,grid=3,arc=0.,trim=.12,
               pediment=False,blind=False,volet=None,depth=.217):
        if self.S.low:
            return super().window(x,z,w,h,c,shutter,bar,grid,arc,trim,pediment,blind,volet,depth)
        k=self.name
        # The lower café window is clear between its slender jambs. Keep
        # the timber frame in the same cut when replacing the broad louvres.
        if k=='cafe':shutter=None
        pierced=k=='halles' and z>3
        if k=='halles' and shutter=='closed':volet=0xe6e1d8
        super().window(x,z,w,h,c,shutter,0 if pierced else bar,grid,arc,trim,pediment,blind,volet,depth)
        if k=='coiffure':
            self.blind_roll(x,z+h-.096,w,0x918e98)
        if k in ('boucher','porche','divine','cafe'):
            # Folded iron shutters at the cheeks, with a much darker hinge.
            for s in (-1,1):
                u=x+s*(w*.5-.032)
                for j in range(3):
                    self.S.block(u,.003-.021*j,z+h*.5,.063,.017,h-.046,'paint',mod(0xbcb7a9,.76+j*.10))
                for v in (.18,.83):
                    self.S.block(u,-.055,z+h*v,.071,.032,.066,'iron',0x776a57)
                self.record['shutters']+=1
        if pierced:self.halles(x,z,w)
        if k=='halles':
            for s in (-1,1):
                u=x+s*(w*.5-.027)
                S=self.S
                for t in (.16,.5,.844):
                    S.block(u,-.034,z+h*t,.036,.059,.059,'iron',0x716757)
                if shutter!='closed':
                    for i in range(3):
                        S.block(u,.034+i*.033,z+h*.5,.062,.025,h-.083,'paint',mod(0xb9b5b0,.847-i*.095))
                    self.record['shutters']+=1

    @detail('06 · Ferronnerie')
    def halles(self,x,z,w):
        # The Au Coin des Halles guards have a double top rail, a heart
        # under it, a ring just above the foot and two crossed scrolls.
        # Cubics describe half the guard, mirrored about the bay centre.
        S=self.S
        y=-.214
        W=w+.438;h=.882
        col=0x433933
        for s in (-1,1):
            u=x+s*W*.5
            S.block(u,y,z+h*.5,.024,.032,h,'iron',col)
            for v in (.048,h-.009):S.block(u,y*.5,z+v,.03,-y+.027,.026,'iron',col)
            for v in (.055,.807):
                S.block(u,y,z+v,.046,.048,.045,'iron',0x58493a,ch=.005)
        for v in (.029,h-.064,h):S.block(x,y,z+v,W+.038,.039,.017 if v<h else .034,'iron',col)
        def scroll(path,s,depth=0.,size=.012):
            ps=[path[0]]
            for i in range(1,len(path),3):
                (a,b),(c,d),(e,f),(g,k)=path[i-1:i+3]
                steps=11 if abs(g-a)+abs(k-b)>.39 else 7
                for j in range(1,steps+1):
                    q=j/steps;r=1-q
                    ps.append((a*r**3+3*c*q*r*r+3*e*q*q*r+g*q**3,b*r**3+3*d*q*r*r+3*f*q*q*r+k*q**3))
            S.curve([(x+s*W*.5*a,z+.03+(h-.094)*v) for a,v in ps],y+depth,size,col)
        for s in (-1,1):
            # Shoulder, counter-scroll and large loop approaching the foot.
            scroll([(.933,1),(.968,.83),(.78,.74),(.715,.844),
                    (.673,.913),(.755,.934),(.758,.887)],s,-.001)
            scroll([(.89,1),(.965,.74),(.638,.691),(.374,.785),
                    (.164,.86),(.265,.999),(.367,.977),
                    (.428,.962),(.458,.927),(.414,.91)],s,-.006,.014)
            scroll([(.802,0),(.936,.076),(1.022,.558),(.575,.724),
                    (.346,.81),(.203,.834),(.208,.935)],s,-.009)
            scroll([(.914,.118),(.711,-.101),(.278,.153),(.466,.337),
                    (.565,.435),(.735,.332),(.645,.245),
                    (.584,.187),(.533,.25),(.582,.273)],s,.002,.013)
            scroll([(0,.355),(.326,.772),(.617,.551),(.73,.423),
                    (.833,.293),(.735,.12),(.627,.126)],s,.005,.014)
            scroll([(.133,.07),(.294,-.082),(.474,.098),(.346,.211),
                    (.283,.266),(.196,.222),(.277,.181)],s,-.003)
            # Rose at top centre and a pair of pierced corner brackets.
            scroll([(0,.363),(.137,.453),(.344,.745),(.148,.905),
                    (.081,.966),(-.003,.85),(.072,.813),
                    (.13,.779),(.141,.868),(.104,.861)],s,-.008,.014)
            scroll([(0,1),(.026,.948),(.111,.858),(.211,1)],s)
            scroll([(.163,.671),(.219,.491),(.075,.478),(.039,.568),
                    (.011,.637),(.116,.666),(.093,.602)],s)
            scroll([(.967,0),(.853,.015),(.866,.17),(.976,.138)],s)
            scroll([(.987,.967),(.887,.907),(.906,.811),(.994,.863)],s)
        S.curve([(x+.126*cos(j*pi/13),z+.170+.128*sin(j*pi/13)) for j in range(27)],y-.013,.013,col)
        for v in (.048,.29,h-.054):
            S.beam((x,y-.025,z+v),(x,y+.01,z+v),.045,'iron',0x755e47,sides=8)

    def lucarne_rue(self,x,y,z,width,height):
        """Slate cheeks and a peaked, zinc-flashed head over paired lights."""
        S=self.S
        with S.local(x,y,z):
            w=width
            h=height-.31*w
            S.block(0,.874,h*.48,w,1.76,h*1.04,'slate',.915)
            S.prism([(-.5*w,h-.045),(.5*w,h-.045),(0,height-.032)],-.007,1.72,'slate',.862,1)
            for s in (-1,1):
                e=.56*w*s
                S.prism([(e,h-.02),(0,height),(0,height+.025),(e,h+.005)],-.167,1.84,'slate',.941,1)
                if not S.low:
                    S.beam((0,-.165,height),(e,-.165,h-.014),.049,'iron',0x716d68)
                    S.beam((e,-.156,h-.051),(0,-.156,height-.044),.037,'paint',0xaea292)
            self.glazing(0,-.018,.485*h,w*.8,.839*h,0x41474e,'glass',dormer=True)
            for i in (-1,0,1):
                S.block(.397*w*i,-.041,h*.50,.068,.084,h*.895,'paint',0xd1ccbf)
            for j in (.075,.685,.912):
                S.block(0,-.052,j*h,w*.846,.078,.061,'paint',0xcfc9c1)
            if S.low:return
            for s in (-1,1):
                S.block(w*.473*s,-.055,h*.477,w*.085,.121,h*.98,'iron',0x958c7d,ch=.012)
                for t in (0.,.044):
                    S.block(w*.49*s,-.12+t,h*.477,w*.02,.032,.88*h,'iron',0x6a6b63)
            S.prism([(-.46*w,h),(.46*w,h),(0,height-.065)],-.074,.069,'mineral',.778,1)
            course(S,0,h-.14,w+.04,.139,BELT,BEAD,.887,.031)
            S.block(0,-.076,.054,w+.074,.163,.095,'iron',0x89887e)
            S.beam((0,-.159,height+.016),(0,1.756,height+.016),.056,'iron',0x575958,sides=7)
            self.record['lucarnes']=1

    def stack(self,x,d,bottom,top,w,span):
        S=self.S
        S.block(x,d,(top+bottom)/2,w,span,top-bottom,'brick',.778)
        S.block(x,d,top-.084,w+.125,span+.106,.142,'mineral',.648,ch=.017)
        S.block(x,d,top-.235,w+.056,span+.044,.074,'brick',.703)
        if S.low:return
        S.block(x,d,top-.014,w+.087,span+.082,.042,'iron',0x716b60)
        for t in (-1,1):
            S.lathe(x+t*w*.237,d,[(top,.115),(top+.215,.103),(top+.238,.113),
                      (top+.300,.113),(top+.30,.082),(top+.174,.079)],'terra',.955,n=10)
        self.record['stacks']=1

    @detail('07 · Marquise')
    def marquise(self,x,width):
        """Amber corrugated sheet running down to the old shop's steel frame."""
        S=self.S
        if S.low:
            S.block(x,-.573,3.297,width,1.283,.078,'iron',0x907455)
            return
        n=round(width/.077)
        verts=[];colours=[];faces=[]
        for i in range(2*n+1):
            u=x+width*(i*.5/n-.5)
            crest=i%2
            tone=.865+.066*cos(i*.435)+.041*sin(i*.27)
            # Fine ripples are in the silhouette, too. Age the exposed edge.
            for v,level in enumerate((0,.062,.61,1.)):
                d=-1.24+level*1.253
                verts.append((u,d,3.30+.021*crest+level*.057))
                col=0xc6a067 if crest else 0xf1d699
                colours.append(mod(col,tone*(.529,.822,1.,.844)[v]))
            if i:
                a=(i-1)*4
                faces.extend((a+j,a+4+j,a+5+j,a+1+j) for j in range(3))
        S.put(verts,faces,'tissu',colours)
        for t in (x-width*.5,x+width*.5):
            S.beam((t,-1.232,3.29),(t,.018,3.352),.039,'iron',FER)
        S.block(x,-.042,3.378,width+.058,.104,.073,'iron',0x7f7461)
        self.record['corrugations']=n
