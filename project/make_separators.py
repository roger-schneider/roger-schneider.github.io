"""Rhine separators for project.html.

Takes the Rhine from project_data/clean/map_rhine.geojson (Natural Earth), keeps the German stretch from Basel
to the Dutch border, splits it into N sections of equal length and saves each as a small SVG line drawing.
Section 1 is the northernmost (Dutch border upstream), section N the southernmost (ending at Basel).
Each section is turned so its two ends lie on one vertical line, north end at the top (the river's own bends are
kept), so it reads as a small vertical divider. Pure Python, no extra packages.

Run from the project/ folder:  python make_separators.py
"""
import json
import math
import os

N_SECTIONS = 6                      # one per separator on project.html (below charts 1 to 6)
BASEL = (7.59, 47.56)               # lon, lat: where the Rhine leaves Switzerland and becomes German-navigable
COLOUR = "#0276cb"                  # the river's blue in the map chart and the favicon
SVG_HEIGHT = 300                    # drawing units; the page scales the SVG to fit
STROKE = 3
OUT_DIR = os.path.join("project_data", "clean", "separators")

here = os.path.dirname(os.path.abspath(__file__))
rhine = json.load(open(os.path.join(here, "project_data", "clean", "map_rhine.geojson")))
countries = json.load(open(os.path.join(here, "project_data", "clean", "map_countries.geojson")))


# 1. The main channel as one line, upstream to downstream: Lake Constance outlet -> Karlsruhe -> Netherlands
def line_starting_at(lon, lat):
    for f in rhine["features"]:
        for line in f["geometry"]["coordinates"]:
            if abs(line[0][0] - lon) < 1e-6 and abs(line[0][1] - lat) < 1e-6:
                return line
    raise ValueError("line not found")

upper = line_starting_at(8.881114, 47.656358)      # High and Upper Rhine, to 48.97 N
lower = line_starting_at(8.229991, 48.965399)      # Upper, Middle and Lower Rhine, on into the Netherlands
river = upper + lower[1:]


# 2. Cut at Basel (nearest point) and at the Dutch border (first point inside the Netherlands)
def inside(point, polygon_rings):
    x, y = point
    hit = False
    for ring in polygon_rings:
        for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
            if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
                hit = not hit
    return hit

nl = next(f for f in countries["features"] if f["properties"]["CNTR_CODE"] == "NL")["geometry"]
nl_polygons = nl["coordinates"] if nl["type"] == "MultiPolygon" else [nl["coordinates"]]
in_nl = lambda p: any(inside(p, rings) for rings in nl_polygons)

start = min(range(len(river)), key=lambda i: (river[i][0] - BASEL[0]) ** 2 + (river[i][1] - BASEL[1]) ** 2)
end = next(i for i in range(start, len(river)) if in_nl(river[i]))
a, b = river[end - 1], river[end]                  # border lies between these two points: halve the gap 30 times
for _ in range(30):
    mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    a, b = (a, mid) if in_nl(mid) else (mid, b)
german = river[start:end] + [a]


# 3. Flat x/y in km (fine at this scale), then cut into equal lengths, north first
lat0 = math.radians(sum(p[1] for p in german) / len(german))
xy = [(p[0] * 111.32 * math.cos(lat0), p[1] * 110.57) for p in german][::-1]   # downstream -> upstream
seg = [math.dist(p, q) for p, q in zip(xy, xy[1:])]
total = sum(seg)

def point_at(d):
    for (p, q), s in zip(zip(xy, xy[1:]), seg):
        if d <= s:
            t = d / s if s else 0
            return (p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]))
        d -= s
    return xy[-1]

def section(d0, d1):
    pts, run = [point_at(d0)], 0
    for p, s in zip(xy[1:], seg):
        run += s
        if d0 < run < d1:
            pts.append(p)
    return pts + [point_at(d1)]


# 4. Each section: rotate so its north end sits straight above its south end, scale to SVG_HEIGHT, write the SVG
os.makedirs(os.path.join(here, OUT_DIR), exist_ok=True)
step = total / N_SECTIONS
for k in range(N_SECTIONS):
    pts = section(k * step, (k + 1) * step)
    (x0, y0), (x1, y1) = pts[0], pts[-1]
    turn = -math.pi / 2 - math.atan2(y1 - y0, x1 - x0)     # point the start->end direction straight down (south)
    c, s = math.cos(turn), math.sin(turn)
    rot = [((x - x0) * c - (y - y0) * s, (x - x0) * s + (y - y0) * c) for x, y in pts]
    scale = (SVG_HEIGHT - 2 * STROKE) / (rot[0][1] - rot[-1][1])
    xs = [x * scale for x, _ in rot]
    left, right = min(xs) - STROKE, max(xs) + STROKE
    d = "M" + " L".join(f"{x - left:.1f},{STROKE - y * scale:.1f}" for x, (_, y) in zip(xs, rot))   # SVG y points down
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {right - left:.1f} {SVG_HEIGHT}">\n'
           f'<!-- Rhine section {k + 1} of {N_SECTIONS} (north to south), about {step:.0f} km; made by project/make_separators.py '
           f'from Natural Earth -->\n'
           f'<path fill="none" stroke="{COLOUR}" stroke-width="{STROKE}" stroke-linecap="round" stroke-linejoin="round" '
           f'vector-effect="non-scaling-stroke" d="{d}"/>\n</svg>\n')
    with open(os.path.join(here, OUT_DIR, f"rhine_{k + 1}.svg"), "w") as f:
        f.write(svg)

print(f"German Rhine, Basel to the Dutch border: {total:.0f} km in this data; {N_SECTIONS} sections of {step:.0f} km "
      f"written to {OUT_DIR}/")
