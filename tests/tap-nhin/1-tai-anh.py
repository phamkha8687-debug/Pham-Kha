import zipfile,json,random,concurrent.futures as c,urllib.request
z=zipfile.ZipFile('cap.zip'); ann=json.loads(z.read('annotations/instances_val2017.json')); cat={x['id']:x['name'] for x in ann['categories']}; lab={}
W={i['id']:i['width']*i['height'] for i in ann['images']}
for a in ann['annotations']:
    if a['area']>W[a['image_id']]*.06: lab.setdefault(a['image_id'],set()).add(cat[a['category_id']])
cp={}
for a in json.loads(z.read('annotations/captions_val2017.json'))['annotations']: cp.setdefault(a['image_id'],[]).append(a['caption'])
random.seed(3); ids=random.sample(sorted(lab),900)
def g(i):
    f=f'coco/{i:012d}.jpg'
    try: urllib.request.urlretrieve(f'https://s3.amazonaws.com/images.cocodataset.org/val2017/{i:012d}.jpg',f); return i
    except Exception as e: return None
with c.ThreadPoolExecutor(24) as p: ok=[i for i in p.map(g,ids) if i]
json.dump({i:[sorted(lab[i]),cp[i]] for i in ok},open('coco.json','w')); print(len(ok))
