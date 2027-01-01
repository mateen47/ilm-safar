"""Contact sheet of downloaded images, labelled, for review."""
import json, sys, os
from PIL import Image, ImageDraw, ImageFont
d = sys.argv[1]; cr = json.load(open(os.path.join(d, 'credits.json')))
keys = sorted(cr, key=lambda k: (k.split('/')[0], k)) if len(sys.argv) < 4 else [k for k in cr if k.startswith(sys.argv[3])]
W, H, cols = 300, 200, 4
rows = (len(keys) + cols - 1) // cols
sheet = Image.new('RGB', (W * cols, (H + 26) * rows), 'white'); dr = ImageDraw.Draw(sheet)
f = ImageFont.truetype('/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf', 14)
for i, k in enumerate(keys):
    im = Image.open(os.path.join(d, cr[k]['file'])).convert('RGB'); im.thumbnail((W - 6, H - 6))
    x, y = (i % cols) * W, (i // cols) * (H + 26)
    sheet.paste(im, (x + 3, y + 3)); dr.text((x + 4, y + H + 3), k, font=f, fill='black')
sheet.save(sys.argv[2]); print(len(keys))
