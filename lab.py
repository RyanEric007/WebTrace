import re,base64,html,json,hashlib
from urllib.parse import urlsplit,unquote
from html.parser import HTMLParser

def target(value):
    value=value.strip()
    if '://' not in value: value='https://'+value
    u=urlsplit(value)
    if u.scheme not in ('http','https') or not u.hostname or u.username is not None or u.query or u.fragment or re.search(r'[\s\\?#]',value):
        raise ValueError('Enter a page URL without credentials, query or fragment.')
    _=u.port
    return value

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stats=dict(images=0,missing_alt=0,scripts=0,stylesheets=0,links=0,headings=0)
        self.meta={};self.in_title=False;self.title=''
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='title': self.in_title=True
        if tag=='meta':
            key=(a.get('name') or a.get('property') or '').lower()
            if key in ('description','viewport','theme-color','og:title','og:description','twitter:card','robots'): self.meta[key]=a.get('content')
        if tag=='img':
            self.stats['images']+=1
            self.stats['missing_alt']+=int('alt' not in a)
        if tag=='link' and a.get('rel')=='stylesheet': self.stats['stylesheets']+=1
        if tag in ('script','a','h1'): self.stats[{'script':'scripts','a':'links','h1':'headings'}[tag]]+=1
    def handle_data(self,s):
        if self.in_title:self.title+=s
    def handle_endtag(self,tag):
        if tag=='title':self.in_title=False

def page_report(path,rows):
    result={'requests':len(rows),'known_bytes':sum(r['bytes'] or 0 for r in rows),'missing_sizes':sum(r['bytes'] is None for r in rows),
            'http_errors':sum((r['status'] or 0)>=400 for r in rows),'failed_or_pending':sum(r['status']==0 for r in rows)}
    for name in ('source','rendered'):
        f=path/(name+'.html')
        if f.exists():
            p=Page();p.feed(f.read_bytes().decode('utf8','replace'))
            result[name]={'title':p.title,**p.stats,**p.meta}
    return result

ops={'Base64':'From_Base64()','Hex':'From_Hex()','URL escapes':'URL_Decode()','HTML entities':'From_HTML_Entity()'}
def decode(text,op):
    if len(text)>200000: raise ValueError('Select a smaller excerpt.')
    if op=='Base64': return base64.b64decode(''.join(text.split()),validate=True)
    if op=='Hex': return bytes.fromhex(text)
    if op=='URL escapes': return unquote(text).encode()
    if op=='HTML entities': return html.unescape(text).encode()
    raise ValueError('Unknown format')
def candidates(text):
    patterns={'URL escapes':r'(?:%[A-Fa-f0-9]{2}){2,}', 'HTML entities':r'&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z]{2,12});','Base64':r'(?<![\w+/])[A-Za-z0-9+/]{12,4096}={0,2}(?![\w+/])','Hex':r'\b(?:[a-fA-F0-9]{2}){5,}\b'}
    out=[]
    for op,pat in patterns.items():
        for m in re.finditer(pat,text[:100000]):
            if len(out)>=60:return out
            try: s=decode(m[0],op).decode()
            except ValueError:continue
            if s!=m[0] and s.isprintable(): out.append(dict(format=op,offset=m.start(),input=m[0],preview=s[:140]))
    return out

def social(value,port):
    from urllib.request import build_opener,ProxyHandler,HTTPRedirectHandler
    from urllib.parse import urlencode
    class Local(HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):return None
    url=target(value)
    endpoint=f'http://127.0.0.1:{int(port)}/api/social-tags?'+urlencode({'url':url})
    with build_opener(ProxyHandler({}),Local()).open(endpoint,timeout=30) as r:
        raw=r.read(2_000_001)
    if len(raw)>2_000_000:raise ValueError('Response exceeds 2 MB')
    obj=json.loads(raw)
    if not isinstance(obj,dict) or obj.get('error'):raise ValueError('Check Web-Check response and port')
    return raw
