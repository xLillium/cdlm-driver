"""Rebuild all twelve sites in a clean temporary folder and compare GLBs.

Use the project Python. Supply --blender PATH to override the local executable.
The check copies the procedural texture tiles and the small draped-ground crop.
It reads no other generated meshes or site-specific inputs until comparison.
"""
import argparse,json,shutil,subprocess,tempfile
from hashlib import sha256
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
QA=ROOT/'qa'/'landmarks'
SOURCES=ROOT/'blender_src'
MESHES=ROOT/'public'/'assets'
PROGRAMS=('landmark_bridge','landmark_approach','landmark_chateau',
          'landmark_jardins','landmark_eglise','landmark_gare',
          'landmark_mairie','landmark_saint_laurent',
          'landmarks_school','landmarks_sports')


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def check(blender):
    report={'assets':{},'differences':[]}
    with tempfile.TemporaryDirectory(dir=QA,prefix='verify-scenes-')as tmp:
        base=Path(tmp)
        local=base/'blender_src'
        notes=base/'qa'/'landmarks'
        local.mkdir()
        notes.mkdir(parents=True)
        for file in SOURCES.glob('landmark*.py'):
            shutil.copyfile(file,local/file.name)
        tiles=base/'blender_out'/'landmark_textures'
        tiles.mkdir(parents=True)
        source=ROOT/'blender_out'/'landmark_textures'
        for file in source.iterdir():
            if file.is_file()and file.stem.endswith(('-color','-normal','-orm')):
                shutil.copyfile(file,tiles/file.name)
        shutil.copyfile(QA/'landmark_moat_grade.npy',notes/'landmark_moat_grade.npy')
        for script in PROGRAMS:
            print('Checking',script,flush=True)
            args=[blender,'-b','--factory-startup','--python-exit-code','1','-t','4',
                  '--python',str(local/(script+'.py')),'--']
            result=subprocess.run(args,cwd=base,capture_output=True,encoding='utf8',errors='replace')
            if result.returncode:
                raise RuntimeError(result.stdout[-1900:]+'\n'+result.stderr[-1100:])
            if 'blender' not in report:
                report['blender']=next((s for s in result.stdout.splitlines()if s.startswith('Blender 5.')),'unknown')
        release=base/'public'/'assets'
        for mesh in sorted(release.glob('landmark_*.glb')):
            actual=digest(mesh)
            output=MESHES/mesh.name
            packaged=digest(output)if output.is_file()else None
            info=json.loads((notes/(mesh.stem+'.json')).read_bytes())
            row={'sha256':actual,'triangles':info['triangles'],'bytes':mesh.stat().st_size}
            if actual!=packaged:
                row['existingSha256']=packaged
                report['differences'].append(mesh.name)
            report['assets'][mesh.name]=row
            print(mesh.name,'matched'if actual==packaged else 'changed',flush=True)
    (QA/'landmark_rebuild.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    assert len(report['assets'])==24 and not report['differences'],report['differences']


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--blender',default='C:/Users/OG/tools/blender/blender.exe')
    check(args.parse_args().blender)
