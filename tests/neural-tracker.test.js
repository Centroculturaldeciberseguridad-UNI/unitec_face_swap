'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../public/neural-tracker.js'),'utf8');
function setup(fail=false){
  let terminated=0,closed=0;const messages=[];
  class Worker{
    postMessage(data,transfer){messages.push({data,transfer});queueMicrotask(()=>this.onmessage({data:fail&&data.type==='frame'?{id:data.id,error:'WebGL no disponible'}:{id:data.id,landmarks:data.type==='frame'?[{x:.5,y:.5}]:undefined}}));}
    terminate(){terminated++;}
  }
  const scope={Worker,OffscreenCanvas:class{},createImageBitmap:async()=>({close(){closed++;}}),setTimeout,clearTimeout};
  vm.runInNewContext(source,scope);return {tracker:new scope.NeuralTracker(),messages,counts:()=>({terminated,closed})};
}
test('seguimiento en segundo plano transfiere el fotograma y libera la imagen',async()=>{
  const {tracker,messages,counts}=setup();const first=await tracker.track({});const second=await tracker.track({});
  assert.equal(first.landmarks[0].x,.5);assert.equal(second.landmarks[0].y,.5);assert.equal(messages.filter(m=>m.data.type==='init').length,1);
  assert.equal(messages[1].transfer[0],messages[1].data.image);assert.deepEqual(counts(),{terminated:0,closed:2});assert.equal(tracker.pending.size,0);
});
test('un fallo del worker habilita la alternativa sin reintentos ni promesas pendientes',async()=>{
  const {tracker,messages,counts}=setup(true);assert.equal(await tracker.track({}),null);assert.equal(await tracker.track({}),null);
  assert.equal(tracker.disabled,true);assert.equal(messages.length,2);assert.equal(tracker.pending.size,0);assert.deepEqual(counts(),{terminated:1,closed:1});
});
test('un navegador sin OffscreenCanvas utiliza el seguimiento habitual',async()=>{
  const scope={setTimeout,clearTimeout};vm.runInNewContext(source,scope);const tracker=new scope.NeuralTracker();
  assert.equal(await tracker.track({}),null);assert.equal(tracker.worker,null);
});

test('un fallo de GPU reinicia una sola vez en CPU sin abandonar el seguimiento',async()=>{
 let starts=0,terminated=0;const modes=[];
 class Worker{
  constructor(){this.index=++starts;}
  postMessage(data){queueMicrotask(()=>{if(data.type==='init'){modes.push(data.forceCPU);this.onmessage({data:{id:data.id,backend:this.index===1?'tasks-gpu':'tasks-cpu'}});}else this.onmessage({data:this.index===1?{id:data.id,error:'GPU incompatible'}:{id:data.id,landmarks:[{x:.4,y:.5}]}});});}
  terminate(){terminated++;}
 }
 const scope={Worker,OffscreenCanvas:class{},createImageBitmap:async()=>({close(){}}),setTimeout,clearTimeout};vm.runInNewContext(source,scope);const tracker=new scope.NeuralTracker();
 assert.equal((await tracker.track({})).landmarks[0].x,.4);assert.deepEqual(modes,[false,true]);assert.equal(terminated,1);assert.equal(tracker.disabled,false);assert.equal(tracker.backend,'tasks-cpu');assert.equal(tracker.pending.size,0);
});
test('la foto conserva el recorte HD y el vídeo vuelve al marco completo',async()=>{
 const R=require('../public/tracking-region'),boxes=[];let n=0;
 const mesh=()=>{const p=Array.from({length:478},(_,i)=>({x:.5+.1*Math.sin(i),y:.45+.2*Math.cos(i),z:.02}));return p;};
 class Worker{postMessage(data){queueMicrotask(()=>{const result=data.type==='init'?{backend:'tasks-cpu'}:{landmarks:++n===3?null:mesh(),signals:{jawOpen:.3}};this.onmessage({data:{id:data.id,...result}});});}terminate(){}}
 const scope={Worker,OffscreenCanvas:class{},TrackingRegion:R,createImageBitmap:async(...a)=>{boxes.push(a.slice(1));const size=a.at(-1);return {width:size?.resizeWidth||1280,height:size?.resizeHeight||720,close(){}};},setTimeout,clearTimeout};vm.runInNewContext(source,scope);const t=new scope.NeuralTracker(),image={width:1280,height:720};
 await t.track(image);const expected=R.plan(t.lastPoints,1280,720,768),next=await t.track(image,{still:true});assert.equal(boxes[1][2],expected.width);assert.equal(boxes[1][3],expected.height);assert.ok(Math.abs(next.landmarks[1].z-.02*expected.width/1280)<1e-9);assert.equal(next.signals.jawOpen,.3);assert.equal(next.tracking.cropped,true);
 await t.track(image);assert.equal(t.lastPoints,null);await t.track(image);assert.equal(boxes[3][2],1280);assert.equal(boxes[3][3],720);t.reset();assert.equal(t.frames,0);assert.equal(t.lastPoints,null);
});
test('el vídeo mantiene el marco aunque la cara se mueva; el bitmap transferido no pierde las métricas',async()=>{
 const R=require('../public/tracking-region'),messages=[];let n=0;
 class Worker{postMessage(data){messages.push(data);if(data.image)data.image.width=data.image.height=0;queueMicrotask(()=>this.onmessage({data:{id:data.id,backend:'tasks-cpu',landmarks:data.type==='frame'?Array.from({length:478},(_,i)=>({x:.5+.12*Math.sin(i)+n++*.000001,y:.45+.2*Math.cos(i),z:0})):null}}));}terminate(){}}
 const scope={Worker,OffscreenCanvas:class{},TrackingRegion:R,createImageBitmap:async(...a)=>({width:a.at(-1).resizeWidth,height:a.at(-1).resizeHeight,close(){}}),setTimeout,clearTimeout};vm.runInNewContext(source,scope);const t=new scope.NeuralTracker(),image={width:1280,height:720};
 for(let i=0;i<5;i++){const result=await t.track(image,{inputSize:512});assert.equal(result.tracking.inputW,512);assert.equal(result.tracking.inputH,288);assert.equal(result.tracking.cropped,false);}
 assert.ok(messages.filter(m=>m.type==='frame').every(m=>!m.reset));
});
test('automático vuelve a CPU si la GPU se vuelve lenta durante el intercambio',async()=>{
 let starts=0,closed=0;const modes=[];
 class Worker{constructor(){this.index=++starts;}postMessage(data){queueMicrotask(()=>{if(data.type==='init')modes.push(data.forceCPU);this.onmessage({data:{id:data.id,backend:this.index===1?'tasks-gpu':'tasks-cpu',ms:this.index===1?150:12,benchmark:{cpuMs:20},landmarks:[{x:.5,y:.5}]}});});}terminate(){closed++;}}
 const scope={Worker,OffscreenCanvas:class{},createImageBitmap:async()=>({close(){}}),setTimeout,clearTimeout};vm.runInNewContext(source,scope);const t=new scope.NeuralTracker();
 for(let i=0;i<5;i++)await t.track({});assert.deepEqual(modes,[false,true]);assert.equal(closed,1);assert.equal(t.backend,'tasks-cpu');assert.equal(t.disabled,false);
});
test('cambiar el procesador descarta una detección anterior sin desactivar el nuevo trabajador',async()=>{
 let starts=0;class Worker{constructor(){this.index=++starts;}postMessage(data){if(data.type==='frame'&&this.index===1)return;queueMicrotask(()=>this.onmessage({data:{id:data.id,backend:'tasks-cpu',landmarks:[{x:.5,y:.5}]}}));}terminate(){}}
 const scope={Worker,OffscreenCanvas:class{},createImageBitmap:async()=>({close(){}}),setTimeout,clearTimeout};vm.runInNewContext(source,scope);const t=new scope.NeuralTracker(),pending=t.track({});await new Promise(r=>setImmediate(r));t.setDelegate('cpu');assert.equal((await pending).cancelled,true);assert.equal(t.disabled,false);assert.equal((await t.track({})).landmarks[0].x,.5);assert.equal(starts,2);
});
