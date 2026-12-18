INTERVIEW TRAINER FOR MAC
=========================

Practise law firm video and AI interviews (including Bright Apply style
interviews built from your own application). The AI runs on your Claude
subscription through Claude Code, so there is no API key and nothing extra
to pay: interviews count towards your plan's normal usage limits.


FIRST TIME (about five minutes)
-------------------------------

1. Move this "Interview Trainer" folder somewhere permanent, such as
   Documents or Applications.

2. Open the folder, RIGHT-click (or Control-click) on
   "Start_Interview_Trainer_Mac.command", choose Open, then Open again.
   macOS asks because the app is not from the App Store.
   If it still refuses: open System Settings > Privacy & Security, scroll
   down, and click "Open Anyway" next to the message about this file.

3. A Terminal window opens. The very first time, if Node.js is not on your
   Mac, it downloads it (about 45 MB, once only). Then the app opens in its
   own Chrome window. Allow the camera and microphone when asked.
   Keep the Terminal window open while you practise.

4. Connect your Claude account (once only). The app's Settings page shows
   these two steps and checks they worked:
     a) Open Terminal (Cmd+Space, type Terminal) and paste:
          curl -fsSL https://claude.ai/install.sh | bash
     b) Then type:  claude   and press Return, and sign in with your Claude
        account (Pro or Max includes Claude Code).
   If you already use Claude Code on this Mac, there is nothing to do.


EVERY TIME AFTER THAT
---------------------

Double-click "Start_Interview_Trainer_Mac.command". To stop, close the
Terminal window (or press Ctrl+C in it).


COMING FROM LAW INTERVIEW TRAINER 2
-----------------------------------

This version includes everything from it: all 62 firms (63 with
Penningtons Manches Cooper), its whole question bank (650 questions in
total here) and its interview types, plus application upload and Bright
Apply style interviews.

Your old history is in the "LawInterviewTrainer" folder in your home folder.
The first time you open this app, the Progress page offers to "Bring them
in": your interviews, marks, reports and recordings. The old folder is only
read, never changed, so you can keep or delete it afterwards. (Its
recordings are played from that folder, so keep it if you want to watch
them.)


GOOD TO KNOW
------------

- Use Google Chrome (or Microsoft Edge): they turn your speech into text.
  Without them the app opens in your default browser and you type answers.
- Your progress and uploaded applications are saved in Chrome, and backed
  up automatically to the "InterviewTrainer" folder in your home folder
  (with a dated copy each day). If Chrome's data is ever cleared, the app
  restores everything from there. New video recordings are kept in Chrome.
  Nothing is uploaded except what the AI needs (your answers and
  application text go to Claude).
- Updating later: replace this folder with the new one. Your progress stays,
  because the address stays the same.
- Each AI call runs Claude Code locked down: no tools except web search
  (to fact-check news you mention), none of your own Claude Code settings,
  plugins or servers, and nothing saved to your Claude Code history.
