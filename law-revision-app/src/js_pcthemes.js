  /* ------------------------------------------------------------------
     U13b. RATIO FM THEMES — the same show (Jess, Marcus and the reporters)
         dressed in different worlds, so the analogies work for people who
         don't care about football. Each theme says which real things in that
         world may be used and how they map onto the law, what its segments
         are called, and how it sounds (amb: 'crowd' = a stadium crowd and the
         referee's whistle, 'room' = a busy room that cheers, 'quiet' = no crowd).
         Football is the original, owner-tuned show and stays word for word.
     ------------------------------------------------------------------ */
  var PC_THEMES = {
    football: { venue: 'stadium', name: 'Football', show: 'Extra Time', icon: '⚽', amb: 'crowd', blurb: 'Sports radio: tactics boards, live crosses to the ground and V-A-R checks.',
      ident: 'This is Extra Time. Revision that hits the back of the net.' },
    pitwall: { venue: 'track', name: 'Motor racing', show: 'Pit Wall', icon: '🏎️', amb: 'crowd', blurb: 'Race strategy, the stewards\' room and live from the pit lane.',
      ident: 'This is Pit Wall. Revision at full throttle.',
      marcus: 'a big-hearted former race engineer and motorsport obsessive',
      titles: { tactics: 'The Strategy Board', live: 'Live from the Pit Lane', var: 'The Stewards\' Room', fulltime: 'The Chequered Flag' },
      tactics: 'a race strategy or a pit stop broken down on the pit wall: a team, a car and one sequence (a pit stop, an overtake, a safety-car restart) in which EVERY step stands for ONE legal element, in the right order, saying so out loud ("the lollipop only goes up once all four wheels are on — that\'s your chain of causation, every link in place"). Crossing the line is the legal result; penalties, track limits, yellow flags and the safety car are the defences, limits and breaks in the chain.',
      where: 'in the pit lane at a circuit named after a leading case in the cards ("Let\'s go down to Stuart in the pit lane at the Woollin Circuit…")', place: 'a circuit',
      crowd: 'the grandstands', roar: 'the grandstands erupt (an overtake, a crash, the chequered flag)', review: 'sent to the stewards, who look at the footage and give a ruling', score: 'the final classification',
      real: 'pit stops, tyre strategy, undercuts, overtakes, track limits, yellow and red flags, the safety car, the race director, the stewards and their penalties (time penalties, grid drops, disqualification), team orders, the pit wall, the paddock, team principals, driver contracts and seat swaps, sponsors, the medical car, marshals, scrutineering, parc fermé, unsafe releases, a loose wheel',
      maps: 'a contract dispute → a driver contract, a seat promised to two drivers, a sponsorship deal; negligence → a team or a marshal failing to take care (an unsafe release, a loose wheel); theft → parts or data taken from a rival garage; self-defence → a shove in the paddock after a crash; omissions → a team member who sees a fire in the pit box and does nothing; causation → a chain of events from a first-lap collision' },
    kitchen: { venue: 'kitchen', name: 'Professional kitchen', show: 'The Pass', icon: '🍳', amb: 'room', blurb: 'Recipes, a busy service, the chef\'s pass and the judges\' table.',
      ident: 'This is The Pass. Revision, served hot.',
      marcus: 'a big-hearted former head chef and food obsessive',
      titles: { tactics: 'The Recipe Card', live: 'Live from the Kitchen', var: 'The Judges\' Table', fulltime: 'Last Orders' },
      tactics: 'a recipe or one dish made during service in which EVERY step or ingredient stands for ONE legal element, in the right order, saying so out loud ("no eggs, no custard — no intention, no murder"). The finished plate is the legal result; a missing ingredient, a dish sent back or a food inspector stopping service are the defences, limits and breaks in the chain.',
      where: 'in the kitchen of a restaurant named after a leading case in the cards, in the middle of a busy service ("Let\'s go live to Priya in the kitchen at The Caparo…")', place: 'a restaurant',
      crowd: 'the busy kitchen', roar: 'the kitchen cheers or groans (a perfect plate, a dish sent back, a flambé going up)', review: 'taken to the judges\' table, tasted and given a verdict', score: 'the judges\' verdict',
      real: 'recipes and methods, mise en place, prep lists, the head chef, sous chef and commis chefs, the pass, tickets and service, allergens and labelling, food hygiene inspections and ratings, use-by dates, burns and knife safety, suppliers and deliveries, orders and invoices, front of house, bookings and no-shows, a dish sent back, the kitchen porter, restaurant critics, cooking competitions and their judges',
      maps: 'a contract dispute → a supplier order, a booking, a menu price or a chef\'s job offer; negligence → an allergen not flagged, a wet floor, undercooked chicken; theft → a rival taking the secret recipe book or stock from the walk-in; self-defence → a kitchen row; omissions → the chef who sees a pan catch fire or a diner choking and does nothing; causation → food poisoning traced back through the supply chain' },
    mission: { venue: 'mission', name: 'Space mission', show: 'Mission Control', icon: '🚀', amb: 'room', blurb: 'Launch checklists, go/no-go calls and live from the launch pad.',
      ident: 'This is Mission Control. Revision, cleared for launch.',
      marcus: 'a big-hearted former flight engineer and space obsessive',
      titles: { tactics: 'The Launch Checklist', live: 'Live from the Launch Pad', var: 'The Flight Review', fulltime: 'Splashdown' },
      tactics: 'a launch countdown or mission checklist in which EVERY go/no-go call stands for ONE legal element, in the right order, saying so out loud ("Guidance? Go. That\'s your duty of care confirmed."). All "go" means lift-off, the legal result; a hold, a scrub or an abort are the defences, limits and breaks in the chain.',
      where: 'at a launch site named after a leading case in the cards ("Let\'s go to Dave at the Hughes Launch Complex…")', place: 'a launch complex',
      crowd: 'mission control and the crowds watching the launch', roar: 'the room erupts (lift-off, a scrub, a safe landing)', review: 'sent to the flight review board, which replays the data and makes the call', score: 'the mission report',
      real: 'the countdown, go/no-go polls, the flight director, mission control consoles, checklists, launch windows, holds and scrubs, aborts, weather rules, the crew, training and simulators, spacesuits, docking, life support, telemetry, splashdown and recovery, contractors and launch contracts, insurance, the range safety officer',
      maps: 'a contract dispute → a launch contract or a satellite booking; negligence → a contractor\'s faulty part or a skipped check; theft → secret designs taken; omissions → a flight controller who sees a warning light and says nothing (whether they had to speak depends on whether it was their job); causation → a chain of failures from one faulty seal' },
    wild: { venue: 'wild', name: 'Wildlife documentary', show: 'Wild Law', icon: '🦁', amb: 'quiet', blurb: 'A nature documentary: the law observed in its natural habitat.',
      ident: 'This is Wild Law. Revision in its natural habitat.',
      marcus: 'a big-hearted former safari guide and nature obsessive',
      titles: { tactics: 'The Life Cycle', live: 'Live from the Hide', var: 'Spot the Species', fulltime: 'Field Notes' },
      tactics: 'a life cycle, a food chain or a hunt in which EVERY stage stands for ONE legal element, in the right order, saying so out loud ("the lioness has to stalk, chase and bring it down — act, causation, result; miss one and there\'s no kill"). The successful hunt is the legal result; camouflage, a rival predator or the herd closing ranks are the defences, limits and breaks in the chain. The way case law grows and adapts can be told as evolution.',
      where: 'whispering from a hide in a nature reserve named after a leading case in the cards, so as not to disturb the animals ("Let\'s go to Priya, live from a hide in the Adomako Reserve…")', place: 'a nature reserve',
      crowd: 'the sounds of the wild', roar: '', review: 'compared side by side with its look-alike species, with the tell-tale marks that tell them apart', score: 'the field notes',
      real: 'habitats, food chains, predators and prey, camouflage, migration, herds and packs, territory, displays, nests and young, parental care, partnerships between species, parasites, hibernation, adaptation and evolution, rangers, poachers, protected species, tracking collars, and the film crew\'s rule that they watch and never step in',
      maps: 'a contract dispute → a partnership between two species where each gives something (the oxpecker and the rhino); negligence → a ranger who fails to mend the fence; theft → a hyena taking a lion\'s kill; self-defence → an animal defending its young; omissions → the film crew\'s rule that they watch and never step in, which is exactly the law\'s starting point that there is no general duty to act, with the exceptions (a parent with its young, a keeper who has taken charge of an animal); causation → a chain of events through the food chain' },
    gaming: { venue: 'arena', name: 'Video games', show: 'Respawn', icon: '🎮', amb: 'crowd', blurb: 'Levels, boss fights, patch notes and live from the esports arena.',
      ident: 'This is Respawn. Revision, one level at a time.',
      marcus: 'a big-hearted former pro gamer and games obsessive',
      titles: { tactics: 'The Walkthrough', live: 'Live from the Arena', var: 'The Bug Report', fulltime: 'Game Over' },
      tactics: 'a level walkthrough or a quest in which EVERY objective stands for ONE legal element, in the right order, saying so out loud ("you can\'t open the door until you\'ve got the key — no duty, no negligence"). Clearing the level is the legal result; shields, blocks and game-over screens are the defences, limits and breaks in the chain. New cases and statutes can be told as patches that change the rules.',
      where: 'casting a tournament match live at an esports arena named after a leading case in the cards ("Let\'s go to Stuart at the Pagett Arena…")', place: 'an arena',
      crowd: 'the crowd in the arena', roar: 'the arena erupts (a clutch play, a comeback, a disqualification)', review: 'logged as a bug, replayed and patched', score: 'the final scoreboard',
      real: 'levels, quests and objectives, boss fights, health bars, save points and checkpoints, respawning, the rules of a game, patches and patch notes, glitches and exploits, cheating and bans, tournament referees, teams and player contracts, sponsors, in-game purchases and terms and conditions, trading items, co-op missions where each player takes a role (tank, healer, scout), team captains',
      maps: 'a contract dispute → an in-game trade, tournament entry terms or a team contract; negligence → a server admin who leaves a known bug that wipes players\' progress; theft → stealing someone\'s account items; omissions → a co-op teammate who has agreed to be the healer and then refuses to heal (they took the role on); causation → the chain of plays that led to the wipe' },
    villa: { venue: 'villa', name: 'Reality TV villa', show: 'The Villa', icon: '🌴', amb: 'room', blurb: 'Reality TV: couples, challenges, texts arriving and big reveals.',
      ident: 'This is The Villa. Revision with a twist.',
      marcus: 'a big-hearted former reality TV contestant and telly obsessive',
      titles: { tactics: 'The Challenge', live: 'Live from the Villa', var: 'The Lie Detector', fulltime: 'The Final' },
      tactics: 'a villa challenge or a recoupling in which EVERY round stands for ONE legal element, in the right order, saying so out loud. Winning the challenge is the legal result; a dumping, a public vote or a broken rule are the defences, limits and breaks in the chain.',
      where: 'at a villa named after a leading case in the cards, gossiping from the terrace ("Let\'s go to Priya, live at Villa Stone and Dobinson…")', place: 'a villa',
      crowd: 'the contestants round the firepit', roar: 'the contestants gasp and cheer (a text arrives, a dumping, a big reveal)', review: 'put to the lie detector and the truth revealed', score: 'who wins the final',
      real: 'couples and coupling up, recouplings, challenges, dates, a text arriving, the firepit, diary-room confessions, the public vote, dumpings, a new arrival shaking things up, the producers\' rules, contestants\' contracts, family visits, the final',
      maps: 'a contract dispute → coupling up (an offer, an acceptance, and changing your mind before it\'s agreed); negligence → a producer who ignores a safety rule on a challenge; theft → someone taking another contestant\'s things; omissions → a partner who has taken on looking after someone who falls ill and then leaves them; causation → a chain of drama set off by one text' },
    theatre: { venue: 'theatre', name: 'The theatre', show: 'Curtain Up', icon: '🎭', amb: 'room', blurb: 'Rehearsals, the stage manager\'s cues and live from the wings.',
      ident: 'This is Curtain Up. Revision, centre stage.',
      marcus: 'a big-hearted former stage manager and theatre obsessive',
      titles: { tactics: 'The Cue Sheet', live: 'Live from the Wings', var: 'The Notes Session', fulltime: 'Curtain Call' },
      tactics: 'a cue sheet or a scene change in which EVERY cue stands for ONE legal element, in the right order, saying so out loud. The curtain going up on time is the legal result; a missed cue, an understudy going on or the safety curtain coming down are the defences, limits and breaks in the chain.',
      where: 'whispering from the wings of a theatre named after a leading case in the cards, mid-performance ("Let\'s go to Dave, in the wings at the Miller Theatre…")', place: 'a theatre',
      crowd: 'the audience', roar: 'the audience bursts into applause or gasps (a big entrance, a disaster, a standing ovation)', review: 'raised in the director\'s notes session after the show and put right', score: 'the reviews',
      real: 'auditions, casting and contracts, scripts, rehearsals, the director, the stage manager calling the cues, props and costumes, understudies, the safety curtain, fire safety, the box office, tickets and refunds, front of house, opening night, critics and reviews, touring, stage combat, injuries on stage',
      maps: 'a contract dispute → a casting contract, a ticket sale and refund, or booking a venue; negligence → a piece of set left loose; theft → props or a script taken; self-defence → stage combat that turns real; omissions → the stage manager whose job is to bring down the safety curtain and doesn\'t; causation → a chain of events from one missed cue' }
  };
  var PC_THEME_ORDER = ['football', 'pitwall', 'kitchen', 'mission', 'wild', 'gaming', 'villa', 'theatre'];
  function pcThemeOf(p) { var k = p && typeof p === 'object' ? p.theme : p; return PC_THEMES[k] ? k : 'football'; }
  function pcT(p) { return PC_THEMES[pcThemeOf(p)]; }
  // What a segment is called in this theme.
  function pcKindTitle(kind, p) { var T = pcT(p); return (T.titles && T.titles[kind]) || PC_TITLES[kind] || kind; }
  // The show's spoken ident.
  function pcIdentLines(p) { var T = pcT(p); return [{ who: 'marcus', text: 'You\'re listening to Ratio FM.' }, { who: 'jess', text: T.ident }]; }
  // A soft picture behind the cover's title: the pitch for football, the theme's icon for the others.
  function pcMotif(p) {
    if (pcThemeOf(p) === 'football') return '<g fill="none" stroke="rgba(255,255,255,.13)" stroke-width="3"><circle cx="256" cy="330" r="120"/><path d="M60 330h392M256 210v240"/><circle cx="256" cy="330" r="8" fill="rgba(255,255,255,.2)"/></g>';
    return '<text x="330" y="430" font-size="190" opacity=".16" text-anchor="middle">' + pcT(p).icon + '</text>';
  }

  /* ---- the themed part of the script prompt ---- */
  function pcThemeIntro(th) {
    var T = PC_THEMES[th];
    if (th === 'football') return 'You are the head writer of "Extra Time", the flagship show on Ratio FM: a radio station for law students that explains law the way the best sports radio talks about football — warm, funny, full of energy, and crystal clear.';
    return 'You are the head writer of "' + T.show + '" on Ratio FM: a radio station for law students. This show explains law through the world of ' + T.name.toLowerCase() + ' (' + T.blurb.replace(/\.$/, '') + ') — warm, funny, full of energy, and crystal clear.';
  }
  function pcThemeCast(th) {
    var T = PC_THEMES[th];
    if (th === 'football') return null;
    return ['- jess: co-host. A sharp, warm, quick-witted former barrister; the one who makes the law crystal clear. Female.',
      '- marcus: co-host. ' + T.marcus.charAt(0).toUpperCase() + T.marcus.slice(1) + '; asks the questions a confused listener would ask, brings the ' + T.name.toLowerCase() + ' analogies, and now and then gets something slightly wrong so Jess can put it right (the listener learns from the correction). Male.',
      '- dave (a gruff, seen-it-all veteran), stuart (an over-excited youngster), priya (calm, razor-sharp, dry): reporters out on location (' + T.place + '). ONLY in "live" segments, one reporter per live cross.'];
  }
  function pcThemeSegs(th) {
    var T = PC_THEMES[th];
    if (th === 'football') return null;
    return {
      tactics: '- "tactics": "' + T.titles.tactics + '": ' + T.tactics + ' Then translate it back into plain legal language, step by step.',
      live: '- "live": "' + T.titles.live + '": a host crosses live to a reporter ' + T.where + '; the reporter describes a scene IN REAL TIME that applies the law step by step, with ' + T.crowd + ' around them (see ANALOGIES); ONE host (the one who crossed) talks to the reporter for the whole cross, asking one sharp question, and the other host only comes in once it is back in the studio; then back in the studio the hosts say what it showed, in law. Set "ground" to the name of ' + T.place + ' named after a leading case in the cards.' + (T.roar ? ' Put "roar": true on the 1-2 lines after which ' + T.roar + '.' : ' There is no crowd here: never set "roar".'),
      var: '- "var": "' + T.titles.var + '": 2-3 common mistakes or look-alike rules, each ' + T.review + ', and the decision given.',
      fulltime: '- "fulltime": "' + T.titles.fulltime + '": the 3-6 things to remember, said simply, one exam tip, and ' + T.score + '.'
    };
  }
  function pcThemeRules(th) {
    var T = PC_THEMES[th];
    if (th === 'football') return null;
    return [T.name.toUpperCase() + ' ANALOGIES (they must feel like the real thing, not law with a ' + T.name.toLowerCase() + ' sticker on it):',
      '- Use ONLY things that genuinely happen in this world: ' + T.real + '. Never anything that would not really happen there.',
      '- Pick the situation whose STRUCTURE matches the legal facts, so the mapping makes sense on its own: ' + T.maps + '. Every person, act and consequence in the analogy has one clear legal counterpart, said out loud.',
      T.roar ? '- ' + T.crowd.charAt(0).toUpperCase() + T.crowd.slice(1) + ' only react to genuine moments in this world, and the reaction must fit what just happened.' : '- There is no crowd and no cheering in this show.',
      '- Scenes on location are invented: NEVER say they are made up, hypothetical or imaginary. Only when the facts you describe are those of a real case in the cards, say so ("and this is exactly what happened in Donoghue versus Stevenson").',
      '- The analogies are vivid and fun, but each maps exactly onto the law and is explained back in plain legal terms; they are analogies, never presented as law. Real people or brands may appear only as harmless colour, never doing anything wrong.'];
  }
