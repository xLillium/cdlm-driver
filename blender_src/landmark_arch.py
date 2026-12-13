"""Masonry, roof and joinery details shared by the landmark façades."""
from landmark_lib import *


def pitched(S,x,y,eave,width,depth,rise,hip,mat='slate',col=1.,lip=.13):
    """Roof ridge along X. Pitch-aware UVs preserve the course spacing on every face."""
    w,d=width*.5,depth*.5
    r=max(.001,w-hip)
    if hip <= .001: r=w
    ridge=eave+rise
    verts=[(x-w,y-d,eave),(x+w,y-d,eave),(x+w,y+d,eave),(x-w,y+d,eave),
           (x-r,y,ridge),(x+r,y,ridge)]
    faces=[(0,1,5,4),(1,2,5),(2,3,4,5),(3,0,4),(3,2,1,0)]
    scale=MATS[mat][1]
    h=math.hypot(d,rise)
    k=math.hypot(w-r,rise)
    tex=[((-w,0),(w,0),(r,h),(-r,h)),((-d,0),(d,0),(0,k)),
         ((-w,0),(w,0),(r,h),(-r,h)),((-d,0),(d,0),(0,k)),((-w,d),(w,d),(w,-d),(-w,-d))]
    tex=[[(a/scale,b/scale) for a,b in ring] for ring in tex]
    S.put(verts,faces,mat,[mod(col,v) for v in (.87,.95,.9,.82,.97,.99)],tex)
    if lip:
        S.block(x,y,eave-lip*.43,width+.027,depth+.025,lip,'paint',0x353C43,.017)
    if not S.low:
        if r>.03:
            S.beam((x-r-.05,y,ridge),(x+r+.05,y,ridge),.115,'paint',0x747C81,sides=8)
        if hip>.1:
            for dx in [-1,1]:
                for dy in [-1,1]:
                    S.beam((x+w*dx,y+d*dy,eave+.021),(x+r*dx,y,ridge+.035),.069,'paint',0x59646C,.088)


def wall(S,x0,x1,y,z0,z1,thickness,holes=(),mat='stone',col=1.,vary=None):
    """Wall between x0 and x1. y = front face, interior depth extends towards +Y.

    holes contain tuples of (centre, sill, width, height, ...) in wall metres.
    All exposed jambs and soffits have real depth, not black rectangles.
    """
    cuts={x0,x1}
    for x,z,w,h,*rest in holes:
        cuts.update((max(x0,min(x1,x-w/2)),max(x0,min(x1,x+w/2))))
    cuts=sorted(cuts)
    for a,b in zip(cuts,cuts[1:]):
        if b-a<.0005: continue
        x=(a+b)*.5
        windows=sorted([(max(z0,z),min(z1,z+h)) for cx,z,w,h,*rest in holes
                        if abs(x-cx)<w*.5 and z<z1 and z+h>z0])
        before=z0
        for bottom,top in windows+[(z1,z1)]:
            if bottom-before>.0005:
                # Shallow weathering band above the damp basement.
                intervals=[before]+[k for k in (1.45,3.8,15.92) if before+.01<k<bottom-.01]+[bottom]
                for lo,hi in zip(intervals,intervals[1:]):
                    S.block(x,y+thickness*.5,(lo+hi)*.5,b-a,thickness,hi-lo,mat,col,vary=vary)
            before=max(before,top)


def casement(S,x,y,z,w,h,mullion=True,light=1.,surround=1.,glaze='leaded',transom=.61,recess=.184,
            sill=True,trim='mineral',bead=.136):
    """Transom and stone mullions. Wall opening must be cut by the caller."""
    with S.local(x,y,z):
        gl=mod(light,.59)
        S.block(0,recess+.023,h*.5,w+.038,.054,h+.037,glaze,gl)
        if S.low: return
        t=min(bead,w*.18)
        for side in (-1,1):
            S.block(side*(w*.5+t*.45),.013,h*.5,t,.151,h+t*.28,trim,mod(surround,.91),.015)
            S.block(side*(w*.5-.021),recess-.012,h*.5,.047,.061,h,'paint',0x413A35)
        S.block(0,.021,h+t*.413,w+t*2,.183,t,trim,mod(surround,.943),.017,0)
        S.block(0,recess-.017,h-.033,w,.056,.055,'paint',0x3D3834)
        if sill:
            S.block(0,-.048,-.068,w+t*2+.13,.314,.144,trim,mod(surround,.809),.018,0)
            S.block(0,-.003,-.179,w+t*2-.005,.17,.086,trim,mod(surround,.668),.016,0)
        if transom:
            S.block(0,.079,h*transom,w+.044,.223,min(.151,w*.14),trim,surround,.017,0)
            S.block(0,-.027,h*transom+.046,w+.045,.083,.045,trim,mod(surround,.888),.012,0)
        if mullion:
            S.block(0,.073,h*.5,.146,.221,h+.036,trim,surround,.019)
            S.block(0,-.032,h*.5,.071,.061,h+.04,trim,mod(surround,.928),.009)
        if h>1.3:
            for t in ((.285,.808) if transom else (.325,.665)):
                S.block(0,recess-.015,t*h,w,.019,.018,'iron',0x2F3438)


def eaves(S,x0,x1,y,z,col=1.,depth=.22):
    S.block((x0+x1)*.5,y-.029,z-.13,x1-x0,depth,.209,'mineral',col,.016,0)
    S.block((x0+x1)*.5,y-.08,z-.045,x1-x0,depth+.096,.097,'mineral',mod(col,.89),.013,0)
    if not S.low:
        S.block((x0+x1)*.5,y-.007,z-.271,x1-x0,.125,.095,'mineral',mod(col,.77),.011,0)


def arched_light(S,x,y,z,w,h,top,frame,glass=0x2F393D,stones=9,depth=.17):
    """Round or pointed arched glazing in front of a recessed blind opening.

    z = sill, h = spring height above sill, top = arch rise.
    """
    steps=5 if S.low else stones
    path=[(x-w/2,z)]+[(x+dx,z+h+dz) for dx,dz in lancet(w*.5,top,steps)]+[(x+w/2,z)]
    S.prism(path,y-.038,y+.025,'glass',glass,1)
    if S.low: return
    arch=.15 if w>.9 else .102
    for side in (-1,1):
        S.block(x+side*(w+arch)*.5,y-depth*.44,z+h*.5,arch,depth,h+.04,'mineral',frame,.013)
    archivolt(S,x,y-depth*.44,z+h,w,top,arch,depth,'mineral',frame,stones,.012)
    S.block(x,y-depth*.62,z-.066,w+arch*2+.138,depth*1.61,.14,'mineral',mod(frame,.83),.016,0)
    for step in np.arange(.36,h,.493):
        S.block(x,y-.05,z+step,w,.027,.025,'iron',0x3D4548)


def frieze(S,x,y,z,w,d,mat,col):
    """Projecting double-stepped limestone corbel, sculpted in section."""
    shape=[(.07,0),(.07,1.046),(-d,1.046),(-d,.915),(-.888*d,.84),
           (-.855*d,.756),(-.861*d,.672),(-.702*d,.585),(-.673*d,.477),
           (-.699*d,.42),(-.48*d,.351),(-.446*d,.225),(-.45*d,.163),
           (-.29*d,.093),(-.231*d,0)]
    S.prism([(a+y,b+z) for a,b in shape],x-w*.5,x+w*.5,mat,col,0,
            vary=lambda px,py,pz:.6+.4*min(1.,(pz-z)/1.07))
    # The château's crossbow-shaped decorative notch appears once per tooth.
    if not S.low:
        for side in (-1,1):
            S.beam((x+side*w*.431,y-d-.016,z+1.027),(x,y-d-.012,z+1.197),.045,mat,
                   mod(col,1.16),.05)


def spire_cross(S,x,y,z,height=1.84,col=0x555C5B):
    """Wrought-iron roof finial, central knop, arms and small fleurons."""
    S.lathe(x,y,[(z-.124,.154),(z+.091,.163),(z+.17,.077),(z+height-.08,.018),(z+height,.006)],
            'iron',col,8)
    if S.low: return
    for level in (.205,.51):
        h=z+height*level
        S.lathe(x,y,[(h-.091,.051),(h-.022,.106),(h+.051,.091),(h+.093,.046)],'iron',col,8)
        for a,b in ((1.,0.),(0.,1.)):
            r=height*(.18 if level<.4 else .122)
            S.beam((x-a*r,y-b*r,h),(x+a*r,y+b*r,h),.037,'iron',col)
            for side in (-1,1):
                xx,yy=x+a*side*r,y+b*side*r
                S.lathe(xx,yy,[(h-.044,.014),(h+.031,.053),(h+.127,.007)],'iron',col,6)
                S.beam((x+.45*a*side*r,y+.45*b*side*r,h),(xx,yy,h+.09),.021,'iron',col)
