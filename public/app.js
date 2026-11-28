'use strict';
// Saathi prototype: voice loop, conversation state and simulated phone.
// Voice uses the browser's Web Speech API (no key). Messages, contacts and calls are simulated.
const $ = (id) => document.getElementById(id);
const S = window.SaathiIntents;
const GREETING = 'నమస్కారం! నేను సాథీ. మీకు ఏం సహాయం కావాలి?';

// ---------- Simulated phone data ----------
const CONTACTS = [
  { name: 'అమ్మ', phone: 'XXXXX 00001', keys: ['amma', 'అమ్మ', 'mother'] },
  { name: 'రవి (అబ్బాయి)', phone: 'XXXXX 00002', keys: ['ravi', 'రవి', 'abbai', 'abbayi', 'అబ్బాయి', 'koduku', 'కొడుకు', 'son'] },
  { name: 'డాక్టర్ రవి', phone: 'XXXXX 00003', keys: ['ravi', 'రవి', 'doctor', 'డాక్టర్'] },
  { name: 'లక్ష్మి (అమ్మాయి)', phone: 'XXXXX 00004', keys: ['lakshmi', 'లక్ష్మి', 'kuthuru', 'కూతురు', 'daughter'] },
];
const MESSAGES = [
  { from: 'రవి (అబ్బాయి)', app: 'WhatsApp', text: 'అమ్మా, ఆదివారం ఇంటికి వస్తున్నాను. ఏమైనా తేవాలా?' },
  { from: 'SBI బ్యాంక్', app: 'SMS', bank: true,
    text: 'Your a/c XX4321 is credited with Rs.12,500 on 28-Nov-26. Avl bal Rs.48,230.',
    explain: 'మీ బ్యాంక్ ఖాతాలో నవంబర్ 28న 12,500 రూపాయలు జమ అయ్యాయి. ఇప్పుడు మీ ఖాతాలో మొత్తం 48,230 రూపాయలు ఉన్నాయి.' },
  { from: 'కరెంట్ ఆఫీస్', app: 'SMS',
    text: 'Dear consumer, your electricity bill of Rs.1,240 is due on 05-Dec-26. Please pay to avoid disconnection.',
    explain: 'మీ కరెంట్ బిల్లు 1,240 రూపాయలు. డిసెంబర్ 5 లోపు కట్టాలి. కట్టకపోతే కరెంట్ కట్ చేస్తారు.' },
];
const ORD = ['మొదటి', 'రెండో', 'మూడో'];

// ---------- State ----------
let pending = null;      // null | {type:'confirm', ask, yes} | {type:'choose', ask, options} | {type:'needTime', text}
let lastReply = GREETING;
let msgIdx = -1;         // message most recently read, for "next" and "explain"
let llmOn = false;
let greeted = false;
let reminders = JSON.parse(localStorage.getItem('saathi.reminders') || '[]');

// ---------- Speech out ----------
const synth = window.speechSynthesis;
const teVoice = () => synth && synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('te'));
function speak(text, then) {
  if (!synth) { if (then) then(); return; }
  synth.cancel();                                   // lets the user interrupt Saathi mid-sentence
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'te-IN';
  const v = teVoice();
  if (v) u.voice = v;
  u.rate = +$('speed').value;
  if (then) { u.onend = then; u.onerror = then; }
  synth.speak(u);
}

const STATUS = { idle: 'మైక్ నొక్కి మాట్లాడండి', listening: 'వింటున్నాను… మాట్లాడండి', thinking: 'ఆలోచిస్తున్నాను…' };
function setMode(mode, msg) {
  document.body.dataset.mode = mode;
  $('status').textContent = msg || STATUS[mode];
}

function renderChoices() {
  const box = $('choices');
  box.replaceChildren();
  const add = (label, cls, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.className = cls; b.onclick = fn;
    box.append(b);
  };
  if (pending && pending.type === 'confirm') {
    add('✔ అవును', 'yes', () => handle('అవును'));
    add('✖ వద్దు', 'no', () => handle('వద్దు'));
  } else if (pending && pending.type === 'choose') {
    pending.options.forEach((o) => add(o.label, '', () => { pending = null; o.run(); }));
    add('✖ వద్దు', 'no', () => handle('వద్దు'));
  }
}

// Every answer goes through here: shown large, spoken, and the next expected step is set.
function reply(text, next = null) {
  pending = next;
  lastReply = text;
  $('reply').textContent = text;
  renderChoices();
  speak(text);
}

// ---------- Speech in ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function listen() {
  if (!SR) return setMode('idle', 'ఈ బ్రౌజర్‌లో మైక్ పని చేయదు. కింద టైప్ చేయండి. (Voice input needs Chrome or Edge.)');
  if (rec) return;
  rec = new SR();
  rec.lang = 'te-IN';                               // also picks up English words mixed into Telugu
  rec.interimResults = false;
  let outcome = '';                                 // '' = silence, 'ok' = got speech, else an error message
  rec.onstart = () => setMode('listening');
  rec.onresult = (e) => { outcome = 'ok'; const a = e.results[0][0]; handle(a.transcript, a.confidence); };
  rec.onerror = (e) => {
    outcome = e.error === 'aborted' ? 'ok'
      : e.error === 'no-speech' ? ''
      : e.error === 'network' ? 'ఇంటర్నెట్ లేదు, మాట గుర్తించలేకపోయాను. కింద టైప్ చేయవచ్చు.'
      : (e.error === 'not-allowed' || e.error === 'service-not-allowed') ? 'మైక్ అనుమతి లేదు. బ్రౌజర్‌లో మైక్ అనుమతి ఇవ్వండి, లేదా కింద టైప్ చేయండి.'
      : 'మైక్ సమస్య వచ్చింది. మళ్ళీ ప్రయత్నించండి.';
  };
  rec.onend = () => {
    rec = null;
    if (outcome === 'ok') return setMode(document.body.dataset.mode === 'listening' ? 'idle' : document.body.dataset.mode);
    const msg = outcome || 'ఏమీ వినపడలేదు. మైక్ నొక్కి మళ్ళీ చెప్పండి.';
    setMode('idle', msg);
    speak(msg);
  };
  try { rec.start(); } catch { rec = null; }
}

// ---------- Optional LLM (server proxy) ----------
async function llm(task, text) {
  setMode('thinking');
  const d = new Date();
  const now = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  try {
    const r = await fetch('/api/llm', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, text, now }) });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { setMode('idle'); }
}

// ---------- Conversation ----------
async function handle(raw, confidence = 1) {
  const text = raw.trim();
  if (!text) return;
  $('heard').textContent = 'మీరు: ' + text;
  setMode('idle');                                  // clear any note left by the previous answer
  // Chrome reports 0 when it has no confidence figure, so only a real low score blocks the command.
  if (confidence > 0 && confidence < 0.5) {
    setMode('idle', 'సరిగ్గా వినపడలేదు. నెమ్మదిగా మళ్ళీ చెప్పండి.');
    return speak('సరిగ్గా వినపడలేదు. నెమ్మదిగా మళ్ళీ చెప్పండి.');
  }
  if (S.isRepeat(text)) return speak(lastReply);

  const p = pending;
  if (p && p.type === 'confirm' && S.isYes(text)) { pending = null; renderChoices(); return p.yes(); }
  let d = S.detect(text, Date.now());
  if (d.intent === 'GENERAL_QUESTION') {
    if (S.isNo(text)) return reply(p ? 'సరే, రద్దు చేశాను.' : 'సరే.');
    if (p && p.type === 'confirm') return reply('అవును లేదా వద్దు అని చెప్పండి. ' + p.ask, p);
    if (p && p.type === 'choose') {
      const o = S.pick(text, p.options);
      if (!o) return reply('ఏది కావాలో అర్థం కాలేదు. ' + p.ask, p);
      pending = null;
      return o.run();
    }
    if (S.isNext(text)) return msgIdx + 1 < MESSAGES.length ? readMessage(msgIdx + 1) : reply('ఇంక మెసేజ్‌లు లేవు.');
  }
  // "ఎన్ని గంటలకు?" -> "8 ki": read the answer together with the original request.
  if (p && p.type === 'needTime' && (d.intent === 'GENERAL_QUESTION' || d.intent === 'CREATE_REMINDER')) {
    d = S.detect(p.text + ' ' + text, Date.now());
    return dispatch(d, p.text + ' ' + text);
  }
  return dispatch(d, text);
}

async function dispatch(d, text) {
  switch (d.intent) {
    case 'READ_MESSAGES': return announceMessage(0);
    case 'EXPLAIN_MESSAGE': return explainMessage(text);
    case 'MAKE_CALL': return chooseContact((d.contact || '') + ' ' + text);
    case 'CREATE_REMINDER': return createReminder(d, text);
    case 'LIST_REMINDERS': return listReminders();
    case 'CANCEL_REMINDER': return cancelReminder();
    default: return generalQuestion(d, text);
  }
}

function announceMessage(i) {
  const m = MESSAGES[i];
  const ask = `${ORD[i]} మెసేజ్ ${m.from} నుంచి వచ్చింది. చదవాలా?`;
  reply((i === 0 ? `మీకు ${MESSAGES.length} మెసేజ్‌లు వచ్చాయి. ` : '') + ask, { type: 'confirm', ask, yes: () => readMessage(i) });
}
function readMessage(i) {
  msgIdx = i;
  const m = MESSAGES[i];
  reply(`${m.from} మెసేజ్: ${m.text} ` +
    (m.explain ? 'అర్థం కావాలంటే "అర్థం చెప్పు" అనండి. ' : '') +
    (i + 1 < MESSAGES.length ? 'తర్వాత మెసేజ్ కోసం "తర్వాత" అనండి.' : 'ఇదే చివరి మెసేజ్.'));
}
async function explainMessage(text) {
  const t = S.normalize(text);
  const m = (t.includes('bank') || t.includes('బ్యాంక్')) ? MESSAGES.find((x) => x.bank)
    : msgIdx >= 0 ? MESSAGES[msgIdx] : MESSAGES.find((x) => x.explain);
  msgIdx = MESSAGES.indexOf(m);
  if (!m.explain) return reply(`ఈ మెసేజ్ తెలుగులోనే ఉంది. ${m.from} ఇలా రాశారు: ${m.text}`);
  if (llmOn) {
    const r = await llm('explain', m.text);
    if (r && r.text) return reply(r.text);
    setMode('idle', 'AI సేవ అందుబాటులో లేదు — ముందే సిద్ధం చేసిన వివరణ చెప్తున్నాను.');
  } else {
    setMode('idle', 'ముందే సిద్ధం చేసిన వివరణ (AI key not set).');
  }
  reply(`${m.from} మెసేజ్ అర్థం: ${m.explain}`);
}

function chooseContact(text) {
  const found = S.match(text, CONTACTS);
  if (found.length === 1) return confirmCall(found[0]);
  const list = found.length ? found : CONTACTS;
  const ask = (found.length ? `ఆ పేరుతో ${found.length} మంది ఉన్నారు. ` : '') + 'ఎవరికి కాల్ చేయాలి? ' +
    list.map((c, i) => `${i + 1}. ${c.name}`).join(', ') + '.';
  reply(ask, { type: 'choose', ask, options: list.map((c) => ({ label: c.name, keys: c.keys, run: () => confirmCall(c) })) });
}
function confirmCall(c) {
  const ask = `${c.name} కి కాల్ చేయాలా?`;
  reply(ask, { type: 'confirm', ask, yes: () => {
    $('callName').textContent = c.name;
    $('callNumber').textContent = c.phone;
    $('call').hidden = false;
    reply(`${c.name} కి కాల్ చేస్తున్నాను.`);
  } });
}

function fmtTime(at) {
  const d = new Date(at);
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  const day = ['ఈరోజు', 'రేపు', 'ఎల్లుండి'][days] || d.toLocaleDateString('te-IN', { day: 'numeric', month: 'long' });
  const h = d.getHours(), mm = d.getMinutes();
  const part = h < 12 ? 'ఉదయం' : h < 16 ? 'మధ్యాహ్నం' : h < 20 ? 'సాయంత్రం' : 'రాత్రి';
  return `${day} ${part} ${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} గంటలకు`;
}
function saveReminders() {
  reminders.sort((a, b) => a.at - b.at);
  localStorage.setItem('saathi.reminders', JSON.stringify(reminders));
  const ul = $('reminders');
  ul.replaceChildren();
  if (!reminders.length) ul.append(Object.assign(document.createElement('li'), { textContent: 'రిమైండర్లు ఏమీ లేవు.' }));
  reminders.forEach((r) => {
    const li = Object.assign(document.createElement('li'), { textContent: `${fmtTime(r.at)} — ${r.task}` });
    const del = Object.assign(document.createElement('button'), { type: 'button', textContent: '✖ తీసేయ్' });
    del.onclick = () => { reminders = reminders.filter((x) => x !== r); saveReminders(); };
    li.append(del);
    ul.append(li);
  });
}
function createReminder(d, text) {
  if (!d.at || d.at <= Date.now()) return reply('ఎన్ని గంటలకు గుర్తు చేయాలి?', { type: 'needTime', text });
  const task = (d.task || '').trim() || 'రిమైండర్';
  const ask = `${fmtTime(d.at)} "${task}" అని గుర్తు చేస్తాను. కరెక్టా?`;
  reply(ask, { type: 'confirm', ask, yes: () => {
    reminders.push({ at: d.at, task });
    saveReminders();
    reply(`సరే. ${fmtTime(d.at)} గుర్తు చేస్తాను.`);
  } });
}
function listReminders() {
  if (!reminders.length) return reply('మీకు రిమైండర్లు ఏమీ లేవు.');
  reply(`మీకు ${reminders.length} రిమైండర్లు ఉన్నాయి. ` + reminders.map((r, i) => `${i + 1}. ${fmtTime(r.at)}: ${r.task}.`).join(' '));
}
function cancelReminder() {
  if (!reminders.length) return reply('మీకు రిమైండర్లు ఏమీ లేవు.');
  const confirmDel = (r) => {
    const ask = `"${r.task}" రిమైండర్ తీసేయాలా?`;
    reply(ask, { type: 'confirm', ask, yes: () => {
      reminders = reminders.filter((x) => x !== r);
      saveReminders();
      reply('సరే, ఆ రిమైండర్ తీసేశాను.');
    } });
  };
  if (reminders.length === 1) return confirmDel(reminders[0]);
  const ask = 'ఏ రిమైండర్ తీసేయాలి? ' + reminders.map((r, i) => `${i + 1}. ${r.task}`).join(', ') + '.';
  reply(ask, { type: 'choose', ask,
    options: reminders.map((r) => ({ label: r.task, keys: r.task.split(' '), run: () => confirmDel(r) })) });
}
// ponytail: reminders fire only while this page is open. The Android build uses AlarmManager.
setInterval(() => {
  const due = reminders.filter((r) => r.at <= Date.now());
  if (!due.length) return;
  reminders = reminders.filter((r) => !due.includes(r));
  saveReminders();
  reply('నమస్కారం! గుర్తు చేస్తున్నాను: ' + due.map((r) => r.task).join(', ') + '.', pending);
}, 5000);

async function generalQuestion(d, text) {
  if (d.reply) return reply(d.reply);               // already answered by the LLM
  if (!llmOn) return reply('ఈ ప్రశ్నకు జవాబు చెప్పడానికి AI కీ సెట్ చేయలేదు. మెసేజ్‌లు, కాల్స్, రిమైండర్లు అడగవచ్చు.');
  const r = await llm('route', text);
  if (!r) return reply('ఇప్పుడు AI సేవ అందుబాటులో లేదు. మెసేజ్‌లు, కాల్స్, రిమైండర్లు మాత్రం పని చేస్తాయి.');
  if (r.intent === 'GENERAL_QUESTION') return reply(r.reply || 'క్షమించండి, అర్థం కాలేదు. మళ్ళీ చెప్పండి.');
  // The server already checked the intent against the fixed list; slots are re-validated here.
  const at = r.at ? new Date(r.at).getTime() : null;
  return dispatch({ intent: r.intent, contact: r.contact, task: r.task, at: Number.isFinite(at) ? at : null }, text);
}

// ---------- Wiring ----------
$('mic').onclick = () => {
  if (rec) return rec.abort();
  if (!greeted && teVoice()) { greeted = true; return speak(GREETING, listen); }
  greeted = true;
  if (synth) synth.cancel();
  listen();
};
$('repeat').onclick = () => speak(lastReply);
document.querySelectorAll('[data-say]').forEach((b) => { b.onclick = () => handle(b.dataset.say); });
$('typed').onsubmit = (e) => { e.preventDefault(); handle($('text').value); $('text').value = ''; };
$('hangup').onclick = () => { $('call').hidden = true; reply('కాల్ ముగిసింది.'); };

['Naaku WhatsApp messages chaduvu', 'Bank message explain cheyyi', 'Amma ki call cheyyi', 'Ravi ki call cheyyi',
  '2 minutes lo tablet gurthu cheyyi', 'Repu morning 8 ki tablet teesukovali ani gurthu cheyyi', 'Naa reminders cheppu',
  'Reminder cancel cheyyi'].forEach((s) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: s });
  b.onclick = () => handle(s);
  $('chips').append(b);
});

let fontSize = +localStorage.getItem('saathi.font') || 22;
const setFont = (px) => {
  fontSize = Math.min(34, Math.max(16, px));
  document.documentElement.style.fontSize = fontSize + 'px';
  localStorage.setItem('saathi.font', fontSize);
};
$('smaller').onclick = () => setFont(fontSize - 2);
$('bigger').onclick = () => setFont(fontSize + 2);
setFont(fontSize);
$('speed').value = localStorage.getItem('saathi.speed') || '0.9';
$('speed').onchange = () => { localStorage.setItem('saathi.speed', $('speed').value); speak('ఈ వేగం సరిపోతుందా?'); };

const row = (text) => Object.assign(document.createElement('p'), { textContent: text });
const head = (text) => Object.assign(document.createElement('h3'), { textContent: text });
$('phone').append(head('Inbox'), ...MESSAGES.map((m) => row(`${m.app} · ${m.from}: ${m.text}`)),
  head('Contacts'), ...CONTACTS.map((c) => row(`${c.name} — ${c.phone}`)));

function notes() {
  $('notes').textContent = [
    llmOn ? 'AI: on (general questions and live explanations use the LLM).'
      : 'AI key not set: general questions are off, explanations are pre-written. Messages, calls and reminders work.',
    SR ? '' : 'Voice input is not available in this browser (use Chrome or Edge). Typing and the buttons work.',
    !synth ? 'Speech output is not available in this browser.'
      : teVoice() ? '' : 'No Telugu voice found on this device, so replies may be silent. All replies are shown as text.',
  ].filter(Boolean).join('\n');
}
if (synth) synth.onvoiceschanged = notes;
fetch('/api/status').then((r) => r.json()).then((s) => { llmOn = !!s.llm; }).catch(() => {}).finally(notes);

$('reply').textContent = GREETING;
setMode('idle');
saveReminders();
