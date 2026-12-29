# A|B composites: raw/<tag>__<facing>.jpg, BEFORE left, AFTER right, 768x480 each.
import json,glob,os
from PIL import Image,ImageDraw,ImageFont
T={t['tag']:t for t in json.load(open('t2.json'))}
pics={}
for d in ('p1','p2'):
    for f in glob.glob(f'{d}/*/*.jpg'):
        b=os.path.basename(f)[:-4].split('__'); tag=b[2]; fac=b[3] if len(b)>3 else 'view'
        side='A' if tag.endswith('-A') else 'B'; tag=tag.removesuffix('-A')
        pics.setdefault((tag,fac),{})[side]=f
os.makedirs('comp',exist_ok=True)
try: font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',22)
except Exception: font=ImageFont.load_default()
n=0;half=[]
metaA={}
for f in glob.glob('p2/*/meta*.json'):
    for m in json.load(open(f)): metaA[m['tag'].removesuffix('-A')]=m
for (tag,fac),s in sorted(pics.items()):
    if 'B' in s and 'A' not in s and tag not in metaA and os.path.exists(f'absent/{tag}'):
        s['A']=None  # the place was not on the map before this change
    if 'A' not in s or 'B' not in s: half.append((tag,fac,list(s))); continue
    im=Image.new('RGB',(1544,480),'white')
    for i,(k,lab) in enumerate((('A','BEFORE'),('B','AFTER'))):
        if s[k] is None:
            p=Image.new('RGB',(768,480),(200,200,200)); ImageDraw.Draw(p).text((200,230),'NOT ON THE MAP BEFORE THIS CHANGE',fill='black',font=font)
        else: p=Image.open(s[k]).convert('RGB').resize((768,480))
        im.paste(p,(i*776,0)); dr=ImageDraw.Draw(im)
        dr.rectangle((i*776+8,8,i*776+130,40),fill='black'); dr.text((i*776+16,11),lab,fill='white',font=font)
    im.save(f'comp/{tag}__{fac}.jpg',quality=85); n+=1
print(n,'composites; half:',len(half)); json.dump(half,open('half.json','w'))
