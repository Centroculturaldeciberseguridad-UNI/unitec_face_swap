import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
import cuda_libraries as C

class CUDALibrariesTests(unittest.TestCase):
    def test_only_current_environment_bins_are_discovered_including_nested_layout(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            files=['nvidia/cudnn/bin/cudnn64_9.dll','nvidia/cudnn/bin/cudnn_engines_tensor_ir64_9.dll','nvidia/cuda_nvrtc/bin/x64/nvrtc64_120_0.dll','nvidia/nvjitlink/bin/nvJitLink_120_0.dll','nvidia/cu13/bin/x86_64/cudart64_13.dll']
            for name in files:
                p=root/name;p.parent.mkdir(parents=True,exist_ok=True);p.touch()
            dirs=C.nvidia_dll_directories(root)
            self.assertEqual(len(dirs),3)
            self.assertIn(root/'nvidia/cudnn/bin',dirs)
            self.assertIn(root/'nvidia/cuda_nvrtc/bin/x64',dirs)
            self.assertFalse(any('cu13' in str(p) for p in dirs))

    def test_path_is_preferred_and_dll_directory_handles_survive_repeated_calls(self):
        with tempfile.TemporaryDirectory() as folder,patch.dict(os.environ,{'PATH':os.pathsep.join(['/other',folder])}),patch.object(C,'_directories',{}),patch.object(os,'add_dll_directory',create=True) as add:
            handle=add.return_value
            C.register_dll_directories([folder,folder]);C.register_dll_directories([folder])
            self.assertEqual(os.environ['PATH'].split(os.pathsep),[folder,'/other'])
            add.assert_called_once_with(folder);self.assertIn(handle,C._directories.values());handle.close.assert_not_called()

    def test_missing_dll_is_distinguished_from_older_cudnn_without_tensor_ir(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);p=root/'cudnn64_9.dll';p.touch()
            C.check_cudnn_files([p])
            missing=root/'cudnn_engines_tensor_ir64_9.dll'
            with self.assertRaisesRegex(RuntimeError,'incompleta.*tensor_ir64_9.dll'):C.check_cudnn_files([p,missing])

    def test_installed_record_not_assumed_version_defines_expected_libraries(self):
        dist=SimpleNamespace(files=['nvidia/cudnn/bin/cudnn64_9.dll','nvidia/cudnn/bin/cudnn_engines_tensor_ir64_9.dll','nvidia/cudnn/include/cudnn.h'],locate_file=lambda p:Path('/env')/p)
        result=C.bundled_cudnn_files(dist)
        self.assertEqual(len(result),2);self.assertEqual(result[1].name,'cudnn_engines_tensor_ir64_9.dll')

    def test_windows_paths_are_registered_before_preload_and_all_cudnn_dlls_checked(self):
        events=[];ort=SimpleNamespace(preload_dlls=lambda **kwargs:events.append(('preload',kwargs)))
        with tempfile.TemporaryDirectory() as folder,patch.object(C.platform,'system',return_value='Windows'),patch.object(C,'_libraries',{}):
            files=[Path(folder)/n for n in ['cudnn64_9.dll','cudnn_engines_tensor_ir64_9.dll']]
            for p in files:p.touch()
            with patch.object(C,'nvidia_dll_directories',return_value=[Path(folder)]),patch.object(C,'bundled_cudnn_files',return_value=files),patch.object(C,'register_dll_directories',side_effect=lambda paths:events.append(('path',paths))),patch.object(C.ctypes,'WinDLL',create=True,side_effect=lambda path:events.append(('load',Path(path).name)) or object()):
                result=C.prepare_cuda_libraries(ort)
            self.assertEqual([e[0] for e in events],['path','preload','load','load'])
            self.assertEqual(result['cudnn_dlls_checked'],2);self.assertEqual(len(C._libraries),2)

    def test_dependency_loading_failure_names_actual_file_and_repair_command(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(C.platform,'system',return_value='Windows'),patch.object(C,'_libraries',{}):
            p=Path(folder)/'cudnn_engines_tensor_ir64_9.dll';p.touch()
            with patch.object(C,'nvidia_dll_directories',return_value=[]),patch.object(C,'bundled_cudnn_files',return_value=[p]),patch.object(C.ctypes,'WinDLL',create=True,side_effect=OSError('WinError 126')):
                with self.assertRaisesRegex(RuntimeError,'tensor_ir64_9.dll.*reparar-cuda-ia.bat'):C.prepare_cuda_libraries(SimpleNamespace())

    def test_non_windows_does_not_register_or_load_windows_libraries(self):
        ort=SimpleNamespace(preload_dlls=Mock())
        with patch.object(C.platform,'system',return_value='Linux'),patch.object(C,'nvidia_dll_directories') as discover:
            self.assertEqual(C.prepare_cuda_libraries(ort)['cudnn_dlls_checked'],0);discover.assert_not_called();ort.preload_dlls.assert_called_once_with(directory='')

if __name__=='__main__':unittest.main()
