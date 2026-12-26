"""Prueba el modelo instalado y cuenta nodos realmente ejecutados en CUDA."""
import argparse
from collections import Counter
from importlib.metadata import version, PackageNotFoundError
import json
import os
from pathlib import Path
import socket
import tempfile
import time
from runtime_config import RUNTIME_FILE, nvidia_devices

def profile_providers(events):
    return dict(Counter(e.get('args',{}).get('provider') for e in events if e.get('cat')=='Node' and e.get('args',{}).get('provider')))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--configure',choices=['cuda','dml','cpu'])
    args=parser.parse_args()
    try:
        with socket.create_connection(('127.0.0.1',8766),timeout=.3):pass
    except OSError:pass
    else:parser.error('Detén el motor con Ctrl + C antes de diagnosticar; no se cargará otra copia.')
    if args.configure:
        os.environ['ANOTHERFACE_PROVIDER']=args.configure
        os.environ['ANOTHERFACE_REQUIRE_CUDA']='1' if args.configure=='cuda' else '0'
    versions={}
    for name in ['onnxruntime-gpu','onnxruntime-directml','onnxruntime','nvidia-cudnn-cu12','nvidia-cuda-runtime-cu12','nvidia-cublas-cu12']:
        try:versions[name]=version(name)
        except PackageNotFoundError:pass
    print(json.dumps({'nvidia':nvidia_devices(),'packages':versions},ensure_ascii=False,indent=2),flush=True)
    # Un fallo nativo puede dejar abierto el JSON de perfil durante el
    # desenrollado de la excepción. WinError 32 no debe ocultar el fallo CUDA.
    with tempfile.TemporaryDirectory(prefix='another-face-profile-',ignore_cleanup_errors=True) as temp:
        os.environ['ANOTHERFACE_PROFILE_DIR']=temp
        from engine import FaceEngine
        from benchmark import summarize
        import numpy as np
        engine=None
        try:
            engine=FaceEngine(os.getenv('ANOTHERFACE_MODELS',str(Path(__file__).parent/'models')))
            feed={}
            for item in engine.inputs:
                value=np.zeros(tuple(int(x) for x in item.shape),dtype=np.float16 if item.type=='tensor(float16)' else np.float32)
                if value.ndim==2:value[0,0]=1
                feed[item.name]=value
            if hasattr(engine,'avatar'):feed=engine.avatar.benchmark_feed
            samples=[]
            for _ in range(5):
                start=time.perf_counter();(engine.runner.run(feed) if getattr(engine,'runner',None) else engine.swapper.run(None,feed));samples.append((time.perf_counter()-start)*1000)
            profile=Path(engine.swapper.end_profiling())
            nodes=profile_providers(json.loads(profile.read_text()))
            report={'model':engine.model_name,'provider':engine.provider,'device_index':engine.device,'gpu':engine.gpu_info,'nodes_by_provider':nodes,'cuda_io_binding':bool(getattr(getattr(engine,'runner',None),'enabled',False)),'restoration_available':bool(getattr(engine,'restorer',None)),'warning':engine.acceleration_warning,**summarize(samples)}
            print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)
            if args.configure=='cuda' and not nodes.get('CUDAExecutionProvider'):
                raise RuntimeError('No se observaron nodos CUDA. No se guardó la configuración RTX.')
            if args.configure:
                RUNTIME_FILE.write_text(json.dumps({'provider':args.configure,'device':engine.device},indent=2)+'\n',encoding='utf-8')
                print('Configuración local guardada. No se modificó .env.ai ni su token.',flush=True)
            print('GPU 0 es el índice del dispositivo, no un porcentaje de uso. Los tiempos son de una pasada; no incluyen cámara, registro ni red.',flush=True)
        finally:
            if engine:engine.close()

if __name__=='__main__':
    try:main()
    except Exception as error:
        print('Diagnóstico detenido: '+str(error),flush=True)
        raise SystemExit(1)
