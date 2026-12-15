# LXDiN security narrative — private review, not deployment approval

## Baseline and scope

Accepted baseline: local commit `0bd81659590d38c6ad35c063e8988e88eb226df2` and
LXDiN-Production-Walkthrough-Amendment.zip SHA256
`b88d295fe168195bd5eef5e8c09a870badeefc63f25fc0827470474a4fbc0513`.
All 29 baseline public files were hashed before editing, archived, compared with
the prior extracted candidate, and exercised in eight baseline browser journeys.
Baseline screenshots: `/workspace/lxdin-security-baseline-evidence/`.

Current live site is different: homepage is the prior video release; `/demo/`
returned 403 and `/northstar-demo/` 404 during inspection. The prior restoration
has not appeared live. All nine live `/overview/` files were downloaded and
matched the retained candidate exactly. The review ZIP therefore combines the
pending restoration/permission repair and this security addition. Use this one
candidate after approval; do not apply the two old/new ZIPs in sequence.

Changed content is limited to:
- `index.html`: additive security section, clearer names on the three existing
  hero links and matching narrative footer links; existing nav/contact/imagery.
- `security.css`: responsive native narrative elements and a scoped hero clip
  fixing the existing decorative side-scroll, without changing core styles.
- `demo/index.html`: owner-approved branding-only replacement of Storm name,
  two embedded club marks, display key, sample labels and receipt prefix with
  fictional Northstar. Every non-branding byte and function name is preserved.

The owner's exact response was “Replace only Storm branding with fictional
Northstar; preserve the classic walkthrough.” The classic is consequently no
longer byte-for-byte identical to the archived historical original. Its original
player card, controls, identity flow and club handoff remain intact. The exact
historical original is kept only as an archival baseline, not a publication file.

`northstar-demo/index.html` and every `overview/` file, including video, captions,
poster and code, remain byte-identical to the accepted baseline. No operational
platform, records, authentication, provider, payment, healthcare or database code
changed. No PlayRcmd/SC/AP changes, new dependencies, telemetry or collection forms.

## Evidence and data

The supplied visual references were translated into semantic HTML/CSS: reported
complaint cards, a proposed/traditional ordered flow, and 100% / 15% bars. Text,
assumptions, source links and labels are not embedded in reference images.

Both official IC3 PDF links returned 200. PDF extraction verified 859,532 / 1,008,597
complaints, 288 / 487 under-20 identity-theft rows (physical PDF pages 24 / 32),
$20.877B reported 2025 losses and the report's 26% increase. Rounding gives 17%
and 69%. These are general reported complaints/losses; the visible text excludes
attack/breach counts and sports-specific rates, and defines under-20 to include
ages 18–19. The FBI press release returned 403 and is not used as a site link.
Optional sports-incident content was omitted to keep the section focused.

Model arithmetic independently checked: 100,000×4×2=800,000; 100,000×1.2=120,000;
(800,000−120,000)/800,000=85%. The visible qualification states a hypothetical
scenario, not measured savings or breach-risk reduction, excludes family originals,
and shows one base holding plus another for 20% of athletes. Consent, provider
storage, necessary medical/club records and legal retention are qualified in view.

## Acceptance status

PASS — baseline identity, hashes, rollback capture and all three independent links.
PASS — owner branding decision and exact allowed-transform proof.
PASS — classic card, identity, health, payment, paperwork, consent, correction /
resubmission, acceptance, handoff, revocation, reset and home return at four sizes.
PASS — independent Northstar journey with the same full controls at four sizes.
PASS — homepage security, labels/citations, proportional bars, keyboard focus,
images and no horizontal document overflow at 1440×900, 1180×820, 820×1180,
390×844 and the prior 1024×768 regression size; screenshots visually inspected.
PASS — retained video decode, separate audio stream availability, unmuted native
controls, seek to 60 seconds, caption load/toggle, actual Fullscreen API entry/exit,
MP4 download and no autoplay. Audio decoding was objectively verified (unmuted,
volume1, 28,346 decoded audio bytes). Physical speaker audibility is an owner
device check.
PASS — private review service on non-loopback port4700, VTT text/vtt, MP4 206/two
bytes for Range bytes=0-1, inaccessible credential paths, operational APIs still401.
PASS — package 0644/0755 metadata, native unzip overlay, explicit existing-folder
repair and exact byte/mode matching; backup/restore and brand-safe rollback exercised.
The extracted combined ZIP also passed the complete browser suite from a
disposable static staging site with byte-range support matching the verified
live media server; no test assertions were weakened.

NOT TESTED — native iPad/iPhone Safari. WebKit installation exists but cannot launch
because GTK4, Graphene, HarfBuzz ICU, libmanette, libhyphen and GLES libraries are
missing on this host. No sandbox controls were bypassed or new packages added.
PASS (OWNER-REPORTED) — owner confirmed the authenticated HTTPS preview page
opens correctly in Safari. Anonymous requests still return401. This confirms
access, not completion of every native Safari journey or physical speaker check.
NOT TESTED — future live production deployment, which is explicitly not performed.

The original classic card retains its scrollable dialog on tablet/phone; close
and all controls remain reachable and tested. No redesign was applied to it.

## Private preview

https://205d8d5abe0c81918fd61be8727b76a2--4700--preview.chatgpt.site/security-review/

Same owner's Cloud authentication; no app password for these fictional static
journeys. Routes append `demo/`, `northstar-demo/` and `overview/`. No public
preview was substituted. The owner confirmed this exact review link opens in Safari. This is temporary
Cloud availability and may sleep.
The review is mounted only in the temporary launcher; underlying operational
app source/configuration, cookie origin, database, audit key and credentials
remain unchanged. Existing operational paths remain available independently.

Readiness: READY FOR PRIVATE FOUNDER REVIEW. Production remains gated on owner
visual/Safari acceptance and explicit later deployment approval.
