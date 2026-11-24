# Private Codespaces review — iPad Safari

Uses the existing LXDiN platform on `codex/lxdin-enterprise-platform-v1`. No commercial/default branch, GoDaddy, DNS, provider or application-engine change. This is the functional Node/SQLite application, not the commercial demo or a static preview.

## One owner action

[Create/open the review Codespace](https://codespaces.new/shawteone1/Lxdin.com/tree/codex/lxdin-enterprise-platform-v1) while signed in to GitHub as an authorized owner. Choose **Create codespace** if no matching Codespace exists. This is a creation page, **not an application preview URL**. Check GitHub's allowance/billing prompt before accepting any paid usage. Do not choose the repository's commercial default branch.

The repository configuration supplies Node 24, GitHub CLI and port 4700. It installs the existing zero-dependency Node package, initializes private state, enforces Private forwarding, starts the application and opens the credentials in the authenticated Codespaces editor. On first attach/source update it also runs the synthetic HTTPS workflow/restart checks (about one minute after the server is ready). No networking setup or software on another computer is required.

A newly created Codespace can take several minutes to build. Wait for its lifecycle tasks to finish. The startup output prints an application URL only after an authenticated HTTPS health probe and a separate anonymous-denial probe succeed. The URL comes from GitHub's actual forwarded-port metadata, not a guessed name. **No live preview URL has been verified from the Codex environment used to implement this setup; Codespaces machine access returned 403.**

## Review on the iPad

1. In Safari, create/open the Codespace using the link above and your authorized GitHub account.
2. Wait for setup/verification. The **credentials.txt** tab opens inside the private editor. Copy the password for `club.north@synthetic.test`. Do not share or screenshot the credentials tab.
3. Open the verified application URL printed by startup, or the **LXDiN — private synthetic application** entry in the Ports tab after setup passes. Keep its visibility **Private**, never Public or Organization. Sign into GitHub if the forwarded URL requests owner authentication.
4. In LXDiN choose **North · Club workspace**, paste that account's password, and sign in. Credentials are unique per account; the parent password is different.
5. Create a request, sign out, choose **North · Parent workspace** and use its private password. Review purpose/recipient/scopes/expiry, authorize a selected subset, and return as club to verify minimized outcomes. Revoke as parent and confirm club outcomes disappear. All data is synthetic and NSID is simulated.

Reopen later at [github.com/codespaces](https://github.com/codespaces), select this same Codespace and open it in the browser. The app restarts automatically using the same database/key/passwords. Do not create a different Codespace if you want the same records.

## One startup script, optional commands

Automatic startup is configured; normal review needs no terminal commands. If a lifecycle task was interrupted, from the repository root run:

```sh
node platform/scripts/codespaces.mjs review
```

It performs startup and opens the private credential file without printing passwords. Other modes of the same script:

```sh
node platform/scripts/codespaces.mjs start
node platform/scripts/codespaces.mjs restart
node platform/scripts/codespaces.mjs stop
node platform/scripts/codespaces.mjs credentials
node platform/scripts/codespaces.mjs verify
```

`verify` tests the actual private HTTPS application using the Codespace's existing forwarding token in memory. Never echo/copy that GitHub token into chat or logs. If GitHub denies the script's private-port controls, it fails closed and does not offer a public workaround. Re-authentication/permissions must be resolved through the owner account; do not disable checks or change visibility to Public. No unauthenticated credentials endpoint is added.

## Private persistence / security

Files live in `/workspaces/.lxdin-private/<actual-codespace-name>/`, outside the checkout:

- `data/lxdin.sqlite` — persistent relational records, consent, history, sessions and audit.
- `audit.key` — generated once, retained across restarts/rebuilds.
- `credentials.json` and owner-editor `credentials.txt` — four unique random synthetic account passwords.
- `application.log` — private operational output, no request bodies/passwords/tokens.
- `https-acceptance.json` / `verified-source.json` — actual Codespaces verification results once run.

Directory permissions are 0700; sensitive files are 0600. The script does not reset an existing database/passwords or regenerate a missing key. Missing established state fails closed for recovery. Initialization is restart-safe and concurrent lifecycle starts are serialized.

Port visibility is explicitly set and read back as Private before binding. The running service checks again every 30 seconds and stops if private visibility can no longer be confirmed. Exact LX_ORIGIN comes from GitHub's validated HTTPS port URL; secure/__Host- cookies, server-side CSRF, existing tenant/role/consent controls and synthetic-only simulator remain unchanged. Internal Node binds 0.0.0.0:4700; GitHub terminates external HTTPS, so the upstream port protocol remains HTTP.

## Verification scope and limitations

Available local tests cover the original application plus setup state/permission and private-gate logic. The existing browser suite exercises desktop, iPad landscape/portrait and phone in sandboxed Chromium. Those viewport tests are not native iPad Safari testing.

Once the owner creates the Codespace, first attachment runs a real HTTPS parent/club journey, selected scope verification, tenant/role denial, revocation/rejection, actual one-minute expiry, bounded simulator failure/retry, source/state file denial and an actual server restart with session/record recovery. Results are written privately. Tests deliberately create synthetic records visible in the workspace. The verifier logs out its own sessions afterward. Native Safari still needs the owner's physical-device review.

## Availability, backup and rollback

Codespaces is supervised development hosting, not permanent or production hosting. GitHub can stop it for inactivity, quotas or spending limits. Reopen the same Codespace to restart the service. `/workspaces` persists across restarts/container rebuilds, but deleting the Codespace deletes that storage. A new Codespace has a new independent database/key and passwords. Keep an approved offline backup before deleting a Codespace.

For a consistent backup, stop the app with the script, ensure no other process is using its DB, then privately export the checkpointed database and matching audit key/credential files to encrypted storage; never Git. Do not copy a live SQLite file without its WAL. Recovery procedures and the audit integrity requirements in DATABASE.md/DEPLOYMENT.md still apply. A stale backup can reintroduce old sessions/grants; reconcile or quarantine them before restoring review access. No untested backup automation or off-host recovery is claimed by this Codespaces setup.

Rollback only this development branch/setup commit or restore the isolated test service from its matching source/schema backup. Do not merge into or reset the commercial branch, and do not reuse lxdin.com hosting.

References: [GitHub port forwarding/privacy](https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace), [persistent workspace storage](https://docs.github.com/en/codespaces/developing-in-a-codespace/persisting-environment-variables-and-temporary-files), [branch-specific creation links](https://docs.github.com/en/codespaces/setting-up-your-project-for-codespaces/setting-up-your-repository/facilitating-quick-creation-and-resumption-of-codespaces).
