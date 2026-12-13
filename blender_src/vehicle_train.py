"""Z 21500 on the Loire line. Rebuild with Blender 5.3.1 in background mode.

Original geometry only. All illustrations are hand-laid coloured polygons.
Source notes, the dimensional basis and estimates are in docs/vehicles.md.
Local X increases towards the back, Y to the right, and Z up from the rail.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from vehicle_tools import *
from vehicle_coachwork import StationLine
from vehicle_build import GLYPHS

STEM='vehicle_train'
CENTRE=26.375
HALF=13.225
TRAILER=12.8
CONTACT=5.55
RADIUS=.46

# Horizontal sections of the stainless skin, projected from the regional
# silver-and-blue Z 21500 reference. Width is 2.905 m at the widest point.
WALL=StationLine([
    (.405,1.103),(.47,1.218),(.635,1.334),(.857,1.404),(1.073,1.427),
    (1.206,1.44),(1.403,1.45),(1.705,1.4525),(2.195,1.4525),
    (2.76,1.438),(3.057,1.422),(3.344,1.397),(3.515,1.367),
    (3.635,1.32),(3.755,1.241),(3.845,1.123),(3.914,.922),
    (3.952,.642),(3.967,.338),(3.972,.001)])
# Frontmost longitudinal station and shoulder radius at each height.
BOW=StationLine([
    (.405,-12.49,.681),(.447,-12.7,.674),(.567,-12.966,.662),(.737,-13.137,.638),
    (.901,-13.201,.624),(1.008,-13.211,.614),(1.19,-13.193,.596),
    (1.37,-13.143,.587),(1.56,-13.063,.586),(1.68,-12.997,.575),
    (1.938,-12.832,.557),(2.34,-12.514,.527),(2.452,-12.426,.511),
    (2.88,-12.069,.482),(3.232,-11.775,.464),(3.52,-11.522,.45),
    (3.69,-11.359,.448),(3.811,-11.181,.419),(3.893,-10.984,.384),
    (3.947,-10.769,.283),(3.97,-10.505,.175),(3.972,-10.379,.143)])

def side(x,z,s,off=0):
    return V((x,s*(WALL(z)[0]+off),z))

def nose(y,z,off=0):
    x,r=BOW(z)
    w=WALL(z)[0]
    t=abs(y)/max(.001,w)
    turn=clamp((t-.665)/.335)
    setback=.095*t*t+r*(1-sqrt(1-turn*turn))
    return V((x+setback-off,y,z))

# A compact stroke face specifically drawn for the service names and unit
# numbers. Double lines indicate separate strokes, digits are coordinate pairs.
FONT={**GLYPHS,
    '2':['0719899794010090'],'3':['098998968555859391801001'],
    '5':['99090575849391801001'],'6':['897929070210809194852505'],
    '8':['1989989685100103108583918010010385081919'],'9':['0190951907081998'],
    'B':['000979988555058593918000'],'C':['8979290802108091'],
    'H':['0900','9990','0494'],'M':['0009469990'],'N':['00099099'],
    'O':['198998918010010819'],'P':['00098998948505'],'U':['090110809199'],
    'F':['000999','0474'],'D':['00096998926100'],'Z':['09990090'],
    'a':['0526668570','84742302107081'],'d':['8980','8566260501206082'],
    'e':['03838566260501207081'],'g':['8566260501206082','86816010'],
    'i':['4640','4849'],'m':['0006','04264540','44668580'],
    'n':['0006','0426668580'],'o':['266685816020010526'],'r':['0006','032666'],
    't':['29213070','0676'],'l':['494150'],'-':['0474'],'é':['03838566260501207081','3759']}

def label(w,word,width,height,loc,mat,weight=.014,italic=0):
    widths=[.38 if c in 'il ' else .7 if c.islower() else .925 for c in word]
    scale=width/(sum(widths)+.185*(len(word)-1))
    start=-width*.5
    for letter,cell in zip(word,widths):
        for stroke in FONT.get(letter,[]):
            pts=[]
            for a,b in zip(stroke[0::2],stroke[1::2]):
                x=start+cell*scale*int(a)/9
                y=height*(int(b)/9-.5)
                p=V((x+italic*y,y))
                if not pts or (p-pts[-1]).length>1e-6:pts.append(p)
            if len(pts)<2:continue
            strip=[]
            for i,p in enumerate(pts):
                d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
                off=V((-d.y,d.x))*.5*weight
                strip.append([loc(*(p+sign*off)) for sign in (-1,1)])
            w.grid('Inscription '+letter,strip,mat)
        start+=(cell+.185)*scale

class Workshops(Forge):
    """Use one transform per coach while drawing the same outward-facing cab."""
    def __init__(self):
        super().__init__('Touraine | Z TER 21521 / 21522',driver=True)
        self.names=[]
        self.section(0,1)
        self.materials_train()
    def section(self,offset,sign):
        self.offset=offset
        self.sign=sign
    def absolute(self,p):
        return (self.offset+self.sign*p[0],self.sign*p[1],p[2])
    def joint(self,name,loc,parent='Chassis'):
        self.names.append(name)
        return self.pivot(name,self.absolute(loc),parent)
    def mesh(self,name,pts,faces,mat,**options):
        return super().mesh(name,[self.absolute(p) for p in pts],faces,mat,**options)
    def weights(self,key,z,lateral):
        joints=np.zeros((len(z),3),np.float32)
        joints[:,:2]=self.names.index(key)
        return joints
    def materials_train(self):
        for name,metal,rough in [('Alloy',.47,.278),('Hardwear',.23,.443),('Glass',.49,.13),('Saloon',.08,.59)]:
            self.paint('Vertex'+name,0xffffff,metal,rough)
        for group,settings in {
            'Alloy':{
                'Shell':0xC2C5C6,'Nose':0xB9BBBD,'Chrome':0xDAE0E2,'Rim':0x7C858D,
                'Lower':0x74797C,'Lower edge':0x5C6267,'End cap':0xC3C6C9,
                'Roof':0x919599,'Frame':0x6C757B,'Reflector':0xB5C4C8,
                'Blue':0x22447F,'Blue highlight':0x335C99,'Silver':0xA8AEB2,
                'Door handle':0xE2E2D9},
            'Hardwear':{
                'Panel':0x484E53,'Recess':0x14191C,'Cable':0x282E32,'Seal':0x13181C,
                'Lens':0x35434B,'Boot':0x232627,'Black':0x0C1319,'Tyre':0x242931,
                'Shadow':0x181B20,'Soft':0x373D44,'Rubber':0x333A3E,
                'Concrete':0x969493,'Saddle':0x47535D,
                'Ivory':0xF5F1DD,'SNCF':0xA71641,'Rail':0x292D47,'River':0x04A2D8,
                'Gold':0xF5C835,'Vert':0x048F48,'Mint':0x49C3B3,'Porcelain':0x874737,
                'Emergency':0xCE4C2B,'Indigo':0x263855,'Aluminium':0xD5D6CE},
            'Glass':{'Window':0x25445E,'Passenger door glass':0x1C3344},
            'Saloon':{'Interior':0x868579,'Seat blue':0x243D59,'Seat grey':0x454F57,
                      'Seat trim':0x827565,'Carpet':0x333C43,'Grab rail':0xF5C835},
        }.items():
            for shade,tint in settings.items():
                self.paint(shade,tint,.4 if group=='Alloy' else .11,.30 if group=='Alloy' else .53,
                           compact='Vertex'+group)
                if group=='Glass':
                    surface=self.materials[shade].node_tree.nodes.get('Principled BSDF')
                    surface.inputs['Transmission Weight'].default_value=.65
                    surface.inputs['Roughness'].default_value=.157
        for key,tint,power in [
            ('ForwardA',0xFFEAC0,1),('ForwardB',0xFFEAC0,.03),('TailA',0xF32213,.08),
            ('TailB',0xF32213,1),('Ceiling',0xFFECCC,.63),('Warning',0xFFA531,.05)]:
            self.paint('Vertex'+key,tint,.07,.29,emit=power)
    def export_train(self):
        stats=self.export(STEM,humanoid=self)
        # Reuse the two-weight batched skin writer for the articulated vehicle.
        # Put the names and engineering dimensions in the asset itself.
        file=RUNTIME/(STEM+'.glb')
        buf=file.read_bytes()
        n=struct.unpack_from('<I',buf,12)[0]
        scene=json.loads(buf[20:20+n])
        for obj in [*scene['nodes'],*scene['meshes']]:
            obj['name']=obj['name'].replace('HumanSurface','TrainSurface')
        scene['skins'][0]['name']='ZTER_Articulation'
        scene['nodes'][0]['extras']={'length':79.2,'width':2.905,'wheelbase':19.,
             'gauge':1.435,'radius':RADIUS,'referenceWire':CONTACT,'coachPitch':CENTRE}
        # A rigid influence is exactly representable in UNORM8. The working
        # colour palette is linear, so keep sixteen bits per colour component.
        # Four lanes give a legal 8-byte stride in both supported renderers.
        payload=bytearray()
        source=memoryview(buf)[28+n:]
        compact={}
        for mesh in scene['meshes']:
            for primitive in mesh['primitives']:
                attrs=primitive['attributes']
                compact[attrs['WEIGHTS_0']]='weights'
                compact[attrs['COLOR_0']]='colour'
        for k,acc in enumerate(scene['accessors']):
            view=scene['bufferViews'][acc['bufferView']]
            start=view['byteOffset']
            block=source[start:start+view['byteLength']]
            if k in compact:
                values=np.frombuffer(block,dtype='<f4').reshape((acc['count'],-1))
                colour=compact[k]=='colour'
                if colour:
                    values=np.column_stack([values,np.ones((len(values),1))])
                peak=65535 if colour else 255
                block=np.rint(np.clip(values,0,1)*peak).astype('<u2' if colour else 'u1').tobytes()
                acc.update(componentType=5123 if colour else 5121,type='VEC4',normalized=True)
            view.update(byteOffset=len(payload),byteLength=len(block))
            payload.extend(block)
            payload.extend(b'\0'*(-len(payload)%4))
        scene['buffers'][0]['byteLength']=len(payload)
        js=json.dumps(scene,separators=(',',':'),allow_nan=False).encode()
        js+=b' '*(-len(js)%4)
        blob=struct.pack('<I4s',len(payload),b'BIN\0')+payload
        file.write_bytes(struct.pack('<4sIII4s',b'glTF',2,20+len(js)+len(blob),len(js),b'JSON')+js+blob)
        stats['size']=file.stat().st_size
        stats['parts']['TrainSurface']=stats['parts'].pop('HumanSurface')
        stats['bones']=len(self.names)
        (CHECKS/(STEM+'.json')).write_text(json.dumps(stats,indent=2)+'\n')
        assert stats['batches']<=10
        assert abs(stats['baseBounds'][0][0]+39.6)<.01 and abs(stats['baseBounds'][1][0]-39.6)<.01
        self.save(STEM,(-33.15,0,1.92),(-5.4,-7.2,2.1),16)

def outline(x,z,width,height,r):
    pts=[]
    for u,v,angle in [(1,1,0),(-1,1,pi/2),(-1,-1,pi),(1,-1,3*pi/2)]:
        for t in (angle,angle+pi/4,angle+pi/2):
            pts.append((x+(width*.5-r)*u+r*cos(t),z+(height*.5-r)*v+r*sin(t)))
    return pts

def side_panel(w,name,x,z,width,height,s,depth,mat,r=.041):
    if r:
        pts=outline(x,z,width,height,min(r,height*.48,width*.48))
    else:
        lo,hi=z-height*.5,z+height*.5
        heights=[lo]+[v for v in WALL.x if lo+.001<v<hi-.001]+[hi]
        w.grid(name,[[side(u,v,s,depth) for v in heights] for u in (x-width*.5,x+width*.5)],mat,invert=s>0)
        return
    w.patch(name,[side(a,b,s,depth) for a,b in pts],mat,side(x,z,s,depth),invert=s>0)

def front_patch(w,name,y0,y1,z0,z1,offset,mat,n=2,m=2):
    w.grid(name,[[nose(y,z,offset) for y in steps(n,y0,y1)] for z in steps(m,z0,z1)],mat)

def shell(w,cab,door):
    lo,hi=(-9.54,HALF) if cab else (-TRAILER,TRAILER)
    wd=.564 if cab else .582
    sill=.924 if cab else .585
    windows=[(-8.469,1.536),(-6.749,1.536),(-5.029,1.536),(-.929,1.537),
             (1.506,1.584),(3.296,1.584),(5.086,1.584),(6.876,1.584),
             (8.666,1.584),(10.456,1.584),(12.093,1.245)] if cab else [
             (-11.51,1.63),(-9.619,1.63),(-7.728,1.63),(-5.837,1.63),
             (-.823,1.323),(1.003,1.323),(3.117,1.38),
             (5.275,1.61),(7.16,1.61),(9.045,1.61),(10.93,1.61)]
    for s in (-1,1):
        def wall(a,b,z0,z1,mat='Shell'):
            if b-a<1e-6 or z1-z0<1e-6:return
            zs=[z0]+[z for z in WALL.x if z0+.006<z<z1-.006]+[z1]
            w.grid('Caisse',[[side(x,z,s) for z in zs] for x in (a,b)],mat,invert=s>0)
        # Uninterrupted roof crown. Narrow access apertures continue down
        # through the window belt and the skirt to a real three-step vestibule.
        wall(lo,hi,3.187,3.85)
        wall(lo,hi,3.85,3.972,'Roof')
        axle_holes=[]
        for axle in (-9.5,9.5):
            axle_holes.append((max(lo,axle-1.785),min(hi,axle+1.785)))
        cut=sorted(set([lo,hi,door-wd,door+wd,*[p for iv in axle_holes for p in iv]]))
        for a,b in zip(cut,cut[1:]):
            middle=(a+b)*.5
            z0=.405
            if any(u<middle<v for u,v in axle_holes):z0=.858
            wall(a,b,z0,sill if abs(middle-door)<wd else 1.206,'Lower')
        left=lo
        openings=sorted([(x-span/2,x+span/2,False) for x,span in windows]+[(door-wd,door+wd,True)])
        for a,b,isDoor in openings:
            assert a>left and b<hi,(a,b,left,hi)
            wall(left,a,1.206,3.187)
            left=b
            if isDoor:continue
            x=(a+b)/2
            bottom=1.485 if not cab and abs(x)<4.2 else 1.824
            top=2.79 if bottom<1.53 else 2.998
            wall(a,b,1.206,bottom)
            wall(a,b,top,3.187)
            aperture=outline(x,(bottom+top)/2,b-a,top-bottom,.051)
            frame=[side(x0,z,s,.012) for x0,z in aperture]
            w.pipe('Window seal',frame,.021,'Seal',4,True)
            w.patch('Glazing',frame,'Window',side(x,(bottom+top)/2,s,.014),invert=s>0)
            if x>0 and x<1.5:
                w.pipe('Vent',[side(u,top-.24,s,.022) for u in (a,b)],.013,'Panel',4)
        wall(left,hi,1.206,3.187)
        # Steps, inner wall and handrail are exposed when the powered plug door opens.
        levels=3 if cab else 1
        for j in range(levels):
            level=sill+.136*j-(0 if cab else .031)
            w.box('Threshold',(door,s*(1.404-.182*j),level),(.997,.204,.062),'Rim',0)
            w.box('Anti-slip',(door,s*(1.459-.182*j),level+.033),(.94,.025,.008),'Gold',0)
            if j:
                w.box('Riser',(door,s*(1.492-.182*j),sill+.136*j-.064),(.997,.026,.13),'Interior',0)
        for edge in (-1,1):
            w.box('Portal jamb',(door+edge*(wd-.03),s*1.188,(sill+3.187)/2),(.063,.42,3.187-sill),'Interior',0)
            w.pipe('Stainless grab pole',[(door+edge*.469,s*1.129,z) for z in (sill+.32,2.976)],
                   .019,'Grab rail',6)
        w.box('Upper return',(door,s*1.191,3.129),(2*wd,.41,.114),'Interior',0)
        w.pipe('Door gasket',[side(x,z,s,.012) for x,z in outline(door,(sill+3.158)/2,wd*2,3.158-sill,.043)],
               .019,'Seal',4,True)
        side_panel(w,'Door tone indicator',door,3.508,.13,.238,s,.019,'Panel',.017)
        side_panel(w,'Door amber indicator',door,3.514,.082,.09,s,.026,'VertexWarning',.021)
        side_panel(w,'Door green button',door+.665,1.961,.116,.173,s,.038,'Blue',.029)
        side_panel(w,'Push light',door+.665,1.96,.053,.058,s,.046,'Mint',.024)
        # Line indicators at head height are fitted with dynamic LED text in JS.
        side_panel(w,'Destination recess',door-1.236,2.461,1.193,.229,s,.019,'Recess',.011)
    # Interior is solid behind the transparent panes. Seats deliberately
    # share the one opaque fittings batch with the bogies.
    w.box('Interior ceiling',((lo+hi)/2,0,3.236),(hi-lo,2.692,.076),'Interior',0)
    for s in (-1,1):
        w.box('LED strip',((lo+hi)/2,s*.816,3.194),(hi-lo-.19,.092,.03),'VertexCeiling',0)
        for a,b in [(lo,door-.632),(door+.632,hi)]:
            w.box('Overhead rack',((a+b)*.5,s*1.11,2.957),(b-a,.49,.038),'Carpet',0)
            w.box('Reading strip',((a+b)*.5,s*.966,2.934),(b-a,.045,.009),'VertexCeiling',0)
    w.box('Vestibule',(door,0,1.183 if cab else .552),(1.213,2.664 if not cab else 2.03,.066),'Carpet',0)
    if not cab:
        # Low floor, two transitions and three fold-away seats in the
        # accessible centre bay. Detailed seat layout is an approximation.
        w.box('Lowered floor',(1.161,0,.534),(5.754,2.62,.102),'Carpet',0)
        w.box('Shallow fairing',(1.161,0,.447),(5.754,1.94,.09),'Shadow',0)
        for x in (door-wd-.159,4.191):
            w.box('Step',(x,0,.64),(.327,2.623,.218),'Interior',0)
            for s in (-1,1):
                w.pipe('Stair rail',[(x,s*.527,.789),(x,s*.527,2.959)],.017,'Grab rail',6)
        for x in (.515,1.037,1.559):
            w.box('Tip-up seat',(x,-1.207,1.131),(.49,.121,.511),'Seat blue',.048,seg=1)
            w.box('Hinge',(x,-1.215,.805),(.43,.099,.149),'Seat grey',0)
        for x in (-.697,2.637):
            w.pipe('Cycle anchor',[(x,1.328,z) for z in (.864,1.448)],.024,'Grab rail',6)
    for a,b in [(lo,door-wd-(0 if cab else .321)),(door+wd if cab else 4.35,hi)]:
        w.box('Floor',((a+b)/2,0,1.107 if cab else .808),(b-a,2.62,.206),'Carpet',0)
        w.box('Equipment case',((a+b)/2,0,.686),(b-a,1.99,.442),'Shadow',0)
    for x,span in windows:
        for s in (-1,1):
            z=2.093 if not cab else 2.391
            for dx in (-.439,.439):
                # 104 fixed pairs across three cars plus the folding seats.
                if cab and (x==-.929 or (s>0 and (x==1.506 or (x==10.456 and dx>0)))):continue
                if not cab and (abs(x)<4.2 or (s>0 and x==-5.837)):continue
                u=x+dx
                sense=-1 if dx<0 else 1
                seat='Seat grey' if x<door and cab else 'Seat blue'
                w.prism('Bench',[ (u+sense*v,s*.469,z+h) for v,h in
                    [(-.412,-.743),(-.386,-.683),(-.047,-.687),(.037,-.121),
                     (.067,-.084),(.128,-.084),(.115,-.277),(.029,-.782),(-.39,-.782)] ],
                    (0,.81*s,0),seat,0)
                w.patch('Seat bracket',[(u+sense*v,s*.764,z+h) for v,h in
                        [(-.279,-.761),(-.137,-.761),(-.08,-1.192),(-.269,-1.192)]],'Carpet')
                for edge in (.67,1.056):
                    w.grid('Headrest',[[(u+v*sense,s*(edge+a),z+b) for a in (-.138,.138)]
                        for v,b in [(.028,-.132),(.032,-.023),(.112,-.023),(.135,-.136)]],'Seat trim')
    for x in (lo,hi):
        w.box('End partition',(x,0,2.066),(.054,2.547,2.993),'Panel',0)
        if x==lo and cab:continue
        w.box('Gangway', (x,0,2.094),(.062,.887,2.022),'Shadow',0)
        w.box('Roof return',(x,0,3.568),(.044,2.379,.548),'Lower',0)
    return sill,wd


def cab_end(w,name,unit):
    # The cab is a loft of horizontal nose sections. The two dark shields,
    # windscreen rubber, headlamp masks and the split coupling fairing follow
    # the same radius field instead of intersecting as rectangular panels.
    for s in (-1,1):
        for z0,z1,tint in [(.405,.971,'Lower edge'),(.971,3.972,'Nose')]:
            heights=sorted({z0,z1,*[z for z in BOW.x if z0<z<z1],
                             *[z for z in WALL.x if z0<z<z1]})
            ribs=[]
            for z in heights:
                y=WALL(z)[0]
                crown=[nose(y*t*s,z) for t in (0,.302,.539,.665,.784,.884,.943,.977,.994,1)]
                ribs.append(crown+[side(-9.54,z,s)])
            w.grid('Pavillon arrondi',ribs,tint,invert=s<0)
        # Driver's cab door, backing plate, grab rails and steps.
        side_panel(w,'Cab access',-10.051,2.29,.625,1.98,s,.013,'Rim',.062)
        side_panel(w,'Cab seal',-10.051,2.29,.563,1.928,s,.022,'Shadow',.044)
        side_panel(w,'Cab door',-10.051,2.29,.535,1.878,s,.033,'Shell',.041)
        side_panel(w,'Cab window',-10.051,2.57,.412,1.023,s,.054,'Recess',.01)
        side_panel(w,'Cab window glass',-10.051,2.59,.357,.925,s,.062,'Lens',.008)
        side_panel(w,'Safety shoe',-10.05,1.315,.438,.126,s,.052,'Cable',.012)
        for t in (-1,1):
            x=-10.051+t*.387
            w.pipe('Handrail',[side(x,z,s,o) for z,o in [(1.246,.006),(1.319,.046),(2.849,.046),(2.906,.005)]],
                   .015,'Chrome',6)
        w.box('Driver step',(-10.051,s*1.282,.898),(.463,.248,.041),'Rim',0)
        w.box('Cab grab step',(-10.051,s*1.289,.659),(.424,.209,.041),'Rim',0)
        side_panel(w,'Service plate',-11.162,1.68,1.219,.801,s,.014,'Seal',.011)
        side_panel(w,'Service hatch',-11.162,1.68,1.188,.768,s,.021,'Nose',.009)
        for z in (1.343,1.388,1.433):
            side_panel(w,'Side relief',-11.177,z,.303,.025,s,.035,'Seal',0)
        # The four letters and a two-tone, swept red lozenge are cut geometry.
        def mark(x,z,d=.031):return side(-10.991-s*x,1.754+z,s,d)
        w.patch('Operator sign',[mark(*point) for point in
            [(-.332,-.154),(.302,-.154),(.348,.086),(.105,.156),(-.116,.174),(-.332,.174)]],'SNCF')
        label(w,'SNCF',.558,.16,lambda x,y:mark(x,y-.009,.048),'Ivory',.023,.21)
        label(w,'Z'+unit,.557,.092,lambda x,y:side(-11.428-s*x,1.109+y,s,.014),'Ivory',.015,.082)
        w.pipe('Side split',[side(-9.54,z,s,.003) for z in steps(9,1.02,3.782)],.008,'Panel',4)
    for lower,upper,ext,tint in [(1.632,2.409,.904,'Frame'),(2.401,3.283,.912,'Seal'),
                                  (3.275,3.895,.882,'Panel')]:
        front_patch(w,'Windshield inset',-ext,ext,lower,upper,.011,tint,10,5)
    front_patch(w,'Panoramic cab glass',-.853,.853,2.447,3.231,.028,'Window',10,4)
    front_patch(w,'Blind',-.827,.827,3.102,3.192,.042,'Rim',6,1)
    front_patch(w,'Third lamp bezel',-.302,.302,3.448,3.753,.037,'Cable',4,4)
    front_patch(w,'Third lamp',-.078,.078,3.535,3.665,.052,'VertexForward'+name,3,2)
    for s in (-1,1):
        w.pipe('A post trim',[nose(s*.909,z,.022) for z in
               (1.64,1.791,2.113,2.452,3.251,3.524,3.727,3.88)],.014,'Seal',5)
        front_patch(w,'Lamp bezel',.421*s,.892*s,1.666,1.934,.03,'Black',4,2)
        front_patch(w,'Lamp recess',.445*s,.875*s,1.69,1.907,.038,'Lens',4,2)
        for y,key,r in [(.593,'Tail',.069),(.78,'Forward',.081)]:
            p=nose(s*y,1.793,.046)
            norm=V((-1,.08*s,.614)).normalized()
            w.disc('Optical reflector',p,norm,r+.014,.013,'Rim',12,0)
            w.disc('Projector',p+norm*.011,norm,r,.016,'Vertex'+key+name,14,0)
        for z in (2.024,2.104,2.184,2.264):
            for start in (.028,.462):
                front_patch(w,'Air inlet',s*start,s*(start+.399),z,z+.048,.023,'Recess',2,1)
    for z in (1.632,1.968,2.386,3.263):
        w.pipe('Horizontal trim',[nose(y,z,.023) for y in steps(8,-.903,.903)],.009,'Seal',5)
    for u in (-.039,.039):
        w.pipe('Wiper arm',[nose(y+u,z,.068) for y,z in
                 [(-.1,2.411),(.011,2.527),(.198,2.747),(.219,2.851)]],.013,'Cable',5)
    w.pipe('Blade',[nose(.201+(3.1-z)*.08,z,.074) for z in (2.505,2.794,3.089)],.017,'Black',5)
    label(w,unit,.695,.132,lambda x,y:nose(-x,1.781+y,.054),'Ivory',.024,.18)
    w.pipe('Coupler split',[nose(.0,z,.011) for z in (.436,.521,.693,.91,1.09,1.267,1.495,1.63)],.008,'Seal',4)
    for s in (-1,1):
        edge=[nose(s*y,z,.017) for y,z in
            [(.884,1.633),(.98,1.619),(1.073,1.578),(1.116,1.491),(1.127,1.318),
             (1.127,1.044),(1.124,.918),(1.116,.725),(1.034,.541),(.944,.454)]]
        w.pipe('Fairing return',edge,.013,'Seal',5)
    front_patch(w,'Hatch aperture',-.187,0,.748,.88,.015,'Recess')
    w.box('Belly fairing',(-11.218,0,.358),(2.605,2.01,.135),'Shadow',0)

def passenger_doors(w,key,door,sill,wd):
    for s in (-1,1):
        # The name L/R is relative to increasing track chainage on all coaches.
        tag='Door'+key+('R' if s*w.sign>0 else 'L')
        w.joint(tag,(door,s*1.453,sill),key)
        w.bind('03  |  Passenger doors',tag)
        half=wd-.014
        spans=[(door-half,door-.349,sill,3.151),(door+.349,door+half,sill,3.151),
               (door-.349,door+.349,sill,1.858),(door-.349,door+.349,2.898,3.151)]
        for a,b,lo,hi in spans:
            zs=sorted({lo,hi,*[z for z in WALL.x if lo<z<hi]})
            w.grid('Plug door',[[side(x,z,s,.014) for z in zs] for x in (a,b)],'Blue',invert=s>0)
        for t in (-1,1):
            x=door+t*half
            w.grid('Door return',[[side(x,z,s,d) for z in (sill,1.18,1.857,3.132)] for d in (-.045,.014)],'Blue')
        ring=[side(x,z,s,.022) for x,z in outline(door,2.378,.71,1.06,.056)]
        w.patch('Door glass',ring,'Passenger door glass',side(door,2.373,s,.028),invert=s>0)
        w.pipe('Door window seal',ring,.026,'Seal',5,True)
        side_panel(w,'Blue kick strip',door,sill+.149,.966,.074,s,.025,'Blue highlight',.01)
        side_panel(w,'Threshold edge',door,sill+.032,1.036,.051,s,.027,'Silver',0)

def bogies(w,key):
    w.bind('04  |  Bogies')
    for bi in (-1,1):
        centre=9.5*bi
        tag='Bogie'+key+('1' if bi*w.sign<0 else '2')
        w.joint(tag,(centre,0,0),key)
        w.bind('04  |  Bogies',tag)
        w.box('Frame',(centre,0,.571),(3.102,1.803,.165),'Shadow',0)
        for s in (-1,1):
            w.box('Cheek',(centre,s*.974,.579),(3.393,.236,.253),'Soft',0)
            w.pipe('Flank',[(centre+u,s*1.132,z) for u,z in
                  [(-1.431,.717),(-1.024,.523),(-.699,.416),(.699,.416),(1.024,.523),(1.431,.717)]],
                   .062,'Panel',6)
            for d in (-1,1):
                u=centre+d*.862
                w.disc('Suspension',(u,s*1.062,.689),(0,0,1),.124,.347,'Boot',8,0)
                for z in (.583,.679,.775):
                    w.disc('Rubber spring',(u,s*1.062,z),(0,0,1),.131,.045,'Panel',8,0)
                w.disc('Axle box',(centre+1.3*d,s*1.102,.462),(0,s,0),.137,.186,'Rubber',10,0)
                w.disc('Cap',(centre+1.3*d,s*1.203,.462),(0,s,0),.085,.024,'Rim',8,0)
            w.pipe('Yaw damper',[(centre-.88,s*1.236,.568),(centre+.528,s*1.24,.767)],.034,'Rim',6)
        for k in (-1,1):
            u=centre+1.3*k
            wheel='Axle'+tag[5:]+('F' if k*w.sign<0 else 'R')
            w.joint(wheel,(u,0,RADIUS),tag)
            w.bind('05  |  Wheelsets',wheel)
            w.disc('Axle',(u,0,RADIUS),(0,1,0),.083,1.98,'Tyre',8,0)
            for s in (-1,1):
                axis=(0,s,0)
                at=(u,s*.751,RADIUS)
                w.spin('Wheel tyre',at,axis,[(.377,-.071),(.482,-.068),(.46,-.049),
                       (.46,.066),(.446,.072),(.38,.063)],'Panel',16)
                w.disc('Wheel web',(u,s*.763,RADIUS),axis,.394,.071,'Tyre',14,0)
                w.disc('Brake disc',(u,s*.822,RADIUS),axis,.272,.05,'Frame',12,0)
                w.disc('Hub',(u,s*.85,RADIUS),axis,.193,.054,'Tyre',10,0)

def electrical(w):
    w.bind('06  |  High voltage','M')
    # Both pantographs are on the centre trailer. The articulated pair is
    # exported raised at the reference contact height. Its twin stays folded.
    for sign in (-1,1):
        base=(sign*7.077,0,4.031)
        knee=(sign*5.766,0,4.794 if sign<0 else 4.089)
        shoe=(sign*7.391,0,CONTACT-.081 if sign<0 else 4.134)
        for t in (-1,1):
            for side_ in (-1,1):
                x=sign*7.077+t*.69
                y=side_*.526
                w.disc('Insulator',(x,y,4.016),(0,0,1),.092,.131,'Porcelain',8,0)
                w.disc('Ceramic skirt',(x,y,4.051),(0,0,1),.108,.039,'Rubber',8,0)
            w.box('Collector bed',(sign*7.077,t*.458,4.047),(1.746,.106,.064),'Panel',0)
        if sign<0:
            w.joint('CollectorBase',base,'M')
            w.joint('CollectorKnee',knee,'M')
            w.joint('CollectorShoe',shoe,'M')
            w.bind('06  |  High voltage','CollectorBase')
        for s in (-1,1):
            w.pipe('Lower linkage',[(base[0],s*.378,base[2]),(knee[0],s*.194,knee[2])],
                   .044,'Panel',7)
        w.disc('Cross shaft',base,(0,1,0),.072,.964,'Frame',8,0)
        if sign<0:w.bind('06  |  High voltage','CollectorKnee')
        for s in (-1,1):
            w.pipe('Upper linkage',[(knee[0],s*.201,knee[2]),(shoe[0],s*.347,shoe[2])],
                   .022,'Panel',6)
        w.disc('Elbow',knee,(0,1,0),.054,.497,'Frame',8,0)
        if sign<0:w.bind('06  |  High voltage','CollectorShoe')
        w.disc('Collector cross member',shoe,(0,1,0),.039,1.032,'Cable',8,0)
        for d in (-1,1):
            w.pipe('Horn',[(shoe[0]+d*.132,y,shoe[2]+z) for y,z in
                   [(-.913,-.096),(-.826,.02),(-.682,.063),(.682,.063),(.826,.02),(.913,-.096)]],
                   .018,'Panel',6)
            for s in (-1,1):
                w.pipe('Shoe stay',[(shoe[0],s*.42,shoe[2]),(shoe[0]+d*.132,s*.42,shoe[2]+.063)],.017,'Frame',6)
        w.bind('06  |  High voltage','M')
    w.box('Transformer',(0,0,4.04),(4.916,1.617,.32),'Frame',.052,seg=2)
    for s in (-1,1):
        w.box('Vent bank',(0,s*.508,4.203),(4.33,.51,.027),'Panel',0)
        for i in range(13):
            w.box('Roof fins',((i-6)*.321,s*.508,4.218),(.079,.503,.023),'Rim',0)
        w.pipe('Busbar',[(x,s*.857,4.033) for x in (-7.16,-2.5,2.5,7.16)],.021,'Cable',6)
    for x in (-4.174,4.174):
        w.box('Breaker',(x,0,4.055),(1.337,1.493,.217),'Rim',0)
        for s in (-1,1):
            w.disc('Isolator',(x,s*.308,4.16),(0,0,1),.107,.127,'Porcelain',8,0)

def gangways(w):
    w.section(0,1)
    for x,key in [(-12.975,'BellowsA'),(12.975,'BellowsB')]:
        w.joint(key,(x,0,0))
        w.bind('07  |  Articulation',key)
        ribs=[]
        for i,u in enumerate(steps(10,-.256,.256)):
            y=1.263 if i%2 else 1.17
            ribs.append([(x+u,v,z) for v,z in outline(0,2.16,2*y,3.332+(y-1.17),.162)])
        w.grid('Inter-circulation',ribs,'Boot',True,invert=True)
        w.box('Underframe joint',(x,0,.553),(.778,1.169,.307),'Shadow',0)


def regional(w,cab,door):
    def layer(dx,z0,depth=.026):
        return lambda u,v:side(dx-s*u,z0+v,s,depth)
    for s in (-1,1):
        # The two pieces of the heart are separated by a real glazed opening.
        # Its colour blocks end at the window frame on both sides of the train.
        if cab:
            def stroke(points,col,width,depth=.03):
                rows=[]
                for x,z,dx,dz in points:
                    rows.append([side(x+t*dx*width,z+t*dz*width,s,depth) for t in (0,1)])
                w.grid('Heart',rows,col)
            stroke([(-7.652,3.019,-.098,0),(-7.729,3.299,-.135,-.034),(-7.839,3.464,-.099,-.078),
                    (-7.979,3.544,-.051,-.108),(-8.148,3.559,-.013,-.118),(-8.302,3.505,.033,-.124),
                    (-8.422,3.361,.088,-.078),(-8.472,3.185,.101,-.035)],'Rail',1)
            stroke([(-8.443,3.021,.151,.001),(-8.603,3.246,.076,-.131),(-8.795,3.411,.049,-.129),
                    (-9.016,3.463,-.006,-.145),(-9.244,3.422,.011,-.139),(-9.386,3.296,.087,-.076),
                    (-9.477,3.086,.118,.007),(-9.491,2.822,.122,.058),(-9.438,2.572,.108,.073),
                    (-9.269,2.263,.007,.201)],'Rail',1)
            stroke([(-7.758,3.023,-.003,-.002),(-7.864,3.267,0,-.243),(-7.962,3.386,0,-.362),
                    (-8.126,3.422,0,-.399),(-8.269,3.365,0,-.341),(-8.368,3.17,0,-.145),
                    (-8.39,3.024,0,-.002)],'River',1,.022)
            stroke([(-8.532,3.02,0,-.001),(-8.747,3.231,0,-.211),(-8.967,3.314,0,-.294),
                    (-9.15,3.317,0,-.297),(-9.27,3.224,0,-.204)],'Gold',1,.023)
            stroke([(-9.27,3.224,.001,0),(-9.349,3.078,.074,0),(-9.36,2.874,.085,0),
                    (-9.311,2.64,.036,0),(-9.275,2.592,.001,0)],'Gold',1,.023)
            stroke([(-9.197,1.799,.133,0),(-9.021,1.57,.14,0),(-8.877,1.323,.11,0)],'Rail',1)
            stroke([(-8.383,1.795,.124,0),(-8.491,1.607,.121,0),(-8.537,1.572,.086,-.041)],'Rail',1)
            w.patch('Val de Loire', [side(x,z,s,.032) for x,z in
                 [(-8.4,1.79),(-8.697,1.494),(-9.015,1.79)]],'Vert')
            for n in range(4):
                z=1.363+n*.116
                for c,d in [(-9.394,-1),(-8.019,1)]:
                    width=.842-.151*n
                    side_panel(w,'Loire',c+d*(.051*n-.092),z,width,.136,s,.026,'River',.05)
            for x,z in [(-9.543,2.198),(-9.529,2.346)]:
                stroke([(x+.255,z-.148,0,.127),(x+.118,z-.062,0,.13),
                      (x-.126,z+.119,0,.141),(x-.184,z+.182,0,.114)],'River',1)
            label(w,'Région',.564,.117,layer(-5.777+s*1.426,1.728),'Rail',.022)
            label(w,'Centre-Val de Loire',3.551,.292,layer(-5.777,1.501),'Rail',.037)
            for x in (-.188,.188):
                w.pipe('Cycle rim',[side(door-1.236+s*(x+.116*cos(a)),1.986+.14*sin(a),s,.029)
                                   for a in angles(12)],.011,'Rail',4,True)
            w.pipe('Bicycle',[side(door-1.236+s*x,z,s,.031) for x,z in
                    [(-.188,1.986),(-.082,2.211),(.081,2.211),(.188,1.986),
                     (.011,1.986),(-.082,2.211),(-.094,2.279),(-.187,2.279)]],.012,'Rail',4)
        # Rémi logotype, drawn in four colours.
        for letter,x,width,mat in [('R',-.532,.276,'Rail'),('é',-.193,.285,'River'),
                                    ('m',.182,.372,'Mint'),('i',.49,.092,'Gold')]:
            label(w,letter,width,.337,layer(6.11-s*x,1.515),mat,.066,.056)
        x=6.11
        side_panel(w,'Livery stripe',x,1.299,1.526,.023,s,.021,'Rail',0)
        for k in (-1,1):
            side_panel(w,'Transfer seal',x+k*.802,1.297,.071,.061,s,.027,'Rail',.021)
        # The louvres are inset below a narrow aluminium lip.
        for k in (-1,1):
            x=door+k*1.131
            side_panel(w,'Roof vent',x,3.498,2.092,.452,s,.014,'Seal',0)
            for i in range(7):
                side_panel(w,'Louvre',x,3.295+i*.065,2.1,.022,s,.024,'Silver',0)
        for x in (-6.85,-5.154,2.33,4.,5.681,7.355):
            if not cab and abs(x)<4.2:continue
            side_panel(w,'Service seam',x,.963,1.662,.449,s,.014,'Panel',0)
            side_panel(w,'Service cover',x,.96,1.627,.421,s,.024,'Lower',0)
            if x in (-6.85,4.,5.681):
                side_panel(w,'Filter',x,.951,1.458,.33,s,.035,'Boot',0)
                for k in range(8):
                    side_panel(w,'Screen',x+(k-3.5)*.177,.951,.021,.325,s,.048,'Soft',0)
            else:
                for k in (-1,1):
                    side_panel(w,'Service catch',x+k*.697,1.106,.102,.049,s,.036,'Chrome',.019)
        for x in (-9.5,9.5):
            if x<0 and cab:continue
            side_panel(w,'Wheel arch',x,1.023,3.537,.329,s,.013,'Silver',0)
            side_panel(w,'Fairing joint',x,1.014,.016,.32,s,.025,'Panel',0)
        if cab:
            side_panel(w,'Cantrail',-8.589,1.034,1.937,.305,s,.015,'Silver',0)
    if cab:
        for x in (-4.051,6.715):
            w.box('Climate control',(x,0,4.031),(3.816,1.408,.243),'Frame',.098,seg=2)
            for s in (-1,1):
                w.box('Vent bank',(x,s*.365,4.153),(2.955,.489,.015),'Cable',0)
                for k in range(9):
                    w.box('Roof fins',(x+(k-4)*.322,s*.365,4.168),(.097,.478,.02),'Rim',0)
        w.box('Radio aerial',(-8.921,0,4.024),(.507,.361,.13),'Ivory',.061)

def build():
    w=Workshops()
    for key,offset,sign,number in [('A',-CENTRE,1,'21522'),('M',0,1,None),('B',CENTRE,-1,'21521')]:
        w.section(offset,sign)
        w.joint(key,(0,0,0))
        w.bind('01  |  Passenger shell '+key,key)
        cab=key!='M'
        door=-2.31 if cab else -2.26
        sill,wd=shell(w,cab,door)
        if cab:
            w.bind('02  |  Cab '+number,key)
            cab_end(w,key,number)
        w.bind('08  |  Région Centre-Val de Loire',key)
        regional(w,cab,door)
        passenger_doors(w,key,door,sill,wd)
        bogies(w,key)
        if not cab:electrical(w)
    gangways(w)
    w.export_train()

if __name__=='__main__':build()
