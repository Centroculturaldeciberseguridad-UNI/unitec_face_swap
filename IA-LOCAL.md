# IA local en Another Face 1.19.1

**Error de DLL cuDNN en Windows:** con el motor detenido ejecuta `reparar-cuda-ia.bat` después de actualizar los archivos. Conserva `.env.ai`, `.venv-ai` y los modelos. Detalles en [MEJORAS-RETRATO.md](MEJORAS-RETRATO.md).

En RTX 5060, ejecuta `preparar-rtx-ia.bat` una vez. Incluye HyperSwap, restauración GFPGAN opcional a 512 y diagnóstico CUDA. La entrega añade vídeo binario persistente y objetivo de 60 FPS; la tasa real se mide en cada equipo. Consulta [MEJORAS-RETRATO.md](MEJORAS-RETRATO.md) para actualizar sin perder modelos o claves.

Intercambio neuronal utiliza HyperSwap 256 o InSwapper 128. Esta entrega añade configuración CUDA verificada para RTX y reduce el trabajo redundante de CPU y las texturas antiguas. LivePortrait sigue como opción fotográfica explícita. Consulta [MEJORAS-RETRATO.md](MEJORAS-RETRATO.md).

## Primera instalación en Windows

Necesitas Node.js 22 y Python 3.12 de 64 bits. Abre PowerShell en la carpeta que contiene `package.json`:

```powershell
.\instalar-ia-local.bat
npm.cmd run start:ai
```

El instalador crea `.venv-ai`, instala las dependencias y descarga unos 452 MB de pesos básicos. Verifica su tamaño y SHA-256 y reutiliza los completos. No necesitas activar el entorno manualmente. Deja la terminal abierta y visita `http://localhost:3000`. Si falta Python, consulta [INICIO-RAPIDO.md](INICIO-RAPIDO.md).

Avatar fotográfico y los filtros del navegador funcionan sin Python con `npm.cmd start`. Para generar con IA local, selecciona **Intercambio neuronal · Cámara**. El arranque calienta el modelo antes de anunciar que está listo.

## Actualizar en la misma PC

Detén el motor con Ctrl + C, reemplaza el código y conserva `.env`, `.env.ai`, `.venv-ai` y `local-ai/models`. Ejecuta `npm.cmd ci`. Si ya usas CUDA de esta entrega, no hace falta reinstalarlo por cambios posteriores de código. Para migrar una NVIDIA desde DirectML o CUDA antiguo ejecuta preparar-rtx-ia.bat una vez.

HyperSwap opcional:

```powershell
.\mejorar-ia-local.bat
$env:ANOTHERFACE_SWAPPER="auto"
npm.cmd run start:ai
```

LivePortrait opcional:

```powershell
.\instalar-avatar-local.bat
$env:ANOTHERFACE_SWAPPER="avatar"
npm.cmd run start:ai
```

La primera instalación añade 339 MB; si ya tienes los cuatro modelos de LivePortrait, solo descarga dos redes de ajuste que suman 732443 bytes (0,74 MB). El comando con la variable sirve la web y Avatar en esa PC. Para volver a la selección automática en esa terminal, detén el proceso, ejecuta `Remove-Item Env:ANOTHERFACE_SWAPPER` e inicia de nuevo. La selección automática prefiere HyperSwap completo y después InSwapper; instalar Avatar no la cambia.

## Fondo opcional con LaMa

Con el motor detenido, ejecuta `.\instalar-relleno-ia.bat`. Descarga 208 MB con revisión y SHA-256 fijados y reutiliza el entorno sin cambiar el runtime GPU. Reinicia el motor y utiliza **Retirar contorno original → Generar fondo con IA · LaMa**. Se ejecuta una vez por preparación, en CPU y en un proceso hijo. Primero se liberan las sesiones faciales; cuando termina el hijo se reconstruye el motor facial y se preparan nuevas referencias. No se ejecuta por fotograma ni se intenta DirectML para LaMa. La cámara debe permanecer fija y el fondo puede contener detalles inventados. La alternativa **Capturar fondo** conserva el fondo real sin descargar LaMa. Consulta MEJORAS-RETRATO.md para los controles.

## Página en Render, motor en tu PC

Sigue [MIGRAR-RENDER.md](MIGRAR-RENDER.md). Después de preparar `.env.ai`, la terminal del motor utiliza `.\iniciar-intercambio-ia.bat`. Para animación fotográfica LivePortrait, utiliza `.\iniciar-avatar-ia.bat` y selecciona esa opción explícita en la página. La segunda terminal mantiene el túnel.

Actualiza también Render para el protocolo 5. Mantén el mismo token; cambia la URL solo cuando reinicies el túnel. En Render se ejecuta `npm start`, sin instalar Python ni los pesos. No inicies `start:ai` y `start:worker` simultáneamente.

## Proveedores y aceleración

El instalador detecta NVIDIA mediante `nvidia-smi` y prepara CUDA; si no encuentra NVIDIA prepara DirectML. Para una RTX, incluido el caso de la RTX 5060:

```powershell
.\preparar-rtx-ia.bat
.\iniciar-rtx-ia.bat
```

Detén antes cualquier motor. El primer comando instala ONNX Runtime GPU 1.26.0, bibliotecas CUDA 12.8 o posteriores de la rama 12 y cuDNN 9.7 o posterior de la rama 9, prepara HyperSwap y verifica nodos CUDA ejecutando el modelo real. Necesita espacio para bibliotecas y caché; no cambia `.env.ai`. Requiere un controlador NVIDIA compatible con esas bibliotecas. No instala ni actualiza el controlador de Windows.

El arranque RTX exige CUDA y no acepta un motor CPU. La preferencia se conserva localmente en `.ai-runtime.json`, excluido de Git. El nombre y la memoria de la NVIDIA se consultan al controlador y se muestran si está disponible; `GPU 0` es el índice. El diagnóstico muestra el proveedor real y el número de eventos de nodos por proveedor, sin confundirlos con porcentajes.

Prueba local en la misma laptop, con el motor anterior detenido:

```powershell
.\iniciar-rtx-ia.bat --local
```

Abre `http://localhost:3000`. Este modo usa el motor local directamente y comparte la clave de `.env.ai` entre la web y Python. Para volver a Render detén esa terminal e inicia `.\iniciar-rtx-ia.bat` y el túnel en otra terminal.

Para medir sin duplicar sesiones, detén el motor y ejecuta:

```powershell
.\diagnosticar-ia.bat
```

Para elegir expresamente otro runtime usa `.\instalar-ia-local.bat --dml` o `--cpu`. El instalador guarda esa elección después de probar el modelo. El arranque ordinario conserva la alternativa CPU con aviso; el arranque RTX estricto no la permite. Algunas operaciones de control o forma pueden seguir en CPU aunque el modelo use CUDA.

## Flujo de procesamiento

1. La foto frontal y hasta dos perfiles se analizan en el navegador. La cámara utiliza Face Landmarker en un Worker, con VIDEO dentro de un recorte estable y reinicio al reencuadrar. La estabilización externa acota su desfase. La captura y el registro de imágenes usan IMAGE independiente.
2. Avatar rápido selecciona la fotografía adecuada y la reproyecta mediante geometría facial de profundidad estimada. No llama al generador ni transmite video a la PC.
3. En Neuronal, el cliente envía un recorte sin espejo y los puntos de ese mismo fotograma. ArcFace combina las referencias una vez. LivePortrait precalcula además las características de apariencia por vista.
4. El motor devuelve una textura alineada y la transformación. El navegador registra su malla en paralelo, ajusta las proporciones y la proyecta sobre el seguimiento actual. El rostro sigue la cámara entre respuestas y la compensación local actualiza diferencias de ojos y boca, sin contarlas como generaciones nuevas.
5. Se limita la corrección de luz y se evita volver a introducir la textura de la piel original. El cabello conserva su apariencia de cámara en intercambio; la piel visible de cuello, orejas, brazos y manos se ajusta al tono elegido cuando la segmentación la reconoce. Ropa y fondo se conservan.
6. Hay una petición neuronal en vuelo. Las muestras intermedias se descartan; las de otra referencia no reaparecen después de cambiarla o apagar.

LivePortrait produce una imagen de 512 con una pasada. HyperSwap produce 256 e InSwapper 128; su opción Más detalle utiliza cuatro fases. Aumentar el tamaño mostrado no inventa detalle entrenado.

## Medir sin confundir los contadores

```powershell
.\medir-ia-local.bat
```

Para LivePortrait: `.\medir-ia-local.bat --avatar`. Detén antes el motor; el medidor se niega a cargar otra copia si el puerto está ocupado. Usa tensores sintéticos, descarta el calentamiento y mide solo una pasada del generador.

**Vista** cuenta composiciones, **Seguimiento** detecciones y **IA** resultados nuevos recibidos. No se cuentan predicciones como detecciones ni reproyecciones como generaciones. Para 30 generaciones por segundo no basta una vista fluida: el cómputo y el recorrido deben sostenerlo. En CPU, LivePortrait puede tardar varios segundos. Consulta las mediciones y límites en [MEJORAS-RETRATO.md](MEJORAS-RETRATO.md).

## Linux y macOS

```bash
python3.12 -m venv .venv-ai
.venv-ai/bin/python -m pip install -r local-ai/requirements.txt
.venv-ai/bin/python local-ai/download_models.py
npm ci
npm run start:ai
```

Opcionalmente descarga Avatar con `.venv-ai/bin/python local-ai/download_models.py --avatar` y selecciona `ANOTHERFACE_SWAPPER=avatar`. Otra instalación puede indicarse con `ANOTHERFACE_PYTHON`; los pesos con `ANOTHERFACE_MODELS`. No se incluye aceleración Metal en este proyecto.

## Datos y pruebas

En modo neuronal remoto, las referencias y los recortes pasan por Render y Cloudflare hacia la PC, según el aviso visible. No se envían a los distribuidores de pesos. El motor no escribe fotos en disco; conserva vectores y, en Avatar, características de apariencia en RAM. Máximo tres referencias Avatar u ocho de intercambio, vencimiento tras 15 minutos sin uso y limpieza periódica. LaMa recibe una imagen y sus puntos cuando se solicita generar el fondo; la imagen preparada permanece en memoria del navegador. Solo se guarda una captura al pulsar Tomar foto.

Pruebas:

```powershell
npm.cmd test
.\.venv-ai\Scripts\python.exe -m unittest discover -s local-ai -p "test_*.py" -v
```

Pasan 150 pruebas JavaScript y 69 Python. Se probaron modelos reales HyperSwap y GFPGAN, seguimiento, transporte binario, composición WebGL y foto en Chromium con cámara simulada y CPU/SwiftShader. La restauración completa también se comprobó en CPU mediante una configuración de prueba; el arranque normal la reserva a CUDA. No se ha medido la RTX 5060, su cámara física ni el despliegue Render/Cloudflare del usuario. Consulta RENDIMIENTO.md para separar integración de FPS medidos.

Los pesos se descargan explícitamente con revisión, tamaño y SHA-256 en `local-ai/models.json`; no se incluyen en el ZIP. ArcFace/InSwapper son de investigación no comercial; HyperSwap indica ResearchRAIL-MS. LaMa indica Apache 2.0. El código original LivePortrait es MIT, con condiciones separadas para componentes de terceros. Consulta [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
