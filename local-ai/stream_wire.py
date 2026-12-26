"""Mismo protocolo binario AF18 que el navegador, sin fotografías en JSON."""
import json
import struct
MAX_PACKET=8*1024*1024

def encode(meta,image=b'',layer=b''):
    header=json.dumps({**meta,'image_length':len(image),'layer_length':len(layer)},separators=(',',':'),allow_nan=False).encode()
    if len(header)>65536 or 8+len(header)+len(image)+len(layer)>MAX_PACKET:raise ValueError('Fotograma demasiado grande.')
    return b'AF18'+struct.pack('<I',len(header))+header+image+layer

def decode(data):
    if not isinstance(data,bytes) or not 10<=len(data)<=MAX_PACKET or data[:4]!=b'AF18':raise ValueError('Paquete no válido.')
    size=struct.unpack('<I',data[4:8])[0]
    if size>65536 or size+8>len(data):raise ValueError('Cabecera no válida.')
    def invalid(_):raise ValueError('Número no finito.')
    meta=json.loads(data[8:8+size],parse_constant=invalid)
    if not isinstance(meta,dict):raise ValueError('Cabecera no válida.')
    n,m=meta.get('image_length'),meta.get('layer_length')
    if type(n) is not int or type(m) is not int or min(n,m)<0 or 8+size+n+m!=len(data):raise ValueError('Longitud de imagen no válida.')
    return meta,data[8+size:8+size+n],data[8+size+n:]

class LatestFrame:
    """Como máximo un fotograma pendiente; reemplazar libera el anterior."""
    def __init__(self):self.value=None
    def put(self,value):
        old=self.value;self.value=value;return old
    def take(self):
        value=self.value;self.value=None;return value
