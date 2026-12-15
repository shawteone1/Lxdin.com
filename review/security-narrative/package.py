"""Build combined static amendment, exercise native extraction and rollback. No deployment."""
from pathlib import Path
import zipfile,stat,hashlib,json,subprocess,tempfile,shutil
ROOT=Path(__file__).resolve().parents[2];PUBLIC=ROOT/'public';OUT=Path('/workspace');EVIDENCE=ROOT/'review/security-narrative/evidence'
FILES=['index.html','styles.css','security.css','demo/index.html','northstar-demo/index.html']+[p.relative_to(PUBLIC).as_posix() for d in ['brand','fonts'] for p in (PUBLIC/d).rglob('*') if p.is_file()]
def archive(path,contents):
 dirs=sorted({p.as_posix()+'/' for f in contents for p in Path(f).parents if str(p)!='.'})
 with zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED) as z:
  for name in dirs:
   i=zipfile.ZipInfo(name);i.create_system=3;i.external_attr=((stat.S_IFDIR|0o755)<<16)|0x10;z.writestr(i,b'')
  for name,b in sorted(contents.items()):
   i=zipfile.ZipInfo(name);i.create_system=3;i.external_attr=(stat.S_IFREG|0o644)<<16;i.compress_type=zipfile.ZIP_DEFLATED;z.writestr(i,b)
def hashes(root):return {p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in root.rglob('*') if p.is_file()}
contents={name:(PUBLIC/name).read_bytes() for name in FILES};target=OUT/'LXDiN-Security-and-Walkthrough-Review-Amendment.zip';archive(target,contents)
manifest={}
with zipfile.ZipFile(target) as z:
 for i in z.infolist():
  assert not i.filename.startswith(('/', 'public/','platform/')) and '..' not in Path(i.filename).parts
  assert '.htaccess' not in i.filename and '.git' not in i.filename
  mode=stat.S_IMODE(i.external_attr>>16);assert mode==(0o755 if i.is_dir() else 0o644)
  manifest[i.filename]={'mode':f'{mode:04o}','sha256':None if i.is_dir() else hashlib.sha256(z.read(i)).hexdigest()}
assert not any(k.startswith('overview/') for k in manifest)
# Immutable accepted baseline archive, exact contents, normalized extraction modes.
baseline=Path('/workspace/lxdin-amendment/public');basecontents={p.relative_to(baseline).as_posix():p.read_bytes() for p in baseline.rglob('*') if p.is_file()}
archive(OUT/'LXDiN-Security-Review-Baseline-Rollback.zip',basecontents)
# Preferred publication rollback preserves the owner's approved fictional branding.
archive(OUT/'LXDiN-Security-Narrative-Rollback.zip',{'index.html':basecontents['index.html'],'demo/index.html':contents['demo/index.html']})
with tempfile.TemporaryDirectory(prefix='lx-security-stage-') as tmp:
 stage=Path(tmp)/'site';shutil.copytree('/workspace/lxdin-production/public',stage)
 before=hashes(stage);assert before['overview/index.html']==hashes(PUBLIC)['overview/index.html']
 for d in ['demo','fonts','brand','brand/lxdin']:(stage/d).chmod(0o700)
 subprocess.run(['unzip','-oq',str(target),'-d',str(stage)],check=True)
 preserved=stat.S_IMODE((stage/'demo').stat().st_mode)
 # cPanel step: correct these existing directories explicitly after extraction.
 for d in ['demo','northstar-demo','fonts','brand','brand/lxdin']:(stage/d).chmod(0o755)
 assert hashes(stage)==hashes(PUBLIC)
 for name,m in manifest.items():assert stat.S_IMODE((stage/name).stat().st_mode)==int(m['mode'],8)
 # Exact archival backup restoration, including removal of only the newly added CSS.
 subprocess.run(['unzip','-oq',str(OUT/'LXDiN-Security-Review-Baseline-Rollback.zip'),'-d',str(stage)],check=True);(stage/'security.css').unlink();assert hashes(stage)==hashes(baseline)
 # Preferred brand-safe rollback overlay after a candidate deployment.
 subprocess.run(['unzip','-oq',str(target),'-d',str(stage)],check=True)
 subprocess.run(['unzip','-oq',str(OUT/'LXDiN-Security-Narrative-Rollback.zip'),'-d',str(stage)],check=True)
 assert (stage/'demo/index.html').read_bytes()==contents['demo/index.html']
 assert b'security.css' not in (stage/'index.html').read_bytes()
 assert (stage/'northstar-demo/index.html').read_bytes()==contents['northstar-demo/index.html']
 assert (stage/'overview/media/LXDiN-Product-Overview.mp4').read_bytes()==(PUBLIC/'overview/media/LXDiN-Product-Overview.mp4').read_bytes()
result={'files':len(contents),'zipBytes':target.stat().st_size,'zipSha256':hashlib.sha256(target.read_bytes()).hexdigest(),'archiveFileMode':'0644','archiveDirectoryMode':'0755','existingDirectoryPreservedByNativeUnzip':oct(preserved),'explicitFiveFolderPermissionStepTested':True,'combinedOverlayMatchesCandidate':True,'exactBackupRestoreExercised':True,'brandSafeRollbackExercised':True,'retainedOverviewUnchanged':True}
(EVIDENCE/'package-tests.json').write_text(json.dumps(result,indent=2)+'\n');(EVIDENCE/'deployment-file-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');(OUT/'LXDiN-Security-Amendment-Manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');print(json.dumps(result,indent=2))
