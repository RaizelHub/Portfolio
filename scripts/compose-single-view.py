from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
src=Path('portfolio-screenshots/single-view-frames'); out=Path('portfolio-screenshots/single-view-video-frames');out.mkdir(exist_ok=True)
files=sorted(src.glob('frame-*.png'))[:25]
font=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',22)
for i,f in enumerate(files):
 im=Image.open(f).convert('RGB').resize((1920,1080),Image.Resampling.LANCZOS)
 d=ImageDraw.Draw(im,'RGBA');d.rectangle((0,1018,1920,1080),fill=(13,16,20,225));d.text((42,1034),'LIVE COLLABORATION  ·  NOTE MOVE SYNCED TO THE SECOND USER',font=font,fill=(255,255,255,245))
 im.save(out/f'frame-{i:04d}.png',optimize=True)
 for k in (1,2): (out/f'hold-{i:04d}-{k}.png').write_bytes((out/f'frame-{i:04d}.png').read_bytes())
seq=Path('portfolio-screenshots/single-view-sequence');seq.mkdir(exist_ok=True)
idx=0
for i in range(len(files)):
 for name in [f'frame-{i:04d}.png',f'hold-{i:04d}-1.png',f'hold-{i:04d}-2.png']:
  (seq/f'frame-{idx:04d}.png').write_bytes((out/name).read_bytes());idx+=1
print('capture frames',len(files),'encoded frames',idx)

