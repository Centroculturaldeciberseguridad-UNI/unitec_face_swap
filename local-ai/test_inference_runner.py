import unittest
import numpy as np
import onnxruntime as ort
from onnx import helper,TensorProto
from inference_runner import StaticRunner
from face_restoration import restoration_allowed,blend_restoration

class InferenceTests(unittest.TestCase):
    def test_reuses_real_onnx_buffers_and_updates_input_without_stale_pixels(self):
        graph=helper.make_graph([helper.make_node('MatMul',['x','y'],['z'])],'io',[helper.make_tensor_value_info(n,TensorProto.FLOAT,[4,4]) for n in ['x','y']],[helper.make_tensor_value_info('z',TensorProto.FLOAT,[4,4])])
        model=helper.make_model(graph,opset_imports=[helper.make_opsetid('',17)]);model.ir_version=8
        session=ort.InferenceSession(model.SerializeToString(),providers=['CPUExecutionProvider']);runner=StaticRunner(session,device_type='cpu')
        x=np.eye(4,dtype=np.float32);y=np.ones((4,4),np.float32)
        np.testing.assert_array_equal(runner.run({'x':x,'y':y})[0],y)
        pointer=runner.inputs['x'].data_ptr();binding=runner.binding
        np.testing.assert_array_equal(runner.run({'x':x*3,'y':y})[0],y*3)
        self.assertEqual(pointer,runner.inputs['x'].data_ptr());self.assertIs(binding,runner.binding);self.assertTrue(runner.enabled)

    def test_restore_budget_never_claims_quality_and_60_fps_when_they_do_not_fit(self):
        self.assertFalse(restoration_allowed('auto',False,15,20,60))
        self.assertTrue(restoration_allowed('auto',False,5,5,60))
        self.assertTrue(restoration_allowed('quality',False,15,20,60))
        self.assertTrue(restoration_allowed('auto',True,100,100,60))
        self.assertFalse(restoration_allowed('off',True,1,1,60))

    def test_restoration_does_not_whiten_a_constant_face(self):
        p=np.full((478,2),32,np.float32)
        base=np.full((64,64,3),[60,100,150],np.uint8);restored=np.full_like(base,240)
        np.testing.assert_array_equal(blend_restoration(base,restored,p),base)
