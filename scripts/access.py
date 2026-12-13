"""Reconcile OSM vehicle access with IGN road class along rural links.

Some real surfaced access roads through the hameaux are tagged highway=track,
including Chemin des Coutures. Check a sequence of direction-aligned IGN samples
along each way. Never extend the geometry or join non-intersecting paths.
"""
from geo import *
from scipy.spatial import cKDTree
from collections import Counter

class Access:
    def __init__(self):
        info=[];positions=[]
        for key,g,t in ign('troncon_de_route'):
            if t['etat_de_l_objet']!='En service' or t['fictif']:continue
            for line in lines(g.intersection(GUARD)):
                p=segments(line.coords,3.8)
                for a,b in zip(p,p[1:]):
                    unit=(b-a)/max(.001,np.linalg.norm(b-a))
                    positions.append((a+b)*.5)
                    info.append((key,t,unit))
        self.tree=cKDTree(positions);self.info=info
        self.records=[]
    def track(self,e,geom):
        t=e['tags']
        if t.get('vehicle') in ('no','private') or t.get('access') in ('no','private','customers') or t.get('motor_vehicle') in ('private','no','agricultural','forestry'):
            return None
        if t.get('tracktype') in ('grade3','grade4','grade5'):return None
        samples=[];keys=Counter();classes=Counter();suitable=0;names=Counter();restricted=0
        for line in lines(geom.intersection(GUARD)):
            p=segments(line.coords,6)
            samples.extend(zip(p,p[1:]))
        if not samples:return
        pos=np.array([(a+b)*.5 for a,b in samples])
        gap,idx=self.tree.query(pos,k=12,distance_upper_bound=5.1)
        for (a,b),dist,ii in zip(samples,gap,idx):
            unit=(b-a)/max(.001,np.linalg.norm(b-a))
            for d,j in zip(dist,ii):
                if not np.isfinite(d):break
                key,attrs,direction=self.info[j]
                if abs(unit@direction)<.81:continue
                kind=attrs['nature'];classes[kind]+=1
                keys[key]+=1
                if attrs['prive'] or attrs['acces_vehicule_leger']!='Libre':
                    restricted+=1;break
                if kind in ('Route à 1 chaussée','Route empierrée','Bretelle') or (kind=='Chemin' and t.get('tracktype') in ('grade2','grade1')):
                    suitable+=1
                name=attrs.get('nom_voie_ban_gauche') or attrs.get('nom_voie_ban_droite')
                if name:names[name]+=1
                break
        confidence=suitable/len(samples)
        explicit=t.get('motor_vehicle')=='yes'
        open_car=explicit or (confidence>=.64 and restricted<=max(1,len(samples)*.08))
        # Allée des Cassardières changes from stone to earth just past the
        # houses. Both the western fork and the main lane are open by IGN.
        if e['id'] in (174808379,355571897) and not restricted:open_car=True
        surf=t.get('surface','')
        paved=surf in ('asphalt','paved','concrete','concrete:plates') or not surf and t.get('tracktype')=='grade1' and classes['Route à 1 chaussée']>len(samples)*.52
        title=names.most_common(1)[0][0] if names and names.most_common(1)[0][1]>.58*len(samples) else ''
        if title:title=title[0].upper()+title[1:]
        record=dict(id=e['id'],osm=t.get('name',''),ban=title,source=list(keys),classes=dict(classes),coverage=round(confidence,3),restricted=restricted,points=len(samples),paved=paved,admitted=open_car)
        self.records.append(record)
        return record if open_car else None
    def write(self):
        dump(WORK/'track-access.json',self.records)
        print('rural vehicle links',sum(r['admitted'] for r in self.records),'of',len(self.records))
if __name__=='__main__':
    a=Access()
    for e in osm():
        if e['type']=='way' and e.get('tags',{}).get('highway')=='track':
            l=LineString([xz(q) for q in e['geometry']])
            if l.intersects(GUARD):a.track(e,l)
    a.write()
    for r in a.records:
        if r['admitted'] or r['osm'] or r['ban'] or r['id']==563278921:
            print('+' if r['admitted'] else '-',r['id'],r['osm'],r['ban'],r['coverage'],r['classes'])
