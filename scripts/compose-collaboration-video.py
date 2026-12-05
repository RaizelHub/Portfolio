from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
src=Path('portfolio-screenshots/two-user-frames'); out=Path('portfolio-screenshots/two-user-composite'); out.mkdir(exist_ok=True)
files=sorted(src.glob('owner-*.png'))
font_path='C:/Windows/Fonts/segoeuib.ttf'; reg_path='C:/Windows/Fonts/segoeui.ttf'
font=ImageFont.truetype(font_path,28); small=ImageFont.truetype(reg_path,20); foot=ImageFont.truetype(reg_path,24)
for i,f in enumerate(files):
 im=Image.new('RGB',(1920,1080),'#101112'); d=ImageDraw.Draw(im)
 d.text((52,154),'COLLABCANVAS  /  LIVE BOARD SESSION',font=small,fill='#b8c0c8')
 d.text((52,191),'One edit, shared across two users',font=font,fill='white')
 for j,(who,color) in enumerate([('OWNER · JANMARK','blue'),('COLLABORATOR · JANJAN222','teal')]):
  x=j*960; d.rounded_rectangle((x+32,245,x+928,790),radius=10,fill='#202326',outline='#44494f',width=2)
  d.rounded_rectangle((x+32,245,x+928,292),radius=10,fill='#25292d')
  d.text((x+54,255),who,font=small,fill='#fff')
  p=src/f'{"owner" if j==0 else "guest"}-{i:04d}.png'
  shot=Image.open(p).convert('RGB'); shot.thumbnail((888,488),Image.Resampling.LANCZOS)
  px=x+52+(888-shot.width)//2; py=300+(488-shot.height)//2
  im.paste(shot,(px,py))
 d.line((52,822,1868,822),fill='#383c41',width=2)
 d.text((52,848),'Create and move a note in the owner view; the collaborator sees each update live.',font=foot,fill='#e3e5e8')
 d.text((52,893),'Both panels are separate authenticated sessions on the same connected board.',font=small,fill='#aeb5bd')
 im.save(out/f'frame-{i:04d}.png',optimize=True)
 # hold each observed frame for 3 encoded frames
 for k in (1,2):
  (out/f'frame-{i:04d}-hold{k}.png').write_bytes((out/f'frame-{i:04d}.png').read_bytes())
# numeric ffmpeg sequence must be contiguous; produce duplicated sequence
seq=Path('portfolio-screenshots/two-user-video-frames');seq.mkdir(exist_ok=True)
for i in range(len(files)):
 for k in range(3):
  idx=i*3+k
  (seq/f'frame-{idx:04d}.png').write_bytes((out/f'frame-{i:04d}.png').read_bytes())
print('frames',len(files),'video frames',len(files)*3)
