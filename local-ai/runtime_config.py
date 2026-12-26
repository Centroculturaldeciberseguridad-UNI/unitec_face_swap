"""Preferencias locales y aceleración verificada al calentar el modelo real."""
import csv
import json
from pathlib import Path
import subprocess

RUNTIME_FILE = Path(__file__).resolve().parent.parent / '.ai-runtime.json'

def preferences(path=RUNTIME_FILE):
    try:
        value=json.loads(Path(path).read_text(encoding='utf-8'))
        return value if isinstance(value,dict) and value.get('provider') in {'auto','cuda','dml','cpu'} else {}
    except (OSError,ValueError):return {}

def nvidia_devices(run=None):
    """Inventario del controlador; el índice no es un porcentaje de uso."""
    try:
        result=(run or subprocess.run)(['nvidia-smi','--query-gpu=index,name,driver_version,memory.total','--format=csv,noheader,nounits'],capture_output=True,text=True,timeout=3,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        if result.returncode:return []
        return [{'index':int(row[0]),'name':row[1].strip(),'driver':row[2].strip(),'memory_mb':int(row[3])} for row in csv.reader(result.stdout.splitlines(),skipinitialspace=True) if len(row)==4]
    except (OSError,ValueError,subprocess.TimeoutExpired):return []

def require_acceleration(provider,required=False):
    if required and provider!='CUDAExecutionProvider':
        raise RuntimeError('El modo RTX requiere CUDA funcionando. Ejecuta preparar-rtx-ia.bat y diagnosticar-ia.bat; no se iniciará en CPU.')

def provider_plan(available, requested='auto', device=0):
    names={'cuda':'CUDAExecutionProvider','dml':'DmlExecutionProvider','cpu':'CPUExecutionProvider'}
    if requested not in {'auto',*names}:
        raise ValueError('ANOTHERFACE_PROVIDER debe ser auto, cuda, dml o cpu.')
    device=int(device)
    if device<0:raise ValueError('ANOTHERFACE_GPU_DEVICE debe ser un entero mayor o igual a cero.')
    order=['cuda','dml','cpu'] if requested=='auto' else [requested,'cpu']
    result=[]
    for key in dict.fromkeys(order):
        name=names[key]
        if name in available:
            options={} if key=='cpu' else {'device_id':str(device)}
            if key=='cuda':options.update({'cudnn_conv_algo_search':'HEURISTIC','do_copy_in_default_stream':'1','use_tf32':'1'})
            result.append((name,options))
    if not result:raise RuntimeError('No hay un proveedor ONNX compatible instalado.')
    return result
