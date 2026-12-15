# Minimal production walkthrough amendment — no automatic deployment

Original recovered byte-for-byte from commercial release
338ba887badfc09be6280cd6fe155eb407934266 and independently compared against the
saved pre-release public-content rollback ZIP. SHA256 of `/demo/index.html`:
3944142fe75379a8005f1bb9243dfb48c0ad0749cf0263dc4376b2755b82d3b7.
The exact historical original includes its Colorado Storm club name/logo; this
amendment intentionally preserves it to fulfill exact recovery. The Northstar
copy remains independently available without that branding.

Routes after manual upload:
- `/demo/`: exact original, including player card, identity and club handoff.
- `/northstar-demo/`: today's Northstar copy, byte-for-byte unchanged, relocated.
- `/overview/`: retained new Northstar business presentation and narrated video.
Homepage retains Explore Interactive Demo and Watch the product overview, and
adds one Northstar Club Demo link. No redesign or application engine changes.

Live inspection found HTTP 403 on the legacy demo, brand assets and fonts.
The previous upload ZIP stored 0600 file modes. This was a packaging error;
the amendment explicitly stores every file as Unix regular-file 0644 and every
parent directory as 0755, with directory entries included. It carries unchanged
fonts/brand assets and stylesheet to normalize their permissions, without changing
contents. The original previous host's private configuration is not inspected;
403s are consistent with access/permission failure, not proof of a new workflow
engine defect. Do not change .htaccess, server configuration, DNS or ownership.

The ZIP has only 20 static files: homepage, original demo, relocated Northstar,
unchanged stylesheet, and existing fonts/brand assets. No overview/video files,
backend, documents, keys, databases, real records or .htaccess are included.
The operational test workspace and other products remain untouched.

## Verification

- Explicit ZIP create_system=Unix, file type and 0644/0755 external attributes.
- Native unzip test verified 0644 replacement files; existing folders retain
  their modes until the required explicit five-folder 0755 step. That step was
  exercised and all resulting bytes/modes verified.
- Applied the actual ZIP over the prior release in a clean local staging tree,
  restoring stored Unix modes, then verified every payload byte and mode.
- Restored demo matches both approved Git object and prior live-backup ZIP.
- Northstar and all overview/video files remain byte-identical to prior release.
- Eight Chromium viewport journeys: original and Northstar each at desktop,
  iPad landscape/portrait and phone, including player card, identity, health,
  payment, paperwork, club acceptance, handoff, revocation and reset.
- Independent homepage links, brand/font assets and retained overview video
  playback, captions and no-autoplay checked on extracted overlay.
- Native iPad/iPhone Safari and post-upload live acceptance remain owner checks.
- Existing ~21px landing decorative overflow at 1024px is unchanged, not corrected.

## Manual installation

1. In cPanel confirm the existing document root for lxdin.com. Back up its current
   index.html, demo folder, fonts/brand folders and styles.css privately. Keep the
   current overview folder/media. Do not replace or delete the entire site.
2. Upload LXDiN-Production-Walkthrough-Amendment.zip into that document root and
   Extract there, allowing replacement of matching files. No enclosing public/
   folder should be introduced. No script, server restart or DNS change is needed.
3. REQUIRED: In File Manager set these directories to 0755: demo, northstar-demo,
   fonts, brand, and brand/lxdin. Native unzip testing confirmed that extraction
   preserves an existing 0700 directory even when the ZIP specifies 0755. It does
   correctly replace files as 0644. Check index.html, demo/index.html and one brand
   asset are 0644. Never use 0777/0666 or recursively chmod the hosting account.
4. Test apex and www: root links, /demo/, /northstar-demo/, /overview/#video,
   original player card, identity result, club handoff and both reset controls.
   Verify fonts/logos now return 200. Ask for independent live verification.
5. Roll back this amendment using the immediate pre-amendment host backup. Remove
   the newly created northstar-demo directory only if rolling back and it did not
   previously exist. The saved historical public ZIP separately recovers the
   earlier original release; neither backup is a private host-configuration backup.

No production write or automatic deployment was performed. No GitHub push was
performed for this isolated amendment branch.
