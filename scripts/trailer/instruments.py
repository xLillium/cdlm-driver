"""Download the specific CC0 instruments used by the score, with git blob verification."""
from pathlib import Path
import concurrent.futures, hashlib, subprocess, json, re, urllib.parse
from urllib.request import urlopen
root=Path('artifacts/tmp/rive-film')
dest=root/'instruments'
revision='440300901dfe9275fd84e0b7763af1f8443ae62e'

def instrument(path):
    if not path.endswith('.wav'):return
    f=path.split('/')[-1]
    if path.startswith('Keys/Upright Piano/') and re.search(r'dyn[12]_rr1_0(0[68]|[12][02468]|3[02])',f):return 'piano'
    if path.startswith('Strings/Cello Section/spic/') and '_v2' in f:return 'cshort'
    if path.startswith('Strings/Cello Section/susvib/') and '_v3' in f:return 'cello'
    if path.startswith('Strings/Violin Section/susVib/') and '_v2' in f:return 'violin'
    if path.startswith('Strings/Violin Section/Spic/') and '_v2' in f:return 'vshort'
    if path.startswith('Brass/F Horn/sus/') and '_v3' in f:return 'horn'
    if path.startswith('Brass/Tenor Trombone/sus/') and '_v3' in f:return 'brass'
    if path.startswith('VSCO 1 Percussion/') and f[:-4] in ['bdrum3_fff_1','bdrum3_mp_1',
        'EthnicLargeMallet_hit_ff_1','EthnicLargeMallet_hit_ff_2','EthnicLargeMallet_hit_mf_1',
        'snare3_click_1','snare3_f_1','snare3_f_2','snare3_fff_1','snare3_rimshot_ff_1',
        'tenor_fff_1','tenor_ff_2','tenor_f_2','susp_hit_hardmall_mf','susp_hit_hardmall_fff',
        'susp_FX_scrape_1','crash_hit_ff_loose','crash_hit_mp_loose','crash_hit_pp_loose']:return 'drums'

def fetch(item):
    path=item['path']
    file=dest/instrument(path)/path.split('/')[-1]
    file.parent.mkdir(exist_ok=True,parents=True)
    if not file.exists():
        url='https://raw.githubusercontent.com/sgossner/VSCO-2-CE/'+revision+'/'+urllib.parse.quote(path)
        subprocess.run(['curl.exe','--retry','3','--max-time','70','-sSfL',url,'-o',str(file)],check=True)
    sha=hashlib.sha1(b'blob '+str(item['size']).encode()+b'\0'+file.read_bytes()).hexdigest()
    if sha!=item['sha']:raise ValueError(path)
    return item['size']

if __name__=='__main__':
    dest.mkdir(exist_ok=True,parents=True)
    index=root/'lib.json'
    if not index.exists():
        url='https://api.github.com/repos/sgossner/VSCO-2-CE/git/trees/'+revision+'?recursive=1'
        index.write_bytes(urlopen(url).read())
    tree=json.loads(index.read_bytes())
    assert tree['sha']==revision
    items=[x for x in tree['tree'] if instrument(x['path'])]
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        print(len(items),'instruments',sum(pool.map(fetch,items))//1000000,'MB verified')
