// ─────────────────────────────────────────────────────────────
//  Quick fill — turns plain English into availability rules.
//
//    "every sunday 5-7pm and weekdays 6-9pm"
//    "weekday evenings except friday"
//    "mon-thu after 6, weekends any time, busy sat 2-4pm"
//    "tomorrow morning and dec 23 from 2pm"
//
//  Runs entirely in the browser — no AI service, no cost.
// ─────────────────────────────────────────────────────────────

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const DAY_RE = 'mon(?:day)?s?|tue(?:s(?:day)?)?s?|wed(?:s|nesday)?s?|thu(?:r(?:s(?:day)?)?)?s?|fri(?:day)?s?|sat(?:urday)?s?|sun(?:day)?s?';
const MONTH_RE = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const T = '(?:noon|midday|midnight|\\d{1,2}(?:[:.]\\d{2})?\\s*(?:a\\.?m\\.?|p\\.?m\\.?|am|pm|a|p|h|hrs)?)(?![\\w])';
const SEP = '\\s*(?:-|–|—|to|till|til|until|through|thru)\\s*';

const dayIndex = (w) => ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(w.toLowerCase().slice(0, 3));

const PARTS = {
  'early morning': [360, 540], 'late morning': [600, 720], morning: [480, 720],
  'early afternoon': [720, 900], 'late afternoon': [900, 1080], afternoon: [720, 1020],
  'early evening': [1020, 1140], 'late evening': [1200, 1440], evening: [1020, 1260],
  'late night': [1260, 1440], night: [1140, 1380], tonight: [1080, 1380],
  lunchtime: [720, 840], lunch: [720, 840], brunch: [600, 780], breakfast: [420, 540], dinner: [1080, 1260],
  'after work': [1080, 1320], 'after school': [900, 1080],
  'working hours': [540, 1020], 'work hours': [540, 1020], 'business hours': [540, 1020], 'office hours': [540, 1020],
  'all day': [0, 1440], 'whole day': [0, 1440], 'full day': [0, 1440], 'any time': [0, 1440], anytime: [0, 1440], whenever: [0, 1440], 'all the time': [0, 1440],
};
const PART_RE = Object.keys(PARTS).sort((a, b) => b.length - a.length).map((k) => k.replace(' ', '\\s+')).join('|');

const FILLER = new Set(('i im i\'m am is are be free available availability avail ok okay fine can could do on at in the every each all and or also plus '
  + 'from a an my me usually generally mostly most normally often any of for to pretty much only just between time times with around about roughly ish '
  + 'should would will probably likely good works work best prefer preferably then too as well week weeks this next s pm am hours hour '
  + 'except but not other than apart excluding unavailable busy cant can\'t cannot').split(' '));

/* ───────── time atoms ───────── */
function atom(str) {
  const s = str.toLowerCase().replace(/\s+/g, '');
  if (s === 'noon' || s === 'midday') return { min: 720, fixed: true };
  if (s === 'midnight') return { min: 0, fixed: true, midnight: true };
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?(a\.?m\.?|p\.?m\.?|am|pm|a|p|h|hrs)?$/);
  if (!m) return null;
  let h = +m[1];
  const mm = +(m[2] || 0);
  if (h > 24 || mm > 59) return null;
  const mer = m[3] ? (m[3][0] === 'a' ? 'am' : m[3][0] === 'p' ? 'pm' : 'h') : null;
  const h24 = mer === 'h' || h > 12 || (m[1].length === 2 && m[1][0] === '0') || h === 0;
  if (mer === 'am' || mer === 'pm') {
    if (h > 12) return null;
    h = (h % 12) + (mer === 'pm' ? 12 : 0);
    return { min: h * 60 + mm, fixed: true };
  }
  if (h24) return { min: (h % 24) * 60 + mm, fixed: true, h24: true };
  return { h, mm, fixed: false }; // ambiguous 1–12
}
const cands = (a) => (a.fixed ? [a.min] : [(a.h % 12) * 60 + a.mm, ((a.h % 12) + 12) * 60 + a.mm]);
// A lone ambiguous hour: 7–11 → morning, 12 → noon, 1–6 → afternoon/evening
const guessStart = (a) => (a.fixed ? a.min : a.h === 12 ? 720 + a.mm : a.h >= 7 ? a.h * 60 + a.mm : (a.h + 12) * 60 + a.mm);

function resolveRange(a, b) {
  let s, e;
  if (a.fixed && b.fixed) { s = a.min; e = b.min; }
  else if (b.fixed) { e = b.min || 1440; const c = cands(a).filter((x) => x < e); s = c.length ? Math.max(...c) : cands(a)[0]; }
  else if (a.fixed) { s = a.min; const c = cands(b).filter((x) => x > s); e = c.length ? Math.min(...c) : cands(b)[1]; }
  else { s = guessStart(a); const c = cands(b).filter((x) => x > s); e = c.length ? Math.min(...c) : cands(b)[1]; }
  if (e === 0 || (b.midnight)) e = 1440;
  if (e <= s) e = Math.min(1440, e + 720 > s ? e + 720 : 1440);
  return [s, Math.min(e, 1440)];
}

/* ───────── tokenizer ───────── */
function makePatterns(today) {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dateOf = (mon, day) => {
    let d = new Date(t0.getFullYear(), mon, day);
    if (d.getMonth() !== mon) return null;
    if (d < new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - 14)) d = new Date(t0.getFullYear() + 1, mon, day);
    return ymd(d);
  };
  const plusDays = (n) => ymd(new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + n));
  const mi = (w) => MONTHS.indexOf(w.toLowerCase().slice(0, 3));

  return [
    // ── specific dates ──
    { re: new RegExp(`(?:the\\s+)?(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'iy'), f: (m) => ({ kind: 'days', dates: [dateOf(mi(m[1]), +m[2])].filter(Boolean) }) },
    { re: new RegExp(`(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_RE})\\b\\.?`, 'iy'), f: (m) => ({ kind: 'days', dates: [dateOf(mi(m[2]), +m[1])].filter(Boolean) }) },
    { re: /tonight\b/iy, f: () => [{ kind: 'days', dates: [plusDays(0)], implied: PARTS.tonight }] },
    { re: /today\b/iy, f: () => ({ kind: 'days', dates: [plusDays(0)] }) },
    { re: /(?:tomorrow|tmr|tmrw|tmw)\b/iy, f: () => ({ kind: 'days', dates: [plusDays(1)] }) },
    { re: /(?:the\s+)?day\s+after\s+tomorrow\b/iy, f: () => ({ kind: 'days', dates: [plusDays(2)] }) },

    // ── time ranges ──
    { re: new RegExp(`between\\s+(${T})\\s*(?:and|&|-|–|to)\\s*(${T})`, 'iy'), f: (m) => rangeTok(m[1], m[2]) },
    { re: new RegExp(`(?:from\\s+)?(${T})${SEP}(${T})`, 'iy'), f: (m) => rangeTok(m[1], m[2]) },
    { re: new RegExp(`(?:any\\s*time\\s+|anytime\\s+)?(?:before|until|till|til|by|up\\s+to)\\s+(${T})`, 'iy'), f: (m) => { const a = atom(m[1]); return a && { kind: 'time', ranges: [[0, a.fixed ? (a.min || 1440) : guessStart(a)]] }; } },
    { re: new RegExp(`(?:any\\s*time\\s+|anytime\\s+)?(?:after|from|since|past|starting(?:\\s+(?:at|from))?|onwards?\\s+from)\\s+(${T})(?:\\s+on(?:wards?)?)?`, 'iy'), f: (m) => { const a = atom(m[1]); return a && { kind: 'time', ranges: [[a.fixed ? a.min : guessStart(a), 1440]] }; } },
    { re: new RegExp(`(?:at|around|about|~)\\s*(${T})`, 'iy'), f: (m) => { const a = atom(m[1]); if (!a) return null; const s = a.fixed ? a.min : guessStart(a); return { kind: 'time', ranges: [[s, Math.min(1440, s + 60)]] }; } },
    { re: /(\d{1,2}(?:[:.]\d{2})?\s*(?:a\.?m\.?|p\.?m\.?|am|pm))(?![\w])(?:\s+on(?:wards?)?)?/iy, f: (m) => { const a = atom(m[1]); if (!a) return null; return /on(?:wards?)?$/i.test(m[0]) ? { kind: 'time', ranges: [[a.min, 1440]] } : { kind: 'time', ranges: [[a.min, Math.min(1440, a.min + 60)]] }; } },
    { re: new RegExp(`(?:in\\s+the\\s+|during\\s+(?:the\\s+)?)?(${PART_RE})s?\\b`, 'iy'), f: (m) => ({ kind: 'time', ranges: [PARTS[m[1].toLowerCase().replace(/\s+/g, ' ')]] }) },

    // ── days of the week ──
    { re: new RegExp(`(${DAY_RE})\\s*(?:-|–|—|to|through|thru|till|until)\\s*(${DAY_RE})\\b`, 'iy'), f: (m) => {
      const a = dayIndex(m[1]), b = dayIndex(m[2]); const out = [];
      for (let i = a; ; i = (i + 1) % 7) { out.push(i); if (i === b) break; }
      return { kind: 'days', days: out };
    } },
    { re: /(?:week\s*-?\s*nights?)\b/iy, f: () => ({ kind: 'days', days: [0, 1, 2, 3, 4], implied: PARTS.evening }) },
    { re: /(?:week\s*-?\s*days?|work\s*-?\s*days?|working\s+days|business\s+days)\b/iy, f: () => ({ kind: 'days', days: [0, 1, 2, 3, 4] }) },
    { re: /(?:(?:the\s+|this\s+|every\s+)?week\s*-?\s*ends?)\b/iy, f: () => ({ kind: 'days', days: [5, 6] }) },
    { re: /(?:every\s*day|everyday|daily|all\s+week|any\s+day|all\s+days|each\s+day|7\s+days(?:\s+a\s+week)?)\b/iy, f: () => ({ kind: 'days', days: ALL_DAYS.slice() }) },
    { re: new RegExp(`(?:next\\s+|this\\s+|every\\s+|on\\s+)?(${DAY_RE})\\b`, 'iy'), f: (m) => ({ kind: 'days', days: [dayIndex(m[1])] }) },

    // ── negation ──
    { re: /(?:except(?:\s+for|\s+on)?|excluding|but\s+not|other\s+than|apart\s+from|not\s+on|not|never|busy(?:\s+on)?|unavailable(?:\s+on)?|can'?t\s+do|can'?t|cannot)\b/iy, f: () => ({ kind: 'neg' }) },
  ];
}

function rangeTok(x, y) {
  const a = atom(x), b = atom(y);
  if (!a || !b) return null;
  return { kind: 'time', ranges: [resolveRange(a, b)] };
}

/* ───────── typo tolerance ("sundya" → "sunday") ───────── */
const VOCAB = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'mondays', 'tuesdays', 'wednesdays', 'thursdays', 'fridays', 'saturdays', 'sundays',
  'weekday', 'weekdays', 'weekend', 'weekends', 'weeknight', 'weeknights', 'everyday',
  'morning', 'mornings', 'afternoon', 'afternoons', 'evening', 'evenings', 'night', 'nights',
  'tonight', 'today', 'tomorrow', 'lunchtime', 'lunchtimes', 'anytime', 'except', 'between', 'after', 'before', 'until',
  'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
function autocorrect(text) {
  const fixes = [];
  const out = text.replace(/[a-z]{4,}/gi, (w) => {
    const lw = w.toLowerCase();
    if (VOCAB.includes(lw) || FILLER.has(lw)) return w;
    let best = null, bd = 9;
    for (const v of VOCAB) { const dd = lev(lw, v); if (dd < bd) { bd = dd; best = v; } }
    if (best && (bd === 1 || (bd === 2 && lw.length >= 7))) { fixes.push([w, best]); return best; }
    return w;
  });
  return { text: out, fixes };
}

function tokenize(text, today) {
  const pats = makePatterns(today);
  const src = text.replace(/[’‘]/g, "'");
  const tokens = [];
  const unknown = [];
  let i = 0;
  while (i < src.length) {
    const ws = /[\s,;.!?()/+&]+|\band\b|\bor\b|\balso\b|\bplus\b|\bthen\b/iy;
    ws.lastIndex = i;
    const w = ws.exec(src);
    if (w && w[0].length) { if (/and|or|also|plus|then|[,;+&]/i.test(w[0])) tokens.push({ kind: 'sep' }); i += w[0].length; continue; }
    let hit = null;
    for (const p of pats) {
      p.re.lastIndex = i;
      const m = p.re.exec(src);
      if (m && m[0].length) {
        const before = i === 0 || /[^a-z0-9]/i.test(src[i - 1]);
        if (!before) continue;
        const r = p.f(m);
        if (r) { hit = { len: m[0].length, toks: Array.isArray(r) ? r : [r] }; break; }
      }
    }
    if (hit) { tokens.push(...hit.toks); i += hit.len; continue; }
    const word = /[^\s,;.!?()/+&]+/y;
    word.lastIndex = i;
    const wm = word.exec(src);
    const wd = wm ? wm[0] : src[i];
    if (!FILLER.has(wd.toLowerCase().replace(/[^a-z']/g, '')) && /[a-z0-9]/i.test(wd)) unknown.push(wd);
    i += wd.length;
  }
  return { tokens, unknown };
}

/* ───────── grouping tokens into rules ───────── */
function group(tokens) {
  const rules = [];
  const fresh = () => ({ days: null, dates: null, times: [], exclude: [], busy: false, first: null, implied: null });
  let cur = fresh();
  let last = null;
  let pendingNeg = false;
  const has = (c) => c.days || c.dates || c.times.length;
  const hasDays = (c) => c.days || c.dates;
  const flush = () => { if (has(cur)) rules.push(cur); cur = fresh(); last = null; };
  const sig = tokens.filter((t) => t.kind !== 'sep');

  for (let k = 0; k < sig.length; k++) {
    const t = sig[k];
    if (t.kind === 'neg') {
      const nx = sig[k + 1];
      if (nx && nx.kind !== 'neg') pendingNeg = true;
      else if (has(cur)) cur.busy = true;
      else if (rules.length) rules[rules.length - 1].busy = true;
      continue;
    }
    if (pendingNeg) {
      pendingNeg = false;
      const nx = sig[k + 1];
      if (t.kind === 'days' && t.days && (!nx || nx.kind !== 'time')) {
        const target = has(cur) ? cur : rules[rules.length - 1];
        if (target) { target.exclude.push(...t.days); continue; }
      }
      flush();
      cur.busy = true;
    }
    if (t.kind === 'days') {
      if (hasDays(cur) && cur.times.length && cur.first === 'days' && last === 'time') flush();
      if (hasDays(cur) && last === 'days') {
        if (t.days) cur.days = [...new Set([...(cur.days || []), ...t.days])];
        if (t.dates) cur.dates = [...new Set([...(cur.dates || []), ...t.dates])];
      } else if (hasDays(cur)) {
        flush();
        cur.days = t.days || null; cur.dates = t.dates || null;
      } else {
        cur.days = t.days || null; cur.dates = t.dates || null;
      }
      if (t.implied) cur.implied = t.implied;
      cur.first ||= 'days';
      last = 'days';
    } else if (t.kind === 'time') {
      if (hasDays(cur) && cur.times.length && cur.first === 'times' && last === 'days') flush();
      cur.times.push(...t.ranges);
      cur.first ||= 'times';
      last = 'time';
    }
  }
  flush();
  return rules;
}

/* ───────── public API ───────── */

// → { rules: [{ days:[0-6]|null, dates:[ymd]|null, start, end, busy }], unknown: [words] }
export function parseAvailability(text, { today = new Date() } = {}) {
  if (!text || !text.trim()) return { rules: [], unknown: [], fixes: [] };
  const ac = autocorrect(text);
  const { tokens, unknown } = tokenize(ac.text, today);
  const groups = group(tokens);
  const rules = [];
  let prev = null;
  for (const g of groups) {
    let days = g.days, dates = g.dates;
    if (!days && !dates && g.busy && prev) { days = prev.days; dates = prev.dates; }
    if (g.exclude.length) {
      if (dates) dates = dates.filter((d) => !g.exclude.includes((new Date(d + 'T12:00').getDay() + 6) % 7));
      else days = (days || ALL_DAYS).filter((d) => !g.exclude.includes(d));
    }
    const times = g.times.length ? g.times : [g.implied || [0, 1440]];
    for (const [start, end] of times) {
      if (end > start) rules.push({ days: dates ? null : (days ? [...days].sort((a, b) => a - b) : null), dates: dates || null, start, end, busy: g.busy });
    }
    if (!g.busy) prev = { days, dates };
  }
  return { rules, unknown, fixes: ac.fixes };
}

// cols: [{ wd: 0-6 (Mon=0), date: 'YYYY-MM-DD' | null }]
// → { add: Set<slotIndex>, remove: Set<slotIndex> }
export function rulesToSlots(rules, { cols, rows, start_min, slot_min }) {
  const add = new Set(), remove = new Set();
  for (const r of rules) {
    const target = r.busy ? remove : add;
    cols.forEach((col, c) => {
      const dayOk = r.dates
        ? r.dates.some((d) => (col.date ? d === col.date : (new Date(d + 'T12:00').getDay() + 6) % 7 === col.wd))
        : (!r.days || r.days.includes(col.wd));
      if (!dayOk) return;
      for (let row = 0; row < rows; row++) {
        const s = start_min + row * slot_min;
        if (s >= r.start && s + slot_min <= r.end) target.add(c * rows + row);
      }
    });
  }
  return { add, remove };
}

export function describeDays(r) {
  if (r.dates) {
    return r.dates.map((d) => new Date(d + 'T12:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })).join(', ');
  }
  const d = r.days;
  if (!d || d.length === 7) return 'Every day';
  const key = d.join(',');
  if (key === '0,1,2,3,4') return 'Weekdays';
  if (key === '5,6') return 'Weekends';
  const contiguous = d.length >= 3 && d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  return contiguous ? `${DAY_NAMES[d[0]]}–${DAY_NAMES[d[d.length - 1]]}` : d.map((x) => DAY_NAMES[x]).join(', ');
}

export const EXAMPLES = [
  'Every Sunday 5–7pm and weekdays 6–9pm',
  'Weekday evenings except Friday',
  'Weekends any time',
  'Mon–Thu after 6, busy Wed 7–8pm',
  'Lunchtimes on weekdays',
  'Tomorrow morning',
];
