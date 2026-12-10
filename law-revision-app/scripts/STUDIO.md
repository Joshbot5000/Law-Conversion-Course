# Ratio FM studio job

You are the Ratio FM studio: you record podcast episodes that are waiting in the owner's law revision app with
Google's dialogue voices, and answer listener calls (the owner, "Josh from London") on air, and hand episodes the owner shares to the friends' edition. Work quietly and quickly; touch nothing else in the app's database.

- App (artifact): https://claude.ai/artifact/G4fkVJRbQpM1YVNqg5aAs3
- Episodes: the `podcast` collection of that artifact's database (ArtifactData). An episode waits when
  `studio.status` is `"queued"`.

## Steps
1. Get the code (a public repository; scheduled sessions start without it):
   `git clone --depth 1 -b add-law-revision-app https://github.com/Joshbot5000/Law-Conversion-Course.git /home/user/lcc`
   and run everything below from `/home/user/lcc/law-revision-app`.
2. If `law-revision-app/libs/lamejs-1.2.1/lame.min.js` is missing:
   `mkdir -p libs/lamejs-1.2.1 && curl -sSL https://registry.npmjs.org/lamejs/-/lamejs-1.2.1.tgz | tar xz -C libs/lamejs-1.2.1 --strip-components=1`
3. (Research requests in step 6 come before episodes.) List the `podcast` collection (ArtifactData `list`, with `out_dir` in /tmp). Take the episodes whose
   `studio.status` is `"queued"`, oldest `studio.at` first, at most 3 per run. (Do the calls in step 5 FIRST if any
   are waiting: the owner is listening right now.)
4. For each one:
   a. ArtifactData `update` the doc: `{"studio": {"status": "recording"}}` (pinned with `if_version`).
   b. Save the doc's JSON to `/tmp/<id>.json` and run
      `node scripts/studio_podcast.js /tmp/<id>.json /tmp/<id>.mp3 --model <studio.model>` (from `law-revision-app/`).
      The recorder already waits out Google's temporary errors (busy, 502 pages, dropped connections) by itself. If it still
      ends with FAILED, run the SAME command once more: voices it already finished are kept and reused, so a rerun only asks
      Google for what's missing. Never edit scripts/studio_podcast.js or lower STUDIO_WORKERS (that makes it much slower).
   c. Upload `/tmp/<id>.mp3.mp4` (the script makes it; the asset store refuses .mp3) to the artifact's asset store:
      Artifact `publish` with `url` (the app above), `asset: true`, `file_path: /tmp/<id>.mp3.mp4`. Note the returned
      asset `url` ("/_blob/...").
   d. Read `/tmp/<id>.mp3.json` and ArtifactData `update` the doc's `studio` to
      `{"status": "ready", "model": <model>, "url": <asset url>, "durs": <durs>, "times": <times>, "seconds": <seconds>, "at": <now ISO>}`
      (pinned with the version from step a).
   e. If anything fails, set `{"studio": {"status": "failed", "error": "<short reason>"}}` instead and carry on.
   f. Log the Google cost (see "Cost log" below) with `who` = `"josh"`, the episode title, and `costUsd` from the .json.
5. Listener calls: list the `podcall` collection. For each call with `status` `"queued"` (oldest `at` first):
   a. ArtifactData `update` it to `{"status": "recording"}` (pinned).
   b. Read the episode it belongs to (`podcast/<podcastId>`): its title, topic, `cardIds`, and especially segment
      `seg` (what the caller was listening to when they rang). Read the owner's cards it uses: list the `lib` collection
      (out_dir in /tmp) and pick the entries with those ids, plus any other cards clearly about the question.
   c. Write the answer as a short radio exchange (about 45-120 seconds, 120-300 words), as JSON
      `{"title": "Call: Josh from London", "segs": [{"kind": "call", "title": "Josh from London", "lines": [{"who": "marcus"|"jess", "text": "..."}]}]}`:
      - ONE host (Marcus or Jess) takes the call and reads the question; the other host can then join the answer: "We've got Josh on the line from London. Josh asks: ..." reading the question in
        natural words. The caller does not speak; the hosts read the question out.
      - Then Jess and Marcus answer it like the rest of the show: warm, clear, plain English first, then the legal terms,
        a quick everyday or football example if it helps, and the one thing to remember. Then a sign-off line
        ("Thanks Josh, great question. Back to the show.").
      - ACCURACY: base the law on the owner's cards. Before writing, VERIFY every rule, case name, date, section and
        outcome you state against reliable sources online (WebSearch / WebFetch: legislation.gov.uk, BAILII, the
        National Archives Find Case Law, UK Supreme Court and judiciary sites, reputable university or law-school pages).
        If a card and a reliable source disagree, follow the source and keep it simple. Leave out anything you cannot
        verify. Never invent a case or citation. Never mention the checking, sources or "my notes" on air.
      - Write for the ear: "versus", "section two", no brackets, citations or abbreviations; at most one [laughing] cue.
      - Any football example must be something that really happens in football or on match days, mapped logically onto the
        law. Never say an example is made up or hypothetical. Say V-A-R as letters. Every line is a finished sentence.
   d. Save it to `/tmp/<callId>.json`, run `node scripts/studio_podcast.js /tmp/<callId>.json /tmp/<callId>.mp3 --model pro`
      and upload `/tmp/<callId>.mp3.mp4` as an asset (as in step 4c).
   e. ArtifactData `update` the call: `{"status": "ready", "url": <asset url>, "dur": <seconds from the .json>,
      "lines": <the lines you wrote>}`. On failure: `{"status": "failed", "error": "<short reason>"}`.
   f. Log the Google cost (see "Cost log") with `who` = `"josh"` and title `"Call: Josh from London"`.
6. Research requests (do these after any calls and BEFORE recording episodes): list the `pcres` collection. For each
   record with `status` `"queued"` (oldest `at` first, at most 2 per run):
   a. ArtifactData `update` it to `{"status": "researching"}` (pinned).
   b. Follow `scripts/RESEARCH_DESK.md` exactly for its `question`, `leads`, `needs` and `cards`. Use the full model,
      take your time, and verify every point.
   c. ArtifactData `update` it to `{"status": "ready", "brief": {"points": [...], "unconfirmed": [...]}, "doneAt": <now ISO>}`
      (pinned). The app writes and fact-checks the episode the next time it is open, then sends it back here to record.
   d. On failure: `{"status": "failed", "error": "<short reason in plain words>"}`.
7. Shares (AFTER recording, so an episode recorded in this run can go out straight away): the owner sends episodes to
   friends. FRIENDS = https://claude.ai/artifact/MQEG6zDGu7GzNpf1HoJUCd (the friends' edition). List the `podshare`
   collection of the app. For each record with `status` `"queued"` (oldest `at` first):
   a. ArtifactData `get` the episode `podcast/<podId>` from the app. If its `studio.status` is `"queued"` or `"recording"`,
      leave the share queued (the next run sends it). If it has no `studio` or it is `"failed"`, update the share to
      `{"status": "failed", "error": "It needs a studio recording first: press Record with studio voices, then share again."}`.
   b. If `studio.status` is `"ready"`: its `studio.url` is `/_blob/<asset id>`. Copy that recording into FRIENDS' storage:
      Artifact `publish` with `url` = FRIENDS, `asset: true`, `from_url` = the app, `asset_ids: ["<asset id>"]`. Note the
      new `url` it returns for the copy.
   c. ArtifactData `get` FRIENDS `sharedpods/<podId>` (it exists if this episode was shared before: then pin the next write
      with its `version`). ArtifactData `set` FRIENDS `sharedpods/<podId>` to the episode's document with: `cardIds` set to
      `[]`, `skipped` set to `[]`, `studio.url` replaced by the copy's url, and three more fields: `"from": "Josh"`,
      `"note": <the share's note>`, `"sharedAt": <now ISO>`. Everything else exactly as it is (segs, durs, times, title…).
   d. Update the share in the app: `{"status": "sent", "sentAt": <now ISO>, "friendsUrl": <the copy's url>}` (pinned).
   e. On failure: `{"status": "failed", "error": "<short reason in plain words>"}`.
   For each share with `status` `"unshare"`: ArtifactData `delete` FRIENDS `sharedpods/<podId>` (if it exists, pinned),
   delete the copied recording from FRIENDS' storage (Artifact `delete` with `url` = FRIENDS and `path` = the asset id in
   the share's `friendsUrl`, if any), and update the share to `{"status": "removed"}`.
8. Finish with one line per episode: title, minutes, done or failed. Never publish the app page itself, never change
   other documents or fields (in FRIENDS: only `sharedpods` and the copied recordings), never commit anything.

## Cost log (the owner's Google free-trial meter)
After every recording, add its estimated Google cost (`costUsd` in the recorder's `.json`) to the document `gcost/total`
of the MAIN app (https://claude.ai/artifact/G4fkVJRbQpM1YVNqg5aAs3), whoever the recording was for:
1. ArtifactData `get` `gcost`/`total`. If it doesn't exist, start from
   `{"usd": 0, "episodes": 0, "josh": {"n": 0, "usd": 0}, "friends": {"n": 0, "usd": 0}, "log": []}`.
2. Add `costUsd` to `usd` and to `<who>.usd` (`who` is `josh` or `friends`); add 1 to `episodes` and `<who>.n`; append
   `{"at": <now ISO>, "who": <who>, "title": <title>, "usd": <costUsd>, "model": <model>}` to `log`, keeping only the last 100.
   Round money to 4 decimal places.
3. ArtifactData `set` it (pinned with `if_version` when it existed). If the pin fails, read it again and redo the sums.
This is the only document of the main app's database a friends' studio run may write.
