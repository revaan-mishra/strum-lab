"""No real library access or outbound requests. Run from the source directory."""
import json,os,sys,tempfile,threading,unittest
from pathlib import Path
from http.client import HTTPConnection
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
sandbox=tempfile.TemporaryDirectory()
root=Path(sandbox.name)/'guitar'
os.environ.update(GUITAR_FOLDER=str(root),STRUM_DATA=str(root.parent/'cache'),STRUM_CORPUS=str(root.parent/'corpus.json'))
import server
class LocalTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
  threading.Thread(target=cls.http.serve_forever,daemon=True).start()
 @classmethod
 def tearDownClass(cls):
  cls.http.shutdown()
  cls.http.server_close()
  sandbox.cleanup()
 def request(self,path,headers={},body=None):
  conn=HTTPConnection('127.0.0.1',self.http.server_port,timeout=4)
  conn.request("POST" if body else "GET",path,body,headers)
  reply=conn.getresponse()
  out=reply.status,reply.read()
  conn.close()
  return out
 def test_library(self):
  self.assertEqual(server.scan(),[])
  root.mkdir()
  for f in ['song.wav','copy.wav','different.flac','lesson.mp4']:
   (root/f).write_bytes(b'0123456789' if f.endswith('wav') else b'ABCDEFGHIJ')
  (root/'lesson.srt').write_text('1\n00:00:12,125 --> 00:00:14,000\nChange chord')
  with server.fitz.open() as doc:
   doc.new_page().insert_text((30,30),'Practice arpeggios')
   doc.save(root/'test.pdf')
  index={x['name']:x for x in json.loads(self.request('/library')[1])}
  self.assertEqual(index['song']['content'],index['copy']['content'])
  self.assertNotEqual(index['song']['content'],index['different']['content'])
  self.assertEqual(index['lesson']['cues'],[[12.125,'Change chord']])
  self.assertIn('arpeggios',index['test']['pages'][0])
  page='/page/'+index['test']['id']
  self.assertEqual(self.request(page+'?n=0')[0],400)
  self.assertEqual(self.request(page+'?n=1')[0],200)
  url='/media/'+index['copy']['id']
  self.assertEqual(self.request(url,{'Range':'bytes=1-4'}),(206,b'1234'))
  self.assertEqual(self.request(url,{'Range':'bytes=-3'}),(206,b'789'))
  self.assertEqual(self.request(url,{'Range':'bytes=15-17'})[0],416)
  (root/'copy.wav').unlink()
  self.assertEqual(len(server.scan()),4)
  self.assertEqual(self.request(url)[0],404)
 def test_ocr_unavailable(self):
  server.base=Path(sandbox.name)
  self.assertEqual(self.request('/ocr',{'X-Strum':'local'},b'synthetic')[0],422)
 def test_corpus(self):
  path=Path(os.environ['STRUM_CORPUS'])
  headers={'X-Strum':'local'}
  self.assertEqual(json.loads(self.request('/corpus?q=',headers)[1])['songs'],[])
  songs=[dict(id='corpus-'+str(i),name='Owned Study '+str(i),by='Fixture artist',text='C G Am F',speed=80,unit=4,quality='Chord sketch') for i in range(60)]
  path.write_text(json.dumps(dict(format='SL2',songs=songs+[{'id':'malformed'}])))
  status,body=self.request('/corpus?q=fixture',headers)
  result=json.loads(body)
  self.assertEqual(status,200)
  self.assertEqual(result['total'],60)
  self.assertEqual(len(result['songs']),50)
  self.assertNotIn('text',result['songs'][0])
  self.assertEqual(json.loads(self.request('/corpus-song?id=corpus-1',headers)[1])['text'],'C G Am F')
  self.assertEqual(self.request('/corpus?q=study')[0],403)
  self.assertEqual(self.request('/corpus?q=study',dict(headers,Origin='https://example.org'))[0],403)
  self.assertEqual(self.request('/corpus-song?id=corpus-1',dict(headers,Origin='https://example.org'))[0],403)
  self.assertEqual(self.request('/corpus-song?id=../../etc/passwd',headers)[0],400)
  self.assertEqual(self.request('/corpus?q=a&q=b',headers)[0],400)
  self.assertEqual(self.request('/corpus?q=a&path=/etc/passwd',headers)[0],400)
  self.assertEqual(self.request('/corpus-song?id=absent',headers)[0],404)
  path.write_text(json.dumps(dict(format='SL2',songs=songs[:1])))
  self.assertEqual(json.loads(self.request('/corpus?q=',headers)[1])['total'],1)
  path.write_text('{broken')
  self.assertEqual(json.loads(self.request('/corpus?q=',headers)[1])['songs'],[])
  path.unlink()
 def test_local(self):
  self.assertEqual(self.request('/library',{'Origin':'https://example.org'})[0],403)
if __name__=='__main__':unittest.main()
