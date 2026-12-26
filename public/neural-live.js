/* Ventana de red adaptativa y acotada; el motor conserva solo la última espera. */
(function(root){
 'use strict';
 class NeuralLive{
  constructor(){this.pending=new Map();this.sequence=0;this.ready=false;this.retryAt=0;this.failures=0;this.window=2;this.rttMs=null;}
  connect(){
   if(!root.WebSocket||!root.NeuralWire||this.socket||performance.now()<this.retryAt)return;
   const url=new URL('/api/neural/live',root.location.href);url.protocol=url.protocol==='https:'?'wss:':'ws:';
   const socket=this.socket=new WebSocket(url);socket.binaryType='arraybuffer';
   const timer=setTimeout(()=>this.disconnect(true),8000);this.connectTimer=timer;
   socket.onmessage=event=>{
    try{
     if(typeof event.data==='string'){
      const data=JSON.parse(event.data);
      if(data.type==='ready'){clearTimeout(timer);this.ready=true;this.failures=0;return;}
      const request=this.pending.get(data.seq);if(!request)return;
      this.finish(data.seq);const error=new Error(data.error||'Se descartó un fotograma antiguo.');error.status=data.status||499;request.reject(error);return;
     }
     const packet=root.NeuralWire.decode(event.data),request=this.pending.get(packet.meta.seq);if(!request)return;
     const sample=performance.now()-request.sent;this.rttMs=this.rttMs===null?sample:this.rttMs*.8+sample*.2;this.window=Math.max(2,Math.min(12,Math.ceil(this.rttMs*request.target/1000)+1));
     this.finish(packet.meta.seq);
     request.resolve({...packet.meta.result,image:new Blob([packet.image],{type:'image/jpeg'}),layer:packet.layer.length?new Blob([packet.layer],{type:'image/png'}):null});
    }catch{this.disconnect(true);}
   };
   socket.onerror=()=>this.disconnect(true);socket.onclose=()=>{if(this.socket===socket)this.disconnect(true);};
  }
  finish(seq){const p=this.pending.get(seq);if(!p)return;clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.abort);this.pending.delete(seq);}
  request(meta,jpeg,signal){
   if(!this.ready||this.pending.size>=this.window||this.socket.bufferedAmount>1000000)return Promise.reject(Object.assign(new Error('La conexión de vídeo está ocupada.'),{status:499}));
   return new Promise((resolve,reject)=>{
    const seq=++this.sequence,abort=()=>{this.finish(seq);reject(Object.assign(new Error('Fotograma cancelado.'),{name:'AbortError'}));};
    if(signal?.aborted)return abort();
    const timer=setTimeout(()=>{this.disconnect(true);},45000);this.pending.set(seq,{resolve,reject,timer,abort,signal,sent:performance.now(),target:Math.max(15,Math.min(60,meta.settings?.target_fps||60))});signal?.addEventListener('abort',abort,{once:true});
    try{this.socket.send(root.NeuralWire.encode({...meta,type:'frame',seq},jpeg));}catch{this.disconnect(true);}
   });
  }
  disconnect(failed=false){
   this.ready=false;clearTimeout(this.connectTimer);const socket=this.socket;this.socket=null;
   if(failed)this.retryAt=performance.now()+Math.min(30000,1000*2**Math.min(this.failures++,5));else this.retryAt=0;
   if(socket){socket.onclose=null;socket.onerror=null;socket.onmessage=null;socket.close();}
   for(const [seq,p] of this.pending){this.finish(seq);p.reject(Object.assign(new Error('Se interrumpió el vídeo. Se reintentará por HTTP.'),{status:503}));}
  }
 }
 root.NeuralLive=NeuralLive;
})(typeof window!=='undefined'?window:globalThis);
