"""Read public guitar search results and notation. Never fetch a user-supplied URL."""
import re,html,subprocess,urllib.parse
from functools import lru_cache
BASE='https://www.chords-and-tabs.net'
def fetch(path,query=None):
 cmd=['/usr/bin/curl','-q','--fail','--silent','--max-time','12','--max-filesize','2500000','--proto','=https']
 if query:cmd+=['--data',urllib.parse.urlencode({'search':query})]
 return subprocess.check_output(cmd+[BASE+path],timeout=15).decode('utf8','replace')
def clean(s):return ' '.join(html.unescape(re.sub('<[^>]*>','',s)).split())
@lru_cache(64)
def search(q):
 if not 2<=len(q)<=120:raise ValueError('Enter a title or artist.')
 page=fetch('/songs/search/'+urllib.parse.quote_plus(q))
 out=[]
 for slug,body in re.findall(r'<a href="/song/name/([\w-]+)">(.*?)</a>',page,re.S):
  m=re.search(r'songtype [^"]+">([^<]+)</span>\s*<b>(.*?)</b>\s*<span class="version">(.*?)</span>',body,re.S)
  if m and m[1].lower() in ('chords','tab','tabs','guitar tab','guitar tabs'):
   out.append(dict(slug=slug,title=clean(m[2]),kind=m[1],version=clean(m[3]),url=BASE+'/song/name/'+slug))
 return out[:30]
@lru_cache(48)
def chart(slug):
 if not re.fullmatch('[a-z0-9_-]{1,200}',slug):raise ValueError('Unknown chart.')
 p=fetch('/song/name/'+slug)
 chords=[clean(x) for x in re.findall(r'<sup[^>]*>(.*?)</sup>',p,re.S)]
 chords=[x for x in chords if re.fullmatch(r'[A-G][a-zA-Z0-9#/()+♭♯-]{0,15}',x)]
 capo=re.search(r'capo\s*(?:on|:|at)?\s*([1-9])\b',clean(p),re.I)
 lines=html.unescape(re.sub('<[^>]*>','',p.replace('<br>','\n')))
 tabs=[];group=[]
 for line in lines.splitlines():
  m=re.match(r'^\s*([eEBGDA]?)\s*(\|?)([-0-9hHpPbBrRxX~^/\\|() .]{5,})',line)
  if not m or '-' not in m[3] or not (m[1] or m[2] or m[3].startswith('--')):
   group=[];continue
  if m[1] and m[1].upper()!='EBGDAE'[len(group)]:group=[]
  if m[1] and m[1].upper()!='EBGDAE'[len(group)]:continue
  group.append('eBGDAE'[len(group)]+'|'+re.sub('[^0-9|]','-',m[3].rstrip()))
  if len(group)==6:
   if any(re.search('[0-9]',g) for g in group) and not any(int(v)>24 for g in group for v in re.findall(r'\d+',g)):tabs.extend(group)
   group=[]
 return dict(chords=chords[:1500],tab='\n'.join(tabs[:240]),capo=int(capo[1]) if capo else 0)
