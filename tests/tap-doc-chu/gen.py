import random,io,os,re,unicodedata,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
D=os.path.dirname(os.path.abspath(__file__))+'/'
VN="aàáảãạăằắẳẵặâầấẩẫậbcdđeèéẻẽẹêềếểễệfghiìíỉĩịjklmnoòóỏõọôồốổỗộơờớởỡợpqrstuùúủũụưừứửữựvwxyỳýỷỹỵz"
CH=' 0123456789'+VN+VN.upper()+".,!?:%&+-/()'\"#@$"
IDX={c:i+1 for i,c in enumerate(CH)}
H,MAXW=40,480
rows=[l.split(' ',1) for l in open(D+'fonts.txt').read().split('\n')]
own={x.lower().replace(' ','') for x in re.findall(r'\["([^"]+)"',open(D+'../../js/fonts.js').read())}
F=[D+'gf/'+p for h,p in rows]; HD=[D+'gf/'+p for h,p in rows if h=='H']; ALL=F; OWN=[p for p in F if re.sub(r'[-\[].*','',os.path.basename(p)).lower() in own]
W=[w for w in {unicodedata.normalize('NFC',l.strip()) for l in open(D+'w-Viet74K.txt',encoding='utf8')} if w and all(c in IDX for c in w) and '-' not in w]
SY=sorted({s.lower() for w in W for s in w.split() if len(s)<8})
EN="vlog day days off no weekly daily travel food love life work out workout gym boxing morning night good hello my the a new year summer beach coffee chill vibes part story recap unbox review top best tips how to make in of and for you your we go time today sale free shop style fashion music game team win strong never give up stop start play end thanks see soon happy birthday family home sweet trip city street train training body fit run hard dream big".split()
_f={}
def font(p,s):
    k=(p,s)
    if k not in _f:
        if len(_f)>1500:_f.clear()
        f=ImageFont.truetype(p,s,layout_engine=ImageFont.Layout.BASIC)
        if '[' in p:
            try:
                ax=f.get_variation_axes(); f.set_variation_by_axes([random.choice([500,700,800,a['maximum']]) if (a.get('name') in (b'Weight','Weight')) and a['maximum']>=800 else a['default'] for a in ax])
            except Exception: pass
        _f[k]=f
    return _f[k]
def text(R):
    r=R.random()
    if r<.62:
        t=''
        while len(t)<R.choice([4,9,14,20,24]): t=(t+' '+(R.choice(W) if R.random()<.75 else R.choice(SY))).strip()
    elif r<.74: t=' '.join(R.choice(SY) for _ in range(R.randint(1,4)))
    elif r<.9: t=' '.join(R.choice(EN) for _ in range(R.randint(1,5)))
    else: t=' '.join(R.choice([str(R.randint(0,99)),str(R.randint(100,99999)),f'{R.randint(0,23)}:{R.randint(0,59):02}',f'{R.randint(1,99)}%',f'{R.randint(1,31)}/{R.randint(1,12)}',R.choice(SY),R.choice(W),f'#{R.randint(1,20)}',f'{R.randint(1,99)}K']) for _ in range(R.randint(1,3)))
    q=R.random()
    if q<.3: t=t.upper()
    elif q<.75: t=t[:1].upper()+t[1:].lower()
    elif q<.88: t=t.title() if "'" not in t else t
    else: t=t.lower()
    if R.random()<.18: t+=R.choice(['!','?','.','...',':',',','!!'])
    if R.random()<.03: t='"'+t+'"'
    if R.random()<.03: t='('+t+')'
    t=t[:30].strip(); return ''.join(c for c in t if c in IDX)
BG=[]
def bgs():
    if not BG:
        for f in ['coffee.png','chelsea.png','rocket.jpg','motorcycle_left.png','motorcycle_right.png','brick.png','grass.png','gravel.png','color.png','ihc.png','hubble_deep_field.jpg','moon.png','retina.jpg','coins.png','camera.png']: BG.append(Image.open(D+'bg/'+f).convert('RGB'))
    return BG
def color(R):
    return R.choice([(255,255,255)]*6+[(0,0,0)]*3+[(255,225,60),(255,216,61),(229,57,43),(255,60,140),(40,220,130),(60,170,255),(255,140,40),(245,235,215)]+[tuple(R.randint(0,255) for _ in range(3))]*4)
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
def sample(R,F=None):
    for _ in range(20):
        t=text(R)
        if not t: continue
        p=R.choice(F) if F else R.choice(HD if R.random()<.3 else OWN if OWN and R.random()<.25 else ALL); s=R.choice([30,36,44]); f=font(p,s)
        try: b=f.getbbox(t)
        except Exception: continue
        if b[2]-b[0]<8 or b[3]-b[1]<8 or b[2]-b[0]>1100: continue
        break
    m=int(s*.45); w,h=b[2]-b[0]+2*m,b[3]-b[1]+2*m; k=R.random(); c=color(R)
    if k<.25: im=Image.new('RGB',(w,h),tuple(R.randint(0,255) for _ in range(3)))
    else:
        g=R.choice(bgs()); z=R.uniform(.25,1.2); cw,ch=min(g.width,max(8,int(w*z))),min(g.height,max(8,int(h*z))); x,y=R.randint(0,g.width-cw),R.randint(0,g.height-ch); im=g.crop((x,y,x+cw,y+ch)).resize((w,h),Image.BILINEAR)
        if R.random()<.5: im=im.point([min(255,int(v*q)) for q in [R.uniform(.3,1.3) for _ in range(3)] for v in range(256)])
    d=ImageDraw.Draw(im); o=(m-b[0],m-b[1]); st=R.random(); a=np.asarray(im.resize((8,4))).reshape(-1,3); L=float(np.mean(a@[.3,.59,.11])); sd=float(np.std(a@[.3,.59,.11]))
    if st<.3:
        sc=(0,0,0) if lum(c)>110 else (255,255,255)
        if R.random()<.25: sc=color(R)
        if abs(lum(sc)-lum(c))<60: sc=(0,0,0) if lum(c)>128 else (255,255,255)
        d.text(o,t,font=f,fill=c,stroke_width=max(1,int(s*R.uniform(.04,.13))),stroke_fill=sc)
    elif st<.55:
        bc=color(R)
        if abs(lum(bc)-lum(c))<70: bc=(0,0,0) if lum(c)>128 else (255,255,255)
        e=int(m*R.uniform(.1,.9)); al=R.choice([1,1,.75,.6]); lay=im.copy(); ImageDraw.Draw(lay).rounded_rectangle((e,e,w-e,h-e),R.choice([0,6,h//3]),fill=bc); im=Image.blend(im,lay,al); d=ImageDraw.Draw(im)
        d.text(o,t,font=f,fill=c)
    else:
        if abs(lum(c)-L)<70+sd*.5: c=(255,255,255) if L<135 else (0,0,0)
        if R.random()<.65:
            sh=Image.new('L',(w,h),0); q=R.randint(0,3); ImageDraw.Draw(sh).text((o[0]+q,o[1]+q),t,font=f,fill=R.randint(120,255))
            if R.random()<.8: sh=sh.filter(ImageFilter.GaussianBlur(R.uniform(1,5)))
            im.paste((0,0,0) if lum(c)>100 else (255,255,255),(0,0),sh); d=ImageDraw.Draw(im)
        d.text(o,t,font=f,fill=c)
    if R.random()<.25: im=im.rotate(R.uniform(-4,4),Image.BILINEAR,fillcolor=im.getpixel((0,0)))
    # cắt lệch như khung máy tìm được
    j=lambda:R.uniform(.12,1.0); im=im.crop((int(m*(1-j())),int(m*(1-j())),w-int(m*(1-j())),h-int(m*(1-j()))))
    if R.random()<.5:
        z=R.uniform(.4,.95); im=im.resize((max(8,int(im.width*z)),max(8,int(im.height*z))),Image.BILINEAR)
    if R.random()<.15: im=im.filter(ImageFilter.GaussianBlur(R.uniform(.3,1)))
    if R.random()<.5:
        q=io.BytesIO(); im.save(q,'JPEG',quality=R.randint(35,90)); im=Image.open(q).convert('RGB')
    nw=max(16,min(MAXW,int(im.width*H/im.height*R.uniform(.9,1.1)))); return im.resize((nw,H),Image.BILINEAR),t
