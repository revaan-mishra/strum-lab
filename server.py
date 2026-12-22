"""Private, loopback-only course index and range server."""
import hashlib, sqlite3, json, re, mimetypes, os, sys, subprocess, threading, time, webbrowser
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import fitz
base=Path(__file__).resolve().parent
root=Path(os.getenv("GUITAR_FOLDER",Path.home()/"Downloads/Guitar")).expanduser().resolve()
data=Path(os.getenv("STRUM_DATA",Path.home()/"Library/Application Support/Strum Lab"))
data.mkdir(parents=True,exist_ok=True)
db=data/"library.sqlite"
def connect():
 c=sqlite3.connect(db,timeout=15)
 c.execute("create table if not exists items(id text primary key,path text,stamp text,meta text)")
 return c
audio_types=('mp3','wav','flac','ogg','aac','m4a')
lock=threading.Lock()
def duplicates(rows,c):
 # Hash only same-sized candidates and keep every path available to bookmarks.
 groups={}
 c.execute("create table if not exists digests(id text primary key,stamp text,digest text)")
 for item in rows:groups.setdefault(item['bytes'],[]).append(item)
 for group in groups.values():
  if len(group)<2:continue
  for item in group:
   file=(root/item['path']).resolve()
   if not file.is_relative_to(root):continue
   record=c.execute("select i.stamp,d.digest from items i left join digests d on i.id=d.id and i.stamp=d.stamp where i.id=?",(item['id'],)).fetchone()
   digest=record[1]
   if not digest:
    h=hashlib.sha256()
    try:
     with file.open('rb') as stream:
      for block in iter(lambda: stream.read(1024*1024),b''):h.update(block)
    except OSError:continue
    digest=h.hexdigest()
    c.execute("insert or replace into digests values(?,?,?)",(item['id'],record[0],digest))
   item['content']=digest
 c.execute("delete from digests where id not in (select id from items)")
 return rows
def scan():
 with lock, connect() as c:
  if not root.is_dir():return []
  seen=set()
  for f in sorted(root.rglob('*')):
   ext=f.suffix.lower()[1:]
   if ext not in ('mp4','mov',*audio_types,'pdf','vob','iso') or not f.is_file() or not f.resolve().is_relative_to(root): continue
   path=str(f.relative_to(root)); id=hashlib.sha256(path.encode()).hexdigest()[:24];seen.add(id)
   sub=f.with_suffix('.srt'); has=sub.is_file() and sub.resolve().is_relative_to(root)
   try:
    stat=f.stat()
    stamp=str((stat.st_size,stat.st_mtime_ns,sub.stat().st_mtime_ns if has else 0))
   except OSError:continue
   if c.execute('select 1 from items where id=? and stamp=?',(id,stamp)).fetchone():continue
   name=f.stem.replace('_',' '); course=path.split('/')[0]
   kind='Sheet' if ext=='pdf' else 'Disc' if ext in ('vob','iso') else 'Drums' if 'drum track' in name.lower() else 'Workout' if ext in audio_types and course.startswith('Musicisum') else 'Jam' if ext in audio_types else 'Lesson'
   cues=[]; pages=[]
   if has and kind=='Lesson':
    for part in re.split(r'\n\s*\n',sub.read_text(encoding='utf-8-sig',errors='replace')):
     m=re.search(r'(\d+):(\d+):(\d+)[,.](\d+) --> .*\n([\s\S]+)',part)
     if m:
      h,mi,s,ms=map(int,m.groups()[:4]); cues.append([h*3600+mi*60+s+ms/1000,' '.join(m[5].split())])
   if kind=='Sheet':
    try:
     with fitz.open(f) as doc:pages=[p.get_text() for p in doc]
    except Exception:pass
   group=course+'/'+name[:2] if course.startswith('Musicisum') else re.sub(r'[^a-z0-9]','',name.lower())
   meta=dict(bytes=stat.st_size,id=id,name=name,path=path,course=course,kind=kind,group=group,cues=cues,pages=pages,ext=ext)
   c.execute('insert or replace into items values(?,?,?,?)',(id,path,stamp,json.dumps(meta)))
  c.executemany('delete from items where id=?',[(x,) for x, in c.execute('select id from items') if x not in seen])
  return duplicates([json.loads(r[0]) for r in c.execute('select meta from items order by path')],c)
def ocr(raw):
 p=subprocess.run([str(base/'Recognize')],input=raw,capture_output=True,timeout=45)
 if p.returncode:raise ValueError("Cannot recognise image")
 return p.stdout
class Handler(BaseHTTPRequestHandler):
 def allowed(self):
  host='127.0.0.1:'+str(self.server.server_port)
  return self.headers.get('Host')==host and self.headers.get('Origin','http://'+host)=='http://'+host and self.headers.get('Sec-Fetch-Site','none') in ('none','same-origin')
 def reply(self,raw,mime='application/json'):
  self.send_response(200);self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
 def end_headers(self):
  self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Cross-Origin-Resource-Policy','same-origin');self.send_header('X-Frame-Options','SAMEORIGIN');super().end_headers()
 def do_POST(self):
  if not self.allowed() or self.headers.get('X-Strum')!='local':return self.send_error(403)
  length=int(self.headers.get('Content-Length',0))
  if self.path!='/ocr' or not 0<length<=25000000:return self.send_error(400)
  try:return self.reply(ocr(self.rfile.read(length)),'text/plain; charset=utf-8')
  except Exception:return self.send_error(422)
 def do_GET(self):
  if not self.allowed():return self.send_error(403)
  u=urlsplit(self.path); path=u.path
  if path in ('/corpus','/corpus-song'):
   if self.headers.get('X-Strum')!='local':return self.send_error(403)
   import corpus_catalog
   try:
    params=parse_qs(u.query,keep_blank_values=True)
    key='q' if path=='/corpus' else 'id'
    if set(params)!={key} or len(params[key])!=1:return self.send_error(400)
    result=(corpus_catalog.search if path=='/corpus' else corpus_catalog.open_song)(params[key][0])
    if result is None:return self.send_error(404)
    return self.reply(json.dumps(result,ensure_ascii=False).encode())
   except ValueError:return self.send_error(400)
  if path in ('/search','/chart'):
   if self.headers.get('X-Strum')!='local':return self.send_error(403)
   import scrape
   try:
    value=parse_qs(u.query)['q'][0].strip()
    result=(scrape.search if path=='/search' else scrape.chart)(value)
    return self.reply(json.dumps(result).encode())
   except Exception:return self.reply(json.dumps({'error':'Could not reach the chart source. Try another search or open a source directly.'}).encode())
  if path=='/library':return self.reply(json.dumps(scan()).encode())
  if path.startswith(('/media/','/page/')):
   with connect() as c:r=c.execute('select path from items where id=?',(path.split('/')[-1],)).fetchone()
   if not r:return self.send_error(404)
   f=(root/r[0]).resolve()
   if not f.is_relative_to(root) or f.suffix.lower() in ('.iso','.vob'):return self.send_error(403)
   if path.startswith('/page/'):
    if f.suffix.lower()!='.pdf':return self.send_error(400)
    try:
     with fitz.open(f) as doc:
      page=int(parse_qs(u.query)['n'][0])
      if not 1<=page<=len(doc):return self.send_error(400)
      p=doc[page-1];scale=min(2.5,2300/max(p.rect.width,p.rect.height))
      return self.reply(p.get_pixmap(matrix=fitz.Matrix(scale,scale)).tobytes('png'),'image/png')
    except Exception:return self.send_error(400)
  else:
   web=(base/'web').resolve();f=(web/(path[1:] or 'index.html')).resolve()
   if not f.is_relative_to(web):return self.send_error(403)
  if not f.is_file():return self.send_error(404)
  size=f.stat().st_size;a=0;b=size-1
  m=re.fullmatch(r'bytes=(\d*)-(\d*)',self.headers.get('Range',''))
  if m:
   if m[1]:a=int(m[1]);b=min(b,int(m[2] or b))
   else:a=max(0,size-int(m[2] or size))
   if a>b:return self.send_error(416)
  self.send_response(206 if m else 200)
  if m:self.send_header('Content-Range',f'bytes {a}-{b}/{size}')
  self.send_header('Accept-Ranges','bytes');self.send_header('Content-Length',str(b-a+1))
  self.send_header('Content-Type',mimetypes.guess_type(f.name)[0] or 'application/octet-stream');self.end_headers()
  try:
   with f.open('rb') as inp:
    inp.seek(a)
    while a<=b:
     chunk=inp.read(min(256*1024,b-a+1))
     if not chunk:break
     self.wfile.write(chunk);a+=len(chunk)
  except (ConnectionError,BrokenPipeError):pass
 def log_message(self,*args):pass
if __name__=='__main__':
 port=int(os.getenv('STRUM_PORT','47821'))
 if '--scan' in sys.argv:
  from collections import Counter
  rows=scan();print(Counter(r['kind'] for r in rows),sum(len(r['cues']) for r in rows),sum(len(r['pages']) for r in rows));sys.exit()
 srv=ThreadingHTTPServer(('127.0.0.1',port),Handler)
 if '--open' in sys.argv:webbrowser.open('http://127.0.0.1:'+str(port))
 srv.serve_forever()
