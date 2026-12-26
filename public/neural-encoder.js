/* Un JPEG en preparación; el vídeo conserva fuera de esta clase la última muestra. */
(function(root){
 'use strict';
 class NeuralEncoder{
  constructor(){this.serial=0;this.busy=false;this.worker=null;this.pending=null;this.failed=false;}
  fallback(canvas){
   const raw=root.atob(canvas.toDataURL('image/jpeg',.92).split(',')[1]),bytes=new Uint8Array(raw.length);
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes;
  }
  start(){
   if(this.worker)return;
   const worker=this.worker=new Worker('encoding-worker.js?v=24');
   worker.onmessage=({data})=>{const p=this.pending;if(!p||p.id!==data.id)return;this.pending=null;data.error?p.reject(new Error(data.error)):p.resolve(new Uint8Array(data.jpeg));};
   worker.onerror=worker.onmessageerror=()=>this.stop(true);
  }
  stop(failed=false){
   this.failed=failed;this.worker?.terminate();this.worker=null;
   const pending=this.pending;this.pending=null;pending?.reject(new Error('No se pudo preparar el JPEG en segundo plano.'));
  }
  async encode(canvas,signal){
   if(this.busy)throw Object.assign(new Error('Ya se está preparando la última imagen.'),{status:499});
   this.busy=true;let bitmap,timer,abort;
   try{
    signal?.throwIfAborted();
    if(this.failed||!root.Worker||!root.OffscreenCanvas||!root.createImageBitmap)return this.fallback(canvas);
    try{
     this.start();bitmap=await root.createImageBitmap(canvas);signal?.throwIfAborted();
     const bytes=await new Promise((resolve,reject)=>{
      const id=++this.serial;this.pending={id,resolve,reject};
      abort=()=>this.stop();signal?.addEventListener('abort',abort,{once:true});
      timer=setTimeout(()=>this.stop(true),5000);
      this.worker.postMessage({id,image:bitmap},[bitmap]);bitmap=null;
     });
     signal?.throwIfAborted();return bytes;
    }catch(error){
     signal?.throwIfAborted();this.stop(true);return this.fallback(canvas);
    }
   }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);bitmap?.close();this.busy=false;}
  }
 }
 root.NeuralEncoder=NeuralEncoder;
})(typeof window!=='undefined'?window:globalThis);
