import numpy as np,json,gzip,base64,os
R=os.path.abspath('../..')+'/'; Q=np.load('Q.npy'); E=np.load('E.npy'); D=json.load(open('coco.json')); ids=list(D)
V=[l.split('=')[0].strip().split('|') for l in open('tu.txt') if '=' in l and l[0]!='#']; names=[a[0] for a in V]
# "người" quá phổ biến nên học riêng một đường phân chia từ ảnh có nhãn
y=np.array(['person' in D[i][0] for i in ids]); x=np.c_[Q,np.ones(len(Q))]; tr=np.arange(len(y))%3>0
def fit(m): return np.linalg.solve(x[m].T@x[m]+np.eye(513)*2,x[m].T@(y[m]*2.-1))
w=fit(tr); s=x[~tr]@w; print('người, ảnh chưa học: đúng',((s>0)==y[~tr]).mean(),'tỉ lệ có người',y.mean())
w=fit(tr|True); n=np.linalg.norm(w[:512]); E[0]=w[:512]/n
P=Q@E.T; md=np.median(P,0); rs=md-np.percentile(P,16,0); b=-w[512]/n; sd=P[:,0].std(); rs[0]=sd/1.5; md[0]=b-3*rs[0]
i8=np.round(E/np.abs(E).max(1,keepdims=True)*127).astype(np.int8); L2=np.linalg.norm(i8.astype(float),axis=1)
print('lệch do nén',np.abs((Q@(i8/L2[:,None]).T)-P).max())
head=json.dumps([[a,round(float(m),4),round(float(r),4)] for a,m,r in zip(names,md,rs)],ensure_ascii=False,separators=(',',':'))
open(R+'vendor/nhan-dien/tuhinh.js','w').write('Studio.See.dict('+head+',"'+base64.b64encode(i8.tobytes()).decode()+'")\n')
open(R+'js/tu-hinh.js','w').write('/* Những thứ web nhận ra được trong hình, mỗi dòng một thứ: tên hiện ra trước, rồi các cách gọi khác. File này do tests/tap-nhin/ tạo ra. Thêm cách gọi mới: sửa thẳng ở đây. Thêm thứ mới: xem tests/tap-nhin/README.md. */\nStudio.SeeWords = `\n'+'\n'.join('|'.join(a) for a in V)+'\n`.trim().split(\'\\n\').map(l => l.split(\'|\'));\n')
open(R+'vendor/nhan-dien/nhin.js','w').write('Studio.Ort.part("nhin","'+base64.b64encode(gzip.compress(open('q.onnx','rb').read(),9)).decode()+'")\n')
os.system('ls -la '+R+'vendor/nhan-dien '+R+'js/tu-hinh.js')
