import unittest
from runtime_config import provider_plan, preferences, nvidia_devices, require_acceleration
from types import SimpleNamespace
from pathlib import Path
import tempfile
from unittest.mock import patch

class ProviderTests(unittest.TestCase):
    def test_auto_prioritizes_cuda_then_dml_and_retains_cpu_fallback(self):
        result=provider_plan(['CPUExecutionProvider','DmlExecutionProvider','CUDAExecutionProvider'],device=1)
        self.assertEqual([p[0] for p in result],['CUDAExecutionProvider','DmlExecutionProvider','CPUExecutionProvider'])
        self.assertEqual(result[0][1]['device_id'],'1')

    def test_explicit_cpu_does_not_initialize_gpu(self):
        self.assertEqual(provider_plan(['CUDAExecutionProvider','CPUExecutionProvider'],'cpu'),[('CPUExecutionProvider',{})])

    def test_missing_requested_gpu_uses_available_cpu(self):
        self.assertEqual(provider_plan(['CPUExecutionProvider'],'cuda'),[('CPUExecutionProvider',{})])

    def test_invalid_configuration_is_rejected(self):
        for requested,device in [('invalid',0),('auto',-1),('auto','x')]:
            with self.assertRaises(ValueError):provider_plan(['CPUExecutionProvider'],requested,device)

    def test_device_zero_is_an_index_and_driver_inventory_can_be_absent(self):
        def run(*args,**kwargs):return SimpleNamespace(returncode=0,stdout='0, NVIDIA GeForce RTX 5050 Laptop GPU, 580.00, 8192\n')
        result=nvidia_devices(run)
        self.assertEqual(result[0]['index'],0);self.assertIn('5050',result[0]['name'])
        self.assertEqual(result[0]['memory_mb'],8192)
        self.assertEqual(nvidia_devices(lambda *a,**k:SimpleNamespace(returncode=1,stdout='')),[])
        require_acceleration('CUDAExecutionProvider',True)
        with self.assertRaises(RuntimeError):require_acceleration('CPUExecutionProvider',True)

    def test_local_preferences_do_not_require_or_contain_the_api_key(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'runtime.json'
            self.assertEqual(preferences(path),{})
            path.write_text('{"provider":"cuda","device":0}')
            self.assertEqual(preferences(path),{'provider':'cuda','device':0})
            path.write_text('{broken');self.assertEqual(preferences(path),{})

    def test_rtx_start_fails_before_loading_models_into_cpu_when_cuda_is_absent(self):
        from engine import FaceEngine
        with patch.dict('os.environ',{'ANOTHERFACE_REQUIRE_CUDA':'1'}),patch('engine.model_manifest',return_value=[]),patch('engine.select_swapper',return_value={'name':'test','type':'hyperswap','size':256,'file':'unused.onnx'}),patch('engine.ort.get_available_providers',return_value=['CPUExecutionProvider']),patch('engine.ort.InferenceSession') as session:
            with self.assertRaisesRegex(RuntimeError,'requiere CUDA'):FaceEngine('unused')
            session.assert_not_called()

    def test_diagnostic_reads_a_real_onnx_profile_without_claiming_cuda(self):
        import json
        import numpy as np
        import onnx
        import onnxruntime as ort
        from diagnose_runtime import profile_providers
        from onnx import helper,TensorProto
        with tempfile.TemporaryDirectory() as directory:
            graph=helper.make_graph([helper.make_node('MatMul',['x','y'],['z'])],'probe',[helper.make_tensor_value_info(n,TensorProto.FLOAT,[8,8]) for n in ['x','y']],[helper.make_tensor_value_info('z',TensorProto.FLOAT,[8,8])])
            model=helper.make_model(graph,opset_imports=[helper.make_opsetid('',17)]);model.ir_version=8
            options=ort.SessionOptions();options.enable_profiling=True;options.profile_file_prefix=str(Path(directory)/'probe')
            session=ort.InferenceSession(model.SerializeToString(),sess_options=options,providers=['CPUExecutionProvider'])
            session.run(None,{'x':np.eye(8,dtype=np.float32),'y':np.eye(8,dtype=np.float32)})
            nodes=profile_providers(json.loads(Path(session.end_profiling()).read_text()))
            self.assertGreater(nodes['CPUExecutionProvider'],0);self.assertNotIn('CUDAExecutionProvider',nodes)

if __name__=='__main__':unittest.main()
