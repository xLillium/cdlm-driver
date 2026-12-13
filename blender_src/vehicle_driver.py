"""Hand-built Touraine race suit, helmet, articulated sleeves and curved gloves.

The exported driver has independent rigid sections. Both arms are solved
analytically each frame. The .blend opens in a representative seated pose.
"""
import sys, math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from vehicle_tools import *


def add_helmet(w,origin):
    helmet_rows = [
        (-.11,-.043,.061,.062),(-.106,-.028,.105,.082),(-.092,-.021,.12,.091),
        (-.068,-.011,.126,.099),(-.044,-.004,.126,.105),(-.018,0,.128,.109),
        (.018,.004,.127,.11),(.046,.008,.12,.107),(.074,.01,.106,.097),
        (.099,.012,.084,.08),(.117,.014,.059,.054),(.125,.016,.028,.027),(.127,.016,.002,.002)]
    def shape(row, a, off=0):
        z,x,rx,ry = row
        return origin+V((x-(rx+off)*power(cos(a),.84),(ry+off)*power(sin(a),.84),z))
    w.grid('Composite shell',[[shape(row,a) for a in angles(40)] for row in helmet_rows],'Lacquer',True)
    for side in (-1,1):
        for t0,t1,mat in [(.008,.102,'PaintedStripe'),(.117,.14,'Brass')]:
            section_pts = []
            for q in steps(4,t0,t1):
                section_pts.append([shape(row,side*q,.0013) for row in helmet_rows[:12]]+
                    [origin+V((.016,side*.003,.1283))]+[shape(row,pi-side*q,.0013) for row in helmet_rows[-2:1:-1]])
            w.grid('Twin longitudinal tape',section_pts,mat,invert=side<0)
    # Continuous convex visor with rubber bezel, hinge bolts and tear-off tabs.
    def visor(t,v):
        a = 1.16*t
        z = mix(-.034+.015*t*t, .052-.009*t*t, v)
        return origin+V((.001-(.135+.004*sin(pi*v))*power(cos(a),.85),
                         (.115+.004*sin(pi*v))*power(sin(a),.85), z))
    w.grid('Mirrored visor',[[visor(t,v) for t in steps(22,-1,1)] for v in steps(6)],'Visor')
    for v in (0,1):
        w.pipe('Double-lip visor seal',[visor(t,v) for t in steps(24,-1,1)],.0046,'Rubber')
    for s in (-1,1):
        for radius,material,depth in [(.025,'Rubber',.106),(.021,'Brass',.111),(.014,'Leather',.113),(.008,'Stud',.116)]:
            w.disc('Visor hinge',origin+V((-.027,s*depth,.008)),(0,s,0),radius,.004,material,16,.0008)
        for i in range(3):
            w.pipe('Chin vent',[origin+V((-.137+i*.001,s*.028,-.078+.008*i)),
                        origin+V((-.124+i*.002,s*.06,-.068+.008*i))],.0024,'Rubber',4)
        w.pipe('Helmet jawline',[shape(helmet_rows[2],s*a,.001) for a in steps(16,.05,pi)],.003,'PaintedStripe')
        w.pipe('Reflective brow',[visor(s*t,.9) for t in steps(9,.41,.91)],.0011,'Brass',4)
    w.pipe('Helmet base roll',[shape(helmet_rows[1],t) for t in angles(36)],.006,'Rubber',6,True)
    for i in (-1,1):
        w.egg('Venturi intake',origin+V((-.043,.043*i,.107)),(.03,.012,.007),'Rubber',10,5,(0,.28,0))


def build():
    w = Forge('Touraine | Équipage', driver=True)
    colors = {
        'Suit':0x18272C, 'Quilting':0x25383C, 'Leather':0x11181C,
        'Webbing':0xC39353, 'Cream':0xF5E9C9, 'Trim':0x207980,
        'Contrast':0xA94C22, 'Rubber':0x0C1217, 'Stud':0x9CABB0,
    }
    w.paint('VertexTextile',0xFFFFFF,.045,.58)
    for k,color in colors.items():
        w.paint(k,color,0,.62,compact='VertexTextile')
    w.paint('Lacquer',0xEADDBB,.21,.23,.55)
    w.paint('Visor',0x153941,.85,.11,.44)
    w.paint('PaintedStripe',0x086766,.4,.28,.28)
    w.paint('Brass',0xCE9347,.75,.22)

    def ribbon(name,pts,delta,material):
        return w.grid(name,[pts,[V(p)+V(delta) for p in pts]],material)

    def section(name, rows, material, sides=18, shape=.76):
        return w.grid(name,[[(x+dx,y+dy,z) for dx,dy in oval(sides,rx,ry,shape)]
                            for z,x,y,rx,ry in rows],material,True,invert=True)

    w.pivot('Suit',(0,0,0))
    w.bind('01  |  Nomex and harness','Suit')
    section('Quilted flight suit',[
        (.005,0,0,.063,.113),(.028,0,0,.091,.133),(.068,.008,0,.105,.15),
        (.105,.019,0,.101,.145),(.15,.032,0,.094,.131),(.20,.049,0,.095,.134),
        (.24,.059,0,.102,.136),(.28,.071,0,.114,.146),(.32,.08,0,.112,.156),
        (.35,.089,0,.10,.176),(.38,.095,0,.088,.181),(.402,.096,0,.07,.155),
        (.419,.098,0,.064,.097),(.429,.098,0,.061,.061),
    ],'Suit',24)
    for s in (-1,1):
        # Seated thighs, bent knees, shins and driving shoes.
        w.egg('Pleated thigh',(-.129,s*.086,.07),(.209,.069,.073),'Suit',16,8,(0,.145,s*-.032),.81)
        w.egg('Kneepad',(-.31,s*.086,.083),(.096,.071,.074),'Quilting',14,7,(0,.27,0),.9)
        w.pipe('Trouser welt',curve([(-.012,s*.15,.057),(-.205,s*.15,.084),(-.324,s*.14,.095)]),.004,'Trim')
        w.egg('Lower leg',(-.394,s*.086,-.041),(.084,.057,.168),'Suit',16,8,(0,.52,0),.8)
        w.egg('Driving shoe',(-.509,s*.085,-.156),(.117,.056,.061),'Leather',16,8,(0,.38,0),.75)
        w.pipe('Ankle cuff',[(-.447,s*.086,-.136),(-.453,s*.086,-.151)],.064,'Trim',12)
        # Multi-point belt with overlaid piping and keeper.
        strap = curve([(-.089,s*.033,.104),(-.067,s*.058,.178),(-.047,s*.074,.269),
                       (-.013,s*.089,.354),(.018,s*.098,.40),(.076,s*.1,.426),
                       (.13,s*.103,.406),(.16,s*.105,.334)],3)
        ribbon('Shoulder belt', [p+V((0,-.021,0)) for p in strap],(0,.042,0),'Webbing')
        for side in (-1,1):
            w.pipe('Edge stitch',[p+V((-.001,.018*side,.001)) for p in strap],.0014,'Cream',4)
        w.box('Strap keeper',(-.028,s*.083,.331),(.009,.051,.056),'Leather',.004,(0,.423,0))
        for j in range(3):
            w.box('Keeper badge',(-.035+.003*j,s*.083,.322+.008*j),(.002,.032,.005),'Cream' if j==1 else 'Trim',.0007,(0,.36,0),1)
        w.pipe('Waist belt',[(-.087,s*.016,.105),(-.075,s*.09,.109),(-.023,s*.149,.114),(.05,s*.14,.115)],.021,'Webbing',6)
    w.pipe('Zipper',curve([(-.083,0,.108),(-.046,0,.2),(-.046,0,.276),(-.012,0,.358),(.029,0,.412)]),.003,'Stud')
    w.disc('Safety catch',(-.097,0,.1),(1,0,0),.038,.018,'Leather')
    w.disc('Release',(-.108,0,.1),(1,0,0),.025,.01,'Contrast',12,.003)
    section('Fireproof collar',[(.401,.092,0,.078,.079),(.43,.095,0,.068,.07),(.457,.095,0,.06,.062)],'Rubber')
    w.pivot('Helmet',(.077,0,.544),'Suit')
    w.bind('02  |  Peinture de casque','Helmet')
    add_helmet(w,V((.077,0,.544)))

    # Sleeve meshes point up in rest coordinates. Scale only their longitudinal
    # axis during the IK solve. This keeps both cuffs round at full lock.
    for s,suffix in ((-1,'L'),(1,'R')):
        for upper in (True,False):
            name = ('Upper' if upper else 'Fore') + suffix
            w.pivot(name,(0,0,0))
            w.bind('03  |  Manches '+suffix,name)
            rows = [(0,.04),(.012,.063),(.028,.07),(.059,.068),(.093,.063),(.132,.06),
                    (.174,.055),(.198,.057),(.218,.052),(.238,.045)] if upper else [
                    (-.012,.045),(.001,.054),(.035,.056),(.084,.052),(.132,.045),
                    (.15,.047),(.163,.041),(.183,.042),(.201,.037),(.23,.034),(.245,.03)]
            section('Race suit sleeve',[(z,0,0,r,.96*r) for z,r in rows],'Suit',14,.93)
            for a in (-.58,.58):
                w.pipe('Rolled seam',[(r*.99*cos(a),s*r*.97*sin(a),z) for z,r in rows],.0022,'Trim',4)
            if upper:
                w.egg('Shoulder',(0,0,.006),(.064,.062,.059),'Suit',14,7)
                w.ring('Service stripe',(0,0,.106),(0,0,1),.061,.0044,'Cream',16,4)
                w.ring('Service piping',(0,0,.118),(0,0,1),.06,.0025,'Trim',16,4)
                w.egg('Joint gusset',(0,0,.23),(.047,.048,.045),'Quilting',12,6)
            else:
                for z,rad,color in [(.158,.045,'Quilting'),(.181,.044,'Trim'),(.2,.041,'Cream'),(.208,.039,'Leather')]:
                    w.ring('Glove cuff',(0,0,z),(0,0,1),rad,.004,color,18,4)
                section('Gauntlet',[(.189,0,0,.044,.044),(.212,0,0,.041,.04),(.246,0,0,.035,.035)],'Leather',14)
                w.box('Wrist tag',(.042,0,.215),(.004,.045,.023),'Webbing',.002)
                w.pipe('Badge chevron',[(.045,-.012,.22),(.045,0,.21),(.045,.012,.22)],.002,'Suit',5)
        w.pivot('Grip'+suffix,(0,0,0))
        w.bind('04  |  Gants '+suffix,'Grip'+suffix)
        # The origin sits on the rim centreline. Fingers sweep around the
        # outside of the leather while the thumb returns on the inside.
        w.egg('Palm',(.028,s*.01,.002),(.023,.037,.048),'Leather',16,8,(0,.3,0),.76)
        w.egg('Padded back',(.044,s*.011,-.004),(.014,.032,.037),'Quilting',16,8,(0,.22,0),.8)
        w.egg('Glove cuff',(.057,s*.016,-.024),(.031,.035,.032),'Leather',14,7,(0,.4,0),.8)
        for i in range(4):
            h = .033-i*.020
            reach = 1-abs(i-1)*.063
            finger = curve([(.029,s*.018,h),(.013,s*.029,h+.001),(-.009,s*.026,h),
                            (-.022*reach,s*.008,h-.001),(-.021*reach,-s*.008,h-.003)],3)
            w.pipe('Curled finger',finger,.011-i*.00047,'Leather',8)
            w.egg('Finger tip',finger[-1],(.010,.01,.009),'Leather',10,5)
            w.pipe('Piped finger seam',[(p.x+.001,p.y+s*.008,p.z+.004) for p in finger[:8]],.0014,'Cream',4)
            w.egg('Knuckle',(.035,s*.026,h),(.009,.01,.009),'Quilting',10,5)
        w.pipe('Thumb',curve([(.035,-s*.007,.013),(.023,-s*.019,.038),
                             (.007,-s*.024,.044),(-.013,-s*.018,.047)]),.014,'Leather',8)
        w.egg('Thumb tip',(-.013,-s*.018,.047),(.013,.012,.013),'Leather',10,5)
        w.pipe('Thumb welt',[(.042,-s*.019,.015),(.026,-s*.032,.038),(.004,-s*.033,.042)],.0017,'Trim',4)
        w.pipe('Embroidered insignia',[(.057,s*.028,.014),(.06,s*.011,-.003),(.057,-s*.006,.014)],.003,'Webbing',6)
    w.export('vehicle_driver')

    # Assemble an editable preview, with the same pivot lengths as the IK rig.
    for s,suffix in ((-1,'L'),(1,'R')):
        shoulder = V((.095,s*.173,.361))
        joint = V((-.025,s*.211,.168))
        wrist = V((-.20,s*.174,.291))
        grip = V((-.254,s*.159,.295))
        for name,a,b,length in [('Upper',shoulder,joint,.234),('Fore',joint,wrist,.244)]:
            ob = w.pivots[name+suffix]
            ob.location = a
            ob.rotation_mode = 'QUATERNION'
            ob.rotation_quaternion = (b-a).to_track_quat('Z','Y')
            ob.scale.z = (b-a).length/length
        w.pivots['Grip'+suffix].location = grip
        w.pivots['Grip'+suffix].rotation_euler.y = -.34
    w.save('vehicle_driver',(-.05,0,.32),(-5,-4,2),1.4)

if __name__ == '__main__':
    build()
