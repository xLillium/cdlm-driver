"""Local contrast along the rail shadows in the frozen at335dusk capture.
Only valid for the registered 1920x1080 bridge frame. Reports RMS luma
variation in a spatial frequency band, not an overall quality metric."""
from pathlib import Path
import cv2 as cv
import sys
import numpy as np
src=Path('qa/tmp')
def deck(k):
    im=cv.imread(str(src/k/'at335dusk.png'),0).astype(float)
    assert im.shape==(1080,1920)
    x=np.arange(370,490)
    profile=np.array([im[y+np.rint((x-430)*.36).astype(int),x].mean() for y in range(850,965)])
    # Shaded strip past the main diagonal brace. Project luminance along
    # the railing shadows and select spatial periods from 12 to 28 px.
    window=np.hanning(len(profile))
    spectrum=np.fft.rfft(window*(profile-profile.mean()))
    freq=np.fft.rfftfreq(len(profile))
    band=(freq>=1/28)&(freq<=1/12)
    return round(float(np.sqrt(2*(np.abs(spectrum[band])**2).sum()/len(profile)/(window**2).sum())),3)

if __name__=='__main__':
    for folder in sys.argv[1:]:
        print(folder,deck(folder))
