"""Real sandboxed Chromium UI acceptance; synthetic data only. Not native iPad Safari."""
import os,secrets,subprocess,tempfile,socket,time,json,shutil
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];OUT=Path(os.environ.get('LX_BROWSER_ARTIFACTS','/tmp/lxdin-wallet-browser'));OUT.mkdir(parents=True,exist_ok=True)
PASSWORD='Synthetic-Browser-Test-Only-2026!';results=[]
with tempfile.TemporaryDirectory(prefix='lxdin-wallet-browser-') as tmp:
 with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
 base=f'http://127.0.0.1:{port}';env={**os.environ,'LX_DB':str(Path(tmp)/'browser.sqlite'),'LX_AUDIT_KEY':secrets.token_hex(32),'LX_SEED_PASSWORD':PASSWORD,'LX_PORT':str(port),'LX_HOST':'127.0.0.1','LX_ORIGIN':base,'LX_SECURE_COOKIE':'false'}
 subprocess.run(['node','scripts/manage.mjs','seed'],cwd=ROOT,env=env,check=True,capture_output=True)
 log=open(OUT/'server.jsonl','w');server=None
 def start():
  global server
  server=subprocess.Popen(['node','src/server.mjs'],cwd=ROOT,env=env,stdout=log,stderr=log)
  for _ in range(100):
   if server.poll() is not None:raise AssertionError('Server failed')
   try:
    with urlopen(base+'/health',timeout=1) as r:
     if r.status==200:return
   except Exception:time.sleep(.05)
  raise AssertionError('Server readiness timeout')
 def stop():
  if server and server.poll() is None:server.terminate();server.wait(timeout=10)
 try:
  start()
  with sync_playwright() as pw:
   opts={'chromium_sandbox':True};exe=os.environ.get('LX_CHROMIUM') or shutil.which('chromium')
   if exe:opts['executable_path']=exe
   browser=pw.chromium.launch(**opts)
   for label,w,h in [('desktop',1440,1000),('ipad-landscape',1024,768),('ipad-portrait',768,1024),('phone',390,844)]:
    ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=label!='desktop');page=ctx.new_page();errors=[];bad=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:bad.append([r.url,r.status]) if r.status>=400 and not(r.status==401 and r.url.endswith('/auth/me')) else None)
    def capture(name):
     assert not page.evaluate('document.documentElement.scrollWidth>innerWidth+1'),(label,name,'overflow')
     assert page.locator('header img').evaluate('(i)=>i.complete&&i.naturalWidth>0')
     page.locator('#portfolio').scroll_into_view_if_needed();page.screenshot(path=str(OUT/f'{label}-{name}-viewport.png'));page.locator('#portfolio').screenshot(path=str(OUT/f'{label}-{name}.png'))
    def login(role):
     page.select_option('#email',role+'.north@synthetic.test');page.fill('#password',PASSWORD);page.get_by_role('button',name='Sign in',exact=True).click();expect(page.locator('#workspace')).to_be_visible();expect(page.locator('#identity')).to_contain_text(role.title())
    def logout():page.get_by_role('button',name='Sign out',exact=True).click();expect(page.locator('#login-panel')).to_be_visible()
    def save(scope,name):
     with page.expect_response(lambda r:r.url==base+'/api/v1/portfolio' and r.request.method=='POST') as pending:scope.get_by_role('button',name=name,exact=True).click()
     result=pending.value.json();assert pending.value.status==200,result
     expect(page.locator('#portfolio')).to_be_visible()
     # Wait for async refresh completion rather than interacting with a stale form.
     expect(page.locator('#portfolio button:disabled')).to_have_count(0)
     return result['record']
    page.goto(base);login('parent');playername='SYN '+label
    page.get_by_label('Fictional player name',exact=True).fill(playername)
    p=save(page,'Add fictional player');expect(page.get_by_role('heading',name=playername,exact=True)).to_be_visible()
    playercard=page.locator('article').filter(has=page.get_by_role('heading',name=playername,exact=True))
    save(playercard,'Save / replace healthcare record');save(page,'Add fictional payment method');capture('parent-wallet')
    logout();login('club')
    with page.expect_response(lambda r:r.url==base+'/api/v1/requests' and r.request.method=='POST') as pending:page.get_by_role('button',name='Create verification request',exact=True).click()
    rid=pending.value.json()['request']['id'];expect(page.locator('#detail .badge')).to_have_text('Awaiting Consent')
    form=save(page,'Save club form version');expect(page.get_by_label('Assigned form',exact=True)).to_contain_text('SYN club code of conduct')
    page.get_by_label('Identity request',exact=True).select_option(rid);page.get_by_label('Assigned player',exact=True).select_option(p['id']);page.get_by_label('Assigned form',exact=True).select_option(form['id'])
    bundle=save(page,'Assign checklist');bid=bundle['id'];expect(page.locator('[data-bundle="'+bid+'"]').first).to_be_visible();save(page,'Save simulated destination');capture('club-assigned')
    logout();login('parent');page.locator('[data-request-id="'+rid+'"]').click();page.get_by_role('button',name='Authorize selected information',exact=True).click();expect(page.locator('#detail .badge')).to_have_text('Verified')
    card=page.locator('[data-bundle="'+bid+'"]')

    for checkbox in card.locator('fieldset').filter(has=page.get_by_text('Healthcare fields to share',exact=True)).locator('input[type=checkbox]').all():checkbox.check()
    card.get_by_label('Authorize status transfer',exact=True).check();save(card,'Authorize selected wallet access')
    card.get_by_label('Authorize payment',exact=True).check();save(card,'Run simulated checkout')
    card.get_by_label('Answer 1 '+bid,exact=True).fill('SYN acknowledged');card.get_by_label('Acknowledge retention '+bid,exact=True).check();save(card,'Submit / resubmit club paperwork');expect(card).to_contain_text('submitted');capture('parent-submitted')
    logout();login('club');card=page.locator('[data-bundle="'+bid+'"]');save(card,'Save healthcare review');save(card,'Save paperwork review');expect(card).to_contain_text('ready for club approval');save(card,'Approve & Send')
    # Poll through the real worker without assuming browser auto-sync.
    for _ in range(12):
     page.get_by_role('button',name='Refresh workspace',exact=True).click()
     if 'SIMULATED acknowledgment' in card.inner_text():break
     page.wait_for_timeout(500)
    expect(card).to_contain_text('SIMULATED acknowledgment');capture('club-acknowledged')
    if label=='desktop':stop();start();page.reload();expect(page.locator('#workspace')).to_be_visible();expect(card).to_contain_text('SIMULATED acknowledgment')
    logout();login('parent');card=page.locator('[data-bundle="'+bid+'"]');save(card,'Revoke wallet access');capture('parent-revoked-retained')
    logout();login('club');card=page.locator('[data-bundle="'+bid+'"]');expect(card).not_to_contain_text('Authorized healthcare — read-only');expect(card).to_contain_text('Club-retained submission');expect(card).to_contain_text('SIMULATED acknowledgment')
    assert not errors and not bad,(errors,bad)
    results.append({'viewport':[w,h],'device':label,'passed':True,'nativeSafari':False,'checks':['UI player creation','health source save','fictional payment method','custom form/upload/retention','checklist assignment','selective consent','NSID simulation','separate wallet transfer permission','payment authorization/receipt','simulated signing/submission','club health acceptance','club paperwork approval','manual handoff/ack','revocation leaves retained paperwork','no overflow','logo loaded','no browser errors']});ctx.close();print('PASS wallet browser',label,flush=True)
   browser.close()
 finally:stop();log.close()
(OUT/'results.json').write_text(json.dumps(results,indent=2)+'\n')
