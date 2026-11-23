"""Repeatable real-browser synthetic journeys. Normal Chromium sandbox enabled.
Requires Python Playwright and a normal browser installation; never disables sandbox.
Creates a temporary SQLite store/key, seeds fictional accounts, starts/stops real Node.
"""
import os,secrets,subprocess,tempfile,socket,time,json,shutil
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];OUT=Path(os.environ.get('LX_BROWSER_ARTIFACTS','/tmp/lxdin-platform-browser'));OUT.mkdir(parents=True,exist_ok=True)
PASSWORD='Synthetic-Browser-Test-Only-2026!'
results=[]
with tempfile.TemporaryDirectory(prefix='lxdin-browser-') as tmp:
 with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
 base=f'http://127.0.0.1:{port}';env={**os.environ,'LX_DB':str(Path(tmp)/'browser.sqlite'),'LX_AUDIT_KEY':secrets.token_hex(32),'LX_SEED_PASSWORD':PASSWORD,'LX_PORT':str(port),'LX_HOST':'127.0.0.1','LX_ORIGIN':base,'LX_SECURE_COOKIE':'false'}
 subprocess.run(['node','scripts/manage.mjs','seed'],cwd=ROOT,env=env,check=True,capture_output=True)
 log=open(OUT/'server.jsonl','w');server=None
 def start():
  global server
  server=subprocess.Popen(['node','src/server.mjs'],cwd=ROOT,env=env,stdout=log,stderr=log)
  for _ in range(100):
   if server.poll() is not None:raise AssertionError('Server failed; inspect server.jsonl')
   try:
    with urlopen(base+'/health',timeout=1) as r:
     if r.status==200:return
   except Exception:time.sleep(.05)
  raise AssertionError('Server readiness timeout')
 def stop():
  if server and server.poll() is None:server.terminate();server.wait(timeout=10)
 try:
  start()
  with sync_playwright() as p:
   options={'chromium_sandbox':True};executable=os.environ.get('LX_CHROMIUM') or shutil.which('chromium')
   if executable:options['executable_path']=executable
   browser=p.chromium.launch(**options)
   for label,w,h in [('desktop',1440,1000),('ipad-landscape',1024,768),('ipad-portrait',768,1024),('phone',390,844)]:
    ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=label!='desktop',device_scale_factor=2);page=ctx.new_page();errors=[];bad=[];external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:bad.append([r.url,r.status]) if r.status>=400 and not (r.status==401 and r.url.endswith('/auth/me')) else None)
    page.on('request',lambda r:external.append(r.url) if not r.url.startswith(base) else None)
    def capture(name):
     assert not page.evaluate('document.documentElement.scrollWidth>innerWidth+1'),(label,name,'overflow')
     assert page.locator('header img').evaluate('(i)=>i.complete&&i.naturalWidth>0')
     width=page.locator('header img').evaluate('(i)=>i.getBoundingClientRect().width');assert width==(112 if w<=600 else 144)
     page.screenshot(path=str(OUT/f'{label}-{name}.png'),full_page=True)
    def login(role):
     expect(page.locator('#login-panel')).to_be_visible();page.select_option('#email',role+'.north@synthetic.test');page.fill('#password',PASSWORD);page.get_by_role('button',name='Sign in',exact=True).click();expect(page.locator('#workspace')).to_be_visible();expect(page.locator('#identity')).to_contain_text(role.title())
    def logout():page.get_by_role('button',name='Sign out',exact=True).click();expect(page.locator('#login-panel')).to_be_visible()
    def create():
     page.check('#scope-age');page.check('#scope-eligibility');page.select_option('#scenario','verified')
     with page.expect_response(lambda r:r.url==base+'/api/v1/requests' and r.request.method=='POST') as response:page.get_by_role('button',name='Create verification request',exact=True).click()
     result=response.value.json()['request'];expect(page.locator('#detail .badge')).to_have_text('Awaiting Consent');return result['id']
    def open_request(id):page.locator('[data-request-id="'+id+'"]').click();expect(page.locator('#detail')).to_be_visible()
    page.goto(base);login('club');capture('club-workspace');rid=create();capture('club-awaiting-parent');logout();login('parent');expect(page.locator('#club-panel')).to_be_hidden();open_request(rid);capture('parent-consent-review');page.locator('#detail').get_by_label('Eligibility',exact=True).check();page.get_by_role('button',name='Authorize selected information',exact=True).click();expect(page.locator('#detail .badge')).to_have_text('Verified');expect(page.locator('#detail .result')).to_contain_text('Eligibility: Eligible');expect(page.locator('#detail .result')).not_to_contain_text('Age Band');capture('parent-verified');logout();login('club');open_request(rid);expect(page.locator('#detail .result')).not_to_contain_text('Age Band');capture('club-permitted-outcome')
    if label=='desktop':
     stop();start();page.reload();expect(page.locator('#workspace')).to_be_visible();open_request(rid);expect(page.locator('#detail .badge')).to_have_text('Verified');capture('restart-recovery')
    page.get_by_role('button',name='Replay deterministic simulator event',exact=True).click();expect(page.locator('#feedback')).to_contain_text('Simulated event recorded');page.get_by_role('button',name='Replay deterministic simulator event',exact=True).click();expect(page.locator('#feedback')).to_contain_text('Duplicate ignored')
    logout();login('parent');open_request(rid);page.get_by_role('button',name='Revoke authorization',exact=True).click();expect(page.locator('#detail .badge')).to_have_text('Revoked');expect(page.locator('#detail .result')).to_have_count(0);capture('parent-revoked');logout();login('club');open_request(rid);expect(page.locator('#detail .result')).to_have_count(0);expect(page.locator('#detail .badge')).to_have_text('Revoked');page.get_by_role('button',name='Review audit events',exact=True).click();expect(page.locator('#audit-events')).to_contain_text('consent.revoked');capture('club-revoked-audit')
    rejected=create();logout();login('parent');open_request(rejected);page.get_by_role('button',name='Reject request',exact=True).click();expect(page.locator('#detail .badge')).to_have_text('Rejected');expect(page.locator('#detail .result')).to_have_count(0);capture('parent-rejected')
    assert not errors and not bad and not external,(label,errors,bad,external)
    results.append({'device':label,'viewport':[w,h],'passed':True,'checks':['logo','parent/club roles','create','review selective consent','authorized outcome','provider replay idempotency','revocation','audit','rejection','no overflow','no JS/HTTP errors','no external requests']+(['process restart persistence and session recovery'] if label=='desktop' else [])});ctx.close();print('PASS browser',label,flush=True)
   browser.close()
 finally:stop();log.close()
(OUT/'results.json').write_text(json.dumps(results,indent=2)+'\n');print('PASS: four viewport functional browser journeys; artifacts:',OUT)
