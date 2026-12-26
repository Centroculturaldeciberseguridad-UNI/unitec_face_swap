'use strict';
const {WebSocket,WebSocketServer}=require('ws'),{aiConnection}=require('./ai-connection'),Wire=require('./public/neural-wire');
function attachNeuralStream(server,options={}){
 const wss=new WebSocketServer({noServer:true,maxPayload:Wire.MAX,perMessageDeflate:false}),counts=new Map();
 let config;try{config=aiConnection(options.env||process.env);}catch{}
 const reject=(socket,status)=>{socket.end('HTTP/1.1 '+status+'\r\nConnection: close\r\n\r\n');};
 const upgrade=(req,socket,head)=>{
  if(req.url!=='/api/neural/live')return reject(socket,'404 Not Found');
  let origin;try{origin=new URL(req.headers.origin).host;}catch{return reject(socket,'403 Forbidden');}
  if(origin!==req.headers.host)return reject(socket,'403 Forbidden');
  if(!config)return reject(socket,'503 Service Unavailable');
  const ip=req.socket.remoteAddress;if((counts.get(ip)||0)>=4||wss.clients.size>=16)return reject(socket,'429 Too Many Requests');
  wss.handleUpgrade(req,socket,head,client=>{
   counts.set(ip,(counts.get(ip)||0)+1);let authorized=false,count=0,windowStart=Date.now();
   client.once('close',()=>{const n=(counts.get(ip)||1)-1;if(n)counts.set(ip,n);else counts.delete(ip);});
   const upstream=new WebSocket(config.base.replace(/^http/,'ws')+'/stream',{headers:config.headers,maxPayload:Wire.MAX,perMessageDeflate:false,handshakeTimeout:7000,followRedirects:false});
   const close=()=>{if(upstream.readyState===WebSocket.CONNECTING)upstream.terminate();else upstream.close();if(client.readyState===WebSocket.OPEN)client.close(1013,'Reinicia la conexión con el motor.');};
   client.alive=true;client.on('pong',()=>client.alive=true);
   upstream.on('open',async()=>{try{
    const response=await (options.fetch||fetch)(config.base+'/healthz',{headers:config.headers,redirect:'error',signal:AbortSignal.timeout(6000)}),health=await response.json();
    if(!response.ok||!health.ready||health.stream_protocol!==1||(config.remote||config.token)&&health.auth_required!==true)throw Error();
    if(client.readyState!==WebSocket.OPEN)return upstream.close();authorized=true;client.send(JSON.stringify({type:'ready',stream_protocol:1}));
   }catch{close();}});
   client.on('message',(data,binary)=>{
    if(Date.now()-windowStart>1000){windowStart=Date.now();count=0;}if(++count>90||data.length>2_000_000)return client.close(1008,'Límite de vídeo excedido.');
    if(!binary)return client.close(1003,'Se requiere un fotograma binario.');
    let packet;try{packet=Wire.decode(data);if(packet.meta.type!=='frame'||!Number.isSafeInteger(packet.meta.seq))throw Error();}catch{return client.close(1008,'Fotograma no válido.');}
    if(!authorized||upstream.readyState!==WebSocket.OPEN||upstream.bufferedAmount>Wire.MAX/2){if(client.readyState===WebSocket.OPEN)client.send(JSON.stringify({type:'dropped',seq:packet.meta.seq}));return;}
    upstream.send(data,{binary:true});
   });
   upstream.on('message',(data,binary)=>{if(client.readyState!==WebSocket.OPEN)return;if(client.bufferedAmount>Wire.MAX/2)return close();client.send(data,{binary});});
   upstream.on('error',close);upstream.on('close',close);client.on('error',close);client.on('close',()=>upstream.terminate());
  });
 };
 server.on('upgrade',upgrade);
 const heartbeat=setInterval(()=>{for(const client of wss.clients){if(!client.alive){client.terminate();continue;}client.alive=false;client.ping();}},20000);heartbeat.unref();
 let stopped=false;const stop=()=>{if(stopped)return;stopped=true;clearInterval(heartbeat);server.off('upgrade',upgrade);for(const client of wss.clients)client.terminate();wss.close();};
 server.once('close',stop);return {close:stop,wss};
}
module.exports={attachNeuralStream};
