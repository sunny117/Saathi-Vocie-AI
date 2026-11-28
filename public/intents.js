// Saathi rule-based intent matcher: the keyless default, also the offline fallback.
// Pure functions, no DOM. Runs in the browser and in node (`node public/intents.js` self-checks).
// ponytail: keyword stems, not a language model. Covers Telugu script, romanised Telugu and
// Telugu-English mixes for the seven intents; anything else goes to the LLM when a key is set.
(function (root) {
  const normalize = (s) =>
    s.toLowerCase()
      .replace(/‌|‍/g, '')                 // zero-width joiners inside Telugu words
      .replace(/[^\p{L}\p{M}\p{N}:\s]/gu, ' ')
      .replace(/(\d)([^\d\s:])/g, '$1 $2')           // "8ki" -> "8 ki"
      .replace(/\s+/g, ' ').trim();
  const words = (list) => list.map(normalize);
  const tokens = (t) => (t ? t.split(' ') : []);
  const hasStem = (toks, stems) => toks.some((tk) => stems.some((s) => tk.startsWith(s)));

  const REM = words(['reminder', 'gurthu', 'gurtu', 'రిమైండర్', 'గుర్తు']);
  const CANCEL = words(['cancel', 'క్యాన్సిల్', 'teesey', 'teesei', 'తీసేయ్', 'తీసెయ్', 'తీసివేయ్', 'delete', 'డిలీట్', 'రద్దు', 'raddu']);
  const LIST = words(['cheppu', 'చెప్పు', 'enti', 'ఏంటి', 'list', 'లిస్ట్', 'chupinchu', 'చూపించు', 'unnay', 'ఉన్నాయ']);
  const EXPLAIN = words(['explain', 'ఎక్స్‌ప్లెయిన్', 'ఎక్స్‌ప్లైన్', 'artham', 'ardham', 'అర్థం', 'అర్ధం', 'meaning', 'మీనింగ్', 'vivarinch', 'వివరించ', 'telugulo', 'తెలుగులో']);
  const MSG = words(['message', 'msg', 'మెసేజ్', 'మెస్సేజ్', 'whatsapp', 'వాట్సాప్', 'వాట్సప్', 'sms', 'సందేశ', 'chaduv', 'chadav', 'చదువ', 'చదవ']);
  const CALL = words(['call', 'కాల్', 'phone', 'ఫోన్']);
  const YES = new Set(words(['avunu', 'avnu', 'sare', 'yes', 'ok', 'okay', 'correct', 'ha', 'haa', 'alage', 'cheyyi', 'chaduvu', 'chadavu',
    'అవును', 'ఔను', 'సరే', 'యెస్', 'ఎస్', 'ఓకే', 'కరెక్ట్', 'హా', 'అలాగే', 'చెయ్యి', 'చేయి', 'చదువు', 'చదవు']));
  const NO = new Set(words(['vaddu', 'vadhu', 'kaadu', 'kadu', 'no', 'cancel', 'stop', 'aapu', 'raddu', 'వద్దు', 'కాదు', 'నో', 'క్యాన్సిల్', 'ఆపు', 'రద్దు']));
  const NEXT = words(['next', 'నెక్స్ట్', 'tarvata', 'taruvata', 'తర్వాత', 'తరువాత']);
  const REPEAT = words(['malli', 'మళ్ళీ', 'మళ్లీ', 'repeat', 'రిపీట్']);

  // Time words
  const NUMS = [['padakondu', 11], ['pannendu', 12], ['okati', 1], ['rendu', 2], ['moodu', 3], ['nalugu', 4], ['aidu', 5],
    ['aaru', 6], ['edu', 7], ['enimidi', 8], ['tommidi', 9], ['padi', 10],
    ['పదకొండు', 11], ['పన్నెండు', 12], ['ఒకటి', 1], ['రెండు', 2], ['మూడు', 3], ['నాలుగు', 4], ['ఐదు', 5],
    ['ఆరు', 6], ['ఏడు', 7], ['ఎనిమిది', 8], ['తొమ్మిది', 9], ['పది', 10]];
  const MINUTES = words(['nimish', 'nimush', 'minute', 'mins', 'నిమిష', 'నిముష', 'మినిట్']);
  const AM = words(['morning', 'udayam', 'poddun', 'ఉదయం', 'పొద్దున', 'మార్నింగ్']);
  const NOON = words(['afternoon', 'madhyahn', 'మధ్యాహ్న']);
  const PM = words(['evening', 'sayantr', 'night', 'ratri', 'సాయంత్ర', 'ఈవినింగ్', 'రాత్రి', 'నైట్']);
  const TOMORROW = words(['repu', 'tomorrow', 'రేపు']);
  const DAY_AFTER = words(['ellundi', 'ఎల్లుండి']);
  const FILLER_STEMS = [...REM, ...MINUTES, ...AM, ...NOON, ...PM, ...TOMORROW, ...DAY_AFTER,
    ...words(['ganta', 'గంట', 'today', 'eeroju', 'ఈరోజు'])];
  const FILLER = new Set(words(['cheyyi', 'cheyi', 'చెయ్యి', 'చేయి', 'చెయ్', 'pettu', 'పెట్టు', 'ki', 'ku', 'కి', 'కు', 'lo', 'లో',
    'ani', 'అని', 'naaku', 'naku', 'నాకు', 'oka', 'okka', 'ఒక', 'ఒక్క', 'am', 'pm', 'min']));

  // Returns { at: epoch ms or null, task: string }.
  function parseReminder(toks, now) {
    let n = null, mins = 0, nIdx = -1;
    toks.forEach((tk, i) => {
      const m = n === null && /^(\d{1,2})(?::(\d{2}))?$/.exec(tk);
      if (m) { n = +m[1]; mins = +(m[2] || 0); nIdx = i; }
    });
    if (n === null) toks.forEach((tk, i) => {
      const w = n === null && NUMS.find(([s]) => tk.startsWith(s));
      if (w) { n = w[1]; nIdx = i; }
    });
    const task = toks.filter((tk, i) => i !== nIdx && !FILLER.has(tk) && !FILLER_STEMS.some((s) => tk.startsWith(s))).join(' ');

    let at = null;
    const inMinutes = hasStem(toks, MINUTES) || toks.includes('min');
    if (inMinutes && n === null) n = 1;             // "okka nimisham lo" / "ఒక్క నిమిషంలో"
    if (inMinutes) {
      at = now + n * 60000;                          // "2 minutes lo"
    } else if (n !== null && n <= 23 && mins <= 59) {
      const pm = hasStem(toks, PM) || toks.includes('pm') || (hasStem(toks, NOON) && n !== 12);
      const am = hasStem(toks, AM) || toks.includes('am');
      let h = n;
      if (pm && h < 12) h += 12;
      if (am && h === 12) h = 0;
      const off = hasStem(toks, DAY_AFTER) ? 2 : hasStem(toks, TOMORROW) ? 1 : 0;
      const d = new Date(now);
      d.setDate(d.getDate() + off);
      d.setHours(h, mins, 0, 0);
      if (!off && d.getTime() <= now) {
        // Time already passed today: "8 ki" at 3pm means 8pm, otherwise tomorrow.
        if (!pm && !am && h < 12 && d.getTime() + 12 * 3600000 > now) d.setHours(h + 12);
        else d.setDate(d.getDate() + 1);
      }
      at = d.getTime();
    }
    return { at, task };
  }

  function detect(text, now) {
    const toks = tokens(normalize(text));
    if (hasStem(toks, REM)) {
      if (hasStem(toks, CANCEL)) return { intent: 'CANCEL_REMINDER' };
      const r = parseReminder(toks, now);
      if (r.at === null && hasStem(toks, LIST)) return { intent: 'LIST_REMINDERS' };
      return { intent: 'CREATE_REMINDER', at: r.at, task: r.task };
    }
    if (hasStem(toks, EXPLAIN) || normalize(text).includes('telugu lo')) return { intent: 'EXPLAIN_MESSAGE' };
    if (hasStem(toks, CALL)) return { intent: 'MAKE_CALL' };
    if (hasStem(toks, MSG)) return { intent: 'READ_MESSAGES' };
    return { intent: 'GENERAL_QUESTION' };
  }

  const isNo = (text) => tokens(normalize(text)).some((tk) => NO.has(tk));
  // Short answers only, so a new command that happens to contain "cheyyi" is never taken as a yes.
  const isYes = (text) => {
    const toks = tokens(normalize(text));
    return toks.length <= 3 && !isNo(text) && toks.some((tk) => YES.has(tk));
  };
  const isNext = (text) => hasStem(tokens(normalize(text)), NEXT);
  const isRepeat = (text) => hasStem(tokens(normalize(text)), REPEAT);

  // Items carry `keys` (name variants). Returns every item tied for the best score.
  function match(text, items) {
    const toks = tokens(normalize(text));
    let best = 0, out = [];
    for (const it of items) {
      const score = words(it.keys).filter((k) => toks.some((tk) => tk.startsWith(k))).length;
      if (score > best) { best = score; out = [it]; } else if (score && score === best) out.push(it);
    }
    return out;
  }

  const ORDINALS = [['1', 'first', 'modati', 'మొదటి', 'okati', 'ఒకటి'], ['2', 'second', 'rendo', 'rendava', 'rendu', 'రెండ'],
    ['3', 'third', 'moodo', 'moodu', 'మూడ'], ['4', 'fourth', 'nalugo', 'nalugu', 'నాలుగ']].map(words);
  // Pick one option by number ("rendo") or by name; null when unclear.
  function pick(text, options) {
    const toks = tokens(normalize(text));
    const i = ORDINALS.findIndex((stems) => hasStem(toks, stems));
    if (i >= 0 && i < options.length) return options[i];
    const m = match(text, options);
    return m.length === 1 ? m[0] : null;
  }

  const api = { normalize, detect, isYes, isNo, isNext, isRepeat, match, pick };
  root.SaathiIntents = api;

  if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
    const assert = require('assert');
    const now = new Date(2026, 10, 28, 15, 0).getTime();     // Sat 28 Nov 2026, 3:00 pm
    const at = (y, mo, d, h, mi) => new Date(y, mo, d, h, mi).getTime();
    const intent = (s) => detect(s, now).intent;
    assert.equal(intent('Naaku WhatsApp messages chaduvu'), 'READ_MESSAGES');
    assert.equal(intent('నాకు వాట్సాప్ మెసేజ్‌లు చదువు'), 'READ_MESSAGES');
    assert.equal(intent('Amma ki call cheyyi'), 'MAKE_CALL');
    assert.equal(intent('రవికి కాల్ చెయ్యి'), 'MAKE_CALL');
    assert.equal(intent('Bank message explain cheyyi'), 'EXPLAIN_MESSAGE');
    assert.equal(intent('Ee English message Telugu lo explain cheyyi'), 'EXPLAIN_MESSAGE');
    assert.equal(intent('ఈ మెసేజ్ అర్థం చెప్పు'), 'EXPLAIN_MESSAGE');
    assert.equal(intent('Naa reminders cheppu'), 'LIST_REMINDERS');
    assert.equal(intent('Reminder cancel cheyyi'), 'CANCEL_REMINDER');
    assert.equal(intent('India capital enti'), 'GENERAL_QUESTION');

    let r = detect('Repu morning 8 ki tablet teesukovali ani gurthu cheyyi', now);
    assert.deepEqual([r.intent, r.at, r.task], ['CREATE_REMINDER', at(2026, 10, 29, 8, 0), 'tablet teesukovali']);
    r = detect('రేపు ఉదయం 8 గంటలకు టాబ్లెట్ తీసుకోవాలని గుర్తు చేయి', now);
    assert.deepEqual([r.at, r.task], [at(2026, 10, 29, 8, 0), 'టాబ్లెట్ తీసుకోవాలని']);
    r = detect('2 minutes lo tablet gurthu cheyyi', now);
    assert.deepEqual([r.at, r.task], [now + 120000, 'tablet']);
    r = detect('ఒక్క నిమిషంలో ట్యాబ్లెట్ గుర్తుచేయి.', now);                                  // as heard in the demo recording
    assert.deepEqual([r.at, r.task], [now + 60000, 'ట్యాబ్లెట్']);
    assert.equal(detect('oka nimisham lo tablet gurthu cheyyi', now).at, now + 60000);
    assert.equal(detect('8 ki walking gurthu cheyyi', now).at, at(2026, 10, 28, 20, 0));       // 8 passed -> 8pm
    assert.equal(detect('sayantram 6:30 ki tea gurthu cheyyi', now).at, at(2026, 10, 28, 18, 30));
    assert.equal(detect('2 ki tablet gurthu cheyyi', now).at, at(2026, 10, 29, 2, 0));        // 2am and 2pm both passed
    r = detect('Tomorrow morning reminder pettu', now);
    assert.deepEqual([r.intent, r.at], ['CREATE_REMINDER', null]);                             // no hour -> app asks

    assert.ok(isYes('avunu') && isYes('అవును') && isYes('avunu call cheyyi'));
    assert.ok(!isYes('kaadu Amma ki call cheyyi') && !isYes('Lakshmi ki phone call cheyyi ippude'));
    assert.ok(isNo('vaddu') && isNo('వద్దు') && !isNo('namaskaram'));

    const people = [{ id: 'amma', keys: ['amma', 'అమ్మ'] }, { id: 'son', keys: ['ravi', 'రవి', 'abbai', 'అబ్బాయి'] },
      { id: 'doc', keys: ['ravi', 'రవి', 'doctor', 'డాక్టర్'] }];
    const ids = (s) => match(s, people).map((p) => p.id);
    assert.deepEqual(ids('Amma ki call cheyyi'), ['amma']);
    assert.deepEqual(ids('అమ్మకి కాల్ చెయ్యి'), ['amma']);
    assert.deepEqual(ids('Ravi ki call cheyyi'), ['son', 'doc']);                              // ambiguous -> app asks
    assert.deepEqual(ids('Ravi doctor ki call cheyyi'), ['doc']);
    assert.deepEqual(ids('Suresh ki call cheyyi'), []);
    const two = people.slice(1);
    assert.equal(pick('rendo', two).id, 'doc');
    assert.equal(pick('abbai', two).id, 'son');
    assert.equal(pick('ravi', two), null);
    console.log('intents self-check passed');
  }
})(typeof window !== 'undefined' ? window : globalThis);
