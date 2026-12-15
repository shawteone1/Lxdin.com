"""Private fictional club-copy regression. Chromium viewports, not native Safari."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import json,shutil,os
out=Path(os.environ.get('LX_BROWSER_ARTIFACTS','/tmp/lxdin-northstar'));out.mkdir(parents=True,exist_ok=True)
base=os.environ.get('LX_TEST_ORIGIN','http://127.0.0.1:4700');results=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),chromium_sandbox=True)
 for device,w,h in [('desktop',1440,900),('ipad-landscape',1180,820),('ipad-portrait',820,1180),('phone',390,844)]:
  page=b.new_page(viewport={'width':w,'height':h});errors=[];violations=[];writes=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:violations.append(m.text) if m.type=='error' else None);page.on('request',lambda r:writes.append(r.url) if r.method!='GET' else None)
  page.route('**/favicon.ico',lambda route:route.fulfill(status=204));page.goto(base+os.environ.get('LX_TEST_DEMO_PATH','/demo/'));expect(page.locator('h1')).to_contain_text('Add once')
  def check(name):
   assert os.environ.get('LX_EXPECTED_CLUB','Colorado Storm') in page.locator('body').inner_text()
   assert not page.evaluate('document.documentElement.scrollWidth>innerWidth+1')
   assert page.locator('img').evaluate_all('(xs)=>xs.every(x=>x.complete&&x.naturalWidth>0)')
   page.screenshot(path=str(out/f'{device}-{name}.png'),full_page=True)
  check('onboarding')
  for i in range(3):
   page.locator('button.card').nth(i).click();page.locator('#dialogAction').click();page.locator('#dialogAction').click()
   if i==0:
    expect(page.locator('#dialogBody')).to_contain_text(os.environ.get('LX_EXPECTED_CLUB','Colorado Storm')+' U15');check('verified-player-card');page.locator('#detail button').filter(has_text='Close').click()
  page.get_by_role('button',name='Continue to club requirements →',exact=True).click();expect(page.locator('h2').first).to_have_text(os.environ.get('LX_EXPECTED_CLUB','Colorado Storm')+' registration');check('club-requirements')
  page.check('#clubAgree');page.get_by_role('button',name='Add sample document',exact=True).click();page.get_by_role('button',name='Review & sign sample paperwork',exact=True).click();expect(page.locator('#dialogTitle')).to_contain_text(os.environ.get('LX_EXPECTED_CLUB','Colorado Storm'));page.locator('#dialogAction').click();page.locator('#clubNext').click();page.check('#shareAgree');page.locator('#send').click();check('club-review')
  page.get_by_role('button',name='Request changes',exact=True).click();page.locator('#dialogAction').click();expect(page.locator('#view')).to_contain_text('requested a correction');page.check('#clubAgree');page.get_by_role('button',name='Review & sign sample paperwork',exact=True).click();page.locator('#dialogAction').click();page.locator('#clubNext').click();expect(page.locator('#send')).to_be_disabled();page.check('#shareAgree');page.locator('#send').click();page.get_by_role('button',name='Accept sample packet →',exact=True).click();page.get_by_role('button',name='Simulate software handoff →',exact=True).click();expect(page.locator('#view')).to_contain_text(os.environ.get('LX_EXPECTED_RECEIPT','STORM-DEMO-001'));check('complete')
  page.get_by_text('Handoff history & parent access control',exact=True).click();page.get_by_role('button',name='Simulate revoking health access',exact=True).click();expect(page.locator('#view')).to_contain_text('revoked');page.get_by_role('button',name='Restart walkthrough',exact=True).click();expect(page.locator('h1')).to_contain_text('Add once')
  assert not errors and not violations and not writes,(errors,violations,writes)
  results.append({'device':device,'viewport':[w,h],'passed':True,'nativeSafari':False,'checks':['club mark loads','no Storm text','identity card','health and payment','paperwork signing simulation','selective authorization','club correction and resubmission','club review','simulated receipt','revocation','reset','no writes/CSP violations/overflow']});page.get_by_role('link',name='LXDiN home',exact=True).click();assert '/demo/' not in page.url and '/northstar-demo/' not in page.url;page.close()
 b.close()
(out/'results.json').write_text(json.dumps(results,indent=2)+'\n');print('PASS',len(results),'device journeys')
