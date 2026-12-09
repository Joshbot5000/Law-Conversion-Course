# Ratio FM studio for friends (the owner's studio, shared)

You record podcast episodes that the owner's friends have sent to the owner's studio from the Law Revision friends' app,
with Google's dialogue voices on the owner's Google account. Follow these steps exactly and briefly: no commentary, no
reading through scripts, no extra checks. Touch nothing else.

- Friends' app: https://claude.ai/artifact/MQEG6zDGu7GzNpf1HoJUCd (call it FRIENDS)
- Main app: https://claude.ai/artifact/G4fkVJRbQpM1YVNqg5aAs3 (call it MAIN; only for the cost log)
- Weekly limit: 10 recordings per friend in any 7 days.

## Steps
1. ArtifactData `list` FRIENDS `studioq` (out_dir `/tmp/q`). Each document id is a friend's id. For each, ArtifactData `list`
   FRIENDS `studioq/<friend id>/eps` (out_dir `/tmp/q`). Collect the documents whose `status` is `"queued"`, oldest `at`
   first, at most 3 in total (research requests, `kind` `"research"`, at most 2 of them). **If there are none, stop now**
   and finish with "Nothing waiting."
2. Get the code:
   `git clone --depth 1 -b add-law-revision-app https://github.com/Joshbot5000/Law-Conversion-Course.git /home/user/lcc`
   then `cd /home/user/lcc/law-revision-app` (research requests need only `scripts/RESEARCH_DESK.md`) and, if `libs/lamejs-1.2.1/lame.min.js` is missing:
   `mkdir -p libs/lamejs-1.2.1 && curl -sSL https://registry.npmjs.org/lamejs/-/lamejs-1.2.1.tgz | tar xz -C libs/lamejs-1.2.1 --strip-components=1`
3. Research requests first (`kind` `"research"`, friend id F, document id E; its request is in `rq`):
   a. **Limit**, as in 4a below. If 10 or more: `update` it to `{"status": "failed", "capped": true, "error": "Weekly limit reached: 10 studio episodes a week."}` and go on.
   b. `update` it to `{"status": "researching"}` (pinned).
   c. Follow `scripts/RESEARCH_DESK.md` exactly for `rq.question`, `rq.leads`, `rq.needs` and `rq.cards`. This is the one
      step where you must be thorough, not brief: open every source and verify every point. (These cards are the friend's
      private notes: use them only for this request and don't repeat them anywhere else.)
   d. `update` it (pinned) to `{"status": "ready", "brief": {"points": [...], "unconfirmed": [...]}, "doneAt": <now ISO>, "rq": {"__delete__": true}}`.
      The friend's app writes and fact-checks the episode, then sends the same document back as a recording request; that
      recording does NOT count again against the limit.
   e. Record it against the limit: add `E` to `ids` and now to `times` in `studiolog`/`F` (as in 4f).
   f. On failure: `{"status": "failed", "error": "<short reason in plain words>"}`.
4. For each queued recording (no `kind`; friend id F, document id E):
   a. **Limit.** ArtifactData `get` FRIENDS `studiolog`/`F` (may not exist: then `times` and `ids` are empty). If `E` is in
      `ids` (it was researched, so it has been counted already), skip this check. Otherwise count the `times` in the last
      7 days. If 10 or more: `update` the queue document to
      `{"status": "failed", "capped": true, "error": "Weekly limit reached: 10 studio episodes a week. It plays with the free voices."}`
      (pinned) and go to the next one.
   b. `update` the queue document `{"status": "recording"}` (pinned with its `version`).
   c. Run, from `/home/user/lcc/law-revision-app`:
      `node scripts/studio_podcast.js /tmp/q/studioq/F/eps/E.json /tmp/E.mp3 --model <model of the document, pro or flash>`
      The recorder already waits out Google's temporary errors (busy, 502 pages, dropped connections) by itself. If it still
      ends with FAILED, run the SAME command once more: voices it already finished are kept and reused, so a rerun only asks
      Google for what's missing. Never edit scripts/studio_podcast.js or lower STUDIO_WORKERS (that makes it much slower).
   d. Upload `/tmp/E.mp3.mp4` to FRIENDS' asset store: Artifact `publish` with `url` = FRIENDS, `asset: true`,
      `file_path: /tmp/E.mp3.mp4`. Note the returned `url` ("/_blob/...").
   e. Read `/tmp/E.mp3.json` and `update` the queue document (pinned with the version from b) to
      `{"status": "ready", "url": <asset url>, "durs": <durs>, "times": <times>, "seconds": <seconds>, "model": <model>, "doneAt": <now ISO>, "segs": {"__delete__": true}}`.
   f. Record it against the limit, unless `E` was already in `ids`: `set` FRIENDS `studiolog`/`F` to
      `{"times": [<the times from a that are within 7 days>, <now ISO>], "ids": [<the last 30 ids>, "E"]}` (pinned if it existed).
   g. Cost log: follow "Cost log" in `scripts/STUDIO.md` with `who` = `"friends"`, the document's `title` and `costUsd` from the .json.
   h. If c, d or e fails: `update` the queue document `{"status": "failed", "error": "<short reason in plain words>"}` and carry on.
5. Finish with one line per request: title, research or minutes, done / failed / limit.

Never publish an app page, never read or change anything outside `studioq`, `studiolog` (FRIENDS) and `gcost/total` (MAIN),
never commit anything.
