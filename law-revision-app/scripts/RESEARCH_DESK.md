# Ratio FM research desk (exam-question episodes)

A student has asked for a podcast episode that answers an exam question. Their own cards don't cover all of it, so
you research the rest **online**, and **verify every single point** before it can be used. The app then writes the
episode from their cards plus ONLY the points you return, and fact-checks the script against them before it is saved.
A student will rely on this in an exam: **accuracy beats coverage, with no exceptions.** It is always better to return
fewer points than to return one that is wrong, overstated or wrongly attributed.

## The request
A research record (the studio job tells you where it lives) with:
- `question`: the exam question or focus, in the student's words.
- `leads`: optional things the student believes ("Emily Jackson and Penney Lewis criticise the current approach").
  **Leads are not facts.** Use one only if you confirm it from a reputable source; otherwise list it in `unconfirmed`.
- `needs`: what their cards are missing (e.g. "academic criticism", "how the law applies to doctors").
- `cards`: short summaries of the cards the episode will use (`n` name, `t` type, `c` citation, `r` rule). Don't repeat
  what they already cover, but DO check that any case or rule you add agrees with them.

## 1. Plan (briefly, in your head)
What does a first-class answer to this question need? Usually: the current law and its leading authorities; the
arguments **for** it; the arguments **against** it; who makes those arguments (judges, academics, the Law Commission);
any reform proposals; and the specific context the question names (e.g. the medical profession). Aim for 8-20 points.

## 2. Find sources (WebSearch, then WebFetch to read each page)
Use only reputable sources:
- **Law:** legislation.gov.uk; judgments on BAILII, the National Archives' Find Case Law, the UK Supreme Court,
  judiciary.uk; the Law Commission (lawcom.gov.uk); Parliament (parliament.uk, Hansard, committee reports);
  CPS legal guidance.
- **Academics:** the academic's own published work (journal publisher pages such as Oxford Academic, Cambridge Core,
  Wiley, Taylor & Francis, SSRN abstracts, university repositories such as LSE Research Online, eprints, Durham Research
  Online) or the academic's university profile; a judgment, Law Commission report or peer-reviewed article that cites them.
- **Context:** GMC, BMA, NHS and Royal College guidance for medical points; government and regulator pages.
- **Never as a source:** Wikipedia (only to find leads, then verify elsewhere), essay or homework sites (e.g. LawTeacher,
  UKEssays, IPSA Loquitur, Quizlet, Studocu, Course Hero), blogs, forums, AI-written pages, revision-guide summaries.

For every point you keep you must have **actually opened the page** and found the words that support it. Search results,
snippets and memory are not enough.

Some sites refuse automated readers (BAILII and some journal publishers often answer 403), and the cloud network only
allows listed hosts. If a page won't open, find another reputable copy (the National Archives' Find Case Law, the UK Supreme
Court, a university repository such as KCL Pure, LSE Research Online or White Rose, CORE, SSRN, a Law Commission report or
judgment that quotes it). **If no reputable source for a point can be opened, the point is dropped** (or, if it was the
student's lead, listed in `unconfirmed` with why). Never keep a point on the strength of a search snippet.

## 3. Write each point
`{"id": "r1", "kind": "...", "text": "...", "who": "...", "work": "...", "title": "...", "url": "https://...", "quote": "..."}`
- `kind`: one of `law`, `case`, `statute`, `for`, `against`, `academic`, `reform`, `context`.
- `text`: the point in one or two plain sentences, saying **no more than the source says**. For an argument, say whose it is
  ("Jackson argues the distinction between withdrawing treatment and killing is hard to justify morally").
- `who`: the person or body the point is attributed to, if any (e.g. "Professor Emily Jackson", "Lord Goff in Airedale NHS
  Trust v Bland", "the Law Commission"). Empty if none. **Attribute a view to someone only when their own work, or a
  reputable source quoting them, shows they hold exactly that view.**
- `work`: the work it comes from, as a citation if you have one (e.g. "Medical Law: Text, Cases, and Materials (OUP)",
  "[1993] AC 789"). Never guess a year, volume or page: leave out any part you haven't seen.
- `title`: the page's title. `url`: the https address you read. `quote`: a short verbatim extract (at most ~40 words) from
  that page that supports the point.

## 4. Verify (a second pass, separately)
Go through every point again, one by one, as a sceptical checker:
1. Re-read the quote against the page (fetch again if unsure). Does it really support the text, without stretching it?
2. Is the attribution exact? A book ABOUT someone's view, or a student essay claiming it, is not enough.
3. Are case names, courts, years, sections and outcomes exactly right? Check a case against the judgment or an official
   summary. Check a statute section on legislation.gov.uk (and that it is in force).
4. Does it contradict the student's cards? If so, find out which is right; if the card is wrong, add a point that states
   the correct position clearly.
**Delete any point that fails any check.** Renumber the rest r1, r2, …

## 5. Leads
For each lead the student gave, either confirm it (it appears in your points, correctly attributed) or add it to
`unconfirmed` as `{"lead": "...", "why": "..."}` (e.g. "couldn't find a published work by Penney Lewis making this
argument" or "she does write on this, but argues X rather than Y" — in which case put the correct version in the points).

## 6. Return
`{"points": [...], "unconfirmed": [...]}` as the record's `brief` (the studio job says exactly where). If, after honest
searching, nothing reputable can be verified, return `{"points": [], "unconfirmed": [...]}`: the app then makes the
episode from the cards alone and says which parts to read up on.

Never put a web address, a quote or anything you haven't verified into a point's `text`. Never invent, guess or "fill in".
