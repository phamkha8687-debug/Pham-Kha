import torch,torch.nn as nn,torch.nn.functional as F,gzip,re,html
class B(nn.Module):
    def __init__(s,w,h):
        super().__init__(); s.attn=nn.MultiheadAttention(w,h,batch_first=True); s.ln_1=nn.LayerNorm(w); s.ln_2=nn.LayerNorm(w); s.mlp=nn.ModuleDict(dict(c_fc=nn.Linear(w,w*4),c_proj=nn.Linear(w*4,w))); s.h=h
    def forward(s,x,m=None):
        y=s.ln_1(x); n,t,w=y.shape; q,k,v=F.linear(y,s.attn.in_proj_weight,s.attn.in_proj_bias).reshape(n,t,3,s.h,w//s.h).permute(2,0,3,1,4).unbind(0)
        a=(q@k.transpose(-1,-2))*(w//s.h)**-.5
        if m is not None: a=a+m
        x=x+s.attn.out_proj((a.softmax(-1)@v).transpose(1,2).reshape(n,t,w)); return x+s.mlp.c_proj(F.gelu(s.mlp.c_fc(s.ln_2(x))))
class V(nn.Module):
    def __init__(s,w,l,p,e=512):
        super().__init__(); s.conv1=nn.Conv2d(3,w,p,p,bias=False); s.class_embedding=nn.Parameter(torch.zeros(w)); s.positional_embedding=nn.Parameter(torch.zeros((224//p)**2+1,w)); s.ln_pre=nn.LayerNorm(w); s.r=nn.ModuleList(B(w,w//64) for _ in range(l)); s.ln_post=nn.LayerNorm(w); s.proj=nn.Parameter(torch.zeros(w,e))
    def forward(s,x):
        x=s.conv1(x).flatten(2).transpose(1,2); x=torch.cat([s.class_embedding.expand(x.shape[0],1,-1),x],1)+s.positional_embedding; x=s.ln_pre(x)
        for b in s.r: x=b(x)
        return F.normalize(s.ln_post(x[:,0])@s.proj,dim=-1)
class T(nn.Module):
    def __init__(s,w,h,l,e=512):
        super().__init__(); s.token_embedding=nn.Embedding(49408,w); s.positional_embedding=nn.Parameter(torch.zeros(77,w)); s.r=nn.ModuleList(B(w,h) for _ in range(l)); s.ln_final=nn.LayerNorm(w); s.text_projection=nn.Parameter(torch.zeros(w,e))
    def forward(s,t):
        x=s.token_embedding(t)+s.positional_embedding[:t.shape[1]]; m=torch.full((t.shape[1],)*2,float('-inf')).triu(1)
        for b in s.r: x=b(x,m)
        return F.normalize(s.ln_final(x)[torch.arange(len(t)),t.argmax(-1)]@s.text_projection,dim=-1)
def load(f,vw,vl,p,tw,th,tl):
    d=torch.load(f,map_location='cpu',weights_only=True); d=d.get('state_dict',d); d={re.sub(r'^module\.','',k):v.float() for k,v in d.items()}; v=V(vw,vl,p); t=T(tw,th,tl); used=set()
    for m,pre in ((v,('_image_encoder.module.visual.','image_encoder.visual.','module.visual.','visual.')),(t,('_text_encoder.module.','text_encoder.','module.',''))):
        sd={}
        for k in m.state_dict():
            q=k.replace('r.','transformer.resblocks.',1) if k.startswith('r.') else k
            for a in pre:
                if a+q in d: sd[k]=d[a+q]; used.add(a+q); break
            else: raise KeyError(q+' trong '+str([x for x in d][:12]))
        m.load_state_dict(sd)
    print('thừa',[k for k in d if k not in used][:8]); return v.eval(),t.eval()
def b2u():
    bs=list(range(33,127))+list(range(161,173))+list(range(174,256)); cs=bs[:]; n=0
    for b in range(256):
        if b not in bs: bs.append(b); cs.append(256+n); n+=1
    return dict(zip(bs,map(chr,cs)))
U=b2u(); M=[tuple(l.split()) for l in gzip.open('bpe.gz').read().decode().split('\n')[1:49152-256-2+1]]; voc=list(U.values()); voc=voc+[v+'</w>' for v in voc]+[''.join(m) for m in M]+['<s>','<e>']; E={w:i for i,w in enumerate(voc)}; R={m:i for i,m in enumerate(M)}
def tok(s):
    o=[49406]
    for w in re.findall(r"[a-z]+|[0-9]|[^\sa-z0-9]+",s.lower()):
        c=[U[b] for b in w.encode()]; c[-1]+='</w>'
        while len(c)>1:
            p=min(zip(c,c[1:]),key=lambda q:R.get(q,1e9))
            if p not in R: break
            n=[];i=0
            while i<len(c):
                if i+1<len(c) and (c[i],c[i+1])==p: n.append(c[i]+c[i+1]);i+=2
                else: n.append(c[i]);i+=1
            c=n
        o+=[E[x] for x in c]
    return (o[:76]+[49407]+[0]*77)[:77]
def enc(t,l):
    with torch.no_grad(): return torch.cat([t(torch.tensor([tok(s) for s in l[i:i+128]])) for i in range(0,len(l),128)])
MODELS={'40':('TinyCLIP-ViT-40M-32-Text-19M-LAION400M.pt',512,12,32,512,8,6),'8':('TinyCLIP-ViT-8M-16-Text-3M-YFCC15M.pt',256,10,16,256,4,3)}
