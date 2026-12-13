"""Rebake the original tiles in isolation. Leave the packaged files intact."""
import json,sys,tempfile
from hashlib import sha256
from pathlib import Path
import numpy,PIL,scipy
import landmark_materials as M
import landmarks_plantings as H

QA=Path(__file__).resolve().parents[1]/'qa'/'landmarks'
QA.mkdir(parents=True,exist_ok=True)


def check():
    original=M.OUT
    assert H.DEST==original
    report={'python':sys.version.split()[0],'numpy':numpy.__version__,
            'pillow':PIL.__version__,'scipy':scipy.__version__,'files':{},'differences':[]}
    with tempfile.TemporaryDirectory(dir=QA,prefix='verify-materials-') as scratch:
        try:
            M.OUT=H.DEST=Path(scratch)
            M.bake_all()
            for item in sorted(Path(scratch).glob('*')):
                published=original/item.name
                digest=sha256(item.read_bytes()).hexdigest()
                report['files'][item.name]=digest
                if not published.is_file() or sha256(published.read_bytes()).hexdigest()!=digest:
                    report['differences'].append(item.name)
        finally:
            M.OUT=H.DEST=original
    (QA/'landmark_material_hashes.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    print('Texture files',len(report['files']),'changed',report['differences'])
    assert len(report['files'])==57 and not report['differences']


if __name__=='__main__':check()
