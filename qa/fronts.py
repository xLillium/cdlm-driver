"""Rectified photographs for studying only. Output stays under qa/tmp."""
from photos import *
from photowalk import gambetta
def run():
    rows=entries();names=[k for k,_ in gambetta() if k in rows]
    for i in range(0,len(names),4):
        keys=[]
        for k in names[i:i+4]:
            a=rows[k]['x']
            az=348 if a<72 else 353 if a<135 else 344
            keys.extend([[k,az,12,100],[k,az-180,12,100]])
        sheet(keys,f'g{i}',2,614,328)
    print('views',len(names))
if __name__=='__main__':run()
