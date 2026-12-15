"""Actual private review service; Chromium viewport tests, never native iOS claims."""
from pathlib import Path
import os,json,subprocess,urllib.request
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[2];OUT=Path(os.environ.get('LX_QA_OUT','/workspace/lxdin-security-evidence'));OUT.mkdir(exist_ok=True)
BASE=os.environ.get('LX_REVIEW_BASE','http://127.0.0.1:4700/security-review/');results=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',chromium_sandbox=True)
 for device,w,h in [('desktop',1440,900),('ipad-landscape',1180,820),('ipad-portrait',820,1180),('iphone',390,844),('ipad-1024',1024,768)]:
  page=b.new_page(viewport={'width':w,'height':h},has_touch=device!='desktop');errors=[];bad=[];writes=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:bad.append([r.url,r.status]) if r.status>=400 else None);page.on('request',lambda r:writes.append(r.url) if r.method!='GET' else None)
  page.goto(BASE,wait_until='networkidle');page.evaluate('document.fonts.ready')
  assert not page.evaluate('document.documentElement.scrollWidth>innerWidth+1'),device
  assert page.locator('img').evaluate_all('(xs)=>xs.every(x=>x.complete&&x.naturalWidth>0)')
  expect(page.locator('#security-heading')).to_contain_text('Reduce exposure.');assert page.locator('.security-stats article').count()==3
  assert page.locator('.security-stat .security-number').all_text_contents()==['+17%','+69%','$20.9B'];expect(page.locator('.security-part').first).to_contain_text('Under 20 includes ages 18 and 19')
  ratio=page.locator('.proposed-bar').bounding_box()['width']/page.locator('.traditional-bar').bounding_box()['width'];assert abs(ratio-.15)<.002
  for a in page.locator('#security a').all():
   box=a.bounding_box();assert box['x']>=0 and box['x']+box['width']<=w+1
   assert float(a.evaluate('(a)=>getComputedStyle(a).fontSize').replace('px',''))>=14
  page.locator('.security-stat a').first.focus();assert page.locator('.security-stat a').first.evaluate('(a)=>getComputedStyle(a).outlineStyle')!='none';page.keyboard.press('Tab')
  page.evaluate('scrollTo(0,0)');page.screenshot(path=str(OUT/f'{device}-home.png'),full_page=True);page.locator('#security').screenshot(path=str(OUT/f'{device}-security.png'))
  page.locator('a[href="overview/#video"]').first.click();expect(page.locator('#video-dialog')).to_be_visible();v=page.locator('video');page.wait_for_function('()=>document.querySelector("video").readyState>=2');assert v.evaluate('(v)=>v.paused&&!v.autoplay&&v.controls&&v.playsInline')
  v.evaluate('(v)=>v.play()');page.wait_for_function('()=>document.querySelector("video").currentTime>1');v.evaluate('(v)=>v.currentTime=60');page.wait_for_function('()=>document.querySelector("video").currentTime>=60&&!document.querySelector("video").seeking');v.evaluate('(v)=>v.pause()');page.wait_for_function('()=>document.querySelector("video").textTracks[0]?.cues?.length>0');v.evaluate('(v)=>v.textTracks[0].mode="disabled"');v.evaluate('(v)=>v.textTracks[0].mode="showing"')
  # Real fullscreen API in a user-initiated click; test actual fullscreen entry/exit.
  v.evaluate('(v)=>v.addEventListener("click",()=>v.requestFullscreen(),{once:true})');v.click(position={'x':20,'y':20});page.wait_for_function('()=>!!document.fullscreenElement');page.evaluate('()=>document.exitFullscreen()')
  with page.expect_download() as dl:page.locator('.video-details a').click()
  assert Path(dl.value.path()).stat().st_size>6000000
  page.screenshot(path=str(OUT/f'{device}-overview-video.png'),full_page=True);page.click('#close-video');page.locator('.more summary').click();page.get_by_role('link',name='LXDiN home ↗',exact=True).click();assert page.url.rstrip('/')==BASE.rstrip('/')
  assert not errors and not bad and not writes,(device,errors,bad,writes);results.append({'device':device,'viewport':[w,h],'passed':True,'nativeSafari':False,'barRatio':ratio,'checks':['security data/labels','proportional model','visible assumptions','readable citations','keyboard focus','no overflow/broken images','video decode/seek/captions/fullscreen/download/no autoplay','home navigation']});page.close()
 b.close()
for route,name in [('demo','classic'),('northstar-demo','northstar')]:
 subprocess.run(['python3',str(ROOT/'review/security-narrative/journeys.py')],cwd=ROOT,env={**os.environ,'LX_TEST_ORIGIN':BASE.rstrip('/'),'LX_TEST_DEMO_PATH':'/'+route+'/','LX_EXPECTED_CLUB':'Northstar Youth FC','LX_EXPECTED_RECEIPT':'NORTHSTAR-DEMO-001','LX_BROWSER_ARTIFACTS':str(OUT/name)},check=True)
(OUT/'results.json').write_text(json.dumps(results,indent=2)+'\n');print('PASS security, home/navigation, media and eight complete classic/Northstar device journeys.')
