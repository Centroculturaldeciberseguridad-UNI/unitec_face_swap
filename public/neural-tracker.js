/* Una captura en vuelo. Si OffscreenCanvas no funciona, permite el seguimiento habitual. */
(function(root){
  'use strict';
  class NeuralTracker{
    constructor(role='live'){this.role=role;this.disabled=!(root.Worker&&root.OffscreenCanvas&&root.createImageBitmap);this.pending=new Map();this.id=0;this.worker=null;this.ready=null;this.delegate='auto';this.epoch=0;this.slowGPU=0;}
    reset(){this.lastPoints=null;this.lastRegion=null;this.frames=0;this.resetPending=true;}
    setDelegate(value){
      if(!['auto','cpu','gpu'].includes(value)||value===this.delegate)return;
      this.delegate=value;this.epoch++;this.worker?.terminate();this.worker=null;this.ready=null;this.forceCPU=false;this.backend=null;this.slowGPU=0;this.cpuPending=false;
      for(const item of this.pending.values()){clearTimeout(item.timer);item.reject(Object.assign(new Error('Se cambió el procesador del seguimiento.'),{name:'AbortError'}));}
      this.pending.clear();this.disabled=!(root.Worker&&root.OffscreenCanvas&&root.createImageBitmap);this.reset();
    }
    request(type,body={},transfer=[],timeout=20000){
      return new Promise((resolve,reject)=>{
        const id=++this.id,timer=setTimeout(()=>{this.pending.delete(id);reject(new Error('El seguimiento tardó demasiado.'));},timeout);
        this.pending.set(id,{resolve,reject,timer});
        try{this.worker.postMessage({id,type,...body},transfer);}
        catch(error){clearTimeout(timer);this.pending.delete(id);reject(error);}
      });
    }
    fail(error){
      if(this.disabled&&this.failure)return;
      this.failure=error?.message||'Seguimiento en segundo plano desactivado.';
      this.disabled=true;this.worker?.terminate();this.worker=null;
      for(const item of this.pending.values()){clearTimeout(item.timer);item.reject(new Error('Seguimiento no disponible en segundo plano.'));}
      this.pending.clear();
    }
    start(){
      if(this.ready)return this.ready;
      this.worker=new Worker('tracking-worker.js?v=24');
      this.worker.onmessage=event=>{
        const item=this.pending.get(event.data.id);if(!item)return;
        this.pending.delete(event.data.id);clearTimeout(item.timer);
        if(event.data.error)item.reject(new Error(event.data.error));else item.resolve(event.data);
      };
      this.worker.onerror=error=>this.fail(error);this.worker.onmessageerror=error=>this.fail(error);
      this.ready=this.request('init',{role:this.role,forceCPU:this.forceCPU===true,delegate:this.delegate},[],60000).then(info=>{this.backend=info.backend;return info;});return this.ready;
    }
    async track(source,options={}){
      if(this.disabled)return null;const epoch=this.epoch,clock=()=>root.performance?.now?.()??Date.now();
      if(this.cpuPending){this.cpuPending=false;this.forceCPU=true;this.worker?.terminate();this.worker=null;this.ready=null;this.lastRegion=null;this.resetPending=true;}
      try{
        await this.start();
        if(epoch!==this.epoch)return {cancelled:true};
        const started=clock();
        const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;
        // VIDEO conserva un marco fijo. MediaPipe ya sigue internamente su
        // ROI; recortar otra vez obligaba a reconstruir el grafo en los giros.
        // La foto conserva el recorte de alta resolución independiente.
        const region=this.role==='live'&&root.TrackingRegion?(options.still?root.TrackingRegion.plan(this.lastPoints,w,h,options.inputSize||768,options.reset===true):root.TrackingRegion.plan(null,w,h,options.inputSize||480,true)):null;
        const changed=region&&this.lastRegion&&!(root.TrackingRegion.sameViewport||root.TrackingRegion.same)(region,this.lastRegion);this.lastRegion=region;
        const image=region?await createImageBitmap(source,region.x,region.y,region.width,region.height,{resizeWidth:region.outputW,resizeHeight:region.outputH,resizeQuality:options.still?'high':'low'}):await createImageBitmap(source);
        const captureMs=clock()-started,inputW=image.width,inputH=image.height,reset=this.resetPending===true||options.reset===true||!!changed;this.resetPending=false;
        try{if(epoch!==this.epoch)return {cancelled:true};const result=await this.request('frame',{image,refine:options.refine!==false,still:options.still===true,reset,timestamp:options.timestamp??clock()},[image]);
          if(epoch!==this.epoch)return {cancelled:true};
          if(region)result.landmarks=root.TrackingRegion.restore(result.landmarks,region);
          if(region&&!root.TrackingRegion.usable(result.landmarks,w,h))result.landmarks=null;
          this.frames=(this.frames||0)+1;this.lastPoints=result.landmarks?.length>=468?result.landmarks:null;
          this.backend=result.backend||this.backend;this.benchmark=result.benchmark||this.benchmark;
          const gpuSlow=this.delegate==='auto'&&!this.forceCPU&&this.backend==='tasks-gpu'&&result.ms>Math.max(65,(this.benchmark?.cpuMs||25)*1.7);
          this.slowGPU=gpuSlow?this.slowGPU+1:0;if(this.slowGPU>=4)this.cpuPending=true;
          result.tracking={detected:result.landmarks?.length||0,cropped:!!region?.cropped,inputW,inputH,reframed:!!changed,captureMs,totalMs:clock()-started,ms:result.ms,inferenceMs:result.inferenceMs,resetMs:result.resetMs,backend:this.backend};this.timing=result.tracking;return result;
        }
        finally{image.close();}
      }catch(error){
        if(epoch!==this.epoch)return {cancelled:true};
        if(!this.forceCPU&&this.backend==='tasks-gpu'){
          this.worker?.terminate();this.worker=null;this.ready=null;this.forceCPU=true;
          for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(error);}this.pending.clear();
          return this.track(source,options);
        }
        this.fail(error);return null;
      }
    }
  }
  root.NeuralTracker=NeuralTracker;
})(typeof window!=='undefined'?window:globalThis);
