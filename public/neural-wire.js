/* Paquetes AF18: metadatos JSON acotados y JPEG/PNG binarios sin base64. */
(function(root){
 'use strict';
 const MAX=8*1024*1024,HEADER=65536,encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
 function bytes(value){return value instanceof Uint8Array?value:new Uint8Array(value||0);}
 function encode(meta,image=new Uint8Array(),layer=new Uint8Array()){
  image=bytes(image);layer=bytes(layer);const header=encoder.encode(JSON.stringify({...meta,image_length:image.length,layer_length:layer.length}));
  if(header.length>HEADER||8+header.length+image.length+layer.length>MAX)throw new Error('El fotograma excede el límite.');
  const out=new Uint8Array(8+header.length+image.length+layer.length);out.set([65,70,49,56]);new DataView(out.buffer).setUint32(4,header.length,true);out.set(header,8);out.set(image,8+header.length);out.set(layer,8+header.length+image.length);return out;
 }
 function decode(value){
  const data=bytes(value);if(data.length<10||data.length>MAX||data[0]!==65||data[1]!==70||data[2]!==49||data[3]!==56)throw new Error('Paquete de vídeo no válido.');
  const size=new DataView(data.buffer,data.byteOffset,data.byteLength).getUint32(4,true);if(size>HEADER||size+8>data.length)throw new Error('Cabecera no válida.');
  const meta=JSON.parse(decoder.decode(data.subarray(8,8+size))),n=meta.image_length,m=meta.layer_length;
  if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(m)||m<0||8+size+n+m!==data.length)throw new Error('Longitud de imagen no válida.');
  return {meta,image:data.subarray(8+size,8+size+n),layer:data.subarray(8+size+n)};
 }
 const api={encode,decode,MAX};root.NeuralWire=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
