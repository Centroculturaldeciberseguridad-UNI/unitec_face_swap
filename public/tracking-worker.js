/* VIDEO conserva el marco; CPU y GPU se comparan si la CPU no alcanza el ritmo. */
'use strict';
let task=null,mesh=null,landmarks=null,refine=false,queue=Promise.resolve(),backend=null,role='live',lastTimestamp=0,runningMode='IMAGE';
let vision=null,delegateMode='auto',software=false,tuned=false,benchmark=null;
const local=file=>new URL(file,self.location.href).href;
async function legacy(){
  importScripts(local('vendor/face-mesh/face_mesh.js'));
  const locateFile=file=>local('vendor/face-mesh/'+file),assets={locateFile,onRuntimeInitialized(){const create=assets.GL.createContext.bind(assets.GL);assets.GL.createContext=(canvas,options)=>create(canvas,{...options,majorVersion:2});}};
  self.createMediapipeSolutionsPackedAssets=assets;mesh=new FaceMesh({locateFile});
  mesh.setOptions({maxNumFaces:1,refineLandmarks:false,minDetectionConfidence:.55,minTrackingConfidence:.6});
  mesh.onResults(result=>{landmarks=result.multiFaceLandmarks?.[0]||null;result.image?.close?.();});await mesh.initialize();
  const solution=mesh.g,context=solution?.h?.GL?.currentContext?.GLctx;if(!context)throw new Error('WebGL no está disponible en el Worker.');solution.D=context;backend='legacy';
}
async function createTask(delegate){
  const {FaceLandmarker}=await import(local('vendor/tasks-vision/vision_bundle.mjs'));
  return FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:local('assets/models/face_landmarker.task'),delegate},runningMode,numFaces:1,minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,minTrackingConfidence:.6,outputFaceBlendshapes:role==='live',outputFacialTransformationMatrixes:false});
}
async function initialize(data){
  role=data.role==='image'?'image':'live';delegateMode=data.forceCPU?'cpu':['cpu','gpu'].includes(data.delegate)?data.delegate:'auto';
  try{
    const {FilesetResolver}=await import(local('vendor/tasks-vision/vision_bundle.mjs'));
    vision=await FilesetResolver.forVisionTasks(local('vendor/tasks-vision/wasm'));
    try{const probe=new OffscreenCanvas(1,1).getContext('webgl2'),debug=probe?.getExtension('WEBGL_debug_renderer_info');software=/swiftshader|llvmpipe|software|basic render/i.test(debug?probe.getParameter(debug.UNMASKED_RENDERER_WEBGL):'');probe?.getExtension('WEBGL_lose_context')?.loseContext();}catch{}
    runningMode=role==='live'?'VIDEO':'IMAGE';
    // Reservar CUDA al intercambio. Probar GPU del navegador solo si la CPU
    // resulta lenta; la preferencia GPU por sí sola no mide su velocidad.
    const delegates=role==='image'||software||delegateMode!=='gpu'?['CPU']:['GPU','CPU'];
    for(const delegate of delegates){
      try{task=await createTask(delegate);backend='tasks-'+delegate.toLowerCase();break;}
      catch{task?.close();task=null;}
    }
    if(!task)await legacy();
  }catch{await legacy();}
  tuned=delegateMode!=='auto'||role!=='live'||software;
  return {backend,delegate:delegateMode};
}
function runVideo(candidate,image,timestamp){
  lastTimestamp=Math.max(lastTimestamp+.001,timestamp);
  const started=performance.now(),result=candidate.detectForVideo(image,lastTimestamp);
  return {result,ms:performance.now()-started};
}
async function automatic(image,timestamp,first){
  tuned=true;
  if(first.ms<=25){benchmark={cpuMs:first.ms,chosen:'cpu'};return first;}
  const a=runVideo(task,image,timestamp),b=runVideo(task,image,timestamp),cpuMs=(a.ms+b.ms)/2;
  benchmark={cpuMs,chosen:'cpu'};
  if(cpuMs<=25||software)return b;
  let gpu=null;
  try{
    gpu=await createTask('GPU');runVideo(gpu,image,timestamp);
    const x=runVideo(gpu,image,timestamp),y=runVideo(gpu,image,timestamp),gpuMs=(x.ms+y.ms)/2;
    benchmark.gpuMs=gpuMs;
    if(gpuMs<cpuMs*.85){const previous=task;task=gpu;gpu=null;backend='tasks-gpu';benchmark.chosen='gpu';try{previous.close();}catch{}return y;}
  }catch{benchmark.gpuUnavailable=true;}
  finally{try{gpu?.close();}catch{}}
  return b;
}
async function handle(data){
  if(data.type==='init')return initialize(data);
  if(data.type!=='frame')throw new Error('Acción de seguimiento desconocida.');
  if(!task&&!mesh)throw new Error('Seguimiento no preparado.');
  const started=performance.now();
  try{
    if(task){
      const timestamp=Number.isFinite(data.timestamp)?data.timestamp:performance.now(),hadFrames=lastTimestamp>0;
      const mode=role==='live'&&!data.still?'VIDEO':'IMAGE';
      const resetStarted=performance.now();
      if(mode!==runningMode){await task.setOptions({runningMode:mode});runningMode=mode;}
      else if(data.reset&&mode==='VIDEO'&&hadFrames){await task.setOptions({runningMode:'IMAGE'});await task.setOptions({runningMode:'VIDEO'});}
      const resetMs=performance.now()-resetStarted;
      let measured;
      if(mode==='VIDEO'){
        measured=runVideo(task,data.image,timestamp);
        if(!tuned)measured=await automatic(data.image,timestamp,measured);
      }else{const t=performance.now();measured={result:task.detect(data.image),ms:performance.now()-t};}
      const result=measured.result;
      return {signals:result.faceBlendshapes?.[0]?.categories?Object.fromEntries(result.faceBlendshapes[0].categories.map(c=>[c.categoryName,c.score])):null,landmarks:result.faceLandmarks?.[0]||null,faces:result.faceLandmarks?.length||0,backend,mode,ms:performance.now()-started,inferenceMs:measured.ms,resetMs,benchmark};
    }
    const nextRefine=data.refine!==false;if(nextRefine!==refine){refine=nextRefine;mesh.setOptions({refineLandmarks:refine});await mesh.reset();}
    if(data.reset)await mesh.reset();landmarks=null;await mesh.send({image:data.image});return {landmarks,backend,ms:performance.now()-started};
  }finally{data.image.close();}
}
self.onmessage=event=>{
  const data=event.data;queue=queue.then(async()=>{try{self.postMessage({id:data.id,...await handle(data)});}catch(error){self.postMessage({id:data.id,error:error.message||'No se pudo iniciar el seguimiento.'});}});
};
