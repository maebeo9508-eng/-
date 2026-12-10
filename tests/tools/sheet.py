# 여러 그림을 한 장에 모아 보기: python3 -I tests/tools/sheet.py <결과.jpg> <열 수> <칸 폭> [crop=x0,y0,x1,y1] 그림들…
import os, sys
from PIL import Image, ImageDraw, ImageFont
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
def font():  # 한글 이름표가 보이는 글꼴 (없으면 기본)
    for f in ('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/nanum/NanumGothic.ttf'):
        try:
            return ImageFont.truetype(f, 13)
        except OSError:
            pass
    return ImageFont.load_default()
F = font()
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cw, rows * ch), 'white')
d = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(ims):
    x, y = (i % cols) * cw, (i // cols) * ch
    sheet.paste(im, (x, y + 16))
    d.text((x + 4, y + 1), os.path.splitext(os.path.basename(f))[0].replace('-', ' ')[:48], fill='red', font=F)
sheet.save(out, quality=88)
print(out, sheet.size)
