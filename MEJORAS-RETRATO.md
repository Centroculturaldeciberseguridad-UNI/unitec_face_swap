# Another Face 1.19.1 · Seguimiento continuo y menos espera

Esta entrega conserva GFPGAN 1.4 opcional al intercambio HyperSwap, buffers persistentes de ONNX en CUDA y transporte binario WebSocket. Solicita cámara y composición a 60 FPS y permite elegir 30 FPS para dar más tiempo al detalle. Los contadores separan vista, seguimiento y generaciones neuronales nuevas; seleccionar 60 no equivale a haber medido 60 rostros nuevos por segundo.

## Corrección 1.19.1: WebSocket de Python en entornos conservados

Si la terminal muestra `Unsupported upgrade request` y `No supported WebSocket library detected`, el motor puede estar funcionando en CUDA y aun así no aceptar el vídeo binario. `npm.cmd ci` instala las dependencias de Node, no las de Python. Conservar `.venv-ai` conserva también los paquetes que faltaban en ella.

Esta entrega comprueba el adaptador real de Uvicorn antes de cargar los modelos. Los dos arranques, local y remoto, instalan únicamente la dependencia de vídeo si hace falta, usando el Python seleccionado. Una reparación fallida detiene el arranque con un mensaje concreto. La comprobación también se puede ejecutar por separado:

```powershell
.\reparar-video-ia.bat
```

Después de actualizar el código, comprueba que `node -p "require('./package.json').version"` devuelva **1.19.1**. Ejecuta `npm.cmd ci` y `.\iniciar-rtx-ia.bat --local`, recarga con Ctrl + F5 y espera `Vídeo binario activo` en la terminal y `Vídeo binario` en el estado de la página. Los avisos repetidos ya no deben aparecer. La corrección conserva CUDA, token y modelos.

El servidor usa explícitamente el adaptador comprobado, una cola de recepción limitada y desactiva la compresión WebSocket adicional: las imágenes ya viajan como JPEG. El estado solo anuncia WebSocket cuando el adaptador se puede importar. La entrega conserva las mejoras de seguimiento de 1.19.0 y la identidad unificada de las tres referencias; no añade otro generador que reduzca el ritmo del vídeo.

Para comparar el parecido, utiliza el perfil **Más parecido**, referencias de la misma persona, la mezcla de ojos/boca originales en 0 e Interior de cámara desactivado. Empieza con una pasada y restauración Automática para medir la fluidez. Las generaciones nuevas transmiten ojos y boca de la IA; el compositor mantiene el movimiento local entre ellas. Más RAM por sí sola no reduce los 77 ms de inferencia mostrados por el equipo.

Se reprodujo un entorno con Uvicorn y sin biblioteca WebSocket: la comprobación lo rechazó, el reparador instaló `websockets==15.0.1` y una segunda comprobación en un proceso nuevo confirmó el adaptador. En Chromium se probó esta entrega con detección y composición reales y un intercambio simulado de 77 ms: mantuvo WebSocket, la malla visible y completó la captura, los cambios CPU/GPU y el diseño móvil. Se observaron 11,2 resultados/s en esa muestra; no es una medición de la RTX 5060 ni de calidad de identidad del generador.

## Cambios 1.19: fluidez del seguimiento

La vista, la cámara, la detección y la generación son ritmos distintos. Una vista a 30 FPS con detección a 2,2 FPS no significa 30 mediciones del rostro por segundo. Esta entrega corrige esperas y reinicios que podían producir esa diferencia.

- El seguimiento de vídeo utiliza un marco completo estable. Cambiar entre el tamaño del sensor y el canvas equivalente ya no invalida el estado temporal. La foto sigue usando un recorte independiente de mayor resolución.
- Automático comienza en CPU, mide su coste y compara GPU si la CPU necesita más de 25 ms. Si la GPU se vuelve lenta cuando trabaja CUDA, vuelve una vez a CPU. También se puede elegir CPU o GPU del navegador manualmente. La selección del seguimiento no cambia el proveedor CUDA del intercambio.
- Se conserva una sola captura reciente aunque el motor esté ocupado. Al liberar un hueco se envía esa muestra, sin esperar otra detección ni acumular fotografías antiguas.
- La preparación de JPEG usa otro trabajador con una imagen en curso. Evita que `canvas.toBlob` espere los huecos del hilo de dibujo. Si el trabajador no es compatible, utiliza codificación inmediata como alternativa. Conserva JPEG a calidad 0,92 y los tamaños neuronales anteriores.
- La visibilidad de una detección se mide desde su recepción y se adapta a su cadencia, con caducidad de 300 a 850 ms. La predicción de movimiento continúa limitada a 40 ms. Una detección explícita sin rostro retira la malla; no se extrapola indefinidamente.
- Se muestra Cámara por separado: fotogramas presentados por el navegador mediante `requestVideoFrameCallback`. Seguimiento cuenta detecciones y Generación IA cuenta resultados nuevos; no se cuentan dibujos repetidos como inferencias.
- La línea de tiempos separa procesador, detección, captura, JPEG, edad de malla y composición.

### Actualizar una instalación que ya funciona en CUDA

Detén el motor con Ctrl + C y copia el contenido de `Another-Face` sobre la carpeta actual. Conserva `.env`, `.env.ai`, `.venv-ai`, `.ai-runtime.json` y `local-ai/models`. No hace falta volver a descargar los modelos para estos cambios de navegador.

```powershell
npm.cmd ci
.\iniciar-rtx-ia.bat --local
```

Abre [http://localhost:3000](http://localhost:3000), recarga con Ctrl + F5 y comprueba la cabecera 1.19.1. Prueba Procesador del seguimiento: CPU, una pasada y Priorizar fluidez activado. Automático permite comparar después. Para Render hay que publicar también los archivos nuevos de `public`, actualizar la web y mantener las terminales del motor y túnel abiertas.

Prueba la laptop conectada al cargador. Si Cámara muestra pocos fotogramas, la entrada del navegador también está limitada; aumentar la frecuencia de inferencia sobre la misma imagen no añade movimiento de cámara.

### Evidencia de esta corrección

Pasan 163 pruebas JavaScript y 76 Python. Cubren cambio de delegado con una detección en vuelo, regreso de GPU lenta a CPU, continuidad con resultados de 450 ms, marco de vídeo equivalente, un solo JPEG en preparación y cancelaciones.

En Chromium 157 con cámara simulada de 30 FPS, CPU y SwiftShader, se comparó el recorrido de navegador con un motor de prueba que tarda 77 ms. La mediana observada de preparación JPEG pasó de unos 1084 ms en el hilo de interfaz a 32–37 ms con el trabajador. El escenario nuevo recibió aproximadamente 12 resultados por segundo, mantuvo visible la malla durante la muestra y completó una foto y un cambio de procesador sin errores de página o WebGL.

El detector MediaPipe, el codificador, el registro y el dibujo de esa prueba son reales. El intercambio de 77 ms es simulado para aislar el navegador: esas cifras no son una medición de HyperSwap ni de la RTX 5060 del usuario. La imagen neuronal y GFPGAN conservan la integración previa. Los FPS físicos se tienen que comprobar en la laptop y pueden variar con cámara, energía, navegador y carga.

## Corrección 1.18.1: cuDNN en Windows

Si aparece `Could not locate cudnn_engines_tensor_ir64_9.dll` o `CUDNN_STATUS_SUBLIBRARY_LOADING_FAILED`, detén el motor y actualiza los archivos. Conserva `.env`, `.env.ai`, `.venv-ai` y `local-ai/models`. Dentro de la carpeta del proyecto ejecuta:

```powershell
.\reparar-cuda-ia.bat
```

El reparador actualiza las bibliotecas del mismo entorno `.venv-ai`, añade NVRTC y nvJitLink de CUDA 12 y comprueba las DLL instaladas. Si sigue fallando su carga, reinstala cuDNN desde el paquete oficial antes de repetir la comprobación. Después ejecuta el diagnóstico con el modelo real en CUDA. No modifica referencias, modelos descargados ni token; no instala DLL sueltas en carpetas del sistema.

El arranque registra las carpetas NVIDIA en el PATH del proceso Python y conserva los handles de `AddDllDirectory`. Esto permite que cuDNN encuentre también las subbibliotecas que abre durante una convolución. La comprobación usa el registro de archivos del paquete instalado, por lo que no exige Tensor IR a una versión antigua que no lo incluía.

Se corrige además la limpieza del archivo temporal de perfil: un `WinError 32` en Windows ya no debe ocultar el fallo original de CUDA. Si el error continúa, conserva el nombre de DLL y el detalle que aparece antes de `Diagnóstico detenido`.

Las siete pruebas añadidas verifican descubrimiento de carpetas, registro antes de precargar, conservación de handles, detección de una instalación incompleta y mensajes de carga. Usan sustitutos de las llamadas Windows; no se ha ejecutado esta corrección en una RTX 5060 física. Las pruebas previas de imagen de la versión 1.18 se mantienen; esta corrección no cambia el generador ni la composición.

Fuentes: [ONNX Runtime: requisitos Windows](https://onnxruntime.ai/docs/install/), [precarga de DLL](https://onnxruntime.ai/docs/execution-providers/CUDA-ExecutionProvider.html#preload-dlls), [NVIDIA: dependencias dinámicas cuDNN](https://docs.nvidia.com/cudnn/installation/build-run-cudnn/).

## Actualizar la PC con RTX 5060

Detén el motor y el túnel con Ctrl + C. Copia el contenido de `Another-Face` del ZIP dentro de tu carpeta actual, sin crear otra carpeta anidada. Conserva `.env`, `.env.ai`, `.venv-ai`, `.ai-runtime.json` y `local-ai/models`. Usa una ruta corta fuera de WhatsApp, por ejemplo `C:\Users\franc\Another-Face`. En una PC nueva o al cambiar de ruta, crea el entorno Python de nuevo con el instalador; no copies `.venv-ai` desde otra ubicación.

Requisitos: Node.js 22 o posterior, Python 3.12 de 64 bits y controlador NVIDIA compatible. En PowerShell, dentro de la carpeta que contiene `package.json`:

```powershell
.\preparar-rtx-ia.bat
```

Este paso actualiza las dependencias, prepara CUDA, verifica HyperSwap y descarga GFPGAN si falta: 340 MB adicionales para el restaurador. Reutiliza modelos completos y conserva el token. Los pesos y las bibliotecas CUDA ocupan espacio fuera del ZIP. El diagnóstico confirma eventos de operaciones CUDA en el modelo de intercambio; no basta con que el nombre del proveedor esté instalado.

Primera prueba en la misma laptop, sin Render ni túnel:

```powershell
.\iniciar-rtx-ia.bat --local
```

Abre [http://localhost:3000](http://localhost:3000). Selecciona Intercambio neuronal, objetivo 60 FPS, restauración Automática y Priorizar fluidez. Mantén Interior de cámara desactivado para conservar la boca generada completa. Una foto frontal nítida y perfiles opuestos de la misma persona ayudan en los giros.

## Conectar Render

Detén la prueba local. Primera terminal:

```powershell
.\iniciar-rtx-ia.bat
```

Cuando aparezca Motor protegido disponible, segunda terminal dentro de la misma carpeta:

```powershell
.\iniciar-tunel-ia.bat
```

Publica también el código 1.19.1 en el repositorio conectado a Render, incluido `package-lock.json`, `neural-stream-proxy.js` y los archivos nuevos. Conserva el token de `.env.ai` y copia ese mismo valor a `ANOTHERFACE_AI_TOKEN` en Render. Si cambió el túnel, actualiza `ANOTHERFACE_AI_URL` con su raíz HTTPS. Guarda las variables, espera el despliegue y recarga la página. La cabecera y `engine_version` deben mostrar 1.19.1; los recursos usan caché v24.

No cambies claves al azar ante Failed to fetch. Comprueba primero que el motor arranque, que el túnel siga abierto y que Render tenga su URL actual. Si se interrumpe WebSocket, la aplicación intenta HTTP y vuelve a conectar el vídeo. El token privado sigue viajando solo entre servidores, fuera de la página y de la URL WebSocket.

## Cambios de esta versión

- **Transporte:** JPEG binario por una conexión persistente. Evita base64 y abrir una solicitud HTTP por cada fotograma de vídeo. La ventana de red se ajusta a la ida y vuelta, entre 2 y 12 solicitudes pendientes. Python ejecuta una inferencia a la vez y conserva un único fotograma pendiente: el más reciente. Los intermedios se descartan con confirmación, sin acumular una cola de gestos antiguos.
- **CUDA:** reutiliza memoria de entradas y salidas mediante I/O Binding cuando el modelo tiene formas fijas. Las imágenes cambian en los buffers existentes. Si esta optimización falla, utiliza la misma sesión y proveedor; no inicia otro motor CPU en secreto.
- **Detalle opcional:** GFPGAN trabaja alineado a 512. Se mezcla una cantidad limitada de detalle, conservando la luz y el color de baja frecuencia. Iris e interior oral reciben una protección adicional para reducir cambios en dientes, lengua y dirección de mirada.
- **Presupuesto de tiempo:** Automática utiliza GFPGAN en vídeo solo si su coste medido cabe junto al intercambio en el objetivo elegido. GFPGAN en cada resultado prioriza detalle y puede reducir FPS. En las fotos, Automática solicita una generación nueva con restauración si el modelo está disponible. Desactivada evita esa red adicional.
- **Perfil:** descarta la superficie facial que mira hacia atrás, ajusta la orientación cuando hay espejo y separa el borde semitransparente de la escritura de profundidad. Esto evita que triángulos de la mejilla lejana aparezcan por delante de la nariz. Ojos y boca se rellenan sin aplicar el descarte de la superficie exterior.
- **Color:** la exposición facial usa una ganancia acotada en lugar de sumar el mismo brillo a sombras y luces. La piel corporal usa el mismo criterio para conservar las sombras del cuello. El destino de matiz sigue siendo común entre vistas. Ojos e interior oral reciben menos corrección de piel.
- **Composición:** sigue el ritmo de la pantalla y reutiliza la última textura registrada mientras llegan generaciones nuevas. No vuelve a subir a WebGL un fotograma de cámara que no cambió. Una respuesta antigua no sustituye a otra más reciente.

El intercambio mantiene la identidad de referencia sobre el vídeo de cámara y deja el cabello fuera de su zona principal. Continúa usando 478 puntos detectados; los vértices refinados son interpolación de superficie, no miles de mediciones nuevas. La reconstrucción de una silueta menor necesita un fondo preparado y cámara fija. No se puede deducir con exactitud el fondo o un perfil oculto a partir de una sola foto.

## Medir 60 FPS

Con el motor detenido:

```powershell
.\diagnosticar-ia.bat
.\medir-ia-local.bat
```

El informe incluye proveedor, operaciones ejecutadas, I/O Binding, mediana, percentil 95 y presupuesto de 60 FPS de una pasada. Para generar 60 rostros nuevos por segundo, toda la ruta tiene que caber en unos 16,7 ms por fotograma. Cuatro pasadas y GFPGAN añaden trabajo. Una red remota puede aumentar la latencia aunque el vídeo mantenga buen ritmo; la composición local no convierte imágenes repetidas en generaciones nuevas.

Empieza con una pasada y Automática. Compara los tres contadores y los milisegundos de motor/ida y vuelta en local y Render. Activa GFPGAN permanente o cuatro pasadas después de esa medida, según la calidad y tasa que prefieras. `GPU 0` identifica un dispositivo y no significa 0 % de actividad.

## Validación

Pasan 163 pruebas JavaScript y 76 Python, incluidas autenticación de WebSocket, descarte del fotograma intermedio, orden de respuestas, límites de red, cancelación y reutilización de buffers ONNX con un modelo real en CPU. `npm audit --omit=dev` no informa vulnerabilidades en las dependencias Node de esta entrega.

Se ejecutaron los pesos reales de HyperSwap, ArcFace y GFPGAN. En Chromium se probó cámara simulada, detección facial, intercambio real en CPU, vídeo binario, registro de salida y preparación de una foto. La malla estándar y refinada se dibujó en frontal y giros controlados sin errores WebGL. Estas pruebas usan CPU y SwiftShader: comprueban integración y fallos visuales concretos, no rendimiento NVIDIA ni naturalidad perfecta con la cámara del usuario.

No hay una RTX 5060 disponible en este entorno. No se ha medido 60 FPS neuronales ni latencia física en ese equipo. Lengua, dientes, oclusiones y perfiles extremos siguen dependiendo del modelo, la imagen y el seguimiento. El diagnóstico incluido permite comprobar el equipo real sin atribuirle cifras inventadas.

## Fuentes técnicas

- [ONNX Runtime: I/O Binding](https://onnxruntime.ai/docs/performance/tune-performance/iobinding.html).
- [ONNX Runtime: CUDA](https://onnxruntime.ai/docs/execution-providers/CUDA-ExecutionProvider.html).
- [GFPGAN original](https://github.com/TencentARC/GFPGAN).
- [Contrato del restaurador ONNX](https://github.com/facefusion/facefusion/blob/master/facefusion/processors/modules/face_enhancer/core.py).
- [Render: WebSockets](https://render.com/docs/websocket).

Las revisiones, tamaños, SHA-256 y condiciones de los modelos están en `local-ai/models.json` y `THIRD_PARTY_NOTICES.md`.
