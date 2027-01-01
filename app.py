from lab import target,candidates,ops,decode,page_report,social
import streamlit as st, subprocess, pandas as pd, plotly.express as px
from PIL import Image, ImageChops
from core import *
st.set_page_config(page_title='WebTrace • DarkEntropy',layout='wide')
base=Path(__file__).resolve().parent
st.html(base/'theme.css')
s=st.sidebar
s.html("""<div class="brand"><span style="color:#71e6d1;font-family:monospace">&gt;_</span>WebTrace</div><div class="tiny">DarkEntropy &nbsp; / &nbsp; Forensics</div>""")
s.subheader('Collect evidence')
site=s.text_input('Page address',URL)
s.caption('Capture only pages you have permission to review.')
mode=s.radio('Capture motion',['Effects enabled','Reduced motion'])
if s.button('Capture page',type='primary',width='stretch',icon=':material/center_focus_strong:'):
    try: target(site)
    except ValueError as err: s.error(str(err));st.stop()
    with st.spinner('Opening a clean Chromium session…'):
        p=subprocess.run([sys.executable,'core.py','--url',site]+(['--reduced'] if mode.startswith('Reduced') else []),capture_output=True,text=True)
        if p.returncode: s.error(p.stderr[-600:])
        else: st.rerun()
with s.expander('Import evidence'):
    kind=st.radio('Source',['HAR','Nginx','HTML'])
    u=st.file_uploader('Sanitized HAR, combined log or saved HTML')
    if u and st.button('Index locally'):
        try: ingest(u.getvalue(),kind,site)
        except Exception as e: st.error(str(e))
        else: st.rerun()
s.divider()
s.subheader('Workspace')
with db() as c: records=c.execute('select * from records order by time').fetchall()
labels={r[0]:r[2]+' · '+r[1][:19].replace('T',' ') for r in records}
scope=s.selectbox('Collection', ['All observations']+sorted({v.split(' • ')[0] for v in labels.values() if ' • ' in v}))
fx=s.toggle('Network background',value=True,help='Follows your device’s reduced motion setting. Independent of capture motion.')
s.caption('Evidence stays in the local cases folder.')
net=st.components.v2.component('webtrace_net',js=(base/'network.js').read_text())
net(data={'enabled':fx},key='wt-background')
st.html('<div class="kicker">WebTrace &nbsp; / &nbsp; Analysis <span class="flag"><i></i> Local storage &nbsp; · &nbsp; UTC</span></div>')
if not labels:
    st.title('Start an investigation')
    st.write('Capture a page or import a saved file from the sidebar. Your first observation will become the baseline.')
    st.stop()
if scope!='All observations':labels={k:v for k,v in labels.items() if v.startswith(scope+' • ')}
st.title('Snapshot comparison')
l,r=st.columns(2)
a=l.selectbox('A   /   Baseline',labels.keys(),format_func=labels.get,index=max(0,len(labels)-2))
b=r.selectbox('B   /   Observation',labels.keys(),format_func=labels.get,index=len(labels)-1)
for key in {a,b}:
    bad=check(key)
    if bad: st.error(f'Integrity mismatch in {key} • '+str(bad));st.stop()
def read(k,f): return json.loads((ROOT/k/f).read_bytes())
x,y=[read(k,'requests.json') for k in (a,b)]
i,j=[read(k,'context.json') for k in (a,b)]
diff=compare(x,y)
def total(rows):return sum(t['bytes'] or 0 for t in rows)
if i['method']!=j['method']: st.warning('Different sources. Nginx reports sent bytes, HAR sizes depend on the exporter and browser captures count decoded bodies. Do not equate them.')
def stat(label,n,values,color,unit):
    top=sorted(values,reverse=True)[:16]
    peak=max(top or [1]) or 1
    bars=''.join(f'<b style="height:{max(2,22*v/peak)}px;background:{color}"></b>' for k,v in enumerate(top) if v)
    return f'<div class="stat"><div class="top">{label}</div><strong>{n}</strong><em>{unit}</em><div class="bars">{bars}</div></div>'
cards=stat('Baseline · A',f'{total(x):,}',[v['bytes'] or 0 for v in x],'#82b7f1','Known bytes')+stat('Observation · B',f'{total(y):,}',[v['bytes'] or 0 for v in y],'#82b7f1','Known bytes')+stat('Size change',f'{total(y)-total(x):+,}',[abs(v['delta'] or 0) for v in diff],'#71e6d1','Bytes · B − A')+stat('Requests · B',len(y),[sum(r['kind']==k for r in y) for k in {r['kind'] for r in y}],'#b3a2f9','Count by type')
st.html('<div class="stats" title="Largest 16 values per card, sorted and scaled independently">'+cards+'</div>')
st.caption('SHA-256 verified against local index   ·   Missing sizes excluded   ·   Paths paired by occurrence without queries')
if 'replay' in (i['method']+j['method']).lower():st.info('Sample replay  /  Simulated delivery. Sizes and timings do not measure live network traffic.')
tabs=st.tabs(['Changes','Timeline','Visual diff','Evidence','Decode','Web-Check','Reports','Page report'])
with tabs[7]:
    st.subheader('Page report  /  B')
    analysis=page_report(ROOT/b,y)
    st.caption('Derived locally from the observation. Missing HTML limits this report to request counts and sizes.')
    st.json(analysis)
    st.download_button('Save page report',dump(dict(case=b,report=analysis)),'page-report.json')
with tabs[0]:
    if diff:
        d=diff[0]
        if d['delta']: st.subheader(f"Largest change  ·  {d['delta']:+,} bytes");st.text(d['resource'])
    allrows=st.checkbox('Include identical responses')
    st.dataframe([v for v in diff if allrows or v['result']!='Same'] or [{'result':'No differences detected'}],hide_index=True)
    st.caption('Added and absent refer to observed requests. A different digest establishes a byte change. Cause, actor and intent remain unknown.')
with tabs[1]:
    st.subheader('B   /   Request waterfall')
    df=pd.DataFrame(y)
    if 'start' in df:
        fig=px.bar(df,y='resource',x='ms',base='start',color='kind',orientation='h',labels={'ms':'Milliseconds since navigation','resource':''})
        fig.update_layout(height=480,yaxis_autorange='reversed')
        st.plotly_chart(fig)
    st.caption('Merged UTC timeline • A shared path and time alone cannot prove a match.')
    st.dataframe(pd.concat([pd.DataFrame(x).assign(case='A'),df.assign(case='B')]).drop(columns=['headers'],errors='ignore').sort_values('utc'),hide_index=True)
with tabs[2]:
    paths=[ROOT/k/'viewport.png' for k in (a,b)]
    if all(p.exists() for p in paths):
        left,right=[Image.open(p).convert('RGB') for p in paths]
        cut=st.slider('A on left   /   B on right',0,100,50)
        pic=right.copy();w=int(pic.width*cut/100)
        pic.paste(left.crop((0,0,w,pic.height)),(0,0))
        delta=ImageChops.difference(left,right)
        st.image(delta if st.checkbox('Show changed pixels only') else pic)
        st.caption('Animated elements and capture timing can change pixels on an otherwise identical page.')
    else:st.info('Select two browser observations.')
with tabs[3]:
    for k,rec in zip((a,b),('A','B')):
        with st.expander(rec+' • '+labels[k]):
            st.code(next(t[3] for t in records if t[0]==k))
            st.json(read(k,'context.json'))
            st.json(read(k,'manifest.json'),expanded=False)
            st.json(read(k,'requests.json'),expanded=False)
    st.caption('The local index is a consistency check. Preserve manifest digests separately for independent verification.')
with tabs[4]:
    st.subheader('Decode lab  /  CyberChef')
    artifacts=read(b,'manifest.json')['artifacts']
    names={v['artifact']:v['resource'] for v in y if 'artifact' in v}
    f=st.selectbox('Observation B • saved artifact',list(artifacts),format_func=lambda n:names.get(n,n))
    raw=(ROOT/b/f).read_bytes()
    st.caption('First 100 KB • printable matches are suggestions, not proof of encoding. Content stays local.')
    sample=raw[:100000].decode('utf8','replace')
    hits=candidates(sample)
    with st.expander('Artifact preview'):
        st.code(sample[:4000] if chr(0) not in sample else raw[:128].hex(' '))
    selection=st.selectbox('Choose a candidate or paste text',range(len(hits)+1),format_func=lambda n:'Manual input' if n==0 else str(hits[n-1]['offset'])+'  /  '+hits[n-1]['format']+'  /  '+hits[n-1]['preview'][:65],key='pick'+b+f)
    hit=hits[selection-1] if selection else dict(input='',format='Base64')
    key=b+f+str(selection)
    op=st.selectbox('Operation',list(ops),index=list(ops).index(hit['format']),key='op'+key)
    txt=st.text_area('Input',hit['input'],key='in'+key,max_chars=200000)
    if txt:
        try:
            data=decode(txt,op)
            st.code(data[:4096].decode('utf8','replace'))
            st.caption('Output SHA-256 • '+sha(data))
            st.download_button('Download output bytes',data,'decoded.bin')
        except ValueError:st.warning('Input does not match this encoding.')
    st.link_button('Open matching CyberChef recipe','https://gchq.github.io/CyberChef/#recipe='+ops[op])
    st.subheader('Verify original bytes')
    st.code(artifacts[f]['sha256'])
    st.download_button('Save evidence copy',(ROOT/b/f).read_bytes(),file_name=f+'.bin',mime='application/octet-stream')
    st.link_button('Open CyberChef with SHA2-256 recipe','https://gchq.github.io/CyberChef/#recipe=SHA2(256,64,160)')
    st.write('Drop the copy into CyberChef Input. Paste the resulting hex digest below. Only the recipe is in the link. Use an offline CyberChef copy for sensitive evidence.')
    digest=st.text_input('SHA-256 result',key=b+f).strip().lower()
    if digest:
        if digest==artifacts[f]['sha256']:st.success('Match • identical SHA-256')
        else:st.error('Mismatch • check the file and recipe')
with tabs[5]:
    st.subheader('Web-Check  /  Social tags')
    st.caption('Optional self-hosted connector. Sends the page address below to your local Web-Check service, which retrieves that page. Separate from observation B.')
    wc=st.text_input('Published page',j.get('url') or site)
    port=st.number_input('Local Web-Check port',1,65535,3000)
    if st.button('Fetch social preview metadata'):
        try:
            payload=social(wc,port)
            st.session_state['wc_result']=(wc,now(),payload)
        except Exception as err:st.error('Local Web-Check did not return valid JSON. Verify the service and port. '+str(err))
    if 'wc_result' in st.session_state:
        addr,stamp,payload=st.session_state['wc_result']
        st.text(addr+' • '+stamp)
        st.code(sha(payload))
        st.json(json.loads(payload))
        st.download_button('Save social tags JSON',payload,'social-tags.json')
    st.subheader('Review saved reports')
    st.link_button('Open Web-Check','https://web-check.xyz/')
    st.write('Compare two existing JSON reports locally. No scan is launched. Each top-level section is hashed after sorting object keys. Report timestamps and array order can affect results.')
    reports=[st.file_uploader('JSON report '+n,type='json') for n in 'AB']
    for z in reports:
        if z:
            with st.expander('Inspect '+z.name):
                try: st.json(json.loads(z.getvalue()),expanded=False)
                except ValueError:st.error('Invalid JSON')
    if all(reports):
        try:
            first,last=[report(z.getvalue()) for z in reports]
            result=[dict(section=k,result='Added' if k not in first else 'Absent' if k not in last else 'Same' if first[k]==last[k] else 'Changed',A=first.get(k),B=last.get(k)) for k in sorted(first.keys()|last.keys())]
            st.dataframe(result,hide_index=True)
            st.download_button('Export section comparison',dump(dict(inputs=[sha(z.getvalue()) for z in reports],sections=result)),file_name='webcheck-diff.json')
        except Exception as err:st.error(str(err))
with tabs[6]:
    md='# WebTrace comparison\n\n'+ '\n'.join(f'- {labels[k]} • {k} • {read(k,"context.json")["method"]} • manifest SHA-256 {next(t[3] for t in records if t[0]==k)}' for k in (a,b))
    md+=f'\n\nKnown response bytes {total(x)} → {total(y)}. Missing lengths excluded. Sources may use different size definitions.\n\nPaths exclude queries and are paired by occurrence. No attribution implied.\n\n'
    md+='\n'.join('    '+dump(v).replace('\n',' ') for v in diff)
    st.download_button('Obsidian • Markdown',md,'WebTrace.md')
    st.download_button('JSON • comparison',dump(dict(A=a,B=b,changes=diff)),'comparison.json')
    csv=pd.DataFrame(diff)
    csv['resource']=csv.resource.apply(lambda t:"'"+t if t.lstrip().startswith(('=','+','-','@')) else t)
    st.download_button('CSV • changes',csv.to_csv(index=False),'changes.csv')
    st.caption('Review paths before sharing. Use browser Print → Save as PDF for a visual record.')
