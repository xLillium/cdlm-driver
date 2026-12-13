"""Join companion geometry to the simulation using the exported transforms."""
from geo import *
def extend(world):
    if not WIDE:return
    def merge(name,path):
        if path.is_file():
            value=json.loads(path.read_bytes())
            world[name]=value
            print(name, {k:len(v) for k,v in value.items() if isinstance(v,list)})
    merge('enclosures',WORK/'enclosures.json')
    merge('terraces',ROOT/'blender_src/terrasses_objects.json')

if __name__=='__main__':
    file=OUT/'world.json.gz'
    world=json.loads(gzip.decompress(file.read_bytes()))
    extend(world)
    zipdata(file,world)
