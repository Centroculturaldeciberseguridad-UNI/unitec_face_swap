# Rendimiento · Another Face 1.19.1

Esta entrega conserva HyperSwap, CUDA, GFPGAN opcional y las correcciones DLL de 1.18.1. Cambia el recorrido del navegador para reducir esperas antes y después de la inferencia.

La 1.19.1 comprueba y repara la dependencia WebSocket del mismo entorno Python al arrancar. El estado informa el adaptador real y el servidor evita una segunda compresión sobre JPEG. Si vienes de 1.18.1, actualiza los archivos completos y ejecuta `reparar-video-ia.bat`; `npm.cmd ci` por sí solo no instala paquetes Python.

## Ajustes para la primera prueba

Con el motor anterior detenido, ejecuta `npm.cmd ci` y `iniciar-rtx-ia.bat --local`. Abre [http://localhost:3000](http://localhost:3000) en la laptop conectada al cargador, recarga con Ctrl + F5 y confirma 1.19.1.

Empieza con Procesador del seguimiento: CPU, una pasada y Priorizar fluidez activado. Después compara Automático. En ese modo se mide CPU y se prueba GPU si CPU necesita más de 25 ms. Si GPU se atasca mientras CUDA trabaja, el seguimiento vuelve a CPU. Esta selección no cambia el proveedor del intercambio.

## Leer los contadores

| Medida | Qué cuenta |
| --- | --- |
| Vista | Dibujos del compositor; puede reutilizar una textura. |
| Cámara | Fotogramas presentados por el navegador, según `requestVideoFrameCallback`; puede quedar limitada por la presentación y no mide directamente el sensor. |
| Seguimiento | Resultados del detector de puntos, incluidos intentos de detectar. |
| Generación IA | Resultados neuronales nuevos recibidos. |
| Motor | Trabajo informado por Python. |
| Ida/vuelta | Preparación, envío, motor y decodificación en el cliente; la primera incluye preparar referencias. |
| Captura | Preparación y transferencia del bitmap de seguimiento. |
| JPEG | Preparación de la imagen para el vídeo binario. |
| Malla | Edad de la detección usada, desde la captura original. |
| Composición | Trabajo de CPU para enviar el dibujo WebGL; excluye la presentación física. |

Los trabajos se solapan y no se deben sumar todos para deducir latencia física. Si Cámara y Seguimiento están alrededor de 2 FPS, comprueba también la entrada de cámara, luz y alimentación. No se procesa la misma imagen repetida para aparentar más detecciones.

## Cambios de trabajo y memoria

El vídeo mantiene el mismo marco de coordenadas. El detector conserva su estado temporal y no reconstruye el grafo al alternar un sensor HD y un canvas equivalente. La fotografía conserva el recorte de mayor resolución.

Hay dos buffers de captura y una única muestra reciente lista para enviar. El codificador JPEG tiene una imagen en preparación y vive en un trabajador separado del dibujo. La ventana de red sigue acotada entre 2 y 12; Python ejecuta una inferencia a la vez y guarda un solo fotograma pendiente. Los intermedios se descartan. No se crean múltiples copias del motor para ocupar más VRAM.

Una detección lenta no llega vencida por haber tardado más de 300 ms: se considera su recepción y la cadencia observada. Su visibilidad caduca entre 300 y 850 ms; la extrapolación rígida continúa limitada a 40 ms y un resultado sin rostro retira la malla.

## Calidad neuronal

| Ajuste | Efecto |
| --- | --- |
| Una pasada | Menor coste; conserva la salida nativa del intercambio. |
| Cuatro pasadas | Más trabajo espacial y más inferencias; reduce la tasa posible. |
| GFPGAN Automática | Solo se ejecuta en vídeo si su coste cabe en el presupuesto elegido; en fotos se solicita si está disponible. |
| GFPGAN permanente | Prioriza detalle; puede reducir los FPS. |
| Objetivo 60 FPS | Intenta ese ritmo; no certifica que cámara, detector o generador lo alcancen. |

`diagnosticar-ia.bat` y `medir-ia-local.bat`, con el motor detenido, muestran proveedor y tiempos de una pasada. Su percentil 95 y `supports_60_inference_fps` solo comprueban el presupuesto de inferencia de 16,7 ms: excluyen cámara, JPEG, restauración y red. Compara primero local y después Render con las mismas fotos y ajustes.

## Validación y límites

Pasan 163 pruebas JavaScript y 76 Python. En Chromium 157, cámara simulada de 30 FPS y CPU/SwiftShader, un motor de prueba de 77 ms permitió comprobar el recorrido completo. Se observó una mediana JPEG de aproximadamente 1084 ms antes y 32–37 ms con el nuevo trabajador. El escenario nuevo recibió unos 12 resultados por segundo y mantuvo la malla visible durante la muestra, sin errores de página o WebGL. También completó foto y cambio de procesador.

El detector y el compositor son reales en esa prueba. El intercambio de 77 ms es simulado: no constituye un benchmark de HyperSwap, GPU o cámara física. Las pruebas anteriores de modelos reales se conservan, y el generador no cambia en 1.19. No se han medido los FPS de esta versión en la RTX 5060 del usuario ni se garantiza una latencia física inferior a 50 ms.
