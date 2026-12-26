"""Registrar bibliotecas NVIDIA del mismo entorno antes de crear sesiones CUDA."""
import ctypes
from importlib import metadata
import os
from pathlib import Path
import platform
import sysconfig

_directories = {}
_libraries = {}
_components = ('cuda_runtime', 'cublas', 'cuda_nvrtc', 'nvjitlink', 'cufft', 'curand', 'cudnn')

def nvidia_dll_directories(site_packages=None):
    roots = [Path(site_packages)] if site_packages is not None else list(dict.fromkeys(Path(sysconfig.get_path(k)) for k in ('purelib', 'platlib')))
    directories = []
    for root in roots:
        for component in _components:
            folder = root / 'nvidia' / component / 'bin'
            if not folder.is_dir():
                continue
            for dll in sorted(folder.rglob('*.dll')):
                parent = dll.parent.resolve()
                if parent not in directories:
                    directories.append(parent)
    return directories

def register_dll_directories(directories):
    # cuDNN usa LoadLibraryA para algunas subbibliotecas: necesita PATH,
    # además de AddDllDirectory. Los handles deben vivir todo el proceso.
    paths = list(dict.fromkeys(str(Path(p).resolve()) for p in directories))
    known = {p.casefold() for p in paths}
    current = [p for p in os.environ.get('PATH', '').split(os.pathsep) if p and p.casefold() not in known]
    if paths:
        os.environ['PATH'] = os.pathsep.join([*paths, *current])
    for path in paths:
        key = path.casefold()
        if key not in _directories and hasattr(os, 'add_dll_directory'):
            _directories[key] = os.add_dll_directory(path)

def bundled_cudnn_files(distribution=None):
    try:
        dist = distribution or metadata.distribution('nvidia-cudnn-cu12')
    except metadata.PackageNotFoundError:
        return []
    # RECORD distingue una instalación incompleta de una versión anterior
    # que nunca incluía Tensor IR. No se exige ese archivo a todas las 9.x.
    return [Path(dist.locate_file(p)).resolve() for p in (dist.files or []) if Path(p).name.lower().startswith('cudnn') and str(p).lower().endswith('.dll')]

def check_cudnn_files(files):
    missing = [p.name for p in files if not p.is_file()]
    if missing:
        raise RuntimeError('La instalación cuDNN está incompleta: ' + ', '.join(missing) + '. Ejecuta reparar-cuda-ia.bat con el motor detenido.')

def prepare_cuda_libraries(ort):
    windows = platform.system() == 'Windows'
    directories = nvidia_dll_directories() if windows else []
    if windows:
        register_dll_directories(directories)
        files = bundled_cudnn_files()
        check_cudnn_files(files)
    if hasattr(ort, 'preload_dlls'):
        ort.preload_dlls(directory='')
    if windows:
        # Comprobar las DLL que realmente están instaladas antes de que cuDNN
        # intente abrirlas desde un kernel y termine el proceso sin contexto.
        files = files or [p for folder in directories for p in folder.glob('cudnn*.dll')]
        for file in files:
            key = str(file).casefold()
            if key in _libraries:
                continue
            try:
                _libraries[key] = ctypes.WinDLL(str(file))
            except OSError as error:
                raise RuntimeError('No se pudo cargar ' + file.name + ' desde ' + str(file.parent) + '. Puede faltar una dependencia CUDA/NVRTC o el runtime Visual C++. Ejecuta reparar-cuda-ia.bat. Detalle: ' + str(error)) from error
    return {'dll_directories': [str(p) for p in directories], 'cudnn_dlls_checked': len(files) if windows else 0}

def main():
    if platform.system() != 'Windows':
        raise RuntimeError('Esta comprobación de DLL corresponde a Windows.')
    import onnxruntime as ort
    if 'CUDAExecutionProvider' not in ort.get_available_providers():
        raise RuntimeError('Falta ONNX Runtime GPU en .venv-ai. Ejecuta preparar-rtx-ia.bat.')
    result = prepare_cuda_libraries(ort)
    print('Bibliotecas CUDA/cuDNN cargadas: ' + str(result['cudnn_dlls_checked']) + ' DLL cuDNN comprobadas.', flush=True)
    print('El diagnóstico del modelo comprobará después las operaciones de GPU.', flush=True)

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print('Bibliotecas CUDA: ' + str(error), flush=True)
        raise SystemExit(1)
