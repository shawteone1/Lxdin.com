# Gated combined amendment — do not upload until owner approves review

Archive: LXDiN-Security-and-Walkthrough-Review-Amendment.zip.
It supersedes the older restoration ZIP; do not install both sequentially.

Payload: index.html, security.css, styles.css (unchanged), demo/index.html
(approved branding-only classic), northstar-demo/index.html (unchanged), and the
existing fonts/ and brand/ assets for permission repair. 21 static files total.
Overview, video, captions and poster are deliberately excluded: all nine live
files were fetched and hash-matched. No wrapper directory, .htaccess, scripts,
credentials, documents, private records or other products are in this archive.

BEFORE any authorized upload, use the existing hosting account to verify the
actual lxdin.com document root. Back up index.html, styles.css, demo/, northstar-demo/
if present, fonts/ and brand/ privately, plus any existing security.css. Preserve
host configuration, permissions and the operational/PlayRcmd applications.

AFTER explicit approval:
1. Upload this ZIP into that verified root and extract over matching files there.
2. REQUIRED: set the existing intended public directories demo, northstar-demo,
   fonts, brand and brand/lxdin to 0755. Native unzip preserves existing restrictive
   directory modes. Every file in this ZIP is explicitly 0644; verify the extracted
   homepage, stylesheet, demo and one logo/font in File Manager. Do not recursively
   chmod the account or touch other applications. No server restart/DNS change.
3. Check apex and www: homepage, security section/citations, classic player card
   and all steps at /demo/, /northstar-demo/, and video at /overview/#video.
   Check logo/font 200s, CSS text/css, VTT text/vtt, MP4 video/mp4 and two-byte 206
   response to Range bytes=0-1. Verify playback/seek/captions/fullscreen/download
   and both demos' correction/revocation/reset on a real iPad/iPhone Safari.
4. If any core route breaks, restore promptly. For a security-narrative rollback
   without reintroducing Storm, the tested LXDiN-Security-Narrative-Rollback.zip
   restores the pre-security homepage while keeping the approved classic
   Northstar branding. It leaves Northstar and overview/video intact. security.css
   becomes unused and can be removed only after checking no page references it.
   Use the immediate host backup to restore any other affected public asset;
   preserve 0644/0755. Do not blindly restore a historical Storm file to production.

The exact 0bd8165 baseline ZIP is an archival recovery/checksum artifact; it
contains historical Storm branding and is not the preferred publication rollback.
Both exact baseline restore and the brand-safe rollback were exercised locally.

This task performs no GitHub push, merge, production upload, hosting or DNS change.
Owner Safari/HTTPS-session acceptance and deployment approval are still required.
