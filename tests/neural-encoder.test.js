'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../public/neural-encoder'),'utf8');
function fixture(fail=false,bitmapFactory=null){
 let socket,closed=0,stopped=0;const sent=[];
 class Worker{constructor(){socket=this;}postMessage(data,transfer){sent.push({data,transfer});if(fail)queueMicrotask(()=>this.onerror());}terminate(){stopped++;}}
 const scope={Worker,OffscreenCanvas:class{},createImageBitmap:bitmapFactory|| (async()=>({width:32,height:32,close(){closed++;}})),Uint8Array,setTimeout,clearTimeout,atob:v=>Buffer.from(v,'base64').toString('binary')};vm.runInNewContext(source,scope);
 const encoder=new scope.NeuralEncoder(),canvas={toDataURL:()=> 'data:image/jpeg;base64,/9j/2Q=='};return {encoder,canvas,sent,socket:()=>socket,counts:()=>({closed,stopped})};
}
test('solo un JPEG se prepara a la vez y sus bytes vuelven sin base64',async()=>{
 const f=fixture(),p=f.encoder.encode(f.canvas);await new Promise(r=>setImmediate(r));assert.equal(f.encoder.busy,true);await assert.rejects(f.encoder.encode(f.canvas),e=>e.status===499);
 const first=f.sent[0];assert.equal(first.transfer[0],first.data.image);f.socket().onmessage({data:{id:first.data.id,jpeg:new Uint8Array([255,216,255,217]).buffer}});assert.deepEqual(Array.from(await p),[255,216,255,217]);assert.equal(f.encoder.busy,false);f.encoder.stop();
});
test('una cancelación libera el trabajo sin enviar una imagen de otro instante',async()=>{
 const f=fixture(),controller=new AbortController(),p=f.encoder.encode(f.canvas,controller.signal);await new Promise(r=>setImmediate(r));controller.abort();await assert.rejects(p,e=>e.name==='AbortError');assert.equal(f.encoder.busy,false);assert.equal(f.encoder.pending,null);assert.equal(f.counts().stopped,1);
});
test('si el trabajador falla usa la codificación inmediata y no acumula reintentos',async()=>{
 const f=fixture(true);assert.deepEqual(Array.from(await f.encoder.encode(f.canvas)),[255,216,255,217]);assert.equal(f.encoder.failed,true);assert.deepEqual(Array.from(await f.encoder.encode(f.canvas)),[255,216,255,217]);assert.equal(f.sent.length,1);assert.equal(f.encoder.busy,false);
});
test('la imagen se cierra si se cancela antes de poder transferirla',async()=>{
 let release,closed=0;const f=fixture(false,()=>new Promise(r=>release=r)),controller=new AbortController(),pending=f.encoder.encode(f.canvas,controller.signal);controller.abort();release({close(){closed++;}});await assert.rejects(pending,e=>e.name==='AbortError');assert.equal(f.sent.length,0);assert.equal(f.encoder.busy,false);assert.equal(closed,1);f.encoder.stop();
});
