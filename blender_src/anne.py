"""Langeais, rue Anne-de-Bretagne, below the south wing of the château.

IGN BD TOPO polygons and local LiDAR HD roof sections in survey metres.
See docs/anne-de-bretagne.md for the source photos, control points and limits.
The editable street fronts in baku/anne.js feed this bake through anne.json.
"""
from pathlib import Path
import math
import sys
import json

sys.path.insert(0,str(Path(__file__).parent))
from pierre import Pierre, rectangle, mod, tint, lin, pi, sin, cos, span
from landmark_lib import lancet, MATS

# First edge always runs from the observer's left to right. Game XZ,
# measured from L93 504100,6694800. Keep shared party vertices identical.
HOUSES={
    'maison':(327775,41.59,[(34.5,26.495),(29.2,35.195),(41,44.795),
                           (46.1,36.095),(40.5,31.395),(34.9,26.795)]),
    'hermine':(327501,41.695,[(23.6,28.895),(26.7,24.295),(21.1,20.895),
                             (18.7,19.595),(17.9,20.495),(19.5,22.195),(17.9,24.795)]),
    'annexe':(327499,41.806,[(20.5,33.795),(23.6,28.895),(17.9,24.795),(12.9,20.995),
                            (8.7,26.295),(15.1,31.195),(15.9,29.995)])
}
BAKU=json.loads(Path(__file__).with_name('baku').joinpath('anne.json').read_bytes())
DARK=0x343338
PARCHMENT=0xf5ebd6
OAK=0x754c32
SLATE=(.85,.86,.92)
for material in ('logis','veille'):
    MATS[material]=(None,1,0xffffff,.195,.04)


class Anne(Pierre):
    def write(self,metadata):
        return super().write({**metadata,'probes':self.probes})

    def room(self,x,z,w,h,style,index,lit=False):
        # Same signed metric UV contract as taille.py and interiors.js.
        # Adjacent upstairs windows share one view per facade. Keep both
        # lower windows separate for the stronger near-field parallax.
        a,b,c=self.survey(x,.249,z+h/2)
        probe=self.probes.setdefault(index,dict(eyes=[],angle=self.angle))
        probe['eyes'].append([round(v,5) for v in (a,c,b)])
        xy=[(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]
        self.put([(x+u,.249,z+h/2+v) for u,v in xy],[(0,1,2,3)],
                 'veille' if lit else 'logis',1.,[[(4*style+u,1+v-4*index) for u,v in xy]])


def facade(S,key):
    """Apply patina in linear light before the regular metric UV / COLOR_0 bake."""
    for part in BAKU[key]:
        mat=part['mat']
        raw=part['verts']
        pts=list(zip(*[iter(raw)]*3))
        col=tint(part['col'])
        if mat in ('mineral','stone','crepi'):
            # These batches multiply a local architectural texture.
            col=mod(col,(1.41,1.58,1.87) if mat=='mineral' else (1.32,1.47,1.74))
        def shade(x,y,z):
            foot=.71+.29*min(1,max(0,z*.92))
            reveal=1.-.39*min(1,max(0,y*3.1))
            fleck=.976+.024*sin(7*x+1.6*sin(z*3.7))
            if mat=='glass':return .72+.56*((z+.1)%3)/3
            if mat=='lampes':return 1.
            return foot*fleck*(1. if key=='terrasse' else reveal)
        S.put(pts,part['faces'],mat,col,vary=shade)


def skin(S,a,b,base,c=.91):
    """A return wall from the exact footprint up to its slate edge."""
    x,y,z=a
    u,v,h=b
    S.quad((x,y,base),(u,v,base),b,a,'stone',[mod(c,.54),mod(c,.54),tint(c),tint(c)])


def roof(S,key,ring):
    # Simplified ruled planes through the LiDAR breaks. In particular the
    # large gable is shifted two metres east by the back of the parcel.
    if key=='maison':
        heights=[6.83,6.83,6.51,6.28,6.49,6.83]
    elif key=='hermine':
        heights=[7.54,7.54,6.83,5.219,5.219,6.67,6.83]
    else:
        heights=[7.566,7.566,7.46,6.83,6.83,7.26,7.44]
    p=[(*a,h) for a,h in zip(ring,heights)]
    edges=p[1:]+p[:1]
    stacks=[]
    if key=='maison':
        # The extra 0.3 m parapet behind the stone coping hides the
        # lead flashing. Both ridges are below the gable's dressed peak.
        a=(5.025,.255,11.67)
        b=(7.035,14.982,11.344)
        l,r=(.65,.177,6.83),(9.416,.177,6.83)
        faces=[[p[0],l,a,b,p[4],p[5]],[a,r,p[1],p[2],b],[p[4],b,p[3]]]
        skin(S,p[2],b,-1)
        skin(S,b,p[3],-1)
        stacks=[(10.03,7.32,12.17)]
    elif key=='hermine':
        a=(.118,3.865,8.989)
        b=(5.36,3.84,9.092)
        faces=[[p[0],p[1],b,a],[a,b,*p[2:]]]
        S.panel3([p[1],b,p[2]],'stone',.927)
        S.panel3([p[-1],a,p[0]],'stone',.897)
        stacks=[(4.94,1.26,9.48)]
    else:
        a=(3.004,3.252,9.817)
        b=(3.238,7.651,9.728)
        faces=[[p[0],p[1],a],[p[1],p[2],p[3],b,a],[p[3],p[4],b],
               [p[4],p[5],p[6],p[0],a,b]]
        stacks=[(3.55,10.22,11.11)]
    for i in range(1,len(p)):
        if key=='maison' and i==2:continue
        skin(S,p[i],edges[i],-1.08)
    for face in faces:
        S.panel3(face,'slate',SLATE)
    S.beam(a,b,.119,'iron',0x74777b,sides=8)
    if S.low:return
    for x,y,z in stacks:
        S.block(x,y,z-1.887,.792,.543,3.37,'stone',.712)
        S.block(x,y,z-.379,.867,.594,.345,'paint',0x9e6650)
        for t in [-.47,-.243]:
            S.block(x,y,z+t,.922,.627,.072,'mineral',.778)
        for s in [-1,1]:
            S.lathe(x+s*.194,y,[(z-.23,.108),(z-.063,.091),(z-.053,.11),(z,.107)],
                    'paint',0x985e47,n=9)


def silhouette(S,key,w):
    if key=='maison':
        S.stripwall(0,w,0,-.35,6.83,'stone')
        S.prism([(.65,6.83),(9.416,6.83),(5.025,11.91)],0,.338,'stone',.936,1)
        for x,z,a,h in [(4,.17,2,2.619),(6.1,.15,1,2.6),(8.48,.19,2.22,2.4),
                        (4.085,4.088,1.94,2.33),(6.81,4.088,1.01,2.33),(5.56,7.35,.86,1.36)]:
            S.slab(x,-.027,z+h/2,a,h,0x46403d)
        for x in [.253,9.92]:S.block(x,-.53,6.57,.304,1.196,.31,'mineral',.817)
    else:
        S.stripwall(0,w,0,-.34,7.55,'stone')
        S.slab(w/2,-.028,1.691,w-.514,3.04,0x4a4640)
        for x in [1.606,w-1.602]:S.slab(x,-.024,5.164,1.129,1.87,0x454954)
        S.block(w/2,-.147,3.231,w-.23,.276,.59,'paint',0x938e86)


def house_details(S):
    # A continuous masonry backing behind the individual window reveals
    # keeps distant street meshes occluded through the glazed bays.
    S.block(5.11,.584,3.148,9.938,.215,7.246,'stone',.666)
    # A single-sided pane has no closed volume. Keep the street-facing
    # winding instead of letting BMesh infer it from the world origin.
    S.section('Rue Anne de Bretagne','Maison · Vitrages')
    S.room(4.002,.555,2.095,2.268,2,67,True)
    S.room(8.49,.605,2.261,2.01,13,68)
    S.room(4.085,4.088,1.94,2.328,4,69,True)
    S.room(6.81,4.088,1.01,2.328,9,69)
    S.part.finish(preserve_winding=True)
    S.section('Rue Anne de Bretagne','Maison · Enseigne et sculpture')
    # The enamel street plate is legible at pedestrian height.
    S.block(1.472,-.024,3.504,.824,.057,.375,'paint',0x47535d,ch=.024,axis=1)
    S.block(1.472,-.057,3.504,.791,.014,.338,'paint',PARCHMENT,ch=.019,axis=1)
    S.sign_text('Rue',1.472,-.066,3.571,.166,.071,DARK,'paint')
    S.sign_text('ANNE DE BRETAGNE',1.472,-.066,3.451,.699,.079,DARK,'paint')
    # Floral carving flanks the arched attic light.
    for s in [-1,1]:S.fleur(5.56+s*.489,-.003,8.768,.114,7,.902)
    for x in [3.197,4.832,7.63,9.302]:
        for j in range(5):S.slab(x+j*.029,.218,1.599,.027,1.91,mod(0xbcb4a2,.63+.18*(j%2)))


def shop(S,main):
    x,w,n=(2.763,4.896,4) if main else (3.455,3.682,3)
    a=w/n
    S.obstacle(x-w/2-.066,x+w/2+.066,-.216,.056,-.18,3.56,'Devanture')
    if S.low:return
    S.section('Rue Anne de Bretagne','Crêperie · Vitrages')
    if main:
        S.room(1.664,4.232,1.005,1.896,5,70)
        S.room(3.923,4.232,1.005,1.896,11,70,True)
    else:
        S.room(1.502,4.287,1.154,1.873,1,71,True)
        S.room(4.156,4.287,1.154,1.873,14,71)
    S.part.finish(preserve_winding=True)
    S.section('Rue Anne de Bretagne','Crêperie · Intérieur')
    # The rear partition closes the two dining rooms below the first
    # floor and continues behind the upper windows. Its full silhouette
    # lets the street visibility pass reject buildings behind the shop.
    if main:
        S.block(.12,2.411,3.376,10.38,.127,7.635,'stone',.738)
    # One clear pane per bay, with recessed returns, tables and pendant lights.
    for j in range(n):
        S.slab(x+a*(j-(n-1)/2),-.038,1.788,a-.078,2.236,0x667680,'vitrine')
    S.block(x,2.185,1.536,w+.037,.13,3.14,'piece',0x59402c)
    S.block(x,1.081,.065,w+.1,2.164,.097,'piece',0x604536)
    S.block(x,1.089,2.967,w+.1,2.24,.139,'piece',0x4f4137)
    for s in [-1,1]:
        S.block(x+s*w/2,1.12,1.486,.11,2.191,2.978,'piece',0x8e7560)
    for j in range(n-1):
        u=x+(j-(n-2)/2)*a
        S.block(u,1.96,1.24,1.037,.359,.133,'paint',OAK)
        for k in range(7):
            c=[0x302d22,0x433925,0x5c623b,0x632a24][(k+j)%4]
            if (j*7+k)%5==3:continue
            px=u+(k-3)*.131
            lift=((k*5+j)%4)*.026
            S.lathe(px,1.901,[(1.301,.043),(1.481+lift,.043),(1.512+lift,.019),(1.596+lift,.016)],'glass',c,n=6)
            S.lathe(px,1.901,[(1.369,.045),(1.431+lift*.61,.045)],'piece',0xbb9a69,n=6)
        S.block(u,1.06,.841,.861,.62,.059,'piece',0xb28555,ch=.015)
        S.block(u,1.06,.475,.097,.097,.754,'paint',OAK)
        for s in [-1,1]:
            S.block(u+s*.29,1.485,.853,.451,.069,.609,'piece',0x896044,ch=.029)
            for k in [-1,1]:
                S.lathe(u+s*.247,.99+k*.147,[(.88,.113),(.897,.139)],'piece',PARCHMENT,n=8)
        S.beam((u,1,2.985),(u,1,2.31),.015,'iron',DARK)
        S.lathe(u,1,[(2.214,.196),(2.238,.197),(2.362,.039)],'paint',0x9d7552,n=12)
        S.lathe(u,1,[(2.168,.041),(2.221,.105)],'lampes',0xffe6b3,n=9)
    S.sign_text('La Blanche Hermine',x-.554 if main else x,-.271,3.225,
                3.246 if main else 2.814,.304,PARCHMENT,'piece',shear=.275)
    if main:
        for i,line in enumerate(['CRÊPERIE - RESTAURANT','GRILL - SALADES']):
            S.sign_text(line,x+1.754,-.27,3.293-i*.112,1.286 if not i else .863,.076,PARCHMENT,'piece')
        S.block(.317,-.035,4.362,.192,.082,.176,'paint',0x273b4e)
        S.sign_text('2',.317,-.08,4.362,.062,.105,PARCHMENT,'paint')
        # Painted board on the exposed gable, parallel to its surveyed rake.
        with S.local(5.547,0,0,math.atan2(6.54,-.307)):
            S.block(2.146,-.041,4.362,2.891,.104,1.272,'paint',0x73523c,ch=.02,axis=1)
            for i,label in enumerate(['LA BLANCHE HERMINE','CRÊPERIE  ·  RESTAURANT','GRIL  ·  SALADES']):
                S.sign_text(label,2.146,-.099,4.731-i*.35,2.559-i*.294,.222 if not i else .145,PARCHMENT,'piece')
            for u in [1.027,3.244]:
                S.beam((u,0,5.16),(u,-.28,5.25),.049,'iron',DARK)
                S.block(u,-.319,5.197,.257,.142,.164,'iron',DARK,ch=.017)
                S.block(u,-.319,5.109,.222,.111,.022,'lampes',PARCHMENT)


def cellars(S):
    # The castle bank in the original game has no lower retaining face.
    # Laser returns give a straight wall at local y=8.9 -> 4.5, cap 47.4 NGF.
    # Set the closed gates into the bank, with room for its rising ground.
    with S.edge((5.018,8.885),(23.37,4.36)) as w:
        top=5.694
        S.block(w/2,.546,(top-.56)/2,w,1.083,top+.56,'stone',.916)
        S.obstacle(0,w,-.093,1.066,-.57,top,'Caves du château')
        S.course(w/2,0,4.712,w,[(.067,.106,.76),(.127,.091,.93),(.18,.09,.99)])
        S.block(w/2,-.038,top,w+.157,.605,.155,'mineral',.849,ch=.017)
        S.block(w/2,-.038,top+.093,w+.18,.616,.047,'iron',0x6a6860)
        for i,x in enumerate((3.688,9.44,15.137)):
            r=1.293
            spring=2.432
            arch=lancet(r,1.526,5 if S.low else 14)
            vertices=[(x-r,-.32)]+[(x+t,spring+h) for t,h in arch]+[(x+r,-.32)]
            S.prism(vertices,-.038,.036,'matte',0x282522,1)
            if S.low:continue
            outside=lancet(r+.238,1.779,14)
            for j in range(len(arch)-1):
                shape=[(x+u,spring+h) for u,h in (arch[j],arch[j+1],outside[j+1],outside[j])]
                S.prism(shape,-.176,-.008,'mineral',S.rng.uniform(.774,.959),1)
            for s in (-1,1):
                for j in range(7):
                    S.block(x+s*(r+.117),-.068,spring-(j+.5)*.381,.238,.21,.376,
                            'mineral',S.rng.uniform(.782,.958),ch=.008,axis=1)
            for u in span(-r+.058,r-.058,18):
                height=spring+math.sqrt(1.526**2-(abs(u)+.254)**2)
                S.block(x+u,-.091,(height-.197)/2,.068,.087,height+.197,'paint',0x504136,ch=.008)
            for z in [.819,2.117]:
                S.block(x,-.137,z,2*r,.063,.133,'iron',DARK)
            S.block(x,-.129,1.026,.117,.086,2.143,'paint',0x594b40)


def terrace(S):
    # Slightly graded paved pad following the game TIN. The tables stay
    # behind the through sidewalk. No seating on the one-way carriageway.
    dx,dy,offset=-.017,.034,.039
    def z(x,y):return dx*x+dy*y+offset
    ring=rectangle(5.347,13.43,-.122,3.346)
    S.floor(ring,offset,dx,dy,'Terrasse de la crêperie')
    S.put([(x,y,z(x,y)+dz) for dz in (-.37,0) for x,y in ring],
          [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],'mineral',.841)
    for x,y in [(7.016,1.426),(10.023,1.511)]:
        with S.local(x,y,z(x,y)):
            S.obstacle(-.982,.982,-.291,.291,-.1,.964,'Chaises')
            S.obstacle(-.438,.438,-.445,.445,-.097,.741,'Table')
            S.obstacle(-.037,.037,-.037,.037,.714,2.765,'Mât du parasol')
            S.cover(rectangle(-.972,.972,-.972,.972),2.223)
            if S.low:
                S.lathe(0,0,[(2.24,1.213),(2.624,.08)],'matte',0xe4dbc7,n=16)
                S.block(0,0,1.233,.077,.077,2.722,'paint',OAK)
            else:
                facade(S,'terrasse')
                for u in [-.238,.238]:
                    S.lathe(u,0,[(.731,.096),(.75,.137)],'piece',PARCHMENT,n=12)
                    S.lathe(u,.182,[(.728,.044),(.849,.041)],'paint',0x97512c,n=9)
    for x,y in [(5.828,.086),(8.542,.025),(12.187,.254)]:
        base=z(x,y)
        S.obstacle(x-.286,x+.286,y-.273,y+.273,base-.12,base+.871,'Jardinière')
        if S.low:continue
        S.pot(x,y,base-.056,.271,.506,0x474440)
        # Branches with folded, curved leaves like the broad-leaf shrubs
        # in the operator's photographs. Several leaf pairs per shoot.
        for i in range(19):
            t=i*2.4
            r=S.rng.uniform(.076,.319)
            h=base+S.rng.uniform(.932,1.291)-r*.48
            u,v=x+r*cos(t),y+r*sin(t)
            stem=base+.374
            S.beam((x,y,stem),(u,v,h),.009,'matte',0x584932,sides=5)
            for k in range(9):
                f=.429+k*.071
                a=t+k*2.39
                length=S.rng.uniform(.132,.231)
                b,d=length*cos(a),length*sin(a)
                pts=[(x+f*(u-x)+b*l-d*w,y+f*(v-y)+d*l+b*w,lin(stem,h,f)+length*m)
                     for l,w,m in [(0,0,0),(.48,.238,.118),(1,0,-.041),(.48,-.238,.118),(.49,0,.263)]]
                color=S.rng.choice([0x4c6229,0x697f32,0x859742,0xa0ae4f])
                S.put(pts,[(j,(j+1)%4,4) for j in range(4)],'matte',mod(color,f))
    if S.low:return
    # Two hinged menu panels, beside the last table.
    with S.local(12.713,1.361,z(12.713,1.361),.372):
        for s in [-1,1]:
            for t in [-1,1]:
                S.beam((s*.361,t*.28,-.05),(s*.361,0,1.297),.056,'paint',OAK)
        S.block(0,-.106,.812,.699,.043,.903,'paint',0x263531)
        for i,line in enumerate(['Crêperie','GALETTES','CRÊPES','CIDRES']):
            S.sign_text(line,0,-.134,1.113-i*.186,.524-i*.031,.086 if not i else .048,PARCHMENT,'piece')
        S.obstacle(-.39,.39,-.303,.303,-.093,1.331,'Ardoise')


def build(low):
    S=Anne('anne',[30.,41.6,28.],218,low)
    S.probes={}
    for key,(number,datum,footprint) in HOUSES.items():
        (x,z),(u,v)=footprint[:2]
        angle=math.atan2(z-v,u-x)
        with S.house([number],x,z,datum,math.degrees(angle)):
            ring=[((i-x)*cos(angle)+(z-j)*sin(angle),(z-j)*cos(angle)-(i-x)*sin(angle))
                  for i,j in footprint]
            w=ring[1][0]
            S.section('Rue Anne de Bretagne',key+' · Maçonnerie et ardoise')
            S.solid(ring,-1.08,11.91 if key=='maison' else 9.91,key)
            roof(S,key,ring)
            S.section('Rue Anne de Bretagne',key+' · Façade')
            if low:silhouette(S,key,w)
            else:facade(S,key)
            if key=='maison':
                if not low:house_details(S)
            else:shop(S,key=='hermine')
            if key=='hermine':
                S.section('Abords','Caves et terrasse')
                cellars(S)
                terrace(S)
    S.finish('Rue Anne-de-Bretagne, maison inscrite PA00097798 et crêperie La Blanche Hermine. '
             'Parcelles, orientations et faîtages IGN. Ornements, intérieurs et mobilier interprétés.')


if __name__=='__main__':
    build(False)
    build(True)
