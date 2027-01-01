import hashlib,json,datetime as dt,os,sqlite3,uuid,sys,platform
from pathlib import Path
from urllib.parse import urlsplit
from lab import target
from importlib.metadata import version
ROOT=Path(__file__).resolve().parent/'cases'
URL='https://darkentropy.org/'
def now(): return dt.datetime.now(dt.timezone.utc).isoformat(timespec='milliseconds')
def sha(data): return hashlib.sha256(data).hexdigest()
def dump(x): return json.dumps(x,indent=2,ensure_ascii=False)
def clean(url):
    u=urlsplit(url)
    return (u.netloc.split('@')[-1])+u.path
def db():
    ROOT.mkdir(exist_ok=True)
    c=sqlite3.connect(ROOT/'index.sqlite')
    c.execute('create table if not exists records(id text primary key, time text, label text, digest text)')
    return c
def save(label,info,rows,files):
    key=uuid.uuid4().hex[:16]
    d=ROOT/key
    d.mkdir(parents=True)
    files['requests.json']=dump(rows).encode()
    files['context.json']=dump(info).encode()
    for name,data in files.items(): (d/name).write_bytes(data)
    meta=dict(id=key,label=label,sealed=now(),tool='WebTrace 1.0.0 (Streamlit)',python=platform.python_version(),
        artifacts={k:dict(bytes=len(v),sha256=sha(v)) for k,v in files.items()})
    raw=dump(meta).encode()
    (d/'manifest.json').write_bytes(raw)
    with db() as c: c.execute('insert into records values(?,?,?,?)',(key,meta['sealed'],label,sha(raw)))
    print(key,sha(raw),flush=True)
    return key
def check(key):
    d=ROOT/key
    with db() as c: ref=c.execute('select digest from records where id=?',(key,)).fetchone()
    if not ref or not (d/'manifest.json').is_file() or sha((d/'manifest.json').read_bytes())!=ref[0]: return ['manifest.json']
    m=json.loads((d/'manifest.json').read_bytes())['artifacts']
    return [f for f in m if not (d/f).is_file() or sha((d/f).read_bytes())!=m[f]['sha256']]+[p.name for p in d.iterdir() if p.name not in m and p.name!='manifest.json']
def capture(reduce=False,route=None,exe=None,url=URL):
    url=target(url)
    from playwright.sync_api import sync_playwright
    mode='Reduced motion' if reduce else 'Effects enabled'
    info=dict(start=now(),url=url,mode=mode,method='Shared response replay • timings are artificial' if route else 'Fresh browser',playwright=version('playwright'),viewport='1440 × 960',clock='Host UTC, synchronization unverified')
    files={}; rows=[]; events=[]
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=exe)
        info['browser']=b.version
        p=b.new_page(viewport=dict(width=1440,height=960),reduced_motion='reduce' if reduce else 'no-preference',service_workers='block')
        if route: p.route('**/*',route)
        p.on('request',lambda r:events.append((now(),r)))
        main=p.goto(url,timeout=90000)
        if not main or not main.ok: raise ValueError('Unexpected page or status')
        p.wait_for_timeout(3500)
        info['finalPage']=clean(p.url)
        files['viewport.png']=p.screenshot()
        files['rendered.html']=p.content().encode()
        files['source.html']=main.body()
        info.update(p.evaluate('''() => ({title:document.title,localKeys:Object.keys(localStorage),sessionKeys:Object.keys(sessionStorage),images:[...document.images].map(i=>[i.currentSrc.split('?')[0],i.naturalWidth,i.naturalHeight]),domNodes:document.querySelectorAll('*').length})'''))
        info['cookieCount']=len(p.context.cookies())
        info['tls']=None if route else main.security_details()
        for i,(when,r) in enumerate(list(events)):
            res=r.response()
            t=r.timing
            row=dict(utc=when,resource=clean(r.url),kind=r.resource_type,status=res.status if res else 0,ms=round(t['responseEnd'],1),start=round(t['startTime']-events[0][1].timing['startTime'],1),bytes=None,sha256=None)
            if res:
                row['headers']={k:v for k,v in res.headers.items() if k in ('etag','last-modified','cache-control','cf-cache-status','cf-ray','content-type','content-encoding','date','server')}
                try:
                    body=res.body()
                    row.update(bytes=len(body),sha256=sha(body))
                    if urlsplit(r.url).netloc==urlsplit(p.url).netloc and r.resource_type in ('image','stylesheet','script','font'):
                        row['artifact']=f'body-{i:03}.bin'
                        files[row['artifact']]=body
                except Exception: row['note']='Body unavailable'
            else: row['note']=r.failure or 'Pending at cutoff'
            rows.append(row)
        b.close()
    info['end']=now()
    return save(('Replay • ' if route else '')+urlsplit(url).netloc+' • '+mode,info,rows,files)
if __name__=='__main__': capture('--reduced' in sys.argv,url=sys.argv[sys.argv.index('--url')+1] if '--url' in sys.argv else URL)

def ingest(raw,kind,domain=None):
    import re
    rows=[]
    info=dict(start=now(),method=kind,inputSHA256=sha(raw),skipped=0,retention='Derived fields only. Keep original separately.')
    if kind=='HTML':
        name=target(domain)
        info['url']=name
        return save(clean(name)+' • HTML',info,[dict(resource=clean(name),kind='HTML',status=None,utc=now(),bytes=len(raw),sha256=sha(raw))],{'source.html':raw})
    if kind=='HAR':
        for e in json.loads(raw)['log']['entries']:
            r=e['response']; size=r.get('content',{}).get('size',-1)
            stamp=dt.datetime.fromisoformat(e['startedDateTime'].replace('Z','+00:00'))
            if not stamp.tzinfo: raise ValueError('Missing timestamp offset')
            rows.append(dict(utc=stamp.astimezone(dt.timezone.utc).isoformat(),resource=clean(e['request']['url']),status=int(r['status']),kind='HAR',bytes=size if size>=0 else None,ms=e.get('time'),sha256=None))
    else:
        if not domain: raise ValueError('Enter the source domain for this log')
        info['url']=target(domain)
        for line in raw.decode(errors='replace').splitlines():
            m=re.search(r'\[([^\]]+)\] "[A-Z]+ (/[^ ]*) HTTP/[^"]+" (\d{3}) (\d+|-)',line)
            if not m:
                info['skipped']+=1
                continue
            stamp,path,status,n=m.groups()
            when=dt.datetime.strptime(stamp,'%d/%b/%Y:%H:%M:%S %z').astimezone(dt.timezone.utc)
            rows.append(dict(utc=when.isoformat(),resource=urlsplit(info['url']).netloc+path.split('?')[0],kind='Nginx',status=int(status),bytes=int(n) if n.isdigit() else None,sha256=None))
    if not rows: raise ValueError('No compatible records')
    return save(rows[0]['resource'].split('/')[0]+' • '+kind+' import',info,rows,{})
def compare(a,b):
    from collections import Counter
    def index(rows):
        counts=Counter(); result={}
        for r in rows:
            k=r['resource']; counts[k]+=1
            result[(k,counts[k])]=r
        return result
    x,y=index(a),index(b)
    out=[]
    for k in sorted(x.keys()|y.keys()):
        l=x.get(k,{}); r=y.get(k,{})
        state='Added' if not l else 'Absent' if not r else 'Status changed' if l['status']!=r['status'] else 'Unknown' if not l['sha256'] or not r['sha256'] else 'Changed' if l['sha256']!=r['sha256'] else 'Same'
        p,q=l.get('bytes',0),r.get('bytes',0)
        out.append(dict(resource=k[0],occurrence=k[1],result=state,A=p,B=q,delta=q-p if None not in (p,q) else None))
    return sorted(out,key=lambda r:-abs(r['delta'] or 0))

def report(raw):
    obj=json.loads(raw)
    if not isinstance(obj,(dict,list)): raise ValueError('Expected JSON object or array')
    # Keep top-level section digests only
    obj=obj if isinstance(obj,dict) else {str(i):v for i,v in enumerate(obj)}
    return {k:sha(json.dumps(v,sort_keys=True,separators=(',',':')).encode()) for k,v in obj.items()}
