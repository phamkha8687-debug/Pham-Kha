import gen,random,time,torch,torch.nn as nn,numpy as np,os,sys,math
from torch.utils.data import IterableDataset,DataLoader
fam=sorted({os.path.dirname(p) for p in gen.F}); random.Random(7).shuffle(fam); HO=set(fam[:60]); TE=[p for p in gen.F if os.path.dirname(p) in HO]
gen.ALL=[p for p in gen.F if p not in TE]; gen.HD=[p for p in gen.HD if p not in TE]; gen.OWN=[p for p in gen.OWN if p not in TE]
N=len(gen.CH)+1
class B(nn.Module):
    def __init__(s,i,o,st=1):
        super().__init__(); s.r=i==o and st==1; s.c=nn.Sequential(nn.Conv2d(i,o,3,st,1,bias=False),nn.BatchNorm2d(o))
    def forward(s,x): y=s.c(x); return torch.relu(x+y if s.r else y)
class T(nn.Module): # tích chập theo chiều ngang, thay cho mạng hồi quy
    def __init__(s,c,d,k=5):
        super().__init__(); s.c=nn.Sequential(nn.Conv2d(c,c,(1,k),1,(0,k//2*d),dilation=(1,d),bias=False),nn.BatchNorm2d(c),nn.ReLU(),nn.Conv2d(c,c,1,bias=False),nn.BatchNorm2d(c))
    def forward(s,x): return torch.relu(x+s.c(x))
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.f=nn.Sequential(B(3,32,2),B(32,64),B(64,64),B(64,96,2),B(96,96),B(96,96),B(96,160,(2,1)),B(160,160),B(160,160),nn.Conv2d(160,256,(5,1),bias=False),nn.BatchNorm2d(256),nn.ReLU(),T(256,1),T(256,2),T(256,4),T(256,1),T(256,2),T(256,4),nn.Dropout(.1),nn.Conv2d(256,N,1))
    def forward(s,x): return s.f(x).squeeze(2).transpose(1,2)
class DS(IterableDataset):
    def __init__(s,bs): s.bs=bs
    def __iter__(s):
        i=torch.utils.data.get_worker_info(); R=random.Random(time.time_ns()+i.id*977); random.seed(R.random())
        while 1:
            L=sorted((gen.sample(R) for _ in range(s.bs*6)),key=lambda q:q[0].width); bb=[L[k*s.bs:(k+1)*s.bs] for k in range(6)]; R.shuffle(bb)
            for b in bb: yield col(b)
def col(b):
    w=(max(i.width for i,_ in b)+7)//8*8; x=np.full((len(b),40,w,3),128,np.uint8)
    for k,(i,_) in enumerate(b): x[k,:,:i.width]=np.asarray(i)
    return torch.from_numpy(x),torch.tensor([gen.IDX[c] for _,t in b for c in t]),torch.tensor([len(t) for _,t in b]),torch.tensor([min(w//4,(i.width+3)//4+1) for i,_ in b]),[t for _,t in b]
prep=lambda x:x.permute(0,3,1,2).float()/127.5-1
def dec(o,l):
    r=[]
    for q,n in zip(o.argmax(-1).tolist(),l.tolist()):
        s='';p=0
        for c in q[:n]:
            if c and c!=p: s+=gen.CH[c-1]
            p=c
        r.append(s)
    return r
def lev(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        p,d[0]=d[0],i
        for j,y in enumerate(b,1): p,d[j]=d[j],min(d[j]+1,d[j-1]+1,p+(x!=y))
    return d[-1]
def evals(m,F,seed,n=240):
    R=random.Random(seed); S=sorted((gen.sample(R,F) for _ in range(n)),key=lambda q:q[0].width); e=c=ok=0; m.eval()
    with torch.no_grad():
        for k in range(0,n,24):
            x,_,_,l,t=col(S[k:k+24])
            for a,b in zip(dec(m(prep(x)),l),t): v=lev(a,b); e+=v; c+=len(b); ok+=v==0
    m.train(); return f'sai {e/c*100:.1f}% đúng hết {ok/n*100:.0f}%'
if __name__=='__main__':
    MIN=float(sys.argv[1]); torch.set_num_threads(3); m=Net().to(memory_format=torch.channels_last); print('tham số',sum(p.numel() for p in m.parameters()),'font thử',len(TE),flush=True); t0=time.time(); base=0
    if os.path.exists('m.pt') and len(sys.argv)>2: m.load_state_dict(torch.load('m.pt'))
    opt=torch.optim.AdamW(m.parameters(),1e-3,weight_decay=1e-2); ct=nn.CTCLoss(zero_infinity=True); ema={k:v.clone() for k,v in m.state_dict().items()}; it=iter(DataLoader(DS(48),batch_size=None,num_workers=2,prefetch_factor=8)); s=0; av=0; last=0
    while 1:
        f=(time.time()-t0)/60/MIN
        if f>=1: break
        lr=2.5e-3*min(1,(s+1)/300)*(.5+.5*math.cos(math.pi*f))+1e-5
        for g in opt.param_groups: g['lr']=lr
        x,y,ly,lx,_=next(it); 
        with torch.autocast('cpu',torch.bfloat16): o=m(prep(x).contiguous(memory_format=torch.channels_last))
        L=ct(o.float().log_softmax(-1).transpose(0,1),y,lx,ly); opt.zero_grad(); L.backward(); nn.utils.clip_grad_norm_(m.parameters(),2.); opt.step(); s+=1; av=av*.98+L.item()*.02 if s>1 else L.item(); dc=min(.998,s/(s+50))
        with torch.no_grad():
            for k,v in m.state_dict().items():
                if v.dtype.is_floating_point: ema[k].lerp_(v,1-dc)
                else: ema[k].copy_(v)
        if s%50==0 and time.time()-last>240 or s==50:
            last=time.time(); q=Net(); q.load_state_dict(ema); torch.save(ema,'m.pt'); print(f'{(time.time()-t0)/60:.0f} phút, bước {s}, loss {av:.3f}, font đã học: {evals(q,gen.ALL,5)}, font lạ: {evals(q,TE,6)}',flush=True)
    torch.save(ema,'m.pt'); q=Net(); q.load_state_dict(ema); print('XONG',s,evals(q,gen.ALL,5,480),'| lạ',evals(q,TE,6,480),flush=True)
