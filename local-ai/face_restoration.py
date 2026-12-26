"""GFPGAN opcional, alineado a FFHQ; mezcla acotada para conservar gesto y luz."""
import time
import cv2
import numpy as np
from inference_runner import StaticRunner
from model_config import model_manifest

def installed(folder):
    item=next(x for x in model_manifest() if x.get('group')=='restoration')
    path=folder/item['name'];return path if path.exists() and path.stat().st_size==item['bytes'] else None

def restoration_allowed(mode,snapshot,base_ms,restore_ms,target_fps):
    if mode=='off':return False
    if snapshot or mode=='quality':return True
    # Reserva tiempo para codificar y presentar: activar otra red solo si cabe.
    return base_ms+restore_ms+3<=1000/max(15,min(60,target_fps))

def blend_restoration(original,restored,points,amount=.35):
    # Evitar recuperar el tono plano de un retrato de entrenamiento de GFPGAN.
    size=original.shape[0];base=original.astype(np.float32);fixed=restored.astype(np.float32)
    low_a=cv2.GaussianBlur(base,(0,0),max(2,size*.035))
    low_b=cv2.GaussianBlur(fixed,(0,0),max(2,size*.035))
    detail=np.clip((fixed-low_b)-(base-low_a),-35,35)
    mask=np.ones((size,size),np.float32)*amount
    # La cavidad oral y los iris conservan su contenido generado, incluida la lengua.
    for ids in [[78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95],[33,160,158,133,153,144],[263,387,385,362,380,373]]:
        hole=np.zeros((size,size),np.float32)
        cv2.fillConvexPoly(hole,cv2.convexHull(np.rint(points[ids]).astype(np.int32)),1)
        hole=cv2.GaussianBlur(hole,(0,0),max(1,size*.008));mask*=1-hole*.95
    return np.uint8(np.rint(np.clip(base+detail*mask[:,:,None],0,255)))

class FaceRestorer:
    def __init__(self,path,session_factory,device):
        self.session=session_factory(path)
        if self.session.get_providers()[0]!='CUDAExecutionProvider':raise RuntimeError('La restauración en vivo requiere CUDA.')
        self.session.disable_fallback();self.runner=StaticRunner(self.session,device)
        self.input=self.session.get_inputs()[0]
        tensor=np.zeros((1,3,512,512),np.float32)
        started=time.perf_counter();result=self.runner.run({self.input.name:tensor})[0]
        if result.shape!=(1,3,512,512) or not np.isfinite(result).all():raise RuntimeError('Salida GFPGAN no válida.')
        started=time.perf_counter();self.runner.run({self.input.name:tensor})
        self.ms=max(1,(time.perf_counter()-started)*1000)+3

    def restore(self,image,points,alignment,five_points,ffhq):
        start=time.perf_counter();size=image.shape[0]
        matrix=alignment(five_points(points),512,ffhq)
        crop=cv2.warpAffine(image,matrix,(512,512),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT_101)
        tensor=cv2.dnn.blobFromImage(crop,1/127.5,(512,512),(127.5,127.5,127.5),swapRB=True)
        result=self.runner.run({self.input.name:tensor})[0]
        if result.shape!=(1,3,512,512) or not np.isfinite(result).all():raise RuntimeError('GFPGAN devolvió una imagen no válida.')
        pixels=np.clip((result[0].transpose(1,2,0)[:,:,::-1]+1)*127.5,0,255)
        inverse=cv2.invertAffineTransform(matrix)
        restored=cv2.warpAffine(pixels,inverse,(size,size),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT_101)
        output=blend_restoration(image,restored,points)
        elapsed=(time.perf_counter()-start)*1000;self.ms=self.ms*.7+elapsed*.3
        return output,elapsed
