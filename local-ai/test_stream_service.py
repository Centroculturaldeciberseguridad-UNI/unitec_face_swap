import threading
import asyncio
import unittest
from unittest.mock import patch
from fastapi import FastAPI
from starlette.testclient import TestClient
import service
from api_auth import APIAuth,APIAuthMiddleware
from stream_wire import encode,decode

class StreamServiceTests(unittest.TestCase):
    def test_health_only_advertises_a_websocket_adapter_that_can_be_imported(self):
        for protocol in (None, 'websockets', 'wsproto'):
            with self.subTest(protocol=protocol), patch.object(service,'WS_PROTOCOL',protocol):
                data=asyncio.run(service.health())
                self.assertEqual(data['stream_protocol'],1 if protocol else 0)
                self.assertEqual(data['stream_backend'],protocol)

    def test_latest_frame_is_processed_after_current_and_cancelled_pending_is_not_inferred(self):
        started=threading.Event();release=threading.Event();calls=[]
        class Engine:
            def frame(self,token,image,points,settings):
                calls.append(image)
                if len(calls)==1:started.set();release.wait(2)
                return {'image':b'\xff\xd8\xff\xd9','layer':None,'ms':4,'model':'simulated','binary':settings['binary_output']}
        app=FastAPI();app.add_middleware(APIAuthMiddleware,auth=APIAuth('x'*43,True));app.websocket('/stream')(service.stream)
        def packet(seq):return encode({'type':'frame','seq':seq,'reference_id':'reference_token_0123456789','client_protocol':5,'points':[[1,2]]*468,'settings':{'transport':'patch'}},bytes([seq]))
        with patch.object(service,'engine',Engine()),TestClient(app) as client:
            with client.websocket_connect('/stream',headers={'Authorization':'Bearer '+'x'*43}) as ws:
                ws.send_bytes(packet(1));self.assertTrue(started.wait(1))
                ws.send_bytes(packet(2));ws.send_bytes(packet(3))
                dropped=ws.receive_json();self.assertEqual(dropped,{'type':'dropped','seq':2})
                release.set()
                first=decode(ws.receive_bytes());last=decode(ws.receive_bytes())
                self.assertEqual([first[0]['seq'],last[0]['seq']],[1,3]);self.assertEqual(calls,[b'\x01',b'\x03']);self.assertTrue(first[0]['result']['binary'])

    def test_invalid_mesh_never_enters_the_engine(self):
        from starlette.websockets import WebSocketDisconnect
        app=FastAPI();app.websocket('/stream')(service.stream)
        with patch.object(service,'execute') as execute,TestClient(app) as client:
            with client.websocket_connect('/stream') as ws:
                ws.send_bytes(encode({'type':'frame','seq':1,'reference_id':'invalid','points':[]},b'x'))
                with self.assertRaises(WebSocketDisconnect):ws.receive_bytes()
            execute.assert_not_called()
