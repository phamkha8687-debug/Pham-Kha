import torch,tap as tr,gen,sys,gzip,base64,numpy as np,onnx,onnxruntime as rt
from onnx import numpy_helper as nh,helper,TensorProto as TP
m=tr.Net(); m.load_state_dict(torch.load('m.pt')); m.eval()
torch.onnx.export(m,torch.randn(1,3,40,160),'d.onnx',input_names=['x'],output_names=['y'],dynamic_axes={'x':{0:'b',3:'w'},'y':{0:'b',1:'t'}},opset_version=17,dynamo=False)
o=onnx.load('d.onnx'); new=[]; keep=[]
for t in o.graph.initializer: # trọng số 16 bit, đổi về 32 bit lúc mở
    a=nh.to_array(t)
    if a.dtype==np.float32 and a.size>64:
        o2=nh.from_array(a.astype(np.float16),t.name+'_h'); keep.append(o2); new.append(helper.make_node('Cast',[t.name+'_h'],[t.name],to=TP.FLOAT))
    else: keep.append(t)
nodes=list(o.graph.node); del o.graph.initializer[:]; o.graph.initializer.extend(keep); del o.graph.node[:]; o.graph.node.extend(new+nodes); onnx.save(o,'d16.onnx')
x=np.random.randn(1,3,40,200).astype('f'); a=rt.InferenceSession('d.onnx').run(None,{'x':x})[0]; b=rt.InferenceSession('d16.onnx').run(None,{'x':x})[0]; print('lệch',abs(a-b).max())
z=gzip.compress(open('d16.onnx','rb').read(),9); open('../../vendor/doc-chu/docviet.js','w').write('Studio.Ort.part("docviet","%s");'%base64.b64encode(z).decode()); print(len(z)); print(repr(gen.CH))
