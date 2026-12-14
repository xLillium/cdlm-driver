"""Water on the RIVE's enamel. Generate periodic, linear data in millimetres.

The small caps stick to the panel. The separate, much sparser population of
merged drops leaves tapered tracks as it falls. Each layer stores two signed
slopes, area coverage and a deposition threshold premultiplied by coverage.
"""
import struct
import numpy as np
from scipy.ndimage import gaussian_filter
from geo import zipdata
from materials import TEX


def layer(rng, size, pitch, populations, running=False):
    # Work in continuous physical coordinates at two samples per output axis.
    # Take the top of intersecting caps before computing any derivatives.
    n = 2 * size
    h = np.zeros((n, n), 'f4')
    order = np.zeros_like(h)
    dx = pitch / n

    def stamp(x, y, radius, seed, tail=0):
        theta = rng.uniform(-np.pi, np.pi)
        a = rng.uniform(.87, 1.14) if not tail else rng.uniform(.78, .96)
        b = 1 / a
        path = rng.uniform(.04, .18) * tail
        spread = 1.45 * radius
        mx, my = spread + path, spread + tail
        ix = np.arange(int((x-mx) // dx), int((x+mx) // dx)+2)
        iy = np.arange(int((y-spread) // dx), int((y+my) // dx)+2)
        u = ((ix+.5) * dx - x)[None, :]
        v = ((iy+.5) * dx - y)[:, None]
        if tail:
            # Positive V points up the panel. A meandering thin remnant
            # feeds into the trailing side of the larger convex meniscus.
            t = np.clip(v / tail, 0, 1)
            u = u - path * t * (.49 * np.sin(7.7*t+theta) + .38 * np.sin(15*t))
            width = (.27 + .65 * np.exp(-v.clip(0) / (radius*1.52))) * (1-t)**.52
            track = np.sqrt(np.maximum(0, width**2 - (u / radius)**2))
        # Pin the contact line at a few irregular points, keeping a round
        # centre. Angle matters less for very small beads.
        angle = np.arctan2(v, u) + theta
        edge = 1 + .044 * np.cos(3*angle) + .026 * np.sin(5*angle+.67)
        d2 = ((u/a)**2 + (v/b)**2) / ((radius * edge)**2)
        cap = np.sqrt(np.maximum(0, 1.08 - d2)) - np.sqrt(.08)
        if tail:
            cap = np.maximum(cap, track*.68*(v > 0))
        cap = np.maximum(0, cap * (radius * rng.uniform(.77, 1.1)))
        region = np.ix_(iy % n, ix % n)
        order[region] = np.where(cap > h[region], seed, order[region])
        h[region] = np.maximum(h[region], cap)

    for count, low, high in populations:
        for _ in range(count):
            x, y = rng.uniform(0, pitch, 2)
            r = rng.uniform(low, high)
            seed = rng.uniform(.025, .94)
            stamp(x, y, r, seed, rng.uniform(3.1, 21)*r if running else 0)
            if r < 1.45:
                continue
            # Fine satellites follow the same impact, but can evaporate first.
            for _ in range(rng.integers(1, 5)):
                t = rng.uniform(0, 2*np.pi)
                d = rng.uniform(1.09, 2.45) * r
                stamp(x+d*np.cos(t), y+d*np.sin(t), r*rng.uniform(.09, .31),
                      min(.96, seed+rng.uniform(0, .28)))

    def average(a):
        return a.reshape(size, 2, size, 2).mean((1, 3))

    # Wrapped finite differences keep normal and coverage continuous across
    # every edge. 128 encodes exactly zero tilt, including at the lowest mip.
    liquid = gaussian_filter(h, .79, mode='wrap')
    def tilt(axis):
        return (np.roll(liquid, 1, axis)-np.roll(liquid, -1, axis)) / (2 * dx)

    sx, sy = tilt(1), tilt(0)
    inv = np.reciprocal(np.sqrt(1 + sx*sx + sy*sy))
    area = np.minimum(h * (4/dx), 1)
    data = np.stack((128+127*average(sx*inv), 128+127*average(sy*inv),
                     255*average(area), 255*average(order*area)), -1)
    print('Tracks' if running else 'Caps', size, 'coverage %.2f%%' % (100*area.mean()))
    return data.round().astype('u1').tobytes()


def build():
    rng = np.random.default_rng(370339)
    a, b = 768, 512
    width, length = 312, 406
    base = layer(rng, a, width, [(63, 2.84, 4.65), (396, 1.49, 2.77),
                                 (1890, .66, 1.37), (4920, .24, .65)])
    runs = layer(rng, b, length, [(41, 2.55, 4.42), (35, 1.55, 2.55)], True)
    header = struct.pack('<4s4I', b'RVE1', a, b, width, length)
    dest = TEX / 'vernis.bin.gz'
    zipdata(dest, header+base+runs)
    print(dest, dest.stat().st_size, 'bytes')


if __name__ == '__main__':
    build()
