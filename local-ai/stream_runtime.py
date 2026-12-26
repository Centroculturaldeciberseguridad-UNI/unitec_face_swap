"""Comprueba el transporte real de Uvicorn antes de cargar los modelos."""
import argparse
import importlib
from pathlib import Path
import subprocess
import sys


def websocket_protocol(import_module=importlib.import_module):
    """Importar el adaptador detecta también dependencias rotas o incompatibles."""
    for protocol in ("websockets", "wsproto"):
        try:
            import_module("uvicorn.protocols.websockets." + protocol + "_impl")
            return protocol
        except (ImportError, AttributeError, OSError):
            continue
    return None


def main(argv=None, run=subprocess.run, detect=websocket_protocol):
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--repair", action="store_true")
    group.add_argument("--check", action="store_true")
    args = parser.parse_args(argv)
    protocol = detect()
    if protocol:
        print("Vídeo binario preparado · WebSocket " + protocol, flush=True)
        return 0
    requirements = str(Path(__file__).with_name("requirements-stream.txt"))
    if not args.repair:
        print("Falta el transporte WebSocket de Python. Ejecuta reparar-video-ia.bat.", file=sys.stderr)
        return 1
    print("Preparando WebSocket en este entorno Python; se conservan CUDA y los modelos…", flush=True)
    try:
        install = run([sys.executable, "-m", "pip", "install", "--disable-pip-version-check",
                       "--upgrade", "-r", requirements], check=False)
        if install.returncode:
            print("No se pudo instalar WebSocket. Revisa el error de pip y ejecuta reparar-video-ia.bat.", file=sys.stderr)
            return 1
        # Un proceso nuevo evita reutilizar módulos cargados antes de reparar pip.
        checked = run([sys.executable, "-u", str(Path(__file__).resolve()), "--check"], check=False)
        return 0 if checked.returncode == 0 else 1
    except OSError as error:
        print("No se pudo preparar el vídeo: " + str(error), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
