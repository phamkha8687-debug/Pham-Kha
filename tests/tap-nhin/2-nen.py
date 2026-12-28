import numpy as np,onnx,onnxruntime as rt,gzip,base64,json,random,os
from net import *
from onnxruntime.quantization import quantize_dynamic,QuantType
from PIL import Image
class W(nn.Module):
    def __init__(s,v): super().__init__(); s.v=v; s.register_buffer('m',torch.tensor([.48145466,.4578275,.40821073])[None,:,None,None]); s.register_buffer('d',torch.tensor([.26862954,.26130258,.27577711])[None,:,None,None])
    def forward(s,x): return s.v((x-s.m)/s.d)
v,t=load(*MODELS['40']); m=W(v).eval(); torch.onnx.export(m,(torch.zeros(1,3,224,224),),'v.onnx',input_names=['x'],output_names=['e'],opset_version=17,dynamo=False)
quantize_dynamic('v.onnx','q.onnx',weight_type=QuantType.QUInt8,per_channel=False,op_types_to_quantize=['MatMul','Gemm']); os.system('ls -la v.onnx q.onnx')
D=json.load(open('coco.json')); ids=list(D); so=rt.SessionOptions(); so.intra_op_num_threads=4; q=rt.InferenceSession('q.onnx',so); I=None
def img(i): return (np.array(Image.open(f'coco/{int(i):012d}.jpg').convert('RGB').resize((224,224),Image.BICUBIC)).transpose(2,0,1)/255.).astype('f4')[None]
Q=np.concatenate([q.run(None,{'x':img(i)})[0] for i in ids]); np.save('Q.npy',Q); 
V=[l.split('=') for l in open('tu.txt') if '=' in l and l[0]!='#']; TP=['a photo of {}.','{}','a video frame of {}.','a blurry photo of {}.']
E=torch.stack([F.normalize(enc(t,[p.format(x.strip()) for x in b.split(';') for p in TP]).mean(0),dim=0) for _,b in V]); np.save('E.npy',E.numpy())
