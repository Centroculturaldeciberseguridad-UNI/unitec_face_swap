import subprocess
import sys
import unittest
from unittest.mock import Mock

from stream_runtime import main, websocket_protocol


class StreamRuntimeTests(unittest.TestCase):
    def test_checks_the_actual_uvicorn_adapter(self):
        importer = Mock(return_value=object())
        self.assertEqual(websocket_protocol(importer), 'websockets')
        importer.assert_called_once_with('uvicorn.protocols.websockets.websockets_impl')

    def test_wsproto_is_accepted_without_reinstalling_a_working_environment(self):
        importer = Mock(side_effect=[ImportError('missing websockets'), object()])
        self.assertEqual(websocket_protocol(importer), 'wsproto')
        run = Mock()
        self.assertEqual(main(['--repair'], run, lambda: 'wsproto'), 0)
        run.assert_not_called()

    def test_incompatible_adapters_are_not_advertised(self):
        self.assertIsNone(websocket_protocol(Mock(side_effect=ImportError('missing adapter'))))
        self.assertIsNone(websocket_protocol(Mock(side_effect=AttributeError('incompatible version'))))
        self.assertEqual(main(['--check'], Mock(), lambda: None), 1)

    def test_repairs_only_stream_dependencies_with_the_same_python_and_rechecks_fresh(self):
        run = Mock(return_value=subprocess.CompletedProcess([], 0))
        self.assertEqual(main(['--repair'], run, lambda: None), 0)
        install, check = [call.args[0] for call in run.call_args_list]
        self.assertEqual(install[:4], [sys.executable, '-m', 'pip', 'install'])
        self.assertTrue(install[-1].endswith('requirements-stream.txt'))
        self.assertNotIn('--force-reinstall', install)
        self.assertEqual(check[:2], [sys.executable, '-u'])
        self.assertTrue(check[2].endswith('stream_runtime.py'))
        self.assertEqual(check[-1], '--check')

    def test_failed_installation_does_not_report_ready_or_retry_in_a_loop(self):
        run = Mock(return_value=subprocess.CompletedProcess([], 1))
        self.assertEqual(main(['--repair'], run, lambda: None), 1)
        self.assertEqual(run.call_count, 1)
        run = Mock(side_effect=OSError('cannot start pip'))
        self.assertEqual(main(['--repair'], run, lambda: None), 1)

    def test_failed_check_after_installation_is_propagated(self):
        run = Mock(side_effect=[subprocess.CompletedProcess([], 0), subprocess.CompletedProcess([], 1)])
        self.assertEqual(main(['--repair'], run, lambda: None), 1)


if __name__ == '__main__':
    unittest.main()
