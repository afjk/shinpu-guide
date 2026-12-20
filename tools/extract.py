"""python tools/extract.py /path/to/terrain
Export the original ground mesh as an exact float32 grid, and copy its JPEG assets.
Source: 山梨県「山梨県点群データ（航空LP・MMS）」CC BY 4.0
https://www.geospatial.jp/ckan/dataset/yamanashi-pointcloud-2024
"""
import sys,struct,hashlib,json
from pathlib import Path
import numpy as np
src=Path(sys.argv[1])
out=Path(__file__).resolve().parent.parent/'dist'
def export(doc,buffers,k):
    def chunk(i):
        v=doc['bufferViews'][i];start=v.get('byteOffset',0)
        return memoryview(buffers[v['buffer']])[start:start+v['byteLength']]
    def accessor(i):
        a=doc['accessors'][i]
        return np.frombuffer(chunk(a['bufferView']),{5123:'<u2',5126:'<f4'}[a['componentType']]).reshape(a['count'],-1)
    h=np.full((600*k+1,800*k+1),np.nan,'<f4')
    count=0
    for prim in doc['meshes'][0]['primitives']:
        v=accessor(prim['attributes']['POSITION'])
        uv=accessor(prim['attributes']['TEXCOORD_0']);uv=uv/65535 if uv.dtype.kind=='u' else uv
        assert np.allclose(uv,v[:,[0,2]]/[800,-600],atol=1/65535)
        x,y,z=v.T
        assert ((x*k)%1==0).all() and ((z*k)%1==0).all()
        h[(-z*k).astype(int),(x*k).astype(int)]=y
        ind=accessor(prim['indices']).reshape(-1,3)
        count+=len(ind)
        t=v[ind]; assert (np.abs(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])[:,1])==1/k**2).all()
        if prim==doc['meshes'][0]['primitives'][0]:print(t[:2])
    assert np.isfinite(h).all() and count==960000*k*k
    h.tofile(out/f'surface{k}.bin')
    print(k,h.min(),h.max(),h[350*k,410*k],count)
    for i,name in enumerate(['relief','relief-lines','aerial','aerial-lines']):
        data=chunk(doc['images'][i]['bufferView'])
        assert data[:2]==b'\xff\xd8'
        if k==2 and i in (0,2):
            assert (out/(name+'.jpg')).read_bytes()==data
            continue
        (out/(name+('' if k==1 else '-fine')+'.jpg')).write_bytes(data)
b=(src/'shinpu-terrain-hires.glb').read_bytes()
assert hashlib.sha256(b).hexdigest()=='402711936f31e93588a87d95fa486aa1537976fc0d5e120d15173b92eb6edbc4'
n=struct.unpack_from('<I',b,12)[0];export(json.loads(b[20:20+n]),[b[28+n:]],1)
maxpath=src/'shinpu-terrain-max.gltf'
if maxpath.is_file():
    d=json.loads(maxpath.read_text()); export(d,[(src/v['uri']).read_bytes() for v in d['buffers']],2)
