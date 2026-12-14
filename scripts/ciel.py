"""One late summer sky, observed from the survey origin above the Loire.

Cache numeric JPL Horizons and ESA Hipparcos observations under data/gis.
Generate a small table of observer coordinates and our own stellar radiance
texture. No photographic panoramas or external textures are used.
"""
import math
import csv
import struct
import numpy as np
import erfa
from pyproj import Transformer
from fetch import download, GIS, ORIGIN
from geo import ROOT, dump, zipdata

DATE = '2026-08-25'
START, STOP, STEP = 7, 23, 10
REFERENCE = 20.5
SITE = Transformer.from_crs(2154, 4326, always_xy=True).transform(*ORIGIN)
HORIZONS = 'https://ssd.jpl.nasa.gov/api/horizons.api'
VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv'
SIZE, RADIUS = 3328, 1.21
DEG = math.pi / 180


def alignment():
    # Project the local meridian, rather than assuming grid north is true north.
    x, y = Transformer.from_crs(4326, 2154, always_xy=True).transform(SITE[0], SITE[1] + .0001)
    return math.atan2(x - ORIGIN[0], y - ORIGIN[1])


def observer(target):
    lon, lat = SITE
    options = dict(COMMAND=target, OBJ_DATA='NO', MAKE_EPHEM='YES', EPHEM_TYPE='OBSERVER',
                   CENTER='coord@399', COORD_TYPE='GEODETIC',
                   SITE_COORD=f'{lon:.7f},{lat:.7f},0.045', START_TIME=f'{DATE} {START:02d}:00',
                   STOP_TIME=f'{DATE} {STOP:02d}:00', STEP_SIZE=f'{STEP} m',
                   QUANTITIES='4,7,10,13', CSV_FORMAT='YES')
    params = {'format': 'text', **{k: f"'{v}'" for k, v in options.items()}}
    name = f'{DATE}-{target}.horizons'
    download(name, HORIZONS, params, lambda r: '$$SOE' in r.text and '$$EOE' in r.text)
    raw = (GIS / name).read_text(encoding='utf8')
    data = raw.split('$$SOE')[1].split('$$EOE')[0].strip().splitlines()
    out = []
    for line in csv.reader(data):
        h, m, s = map(float, line[5].split())
        sidereal = 15 * (h + (m + s / 60) / 60)
        out.append([float(line[3]), float(line[4]), sidereal, float(line[6]) / 100, float(line[7]) / 7200])
    assert len(out) == 1 + (STOP - START) * 60 // STEP
    return np.array(out)


def catalogue():
    # Hipparcos main, epoch 1991.25, including proper motion along the RA parallel.
    q = {'-source': 'I/239/hip_main', '-out': 'HIP,RAICRS,DEICRS,Vmag,B-V,pmRA,pmDE',
         'Vmag': '<6.0', '-out.max': '12000'}
    name = 'hipparcos-bright.tsv'
    download(name, VIZIER, q, lambda r: 'RAICRS' in r.text and 'DEICRS' in r.text and len(r.content) > 250000)
    rows = []
    for row in csv.reader((GIS / name).read_text(encoding='utf8').splitlines(), delimiter='\t'):
        if not row or not row[0].strip().isdigit() or not row[1].strip() or not row[2].strip():
            continue
        rows.append([int(row[0]), float(row[1]), float(row[2]), float(row[3]),
                     float(row[4].strip() or .48), float(row[5].strip() or 0), float(row[6].strip() or 0)])
    assert 4800 < len(rows) < 6000
    return np.asarray(rows).T


def positions(lst):
    hip, a, d, mag, bv, u, v = catalogue()
    utc = erfa.dtf2d('UTC', *map(int, DATE.split('-')), 20, 30, 0)
    tt = erfa.taitt(*erfa.utctai(*utc))
    dt = (erfa.epj(*tt) - 1991.25) / 3600000
    ra = (a + dt * u / np.cos(DEG*d)) * DEG
    dec = (d + dt * v) * DEG
    # True equator and equinox of date, as used by the local apparent
    # sidereal time from Horizons. Ignore parallax and atmospheric refraction.
    icrs = erfa.s2c(ra, dec)
    true = icrs @ erfa.pnm06a(*tt).T
    ra, dec = erfa.c2s(true)
    h, lat = lst - ra, SITE[1]*DEG
    east = -np.cos(dec) * np.sin(h)
    up = np.sin(lat)*np.sin(dec) + np.cos(lat)*np.cos(dec)*np.cos(h)
    south = np.sin(lat)*np.cos(dec)*np.cos(h) - np.cos(lat)*np.sin(dec)
    c, s = np.cos(alignment()), np.sin(alignment())
    grid = np.column_stack((east*c - south*s, up, east*s + south*c))
    return hip, grid, mag, bv


def vault(lst):
    hip, directions, mag, bv = positions(lst)
    # Lambert azimuthal equal area around the reference zenith. The margin
    # includes more than 27 degrees below the horizon for the evening rotation.
    xy = directions[:, [0, 2]] / np.sqrt(1 + directions[:, 1:2])
    atlas = np.zeros((SIZE, SIZE, 2), 'u1')
    controls = []
    count = 0
    for i, (x, y) in enumerate(xy):
        if x*x+y*y > RADIUS**2:
            continue
        # The core is broadened for a 1080p screen. Compress visual magnitude
        # before rasterisation. RG is energy and energy weighted by warmth.
        m = mag[i]
        strength = min(1., .86 * math.exp(-.618 * m))
        warmth = np.clip((bv[i]+.13)*.75, 0, 1)
        radius = .43 + .085 * max(0, 2.7-m)
        u, v = (xy[i] / RADIUS + 1) * SIZE * .5 - .5
        a, b = max(0, round(u)-4), max(0, round(v)-4)
        sub = atlas[b:round(v)+5, a:round(u)+5]
        iy, ix = np.indices(sub.shape[:2])
        r2 = (ix+a-u)**2 + (iy+b-v)**2
        core = np.exp(-.5*r2/radius**2) + .038 * np.exp(-.124*r2)
        energy = (strength*255*core)[:, :, None] * np.array([1., warmth])
        sub[:] = np.rint(np.minimum(sub+energy, 255))
        if int(hip[i]) in [11767, 91262, 97649, 102098, 69673]:
            controls.append([int(hip[i]), *np.round(directions[i], 8)])
        count += 1
    assert len(controls) == 5
    header = struct.pack('<3If', 0x31525453, SIZE, count, RADIUS)
    dst = ROOT/'public/textures/voute.bin.gz'
    zipdata(dst, header + atlas.tobytes())
    print(len(hip), 'bright stars,', count, 'within atlas,', dst.stat().st_size, 'bytes')
    return controls


def build():
    sun, moon = observer(10), observer(301)
    assert np.max(np.abs(sun[:, 2]-moon[:, 2])) < .001
    # Align both azimuths to the local grid. Keep azimuth continuous at north.
    a = alignment()
    sun_az = np.unwrap(sun[:, 0]*DEG) + a
    moon_az = np.unwrap(moon[:, 0]*DEG) + a
    values = np.column_stack((sun_az, sun[:, 1]*DEG, moon_az, moon[:, 1]*DEG, sun[:, 2]*DEG,
                              sun[:, 4]*DEG, moon[:, 4]*DEG, moon[:, 3]))
    lst = float(values[round((REFERENCE-START)*60/STEP), 4])
    stars = vault(lst)
    dump(ROOT/'src/ephemeris.json', dict(date=DATE, start=START, step=STEP, site=SITE, north=a,
                                       reference=lst, controls=stars, samples=values.round(9).tolist()))
    print('Lambert meridian offset', round(a/DEG, 6), 'degrees. Control directions', stars)


if __name__ == '__main__':
    build()
