"""Draw Muallim's app icons as SVG (an open book with a bookmark), rendered by ImageMagick."""
# Usage (needs ImageMagick): python3 scripts/make_icons.py assets/images
import subprocess, sys
from pathlib import Path

TEAL, MINT, AMBER, PAPER = "#0F766E", "#CCFBF1", "#B45309", "#F8FAF9"
out = Path(sys.argv[1])

def book(page, edge, ribbon, spine):
    # Drawn in a 1024 box, centred on (512, 512).
    left = "M512,360 C440,318 330,306 236,326 L236,694 C330,674 440,684 512,726 Z"
    right = "M512,360 C584,318 694,306 788,326 L788,694 C694,674 584,684 512,726 Z"
    under_l = "M512,392 C440,350 320,338 214,360 L214,730 C320,708 440,718 512,760 Z"
    under_r = "M512,392 C584,350 704,338 810,360 L810,730 C704,708 584,718 512,760 Z"
    parts = []
    if edge:
        parts += [f'<path d="{under_l}" fill="{edge}"/>', f'<path d="{under_r}" fill="{edge}"/>']
    parts += [f'<path d="{left}" fill="{page}"/>', f'<path d="{right}" fill="{page}"/>']
    if spine:
        parts.append(f'<path d="M512,372 L512,716" stroke="{spine}" stroke-width="10" stroke-linecap="round"/>')
    if ribbon:
        parts.append(f'<path d="M630,326 L690,320 L690,470 L660,444 L630,470 Z" fill="{ribbon}"/>')
    return "".join(parts)

def svg(size, content, background=None, scale=1.0):
    bg = f'<rect width="1024" height="1024" fill="{background}"/>' if background else ""
    t = f"translate(512 512) scale({scale}) translate(-512 -512)"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" '
            f'viewBox="0 0 1024 1024">{bg}<g transform="{t}">{content}</g></svg>')

def render(name, size, text, opaque=False):
    src = out / f"{name}.svg"
    src.write_text(text)
    args = ["convert", "-background", "none", "-density", "96", str(src)]
    if opaque:
        args += ["-alpha", "remove", "-alpha", "off"]
    subprocess.run(args + ["-resize", f"{size}x{size}", f"PNG32:{out / name}.png"] if not opaque
                   else args + ["-resize", f"{size}x{size}", f"PNG24:{out / name}.png"], check=True)
    src.unlink()

white_book = book("#FFFFFF", MINT, AMBER, TEAL)
render("icon", 1024, svg(1024, white_book, TEAL, 1.0), opaque=True)
# Android adaptive icon: keep the drawing inside the central safe zone (about 66%).
render("android-icon-foreground", 512, svg(512, white_book, None, 0.72))
render("android-icon-background", 512, svg(512, "", TEAL), opaque=True)
render("android-icon-monochrome", 432, svg(432, book("#FFFFFF", None, None, None), None, 0.72))
render("splash-icon", 1024, svg(1024, book(TEAL, MINT, AMBER, PAPER), None, 0.9))
render("favicon", 48, svg(48, white_book, TEAL, 1.1), opaque=True)
