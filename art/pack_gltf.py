"""Compact Blender GLBs with KHR_mesh_quantization normals and RGBA8 colors.

For the Skybreach mesh kits only. Expects the Blender exporter defaults
(one buffer, separate views for each attribute, no embedded images).
"""
import json
import struct


def pack_gltf(path):
    data = path.read_bytes()
    magic, version, length, json_size, kind = struct.unpack_from('<4sIII4s',data)
    assert magic == b'glTF' and version == 2 and len(data) == length and kind == b'JSON'
    doc = json.loads(data[20:20+json_size])
    binary = memoryview(data)[28+json_size:]
    assert len(doc['buffers']) == 1 and 'images' not in doc
    out = bytearray()
    attrs = {i:kind for m in doc['meshes'] for p in m['primitives'] for kind,i in p['attributes'].items()}
    views = {a['bufferView']:(attrs.get(i),a) for i,a in enumerate(doc['accessors'])}
    assert len(views) == len(doc['accessors']) == len(doc['bufferViews'])
    for i,view in enumerate(doc['bufferViews']):
        name, a = views[i]
        start = view.get('byteOffset',0)
        raw = binary[start:start+view['byteLength']]
        assert not a.get('byteOffset') and 'byteStride' not in view
        if name == 'NORMAL':
            assert a['type'] == 'VEC3' and a['componentType'] == 5126
            raw = b''.join(struct.pack('<bbbx',*(round(v*127) for v in normal))
                           for normal in struct.iter_unpack('<3f',raw))
            view['byteStride'] = 4
            a.update(componentType=5120, normalized=True)
        elif name == 'COLOR_0' and a['componentType'] == 5123:
            assert a['normalized'] and a['type'] == 'VEC4'
            raw = bytes((v+128)//257 for v, in struct.iter_unpack('<H',raw))
            a['componentType'] = 5121
        view.update(byteOffset=len(out),byteLength=len(raw))
        out.extend(raw)
        out.extend(bytes(-len(out)%4))

    for group in ['extensionsUsed','extensionsRequired']:
        doc.setdefault(group,[]).append('KHR_mesh_quantization')
    doc['buffers'][0]['byteLength'] = len(out)
    header = json.dumps(doc,separators=(',',':')).encode()
    header += b' '*(-len(header)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(out),len(header),b'JSON')
                     +header+struct.pack('<I4s',len(out),b'BIN\x00')+out)
