"""Buffers persistentes ONNX; CPU y formas dinámicas conservan la ruta habitual."""
import os
import numpy as np
import onnxruntime as ort

class StaticRunner:
    def __init__(self,session,device_id=0,device_type=None):
        self.session=session;self.device_id=device_id
        self.device_type=device_type or ('cuda' if session.get_providers()[0]=='CUDAExecutionProvider' else None)
        self.enabled=bool(self.device_type and os.getenv('ANOTHERFACE_IO_BINDING','1')!='0' and all(all(type(d) is int and d>0 for d in item.shape) for item in [*session.get_inputs(),*session.get_outputs()]))
        self.binding=None;self.inputs={};self.signature=None;self.warning=None

    def clear(self):
        self.binding=None;self.inputs={};self.signature=None

    def run(self,feed):
        if not self.enabled:return self.session.run(None,feed)
        signature=tuple((name,value.shape,value.dtype.str) for name,value in sorted(feed.items()))
        try:
            if self.binding is None or self.signature!=signature:
                self.clear();self.signature=signature;self.binding=self.session.io_binding()
                for name,value in feed.items():
                    self.inputs[name]=ort.OrtValue.ortvalue_from_numpy(np.ascontiguousarray(value),self.device_type,self.device_id)
                    self.binding.bind_ortvalue_input(name,self.inputs[name])
                for item in self.session.get_outputs():
                    dtype={'tensor(float16)':np.float16,'tensor(float)':np.float32,'tensor(double)':np.float64,'tensor(int64)':np.int64,'tensor(int32)':np.int32,'tensor(bool)':np.bool_}[item.type]
                    value=ort.OrtValue.ortvalue_from_shape_and_type(item.shape,dtype,self.device_type,self.device_id)
                    self.binding.bind_ortvalue_output(item.name,value)
            else:
                for name,value in feed.items():self.inputs[name].update_inplace(np.ascontiguousarray(value))
            self.session.run_with_iobinding(self.binding)
            return self.binding.copy_outputs_to_cpu()
        except Exception as error:
            # La alternativa usa la misma sesión/proveedor CUDA, nunca crea CPU.
            self.warning=type(error).__name__;self.enabled=False;self.clear()
            return self.session.run(None,feed)
