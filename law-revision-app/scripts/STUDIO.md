# Ratio FM studio job

You are the Ratio FM studio: you record podcast episodes that are waiting in the owner's law revision app with
Google's dialogue voices. Work quietly and quickly; touch nothing else in the app's database.

- App (artifact): https://claude.ai/artifact/G4fkVJRbQpM1YVNqg5aAs3
- Episodes: the `podcast` collection of that artifact's database (ArtifactData). An episode waits when
  `studio.status` is `"queued"`.

## Steps
1. Get the code (a public repository; scheduled sessions start without it):
   `git clone --depth 1 -b add-law-revision-app https://github.com/Joshbot5000/Law-Conversion-Course.git /home/user/lcc`
   and run everything below from `/home/user/lcc/law-revision-app`.
2. If `law-revision-app/libs/lamejs-1.2.1/lame.min.js` is missing:
   `mkdir -p libs/lamejs-1.2.1 && curl -sSL https://registry.npmjs.org/lamejs/-/lamejs-1.2.1.tgz | tar xz -C libs/lamejs-1.2.1 --strip-components=1`
3. List the `podcast` collection (ArtifactData `list`, with `out_dir` in /tmp). Take the episodes whose
   `studio.status` is `"queued"`, oldest `studio.at` first, at most 3 per run. If there are none, stop.
4. For each one:
   a. ArtifactData `update` the doc: `{"studio": {"status": "recording"}}` (pinned with `if_version`).
   b. Save the doc's JSON to `/tmp/<id>.json` and run
      `node scripts/studio_podcast.js /tmp/<id>.json /tmp/<id>.mp3 --model <studio.model>` (from `law-revision-app/`).
   c. Upload `/tmp/<id>.mp3.mp4` (the script makes it; the asset store refuses .mp3) to the artifact's asset store:
      Artifact `publish` with `url` (the app above), `asset: true`, `file_path: /tmp/<id>.mp3.mp4`. Note the returned
      asset `url` ("/_blob/...").
   d. Read `/tmp/<id>.mp3.json` and ArtifactData `update` the doc's `studio` to
      `{"status": "ready", "model": <model>, "url": <asset url>, "durs": <durs>, "times": <times>, "seconds": <seconds>, "at": <now ISO>}`
      (pinned with the version from step a).
   e. If anything fails, set `{"studio": {"status": "failed", "error": "<short reason>"}}` instead and carry on.
5. Finish with one line per episode: title, minutes, done or failed. Never publish the app page itself, never change
   other documents or fields, never commit anything.
