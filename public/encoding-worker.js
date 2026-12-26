/* JPEG fuera del hilo de interfaz: convertToBlob no espera los huecos del dibujo. */
'use strict';
let canvas=null,context=null;
self.onmessage=async({data})=>{
 const {id,image}=data;
 try{
  if(!canvas){canvas=new OffscreenCanvas(image.width,image.height);context=canvas.getContext('2d',{alpha:false,willReadFrequently:true});}
  if(canvas.width!==image.width)canvas.width=image.width;if(canvas.height!==image.height)canvas.height=image.height;
  context.drawImage(image,0,0);const blob=await canvas.convertToBlob({type:'image/jpeg',quality:.92}),jpeg=await blob.arrayBuffer();self.postMessage({id,jpeg},[jpeg]);
 }catch(error){self.postMessage({id,error:error.message||'No se pudo preparar el JPEG.'});}
 finally{image?.close();}
};
