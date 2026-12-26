'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),Wire=require('../public/neural-wire');
function fixture(){
 let socket,clock=0;
 class FakeSocket{constructor(url){this.url=url;this.bufferedAmount=0;this.sent=[];socket=this;}send(data){this.sent.push(data);}close(){this.closed=true;}}
 const scope={WebSocket:FakeSocket,NeuralWire:Wire,URL,Blob,performance:{now:()=>clock},AbortController,setTimeout,clearTimeout,location:{href:'https://test.example/studio'}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/neural-live'),'utf8'),scope);const client=new scope.NeuralLive();client.connect();socket.onmessage({data:JSON.stringify({type:'ready'})});return {client,socket,time:v=>clock=v};
}
test('el vídeo limita dos peticiones y un descarte libera su hueco',async()=>{
 const {client,socket}=fixture();
 try{
  assert.equal(socket.url.protocol,'wss:');assert.equal(socket.url.pathname,'/api/neural/live');assert.equal(socket.url.search,'');
  const a=client.request({client_protocol:5},new Uint8Array([1])),b=client.request({},new Uint8Array([2]));
  await assert.rejects(client.request({},new Uint8Array([3])),e=>e.status===499);assert.equal(client.pending.size,2);
  socket.onmessage({data:JSON.stringify({type:'dropped',seq:1})});await assert.rejects(a,e=>e.status===499);
  socket.onmessage({data:Wire.encode({seq:2,result:{ms:4}},new Uint8Array([255,216,255,217])).buffer});
  const result=await b;assert.equal(result.image.type,'image/jpeg');assert.equal(result.ms,4);assert.equal(client.pending.size,0);
 }finally{client.disconnect();}
});
test('cerrar o perder la conexión rechaza pendientes y aplica espera de reconexión',async()=>{
 const {client}=fixture();const p=client.request({},new Uint8Array([1]));client.disconnect(true);await assert.rejects(p,e=>e.status===503);
 assert.equal(client.ready,false);assert.equal(client.pending.size,0);assert.ok(client.retryAt>0);client.disconnect();
});
test('la ventana cubre la ida y vuelta sin superar doce ni bloquear por una red lenta',async()=>{
 const {client,socket,time}=fixture();
 try{
  const p=client.request({settings:{target_fps:60}},new Uint8Array([1]));time(200);
  socket.onmessage({data:Wire.encode({seq:1,result:{ms:5}},new Uint8Array([255,216,255,217])).buffer});await p;
  assert.equal(client.rttMs,200);assert.equal(client.window,12);
  const pending=[];for(let i=0;i<12;i++)pending.push(client.request({},new Uint8Array([1])).catch(e=>e.status));
  await assert.rejects(client.request({},new Uint8Array([1])),e=>e.status===499);assert.equal(client.pending.size,12);
  client.disconnect();assert.deepEqual(await Promise.all(pending),Array(12).fill(503));
 }finally{client.disconnect();}
});
