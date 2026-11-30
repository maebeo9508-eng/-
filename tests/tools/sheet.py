# 여러 그림을 한 장에 모아 보기: python3 -I tests/tools/sheet.py <결과.jpg> <열 수> <칸 폭> [crop=x0,y0,x1,y1] 그림들…
import sys
from PIL import Image, ImageDraw
out, cols, cw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
args = sys.argv[4:]
crop = None
if args and args[0].startswith('crop='):
    crop = tuple(int(v) for v in args[0][5:].split(',')); args = args[1:]
ims = []
for f in args:
    im = Image.open(f).convert('RGB')
    if crop: im = im.crop(crop)
    k = cw / im.width
    ims.append((f, im.resize((cw, max(1, int(im.height * k))))))
ch = max(im.height for _, im in ims) + 18
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cw, rows * ch), 'white')
d = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(ims):
    x, y = (i % cols) * cw, (i // cols) * ch
    sheet.paste(im, (x, y + 16))
    d.text((x + 4, y + 2), f.split('/')[-1][:40], fill='red')
sheet.save(out, quality=88)
print(out, sheet.size)
