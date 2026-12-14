"""Join companion geometry to the simulation using the exported transforms."""
from geo import *
import quartiers,stationnement
def extend(world):
    if not WIDE:return
    def merge(name,path):
        if path.is_file():
            value=json.loads(path.read_bytes())
            world[name]=value
            print(name, {k:len(v) for k,v in value.items() if isinstance(v,list)})
    # Use the same lidar-confirmed trunks for driving, walking and rendering.
    registry=WORK/'wood.json'
    if registry.is_file():
        world['trees']=json.loads(registry.read_bytes())
        world['woodland']=2
        print('Reconciled crowns',len(world['trees']))
    merge('enclosures',WORK/'enclosures.json')
    merge('terraces',ROOT/'blender_src/terrasses_objects.json')
    quartiers.integrate(world)
    world["parked"]=stationnement.parked()

if __name__=='__main__':
    file=OUT/'world.json.gz'
    world=json.loads(gzip.decompress(file.read_bytes()))
    extend(world)
    zipdata(file,world)
