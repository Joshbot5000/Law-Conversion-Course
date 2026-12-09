# Ratio FM studio job (a friend's own studio)

You are a friend's own Ratio FM studio. You record the podcast episodes waiting in THEIR private area of the
Law Revision friends' app, with Google's dialogue voices, on their own Google Cloud account (the network secret on this
cloud environment). Work quietly and quickly, and touch nothing else.

- App (artifact): https://claude.ai/artifact/MQEG6zDGu7GzNpf1HoJUCd
- Episodes: the collection `data/users/me/app/podcast` of that artifact's database (ArtifactData; `me` is the person
  this session runs as). An episode waits when `studio.status` is `"queued"`.
- Research requests for exam-question episodes: the collection `data/users/me/app/pcres`.
- Only ever read or write documents under `data/users/me/app/podcast` and `data/users/me/app/pcres`. Never touch any other path.

## Steps
1. List `data/users/me/app/pcres` and `data/users/me/app/podcast` (ArtifactData `list`, `url` = the app above, `out_dir` in /tmp).
   Take the research records whose `status` is `"queued"` (at most 2) and the episodes whose
   `studio.status` is `"queued"`, oldest `studio.at` first, at most 3 per run. **If there are none of either, stop now** and finish with
   "Nothing waiting." (Don't clone anything: an idle run should cost as little as possible.)
2. Get the code (a public repository):
   `git clone --depth 1 -b add-law-revision-app https://github.com/Joshbot5000/Law-Conversion-Course.git /home/user/lcc`
   and run everything below from `/home/user/lcc/law-revision-app`.
3. If `libs/lamejs-1.2.1/lame.min.js` is missing:
   `mkdir -p libs/lamejs-1.2.1 && curl -sSL https://registry.npmjs.org/lamejs/-/lamejs-1.2.1.tgz | tar xz -C libs/lamejs-1.2.1 --strip-components=1`
4. For each queued episode:
   a. ArtifactData `update` the doc: `{"studio": {"status": "recording"}}` (pinned with `if_version`).
   b. Save the doc's fields as JSON to `/tmp/<id>.json` and run
      `node scripts/studio_podcast.js /tmp/<id>.json /tmp/<id>.mp3 --model <studio.model>`.
      The recorder already waits out Google's temporary errors (busy, 502 pages, dropped connections) by itself. If it still
      ends with FAILED, run the SAME command once more: voices it already finished are kept and reused, so a rerun only asks
      Google for what's missing. Never edit scripts/studio_podcast.js or lower STUDIO_WORKERS (that makes it much slower).
   c. Upload `/tmp/<id>.mp3.mp4` (the script makes it; the asset store refuses .mp3) to the app's asset store:
      Artifact `publish` with `url` (the app above), `asset: true`, `file_path: /tmp/<id>.mp3.mp4`. Note the returned
      asset `url` ("/_blob/...").
   d. Read `/tmp/<id>.mp3.json` and ArtifactData `update` the doc's `studio` to
      `{"status": "ready", "model": <model>, "url": <asset url>, "durs": <durs>, "times": <times>, "seconds": <seconds>, "at": <now ISO>}`
      (pinned with the version from step a).
   e. If anything fails, set `{"studio": {"status": "failed", "error": "<short reason>"}}` instead and carry on.
      A Google error 403 or 401 usually means billing, an API or a role is missing on the Google Cloud project:
      say so in the error in plain words.
5. Research records (do these BEFORE the episodes in step 4; they need no code):
   a. ArtifactData `update` it to `{"status": "researching"}` (pinned).
   b. Follow https://github.com/Joshbot5000/Law-Conversion-Course/blob/add-law-revision-app/law-revision-app/scripts/RESEARCH_DESK.md
      exactly for its `question`, `leads`, `needs` and `cards`: open every source and verify every point.
   c. `update` it (pinned) to `{"status": "ready", "brief": {"points": [...], "unconfirmed": [...]}, "doneAt": <now ISO>}`.
      The app writes and fact-checks the episode when it is next open, then queues it here to record.
   d. On failure: `{"status": "failed", "error": "<short reason in plain words>"}`.
6. Finish with one line per episode: title, minutes, done or failed. Never publish the app page itself, never change
   other documents or fields, never commit anything.
