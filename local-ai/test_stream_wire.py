import unittest
from stream_wire import encode,decode,LatestFrame
from api_auth import APIAuth,APIAuthMiddleware
import asyncio

class WireTests(unittest.TestCase):
    def test_binary_roundtrip_and_invalid_sizes(self):
        meta,image,layer=decode(encode({'seq':2},b'\xff\xd8\xff\xd9',b'png'))
        self.assertEqual(meta['seq'],2);self.assertEqual(image,b'\xff\xd8\xff\xd9');self.assertEqual(layer,b'png')
        for bad in [b'',b'AF18'+b'\xff'*5,encode({'seq':1},b'a')[:-1]]:
            with self.assertRaises((ValueError,UnicodeError)):decode(bad)
        with self.assertRaises(ValueError):encode({'n':float('nan')})

    def test_latest_slot_discards_the_pending_frame_not_the_inference(self):
        slot=LatestFrame();self.assertIsNone(slot.put((1,b'a')));self.assertEqual(slot.put((2,b'b')),(1,b'a'))
        self.assertEqual(slot.take(),(2,b'b'));self.assertIsNone(slot.take())

    def test_websocket_key_is_checked_before_accepting_or_reading(self):
        async def check():
            called=[];sent=[]
            async def app(*args):called.append(1)
            async def receive():raise AssertionError('No se debe leer una imagen sin clave')
            async def send(message):sent.append(message)
            middleware=APIAuthMiddleware(app,APIAuth('x'*43,True))
            await middleware({'type':'websocket','headers':[]},receive,send)
            self.assertEqual(called,[]);self.assertEqual(sent,[{'type':'websocket.close','code':1008}])
            await middleware({'type':'websocket','headers':[(b'authorization',b'Bearer '+b'x'*43)]},receive,send)
            self.assertEqual(called,[1])
        asyncio.run(check())
