"""Made-to-measure coats, hardware and footwear for the Langeais workshop."""
from vehicle_tools import *
from vehicle_coachwork import StationLine
from vehicle_tailor import refine

def fitted(person,widths):
    w,k=person.w,person.kind
    profile=StationLine(widths)
    def front(z,y=0,d=.004,back=False):
        x,_,rx,ry=profile(z)
        fac=(1-clamp(abs(y)/ry)**(2/.76))**(.76/2)
        return (x+(1 if back else -1)*(rx*fac+d),y,z)
    def seam(points,shade='Trim',r=.00178):
        w.pipe('Topstitch',points,r,shade,5)
    def stripe(a,b,z0,z1,shade,d=.005,back=False):
        rows=[]
        for z in steps(max(3,round((z1-z0)/.011)),z0,z1):
            rows.append([front(z,mix(a,b,t),d,back) for t in (0,.5,1)])
        w.grid('Insert',rows,shade,invert=b<a)
    def patch(x,y,width,height,material='Coat'):
        x0,x1=x-height*.5,x+height*.5
        a,b=y-width*.5,y+width*.5
        stripe(a,b,x0,x1,material,.0053)
        stripe(a-.002,b+.002,x1-.031,x1+.003,'Trim',.0074)
        w.disc('Pocket stud',front(x1-.016,y,.0091),(-1,0,0),.0053,.0021,'Stud',10,0)
        seam([front(z,a,.0064) for z in steps(6,x0,x1)]+
             [front(x1,u,.0064) for u in steps(5,a,b)[1:]]+
             [front(z,b,.0064) for z in steps(6,x1,x0)[1:]]+
             [front(x0,u,.0064) for u in steps(5,b,a)[1:]],'Trim',.00135)
    w.bind('01  |  Torso','Hips')
    if k==0:
        for s in (-1,1):
            for back in (False,True):
                seam([front(z,s*.059,.0046,back) for z in steps(36,.97,1.437)],'Trim',.0021)
                stripe(s*.085,s*.098,1.339,1.465,'Cream',.0048,back)
                for j in range(3):
                    pts=[]
                    for u in steps(5):
                        z=1.42+.009*j-.022*u
                        pts.append(front(z,s*(.105+.052*u),.005,back))
                    seam(pts,'Quilting',.00174)
            strip=[front(1.084+.044*t,s*(.093+.047*t),.0062) for t in steps(8)]
            seam(strip,'Leather',.0041)
            w.disc('Zip pull',strip[-1],(-1,0,0),.0059,.005,'Brass',9,0)
        for j in range(11):
            seam([front(1.066+.0036*j-.018*t,.077+.036*t,.004) for t in steps(3)],'Quilting',.0012)
        return
    if k!=5:
        z0=1.179 if k in (3,6) else 1.091
        for s in (-1,1):
            inset=[]
            lapel=[]
            for z in steps(27,z0,1.476):
                t=ease((z-z0)/(1.46-z0))
                y=s*mix(.004,.064,t)
                edge=y+s*mix(.004,.023 if k in (1,3) else .017,t)
                inset.append([front(z,u*y,.0052) for u in (0,.33,.667,1)])
                if k in (1,3) or z<1.416:
                    lapel.append([front(z,mix(y,edge,u),.0077+.0051*sin(pi*u)) for u in (0,.5,1)])
            w.grid('Shirt',inset,'Shirt',invert=s<0)
            w.grid('Rever',lapel,'Trim',invert=s<0)
            seam([p[0] for p in lapel],'Trim',.0022)
            seam([p[2] for p in lapel],'Coat',.0021)
            if k in (1,3):
                w.grid('Point collar',[
                    [front(z,s*a,d) for a,d in ((u,.014),(v,.018))]
                    for z,u,v in [(1.372,.076,.079),(1.398,.062,.091),
                       (1.43,.055,.098),(1.46,.049,.088),(1.479,.041,.067)]],'Coat')
        if k in (1,3,6):
            for z in steps(3,.994,z0-.01):
                w.disc('Horn button',front(z,0,.0078),(-1,0,0),.0064,.004,'Stud',10,0)
    if k in (1,3):
        for s in (-1,1):
            patch(1.299,s*.086,.073,.078)
            stripe(s*.107,s*.112,1.132,1.302,'Trim',.0049)
            stripe(s*.081,s*.085,1.142,1.407,'Trim',.0047,True)
            seam([front(1.361-.027*t,s*.153*t,.006,True) for t in steps(8)],'Trim',.002)
        if k==1:
            for s in (-1,1):
                # Backpack straps rest on the jacket surface and wrap its crest.
                pts=[front(z,s*y,.0174) for z,y in [
                   (1.126,.134),(1.178,.121),(1.232,.119),(1.288,.114),(1.333,.111),
                   (1.375,.119),(1.406,.118),(1.441,.116),(1.455,.114)]]
                pts += [(-.052,s*.114,1.471),(.002,s*.114,1.482),(.055,s*.115,1.472),
                        (.081,s*.113,1.455),(.127,s*.104,1.391)]
                pts=curve(pts,2)
                w.grid('Webbing',[[(x,y+offset,z) for offset in (-.014,.014)] for x,y,z in pts],'Bag')
                for t in (-1,1):
                    seam([(x,y+t*.014,z) for x,y,z in pts],'Strap',.0023)
                for z in (1.218,1.25):
                    w.box('Adjuster',front(z,s*.12,.021),(.007,.036,.008),'Stud',.001,seg=1)
    if k in (2,4,6):
        w.bind('02  |  Collar','Neck')
        # Loose, asymmetrical loop with a knitted turn and a folded tail.
        rows=[]
        for t in steps(12):
            row=[]
            for a in angles(31):
                r=.087+.016*sin(pi*t)+.004*cos(5.5*pi*t+.43*sin(2*a))+.0021*cos(7*a+.39)
                x=-.009-.029*(1-t)-r*cos(a)
                z=1.429+.072*t-.019*cos(a+.62)*sin(t*pi)+.0074*sin(a-.55)
                row.append((x,1.056*r*sin(a),z))
            rows.append(row)
        w.grid('Knit scarf',rows,'Scarf',True)
        w.pipe('Selvedge',rows[1],.0017,'Trim',4,True)
        w.bind('01  |  Torso','Hips')
        ends=[]
        for z in steps(16,1.238,1.451):
            a=ease((z-1.238)/.213)
            y=mix(.029,-.027,a)
            ends.append([front(z,y+u*.046,.0166+.0047*cos(2*pi*u+.94*a)) for u in steps(7,-1,1)])
        w.grid('Tail',ends,'Scarf')
        for row in ends[1:4:2]:
            seam([(x-.002,y,z) for x,y,z in row],'Stitch',.0014)
        for i in range(9):
            x,y,z=ends[0][i%8]
            seam([(x,y,z),(x-.002,y+.001,z-.018-.006*sin(i))],'Scarf',.00155)
        if k==6:
            for z in steps(8,1.046,1.37):
                seam([front(z+.006*sin(13*y),y,.0048,True) for y in steps(12,-.151,.151)],'Trim',.00175)
    if k==5:
        w.bind('01  |  Torso','Hips')
        hood=[]
        for t in steps(9):
            row=[]
            for a in angles(32):
                r=.063+.082*sin(pi*t*.91)+.0035*cos(7*a+4*t)
                x=.019+.046*t+r*cos(a)
                z=1.442+.047*t-.081*t*max(0,cos(a))
                row.append((x,r*sin(a),z))
            hood.append(row)
        w.grid('Sweatshirt hood',hood,'Coat',True)
        w.pipe('Hood welt',hood[-1],.0042,'Trim',6,True)
        for s in (-1,1):
            pts=[front(z,s*(.037+.011*sin(9*z+s)),.008) for z in steps(12,1.288+.015*s,1.452)]
            seam(pts,'Lace',.0029)
            w.disc('Cord aglet',pts[0],(0,0,1),.0037,.016,'Stud',8,0)
        stripe(-.109,.109,1.011,1.161,'Coat',.0097)
        for s in (-1,1):
            seam([front(z,s*mix(.111,.078,ease((z-1.034)/.116)),.013) for z in steps(10,1.038,1.154)],'Trim',.0036)
    if k in (2,4):
        for s in (-1,1):
            seam([front(z,s*.071,.0036,True) for z in steps(21,1.011,1.43)],'Trim',.0017)
            if k==2:
                for z in (1.092,1.171,1.248):
                    w.disc('Double breast',front(z,s*.052,.0074),(-1,0,0),.0092,.0041,'Leather',10,0)
        if k==2:
            w.box('Belt buckle',front(1.039,0,.009),(.009,.051,.035),'Jewellery' if 'Jewellery' in w.materials else 'Stud',.002)
    w.bind('01  |  Torso','Hips')
    for s in (-1,1):
        if k==5:continue
        pts=[front(1.008+.102*t,s*(.08+.041*t),.006) for t in steps(8)]
        seam(pts,'Trim',.0053)
        seam([(x-.002,y+.002*s,z+.002) for x,y,z in pts],'Coat',.0021)

def shoes(person,s):
    w,k=person.w,person.kind
    athletic=k in (0,1,4,5)
    sole='Shirt' if k in (1,4,5) else 'Sole'
    edge='Heel' if k in (2,3) else 'Trim'
    ankle=.151 if k in (0,2,6) else .121
    last=StationLine([
      (-.178,.001,.031),(-.172,.028,.043),(-.154,.044,.055),(-.13,.052,.061),
      (-.103,.055,.068),(-.087,.054,.077),(-.072,.053,.092),(-.058,.052,.109),
      (-.043,.05,ankle-.004),(-.021,.048,ankle),(.005,.047,ankle-.006),
      (.041,.046,ankle-.009),(.065,.04,ankle-.008),(.077,.031,ankle-.012),
      (.085,.016,ankle-.019),(.086,.003,.067)])
    def p(x,t,lift=0):
        width,h=last(x)
        return (x,s*(.099+t*(width+lift)),.024+(h-.024)*(1-abs(t)**3)**.5+lift)
    def seam(points,shade='Trim',r=.0014):
        w.pipe('Edge',points,r,shade,4)
    xs=sorted(set(last.x)|set(steps(19,-.178,.086)))
    outline=[(x,sign) for sign in (-1,1) for x in (xs if sign<0 else xs[::-1])]
    def ring(z,d):
        return [(x,s*(.099+sg*(last(x)[0]+d)),z+.009*ease((-x-.14)/.039))
                for x,sg in outline]
    a,b,c,d=ring(.002,-.0012),ring(.007,.0008),ring(.024,.0017),ring(.029,.0004)
    w.patch('Tread',a,'Sole')
    w.grid('Outsole',[a,b],'Sole',True)
    w.grid('Midsole',[b,c,d],sole,True)
    w.pipe('Welt',ring(.026,.0019),.0014,edge,4,True)
    shape=[-.999,-.973,-.897,-.738,-.52,-.274,0,.274,.52,.738,.897,.973,.999]
    w.grid('Vamp',[[p(x,t) for t in shape] for x in xs],'Shoe',invert=s<0)
    w.grid('Tongue',[[p(x,t,.0023) for t in (-.441,0,.441)]
                   for x in steps(10,-.119,-.039)],'Leather' if k==0 else 'Shoe')
    seam([p(-.131-.005*t*t,t,.0011) for t in steps(11,-.997,.997)],'Trim' if athletic else 'Eyelet')
    for v in (-1,1):
        seam([p(x,v*.986,.0011) for x in steps(7,-.034,.066)],edge)
        seam([p(-.118+.064*t,v*(.578+.178*t),.00168) for t in steps(8)],'Eyelet')
        for j in range(4):
            x=-.106+j*.014
            w.disc('Eyelet',p(x,.509*v,.0022),(0,s*v*.31,1),.0035,.0014,'Eyelet',7,0)
            line=[p(x+.012*t,v*(.51-1.02*t),.0038+.00057*v) for t in steps(5)]
            seam(line,'Lace' if athletic else 'Sole',.00174)
    if athletic:
        seam([p(x,t,.0031) for x,t in [(-.106,.958),(-.071,.914),(-.038,.763),(.003,.981),(.046,.912)]],
               'Cream' if k!=4 else 'Strap',.0028)
    else:
        seam([p(.032+.005*t,t,.002) for t in steps(12,-.971,.975)],'Heel')
    w.box('Heel reinforcement',(.078,s*.099,.057),(.011,.051,.059),edge,.004,seg=1)
    if k==0:
        for j in range(2):
            w.grid('Strap',[[p(x,t,.0044) for t in steps(9,-.976,.976)]
                for x in (-.081+.032*j,-.065+.032*j)],'Trim',invert=s<0)
