'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),W=require('../public/neural-wire');
test('vídeo binario conserva metadatos y bytes JPEG/PNG sin base64',()=>{
 const jpeg=Uint8Array.from([255,216,0,255,217]),layer=Uint8Array.from([137,80,78,71]);
 const encoded=W.encode({type:'frame',seq:7,result:{model:'test'}},jpeg,layer),out=W.decode(encoded);
 assert.equal(out.meta.seq,7);assert.deepEqual(out.image,jpeg);assert.deepEqual(out.layer,layer);assert.equal(encoded[0],65);
 const padded=new Uint8Array(encoded.length+10);padded.set(encoded,5);assert.deepEqual(W.decode(padded.subarray(5,-5)).image,jpeg);
});
test('rechaza paquetes truncados, cabeceras incorrectas y tamaños excesivos',()=>{
 const encoded=W.encode({seq:1},new Uint8Array([1,2]));
 for(const bad of [new Uint8Array(),encoded.slice(1),encoded.slice(0,-1)])assert.throws(()=>W.decode(bad));
 const corrupt=encoded.slice();new DataView(corrupt.buffer).setUint32(4,999999,true);assert.throws(()=>W.decode(corrupt));
 assert.throws(()=>W.encode({large:'x'.repeat(70000)}));
});
