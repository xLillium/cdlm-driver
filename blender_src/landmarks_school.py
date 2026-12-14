"""Langeais hillside campus, two independently streamed landmark models.

Run from the root with Blender 5.3.1 in background mode. Optional flags
--college, --gymnase, --hero-only or --lod-only follow Blender's --.
The location is read in metres from the shared school survey. All roof
planes, façade systems and sports equipment are modelled in this source.
"""
import math,json,sys
from math import cos,sin,pi,tau
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import landmarks_school_site as D
from landmarks_school_site import Q,F
from landmark_lib import Scene,span,mod,lin,mix,QA,ROOT
from landmark_gare import GLYPHS,sign

ALU=0x9EABAF
BEIGE=0xD5CDB8
IVORY=0xDBDACC
CRETE=(.871,.857,.84)
SOOT=0x3D4347
SHADOW=0x343936
FRAME=0xBFB9AA
WINDOW=0x415054
FENCE=0x415956
CHALK=0xDEDDCF
BLUE=0x23527F
BLACK=0x303131

# Hand-drawn lower case and optical accents for the new (2025) title.
GLYPHS.update({
'M':[[[0,0],[.4,10],[4.12,2.52],[7.82,10],[8.2,0]]],
'P':[[[0,0],[0,10],[4.24,10],[5.92,9.3],[6.64,7.63],[5.95,5.92],[4.23,5.1],[.01,5.1]]],
'Y':[[[0,10],[3.58,5.45],[7.24,10]],[[3.58,5.45],[3.58,0]]],
'V':[[[0,10],[3.7,0],[7.4,10]]],
'-':[[[0,3.8],[3.7,3.8]]],
'l':[[[0,10.16],[0,0]]],
'i':[[[0,7.02],[0,0]],[[0,9.76],[0,9.21]]],
'r':[[[0,7.07],[0,0]],[[0,4.18],[.52,5.72],[1.73,6.87],[3.35,7.19]]],
'e':[[[.25,4.12],[6.46,4.12],[5.98,5.84],[4.79,6.82],[3.18,7.1],[1.65,6.71],
      [.45,5.55],[0,3.53],[.44,1.66],[1.65,.42],[3.37,0],[5.21,.38],[6.02,1.18]]],
'm':[[[0,0],[0,7.1]],[[0,4.36],[.66,6.22],[2.18,7.2],[3.89,6.86],[4.86,5.42],[4.86,0]],
      [[4.86,4.52],[5.74,6.44],[7.27,7.2],[9.05,6.68],[9.83,5.21],[9.83,0]]],
'o':[[[3.32,7.1],[1.68,6.69],[.37,5.44],[0,3.52],[.37,1.64],[1.73,.39],[3.32,0],
      [4.93,.39],[6.19,1.64],[6.63,3.52],[6.19,5.44],[4.93,6.69],[3.32,7.1]]],
})
GLYPHS['è']=GLYPHS['e']+[[[1.9,10.61],[3.98,9.12]]]
GLYPHS['é']=GLYPHS['e']+[[[2.26,9.12],[4.1,10.61]]]
GLYPHS['a']=GLYPHS['o']+[[[6.58,7.03],[6.58,.04]]]
GLYPHS['g']=GLYPHS['o']+[[[6.58,7.03],[6.58,-.34],[6.17,-1.85],[4.76,-2.91],[3.04,-3.18],[1.16,-2.73],[.32,-1.79]]]


def box(S,x0,x1,y0,y1,z0,z1,mat='panel',col=1.,ch=0.):
    S.block((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5,x1-x0,y1-y0,z1-z0,mat,col,ch)


def slab(S,ring,plane,thick,mat,col,above=.053):
    n=len(ring)
    verts=[(x,y,Q.height(plane,x,y)+lift) for lift in (above-thick,above) for x,y in ring]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,n+i) for i in range(n))
    if S.low:S.put(verts,faces,mat,col)
    else:S.put(verts,faces,mat,[mod(col,.61)]*n+[mod(col,1.)]*n)


def line(S,a,b,plane,w=.091,col=CHALK,h=.058):
    """Thin thermoplastic line with a 5 mm standoff above aggregate."""
    q=Q.span(a,b,w)
    S.put([(x,y,Q.height(plane,x,y)+h) for x,y in q],[(0,1,2,3)],'matte',col)


def glare(S,x0,x1,y,z0,z1,mat,col):
    S.put([(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1)],[(0,1,2,3)],mat,col)


def ribbon(S,x,z,w,h,bays=4,frame=FRAME,doors=False,louver=False,reveal=.141,
           vertical=True,tints=(0x334348,0x4C5A5D,0x435257,0x354447),shade=None):
    """Recessed aluminium curtain window, exterior on the local -Y face."""
    if S.low:
        glare(S,x-w/2,x+w/2,-.073,z,z+h,'glass',tints[0])
        return
    u0=x-w*.5
    # The outer stone or aluminium returns and the liner enclose the glass.
    box(S,u0-.086,u0+w+.086,-.066,.054,z-.06,z+h+.064,'matte',SHADOW)
    for u in (u0-.042,u0+w+.042):
        S.block(u,-reveal*.52,z+h*.5,.087,reveal+.025,h+.176,'paint',frame)
    for v in (z-.041,z+h+.048):
        S.block(x,-reveal*.5,v,w+.239,reveal+.036,.087,'paint',frame)
    S.block(x,-.098,z+.025,w,.069,.061,'paint',ALU)
    S.block(x,-.097,z+h-.034,w,.077,.064,'paint',SOOT)
    step=w/bays
    for i in range(bays):
        p=u0+i*step
        tone=tints[(i+int(x*5)+int(z*2))%len(tints)]
        # A soft dark gradient down to the interior / desk line.
        c=mod(tone,.53);d=mod(tone,1.14)
        S.put([(p,-.075,z),(p+step,-.075,z),(p+step,-.075,z+h),(p,-.075,z+h)],
              [(0,1,2,3)],'glass',[c,c,d,d])
        if i and vertical:S.block(p,-.102,z+h*.5,.066,.071,h,'paint',frame)
        if louver and (i+int(x))%4==1:
            t=z+h*([.29,.49,.59,.78][int(i+z)%4])
            glare(S,p+.042,p+step-.042,-.085,t,z+h-.073,'matte',mod(frame,.56))
            for v in span(t+.029,z+h-.096,max(1,int((z+h-t)*5.5))):
                glare(S,p+.036,p+step-.036,-.089,v,v+.014,'matte',mod(frame,.32))
    if doors:
        S.block(x,-.143,z+.214,w,.052,.372,'paint',mod(frame,.9))
        for dz in (.93,2.12):
            S.block(x,-.12,z+min(dz,h-.064),w,.081,.099,'paint',frame)
        for k in (-1,1):
            u=x+.126*k
            S.block(u,-.19,z+1.153,.038,.061,.421,'iron',0xB0A797)
            for v in (.978,1.314):S.block(u,-.159,z+v,.039,.084,.036,'iron',SOOT)
        for i in range(2*bays):
            S.block(u0+step*(.25+.5*i),-.112,z+1.464,.093,.017,.041,'matte',CHALK)
        S.block(x,-.112,z+.085,w,.079,.153,'paint',frame)
    if shade:
        S.block(x,-.368,z+h+.096,w+.446,.794,.061,'paint',shade)
        for u in span(u0+.1,u0+w-.1,max(1,int(w/3.67))):
            S.beam((u,-.687,z+h+.106),(u,-.016,z+h+.657),.021,'iron',ALU,sides=6)


def roofbox(S,x0,x1,y0,y1,z0,z1,mat='panel',tone=1.,lip=.108,roof=.274,flashing=ALU,inset=0.):
    """Box with real parapet, drainage trough and sheet flashing returns."""
    box(S,x0,x1,y0,y1-inset,z0,z1-roof,mat,tone)
    if S.low:
        box(S,x0-.05,x1+.05,y0-.05,y1+.05,z1-roof-.031,z1,'paint',mod(flashing,.81));return
    box(S,x0+.03,x1-.03,y0+.03,y1-.03,z1-roof-.01,z1-roof+.037,'sport',.485)
    for y in (y0+lip*.5,y1-lip*.5):
        S.block((x0+x1)*.5,y,z1-roof*.5,x1-x0,lip,roof,mat,tone)
        S.block((x0+x1)*.5,y,z1+.022,x1-x0+.074,lip+.072,.045,'iron',flashing)
    for x in (x0+lip*.5,x1-lip*.5):
        S.block(x,(y0+y1)*.5,z1-roof*.5,lip,y1-y0-2*lip,roof,mat,tone)
        S.block(x,(y0+y1)*.5,z1+.021,lip+.071,y1-y0-2*lip,.042,'iron',flashing)


def gutter(S,x,y,z0,z1,col=ALU,d=.105):
    if S.low:return
    S.beam((x,y,z0),(x,y,z1),d,'iron',col,sides=8)
    for h in span(z0+.375,z1-.34,max(1,int((z1-z0)/2.4))):
        S.block(x,y+.017,h,d+.022,d+.078,.044,'iron',SOOT)
    S.beam((x,y,z0),(x,y-.235,z0-.216),d,'iron',col,sides=8)


def panelbank(S,x0,x1,y0,y1,z,slope=.0):
    """Tilted dark cells of the surveyed solar arrays."""
    if min(x1-x0,y1-y0)<.1:return
    if S.low:
        S.block((x0+x1)*.5,(y0+y1)*.5,z+.02,x1-x0,y1-y0,.116,'cell',1.);return
    n=max(1,round((x1-x0)/1.01))
    dx=(x1-x0)/n
    for i in range(n):
        xx=x0+dx*(i+.5)
        S.block(xx,(y0+y1)*.5,z-(y0+y1)*.5*slope,dx-.038,y1-y0,.083,'cell',.866+.119*(i%3),skew=slope)
    for y in (y0,y1):
        S.block((x0+x1)*.5,y,z+(y-(y0+y1)*.5)*slope,x1-x0,.046,.09,'iron',ALU)


def fence(S,path,bottom,h=1.81,col=FENCE,spacing=2.42,solid=False):
    """Thin dark welded-mesh perimeter with horizontal stiffening folds."""
    for (x,y),(u,v) in zip(path,path[1:]):
        z0=Q.height(bottom,x,y);z1=Q.height(bottom,u,v)
        w=math.hypot(u-x,v-y)
        n=max(1,math.ceil(w/spacing))
        for dh in ((h,) if S.low else (.123,h-.088)):
            S.beam((x,y,z0+dh),(u,v,z1+dh),.051,'paint',col,.065)
        for i in range(n+1):
            a=lin(x,u,i/n);b=lin(y,v,i/n);z=lin(z0,z1,i/n)
            S.block(a,b,z+h*.5,.089,.092,h+.129,'paint',col)
        if S.low:continue
        teeth=max(3,round(w/(.099 if solid else .154)))
        # A pair of crossed strips avoids 12 triangles per fine wire.
        for j in range(1,teeth):
            a=lin(x,u,j/teeth);b=lin(y,v,j/teeth);z=lin(z0,z1,j/teeth)
            dx=.5*(.043 if solid else .017)*(u-x)/w;dy=.5*(.043 if solid else .017)*(v-y)/w
            p=[(a-dx,b-dy,z+.111),(a+dx,b+dy,z+.111),(a+dx,b+dy,z+h-.048),(a-dx,b-dy,z+h-.048)]
            S.put(p+p[::-1],[(0,1,2,3),(4,5,6,7)],'paint',col)
        if not solid:
            for dh in span(.3,h-.21,max(2,int(h/.24))):
                S.beam((x,y,z0+dh),(u,v,z1+dh),.0125,'paint',col,.014)


def shade_post(S,x,y,z,h=4.2):
    if S.low:return
    S.lathe(x,y,[(z-.264,.106),(z+.18,.106),(z+.233,.069),(z+h,.052)],'iron',SOOT,n=10)
    S.lathe(x,y,[(z+h-.42,.067),(z+h-.40,.173),(z+h-.38,.19),(z+h-.079,.207),
                 (z+h-.06,.267),(z+h+.015,.267),(z+h+.158,.046)],'paint',0xA7A78F,n=12)
    S.lathe(x,y,[(z+h-.379,.196),(z+h-.101,.212)],'glass',0xE2DFCC,n=12)


def build(label,low):
    if label=='college':
        from landmarks_college import model
    else:
        from landmarks_gymnase import model
    anchor=D.ANCHORS[label]
    S=Scene(label,low)
    with S.local(F.x-anchor[0],F.y-anchor[1],-anchor[2],ang=F.angle):
        model(S)
    return S.write({'local_origin_ENU':anchor,'BD_TOPO_ids':['batiment.'+str(i) for i in D.COVERED[label]],
        'name':'Collège Marie-Amélie LE FUR' if label=='college' else 'COSEC · gymnase des Mistrais',
        'studyFrame':[F.x,F.y,F.angle],'orientation':'Blender X east, Y north, Z up, metres',
        'sources':'BD TOPO, LiDAR HD 2023-02-08, orthophotography, municipal bulletins and photographs',
        'estimates':'Fenestration outside photographs, colours, signage size, detail hardware, field markings'})


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for label in ('college','gymnase'):
        if any(a in args for a in ('--college','--gymnase')) and '--'+label not in args:continue
        for low in (False,True):
            if low and '--hero-only' in args:continue
            if not low and '--lod-only' in args:continue
            build(label,low)
