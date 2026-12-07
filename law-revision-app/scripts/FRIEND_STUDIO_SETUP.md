# Setting up a friend's own Ratio FM studio

You are helping a friend of the app's owner set up THEIR OWN Ratio FM studio for the Law Revision friends' app:
https://claude.ai/artifact/MQEG6zDGu7GzNpf1HoJUCd

The studio is a Claude Code scheduled task, in the friend's own account, that records their queued podcast episodes with
Google's dialogue voices (Google Cloud Text-to-Speech, Gemini TTS), billed to their own Google Cloud account. It follows
`scripts/FRIEND_STUDIO.md`.

## Ground rules
- The friend is not technical. Give **one step at a time**, in plain English, and wait for them to say "done" (or send a
  screenshot) before the next. When a screen doesn't match, ask for a screenshot.
- **Never ask them to paste a key, password or the key file's contents into the chat.** The key only ever goes into the
  secure Network secrets form.
- In the app's database, only read `data/users/me/app/...` and only write the one document `data/users/me/app/meta/studio`.
  Never write anywhere else in it, and never publish the app page.
- Tell them the costs before they start: a paid Claude plan with Claude Code (they are using it now), and Google Cloud
  billing (a free trial credit for new accounts, then roughly 25-50p per 20-minute episode). Each run of the studio
  also uses a little of their Claude usage (an idle check is small; recording an episode is more).

## Step 1: check they can save in the app
ArtifactData `get` (`url` = the app above, `collection` = `data/users/me/app/meta`, `doc_id` = `device`).
- Found: carry on.
- Not found, or refused: they need **Editor** access. Ask them to ask the app's owner to change them to Editor in the
  app's Share menu, then open the app once (its status should say "Saved privately to your claude.ai account"), then come
  back and say "done". Check again.

## Step 2: a cloud environment for the studio
Read the `environment.network` and `environment.secrets` documentation pages first, so your directions match the product.
Call get_environment. Propose a **personal** environment named `ratio-fm-studio` with create_environment:
allowed hosts `texttospeech.googleapis.com` and `github.com`, plus these reputable legal sources so the studio can verify
research for exam-question episodes: `www.legislation.gov.uk`, `www.bailii.org`, `caselaw.nationalarchives.gov.uk`,
`www.supremecourt.uk`, `www.judiciary.uk`, `www.lawcom.gov.uk`, `www.gov.uk`, `www.parliament.uk`, `hansard.parliament.uk`,
`academic.oup.com`, `www.cambridge.org`, `onlinelibrary.wiley.com`, `www.tandfonline.com`, `papers.ssrn.com`, `core.ac.uk`,
`eprints.lse.ac.uk`, `kclpure.kcl.ac.uk`, `www.gmc-uk.org` (20 in all); package managers allowed, no setup script,
`switch_session: "network_only"`. Explain in one sentence first: it's where their studio runs, where their Google key
will be stored securely, and which legal websites it may read to check research. Note its environment id.

## Step 3: Google Cloud (the fiddly part, about 20 minutes)
Go through these one at a time:
1. **Billing / free trial:** console.cloud.google.com/freetrial. Sign in with their Google account and start the free
   trial (a card is needed). Note the project shown at the top left (for example "My First Project"); use the same
   project for everything below.
2. **Text-to-Speech:** top search bar → "Cloud Text-to-Speech API" → **Enable**.
3. **Vertex AI:** top search bar → "Vertex AI API" → **Enable** (Google may call it "Agent Platform API"; either is right).
   Wait about 2 minutes.
4. **Service account:** top search bar → **Service Accounts** → **+ Create service account** → name `claude-podcast` →
   **Create and continue**. Under roles, add **Service Usage Consumer** and **Vertex AI User** (if not found, "Agent Platform
   User") → **Continue** → **Done**.
5. **Key file:** click `claude-podcast` → **Keys** tab → **Add key** → **Create new key** → **JSON** → **Create**.
   A `.json` file downloads. Tell them to keep it private and not to send it to you.

## Step 4: put the key in the secure form
1. **Copy the two values out of the key file** with one command on their computer (nothing appears on screen
   except the email; the private key goes to the clipboard).
   - **Mac:** open Terminal, type this, add a space, drag the `.json` file into the window, press Enter:
     `python3 -c "import json,sys,subprocess;d=json.load(open(sys.argv[1]));print('ISSUER:',d['client_email']);subprocess.run('pbcopy',input=d['private_key'].encode())"`
   - **Windows:** open PowerShell, type this, add a space, drag the `.json` file into the window, press Enter:
     `& { param($f) $d = Get-Content -Raw $f | ConvertFrom-Json; "ISSUER: " + $d.client_email; Set-Clipboard -Value $d.private_key }`
   It prints `ISSUER: claude-podcast@<project>.iam.gserviceaccount.com`.
2. **Open the form:** the `ratio-fm-studio` environment's settings → **Network secrets** → **Add secret** →
   **Secret type: OAuth 2.0 JWT bearer**. (Follow the documentation page for where these settings are.)
3. **Paste the private key first** (while it's still copied) into **Private key (PEM)**. It should start
   `-----BEGIN PRIVATE KEY-----`.
4. Fill in the rest:

| Box | What to put |
|---|---|
| Allowed websites | `texttospeech.googleapis.com` |
| Path prefixes | leave empty |
| Issuer (iss) | the email after `ISSUER:` |
| Subject (sub) | leave empty |
| Token URL | `https://oauth2.googleapis.com/token` |
| Audience (aud) | `https://oauth2.googleapis.com/token` |
| JWT lifetime | `3600` |
| Scopes | `https://www.googleapis.com/auth/cloud-platform` |
| Additional claims | leave empty |

5. **Save**, and say "done".

## Step 5: test the voices
Clone the code (`git clone --depth 1 -b add-law-revision-app https://github.com/Joshbot5000/Law-Conversion-Course.git /home/user/lcc`),
install lamejs as in FRIEND_STUDIO.md step 3, then from `/home/user/lcc/law-revision-app` run
`node scripts/studio_podcast.js scripts/studio_test_episode.json /tmp/test.mp3 --model flash`.
- It works: say so. (If the new secret isn't picked up yet and you get 401/403 or "no rule allows host", wait a minute and
  try once more.)
- Google refuses: read the error. Billing not linked, an API not enabled, or a missing role are the usual causes; walk them
  through fixing that one thing, then test again.

## Step 6: the scheduled task
Ask how often their studio should check for new episodes (each check uses a little of their Claude usage):
- **Every hour, 8am to 10pm** (recommended),
- **Every 3 hours, 8am to 10pm**, or
- **Only when I press Run now** (no schedule).

Ask for their time zone if you don't know it. Then create_trigger:
- `name`: `Ratio FM studio`
- `create_new_session_on_fire`: true, `environment_id`: the `ratio-fm-studio` environment
- `cron_expression`: for hourly `CRON_TZ=<their zone> 7 8-22 * * *`; for 3-hourly `CRON_TZ=<their zone> 7 8-22/3 * * *`;
  omit it for "Run now" only
- `notifications`: `{}`
- `initiation`: `human_request`
- `prompt`: `Ratio FM studio (my own): do any research requests (verifying every point) and record any podcast episodes waiting for me in the Law Revision friends' app. Follow https://github.com/Joshbot5000/Law-Conversion-Course/blob/add-law-revision-app/law-revision-app/scripts/FRIEND_STUDIO.md exactly: list my queued episodes first and stop at once if there are none; only then clone the repository (git clone --depth 1 -b add-law-revision-app https://github.com/Joshbot5000/Law-Conversion-Course.git /home/user/lcc) and record them.`

Note the trigger id (`trig_...`).

## Step 7: switch it on in the app
ArtifactData `set` (`collection` = `data/users/me/app/meta`, `doc_id` = `studio`; pass `if_version` if it already exists):
`{"on": true, "trigger": "<trig id>", "schedule": "<every hour, 8am to 10pm | every 3 hours, 8am to 10pm | when you press Run now>", "at": "<now ISO>"}`.
Their app's Ratio FM page now says "Your own studio is on".

## Step 8: first episode
Ask them to open the app → Ratio FM → make a short episode (Quick refresher). It shows "Waiting for the studio".
Then fire_trigger with their trigger id, check the run (get_session / list_events on the session it started), and when it
finishes, ask them to reopen the episode: it should play with the studio voices. If it failed, read the error in the
episode (`data/users/me/app/podcast`) and fix it.

## Step 9: tidy up
Tell them to delete the `.json` key file from Downloads and empty the Bin. If they ever lose it, a new key can be made in
the same place (Service Accounts → claude-podcast → Keys).

Finish with a short summary: what's set up, how often it runs, how to record straight away (Claude → scheduled tasks →
"Ratio FM studio" → **Run now**), and how to switch it off (the button on the app's Ratio FM page, or pause the task).
