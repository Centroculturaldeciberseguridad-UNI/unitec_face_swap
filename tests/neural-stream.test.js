'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),{once}=require('node:events'),{WebSocket,WebSocketServer}=require('ws'),{attachNeuralStream}=require('../neural-stream-proxy'),W=require('../public/neural-wire');
const TOKEN='test_stream_private_key_01234567890123456789';
async function fixture(authRequired=true){
 let authorization,frames=0;
 const worker=http.createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ready:true,stream_protocol:1,auth_required:authRequired}));});
 const upstream=new WebSocketServer({server:worker});upstream.on('connection',(socket,req)=>{authorization=req.headers.authorization;socket.on('message',data=>{frames++;socket.send(data,{binary:true});});});
 worker.listen(0,'127.0.0.1');await once(worker,'listening');
 const server=http.createServer(),bridge=attachNeuralStream(server,{env:{ANOTHERFACE_AI_URL:'http://127.0.0.1:'+worker.address().port,ANOTHERFACE_AI_TOKEN:TOKEN}});
 server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
 return {base,authorization:()=>authorization,frames:()=>frames,close:async()=>{bridge.close();for(const client of upstream.clients)client.terminate();upstream.close();worker.closeAllConnections();await Promise.all([new Promise(r=>server.close(r)),new Promise(r=>worker.close(r))]);}};
}
test('la conexión persistente comparte binario y mantiene el token solo entre servidores',async()=>{
 const f=await fixture();let client;
 try{
  client=new WebSocket(f.base.replace('http','ws')+'/api/neural/live',{origin:f.base});const [ready]=await once(client,'message');assert.equal(JSON.parse(ready).type,'ready');assert.ok(!String(ready).includes(TOKEN));assert.equal(f.authorization(),'Bearer '+TOKEN);
  const message=once(client,'message'),packet=W.encode({type:'frame',seq:1},Uint8Array.from([255,216,255,217]));client.send(packet);const [reply,binary]=await message;
  assert.equal(binary,true);assert.equal(W.decode(reply).meta.seq,1);assert.equal(f.frames(),1);
 }finally{client?.terminate();await f.close();}
});
test('el proxy bloquea un origen ajeno antes de abrir el motor',async()=>{
 const f=await fixture();
 try{const client=new WebSocket(f.base.replace('http','ws')+'/api/neural/live',{origin:'https://other.invalid'});client.on('error',()=>{});const [,response]=await once(client,'unexpected-response');assert.equal(response.statusCode,403);client.terminate();assert.equal(f.frames(),0);assert.equal(f.authorization(),undefined);}finally{await f.close();}
});
test('un motor sin autenticación no recibe vídeo aunque responda en loopback',async()=>{
 const f=await fixture(false);let client;
 try{
  client=new WebSocket(f.base.replace('http','ws')+'/api/neural/live',{origin:f.base});client.on('error',()=>{});
  const closed=once(client,'close');await once(client,'open');await closed;assert.equal(f.frames(),0);
 }finally{client?.terminate();await f.close();}
});
