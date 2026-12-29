// What SignNod can do by itself, on this device. think() turns words into a job, or gives null when it's not one of ours.
// No AI here, on purpose: the same words always do the same thing.

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');

// “twenty five” becomes 25. “seven thirty” stays two numbers, because it's a time.
export function digits(text) {
  const out = [];
  for (const raw of text.split(/\s+/)) {
    const [, word, tail] = raw.match(/^(.*?)([,.?!]*)$/);
    const w = word.toLowerCase();
    const pair = w.split('-');
    const last = out.at(-1);
    if (pair.length === 2 && TENS.includes(pair[0]) && ONES.indexOf(pair[1]) > 0) out.push({ n: (TENS.indexOf(pair[0]) + 2) * 10 + ONES.indexOf(pair[1]), tail });
    else if (ONES.includes(w)) {
      const n = ONES.indexOf(w);
      if ((last?.ten && n < 10 || last?.big) && !last.tail && n > 0) { last.n += n; last.ten = last.big = false; last.tail = tail; } else out.push({ n, tail });
    } else if (TENS.includes(w) && last?.big && !last.tail) { last.n += (TENS.indexOf(w) + 2) * 10; last.big = false; last.ten = true; last.tail = tail; }
    else if (TENS.includes(w)) out.push({ n: (TENS.indexOf(w) + 2) * 10, ten: true, tail });
    else if (w === 'hundred' && last?.n > 0 && !last.tail) { last.n *= 100; last.ten = false; last.big = true; last.tail = tail; }
    else if (w === 'thousand' && last?.n > 0 && !last.tail) { last.n *= 1000; last.ten = false; last.big = true; last.tail = tail; }
    else out.push({ word, tail });
  }
  return out.map((o) => (o.word ?? o.n) + o.tail).join(' ');
}

const clean = (text) => digits(text.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()).toLowerCase()
  .replace(/^((hey|hi|hello|ok|okay|fine|so|and|alexa|google(?= (what|how|who|set|is|where|when))|siri|signnod|i'm curious)[,.]? )+/, '').replace(/^((please|can you|could you|will you|would you|(would|do) you mind|i want you to|i want to|i'd like to|i would like to|go ahead and)( please)? )+/, '')
  .replace(/[.!?]+$/, '').replace(/,? (please|thanks|thank you)$/, '').trim();
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// The person's own capital letters: “mom” becomes “Mom” again.
let said = '';
const own = (x) => { const i = said.toLowerCase().indexOf(x); return i < 0 ? x : said.slice(i, i + x.length); };
const some = (n, thing) => `${n} ${thing}${n === 1 ? '' : 's'}`;
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

// ---------- Time ----------

function seconds(t) {
  const s = t.replace(/\bhalf an? hour\b/g, '30 minutes').replace(/\b(an?|1) hour and a half\b/g, '90 minutes').replace(/\bhalf a minute\b/g, '30 seconds')
    .replace(/\b(\d+) and a half\b/g, '$1.5').replace(/\ban? (hour|minute|second)\b/g, '1 $1');
  let all = 0;
  for (const [, n, unit] of s.matchAll(/(\d+(?:\.\d+)?)[ -]?(h|m|s)(?:ours?|rs?|inutes?|ins?|econds?|ecs?)?\b/g)) all += n * { h: 3600, m: 60, s: 1 }[unit];
  return Math.round(all);
}
export function spoken(secs) {
  secs = Math.max(0, Math.round(secs));
  const h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60;
  return and([h && some(h, 'hour'), m && some(m, 'minute'), s && !h && some(s, 'second')].filter(Boolean)) || '0 seconds';
}
export const clock = (when, zone) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', ...(zone && { timeZone: zone }) }).format(when);

// The next time a clock shows this. Without morning or evening, it's whichever comes first.
function moment(t, now, { tomorrow, nudge }) {
  const m = t.replace(/\bnoon\b/, '12 pm').replace(/\bmidnight\b/, '12 am').match(/\b(\d{1,2})(?:(?::| )(\d\d))? ?(am|pm|a\.m|p\.m)?\b\.?(.*)/);
  if (!m) return null;
  let h = +m[1];
  const min = +(m[2] || 0);
  if (h > 23 || min > 59) return null;
  const half = m[3]?.[0] || (/\bmorning\b/.test(t) ? 'a' : /\b(afternoon|evening|night|tonight)\b/.test(t) ? 'p' : '');
  if (half && h <= 12) h = h % 12 + (half === 'p' ? 12 : 0);
  const at = new Date(now);
  at.setHours(h, min, 0, 0);
  if (tomorrow) at.setDate(at.getDate() + 1);
  // Nobody wants a reminder at 3 at night, unless they say so.
  if (nudge && !half && h > 0 && h < 7) at.setHours(h + 12, min);
  while (at <= now) at.setTime(at.getTime() + (half || h > 12 || h === 0 ? 24 : 12) * 3600000);
  return at;
}

function reminders(t, now) {
  if (/\b(every|daily|weekdays|weekly)\b/.test(t)) return null; // these need a page that never closes
  if (/\b(timers?|alarms?|reminders?)\b/.test(t)) {
    if (/^(cancel|stop|delete|remove|clear|turn off|end|dismiss)\b/.test(t)) return { do: 'cancel' };
    if (/\b(how (much|long)|left|check|show|what|when|see|status|do i have)\b/.test(t) && !/^(set|start|make|create|add)\b/.test(t)) return { do: 'timers' };
  }
  const nudge = t.match(/^(?:set (?:a|the) )?(?:remind(?:er)?(?: me)?|alert me)(?: for me)? (.+)$/);
  const wakes = /^wake me( up)?\b/.test(t);
  const timer = /^((set|start|make|create|add|begin|do|run)\b.*)?\btimer\b/.test(t) || /^\d+[ -](minute|second|hour)s? timer\b/.test(t);
  const alarm = /^((set|make|create|add|start)\b.*)?\balarm\b/.test(t);
  if (!nudge && !wakes && !timer && !alarm) return null;
  if (nudge && / when /.test(t)) return null;
  if (nudge && !/^(to|about|that|in|at|tomorrow|tonight)\b/.test(nudge[1])) return null;
  if (/\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(week|month)s?\b/.test(t)) return null;
  // What it's for: “Remind me to call Mom at 5.”
  let name = '';
  if (nudge) name = nudge[1].replace(/\b(in|for) (about )?(an?|half an?|[\d.]+)( and a half)? ?(hours?|minutes?|mins?|seconds?)( and [\d.]+ (minutes?|seconds?)| and a half)?\b/, ' ').replace(/\b(at|by) (noon|midnight|\d{1,2}(?:[: ]\d\d)?)\b( ?(am|pm|a\.m\.?|p\.m\.?|o'clock))?( (in the|at) (morning|afternoon|evening|night))?/, ' ')
    .replace(/\b(tomorrow|tonight|today|this (morning|afternoon|evening))\b/g, ' ').replace(/\s+/g, ' ').replace(/^[ ,]*(to|about|that)? ?/, '').replace(/[ ,]+$/, '').trim();
  else name = t.match(/\b(?:timer|alarm)\b.*? (?:for|called|named) (?!an?\b|half|about|\d|noon|tomorrow|tonight|midnight|the (morning|evening))([a-z ]+?)(?: (?:for|at) .*)?$/)?.[2] || t.match(/\b(\w+) timer\b/)?.[1]?.replace(/^(a|an|the|my|set|start|new|another|minutes?|seconds?|hours?|make|create|add|begin|do|run|1|2)$/, '') || '';
  if (/^\d/.test(name)) name = '';
  const secs = seconds(t);
  if (secs) return secs > 86400 ? null : { do: 'timer', secs, name: own(name), kind: nudge ? 'reminder' : 'timer' };
  if (timer) return { do: 'ask', text: 'For how long?' };
  const at = moment(t.replace(/^.*?\b(at|for|by|alarm|me up)\b(?=[^a-z]*(\d|noon|midnight))/, ''), now, { tomorrow: /\btomorrow\b/.test(t), nudge: !!nudge });
  if (at) return { do: 'alarm', at: at.getTime(), name: own(name), kind: nudge ? 'reminder' : 'alarm' };
  return { do: 'ask', text: 'For what time?' };
}

// ---------- Weather ----------

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WHEN = `(?:right now|now|today|tonight|tomorrow(?: (?:morning|night|evening|afternoon))?|outside|like|(?:for |on )?(?:this |next )?(?:${DAYS.join('|')}|week(?:end)?)|for (?:today|tomorrow)|this (?:morning|afternoon|evening)|in the (?:morning|afternoon|evening)|at night)`;
function place(t) {
  const end = t.replace(new RegExp(`(?:[ ,]+${WHEN})+$`), '');
  let found = end.match(/(?:\b(?:in|at|for|near)|,) (?!the (?:morning|evening|afternoon|week|next)|my\b|\d)((?:[\p{L}.'-]+[ ,]*){1,5})$/u)?.[1].trim();
  found = found?.replace(new RegExp(`^${WHEN}(?: in)? `), '').replace(/ in /g, ', ');
  return found && !new RegExp(`^${WHEN}$`).test(found) && !/\b(weather|forecast)\b/.test(found) && !/^(here|me|outside|my area|the area|a \w+|celsius|fahrenheit)$/.test(found) ? own(found.replace(/^the city of /, '')) : '';
}
function weather(t) {
  const sky = /\b(rain|raining|rainy|snow|snowing|umbrella|sunny|cold|hot|warm|jacket|coat|windy|storm|sweater)\b/;
  const yes = /\b(weather|forecast)\b/.test(t) && !/\bcover|song\b/.test(t)
    || /^(is it|will it|is there|does it|do i need|should i (bring|wear|take))\b/.test(t) && sky.test(t)
    || /^how (hot|cold|warm) (is|will) it\b/.test(t)
    || /^(what('s| is| will)? )?(the )?(temperature|temp)( be| is it)?( (outside|today|tomorrow|tonight|now|right now|in|for|like)\b|$)/.test(t);
  if (!yes) return null;
  const day = /\btomorrow\b/.test(t) ? 'tomorrow' : DAYS.find((d) => t.includes(d)) || (/\bweekend\b/.test(t) ? 'saturday' : /\bweek\b/.test(t) ? 'week' : 'today');
  return { do: 'weather', day, place: place(t), about: /umbrella|rain/.test(t) ? 'rain' : /snow/.test(t) ? 'snow' : '' };
}

const SKY = [[0, 'clear and sunny'], [1, 'mostly sunny'], [2, 'partly cloudy'], [3, 'cloudy'], [48, 'foggy'], [57, 'light rain'], [61, 'light rain'], [65, 'rain'], [67, 'freezing rain'], [77, 'snow'], [82, 'rain showers'], [86, 'snow showers'], [99, 'thunderstorms']];
const sky = (code) => SKY.find(([most]) => code <= most)?.[1] || 'mixed weather';
// Which sky the screen shows.
const skyLook = (code) => (code <= 1 ? 'clear' : code === 2 ? 'day' : code <= 48 ? 'cloud' : [71, 73, 75, 77, 85, 86].includes(code) ? 'snow' : 'rain');
export const hourIn = (zone) => +new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: zone }).format(Date.now());
const getOnce = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(9000), referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(); return r.json(); };
// Most answers take a second. If one is slow, a second try starts and the first to finish wins. Kept for ten minutes.
const kept = new Map();
function getJson(url) {
  if (!kept.has(url)) {
    let done = false;
    const first = getOnce(url).finally(() => { done = true; });
    const second = Promise.race([new Promise((r) => setTimeout(r, 2500)), first.catch(() => {})]).then(() => (done ? first : getOnce(url)));
    const got = Promise.any([first, second]);
    got.catch(() => kept.delete(url));
    kept.set(url, got);
    setTimeout(() => kept.delete(url), 600000);
  }
  return kept.get(url);
}

const STATES = Object.fromEntries('al Alabama|ak Alaska|az Arizona|ar Arkansas|ca California|co Colorado|ct Connecticut|de Delaware|fl Florida|ga Georgia|hi Hawaii|id Idaho|il Illinois|in Indiana|ia Iowa|ks Kansas|ky Kentucky|la Louisiana|me Maine|md Maryland|ma Massachusetts|mi Michigan|mn Minnesota|ms Mississippi|mo Missouri|mt Montana|ne Nebraska|nv Nevada|nh New Hampshire|nj New Jersey|nm New Mexico|ny New York|nc North Carolina|nd North Dakota|oh Ohio|ok Oklahoma|or Oregon|pa Pennsylvania|ri Rhode Island|sc South Carolina|sd South Dakota|tn Tennessee|tx Texas|ut Utah|vt Vermont|va Virginia|wa Washington|wv West Virginia|wi Wisconsin|wy Wyoming|dc District of Columbia|uk United Kingdom|usa United States|us United States'.split('|').map((x) => [x.split(' ')[0], x.slice(x.indexOf(' ') + 1)]));
const NICK = { la: 'Los Angeles', nyc: 'New York', dc: 'Washington', 'washington dc': 'Washington', sf: 'San Francisco', philly: 'Philadelphia', vegas: 'Las Vegas', russia: 'Moscow', china: 'Beijing', brazil: 'Brasilia', canada: 'Ottawa', australia: 'Sydney', indonesia: 'Jakarta', 'the united states': 'Washington', 'united states': 'Washington', usa: 'Washington' };
export async function findPlace(name) {
  name = NICK[name.toLowerCase()] || name;
  // “Austin, Texas” is looked up as Austin, then the one in Texas is picked.
  let [first, ...rest] = name.split(',').map((p) => p.trim()).filter(Boolean);
  const state = (x) => { const full = STATES[x?.toLowerCase()] || x; return Object.values(STATES).slice(0, 50).find((n) => n.toLowerCase() === full?.toLowerCase()); };
  if (rest.length && state(first) && !state(rest[0])) [first, rest] = [rest[0], [first]]; // “California, Sacramento”
  // A whole state is too big for one forecast. New York and Washington are cities too.
  if (!rest.length && state(first) && !/^(new york|washington)$/i.test(first)) return { which: state(first) };
  if (rest.length) first = NICK[first?.toLowerCase()] || first;
  const list = async (q) => (await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=en&format=json`)).results?.filter((g) => g.timezone) || [];
  let got = await list(first || name), part = (rest[0] || '').toLowerCase();
  if (!got.length && !part) { // “Austin Texas”, without the comma
    const w = first.split(' ');
    for (let n = w.length - 1; n > 0 && !got.length; n--) { got = await list(w.slice(0, n).join(' ')); part = w.slice(n).join(' ').toLowerCase(); }
  }
  part = (STATES[part] || part).toLowerCase();
  const p = got.find((g) => part && [g.admin1, g.country, g.country_code].some((x) => x?.toLowerCase().startsWith(part))) || got[0];
  return p ? { name: p.name, lat: p.latitude, lon: p.longitude, zone: p.timezone, us: p.country_code === 'US', region: p.country_code === 'US' ? p.admin1 : p.country } : null;
}
const skyFor = (at) => getJson(`https://api.open-meteo.com/v1/forecast?latitude=${at.lat}&longitude=${at.lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=${at.us ? 'fahrenheit' : 'celsius'}&timezone=auto&forecast_days=7`);
export const early = (at) => { skyFor(at).catch(() => {}); };
export async function forecast({ day, about }, at) {
  const f = await skyFor(at);
  const d = f.daily, names = d.time.map((x) => DAYS[new Date(`${x}T12:00Z`).getUTCDay()]);
  const deg = (n) => `${Math.round(n)}°`;
  if (day === 'week') return { sky: skyLook(d.weather_code[0]), text: `This week in ${at.name}: ${and(names.slice(0, 5).map((n, i) => `${i ? cap(n) : 'today'} ${sky(d.weather_code[i])}, ${deg(d.temperature_2m_max[i])}`))}.` };
  const i = day === 'today' ? 0 : day === 'tomorrow' ? 1 : Math.max(names.indexOf(day), 0);
  const when = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : cap(names[i]);
  const wet = d.precipitation_probability_max[i], code = d.weather_code[i];
  const snowy = [71, 73, 75, 77, 85, 86].includes(code);
  const first = about === 'rain' && !snowy ? (wet >= 50 ? 'Yes, it will probably rain. ' : wet >= 25 ? 'Maybe. There is a small chance of rain. ' : 'No rain expected. ') : about === 'snow' ? (snowy ? 'Yes, snow is expected. ' : 'No snow expected. ') : '';
  const now = i === 0 ? ` It is ${deg(f.current.temperature_2m)} now.` : '';
  const tip = !about && wet >= 50 && !snowy ? ' Take an umbrella.' : '';
  const high = deg(d.temperature_2m_max[i]), low = deg(d.temperature_2m_min[i]);
  return {
    text: `${first}${when} in ${at.name}: ${sky(code)}, high ${high}, low ${low}.${now}${tip}`,
    sky: skyLook(code),
    figure: { over: `${when} in ${at.name}`, big: high, under: `${first}${cap(sky(code))}, with a low of ${low}.${now}${tip}` },
  };
}

// ---------- Sums and units ----------

const round = (n) => new Intl.NumberFormat('en-US', { ...(Math.abs(n) < 1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 2 }) }).format(n);
function sum(t) {
  const s = t.replace(/^(what('s| is)|how much is|calculate|work out|what does)\s+/, '').replace(/ (equal|equals)$/, '').replace(/(\d),(\d{3})/g, '$1$2').replace(/\$/g, '');
  const n = '(-?\\d+(?:\\.\\d+)?)';
  let m = s.match(new RegExp(`^(?:an? )?${n} ?(?:%|percent) (?:of|tip (?:on|for)) (?:an? )?${n}( dollars?| dollar bill)?$`));
  if (m) return { a: `${round(m[1])}% of ${round(m[2])}`, n: m[1] * m[2] / 100 };
  m = s.match(new RegExp(`^(?:the )?square root of ${n}$`));
  if (m) return m[1] < 0 ? null : { a: `The square root of ${round(m[1])}`, n: Math.sqrt(m[1]) };
  const p = s.replace(/\bplus\b|\badded to\b/g, '+').replace(/\bminus\b/g, '-').replace(/\btimes\b|\bmultiplied by\b|(?<=\d) ?x ?(?=\d)|[×*]/g, '*').replace(/\bdivided by\b|÷/g, '/');
  if (!/^-?\d+(\.\d+)?( ?[+\-*/] ?\d+(\.\d+)?)+$/.test(p)) return null;
  const parts = p.match(/^-?\d+(?:\.\d+)?|[+\-*/]|\d+(?:\.\d+)?/g);
  const nums = [+parts[0]], ops = [];
  for (let i = 1; i < parts.length; i += 2) {
    const v = +parts[i + 1];
    if (parts[i] === '*') nums.push(nums.pop() * v);
    else if (parts[i] === '/') { if (!v) return { a: 'Nothing can be divided by zero', n: null }; nums.push(nums.pop() / v); }
    else { ops.push(parts[i]); nums.push(v); }
  }
  return { a: parts.map((x) => ({ '+': 'plus', '-': 'minus', '*': 'times', '/': 'divided by' })[x] || round(+x)).join(' '), n: nums.reduce((x, y, i) => (ops[i - 1] === '-' ? x - y : x + y)) };
}
// Each unit in millilitres, metres, grams or seconds. Cups and gallons are American.
const UNITS = {
  teaspoon: ['v', 4.92892], tablespoon: ['v', 14.7868], 'fluid ounce': ['v', 29.5735], cup: ['v', 236.588], pint: ['v', 473.176], quart: ['v', 946.353], gallon: ['v', 3785.41], milliliter: ['v', 1], liter: ['v', 1000],
  inch: ['l', 0.0254], foot: ['l', 0.3048], yard: ['l', 0.9144], mile: ['l', 1609.344], centimeter: ['l', 0.01], meter: ['l', 1], kilometer: ['l', 1000], millimeter: ['l', 0.001],
  ounce: ['w', 28.3495], pound: ['w', 453.592], gram: ['w', 1], kilogram: ['w', 1000], ton: ['w', 907185],
  second: ['t', 1], minute: ['t', 60], hour: ['t', 3600], day: ['t', 86400], week: ['t', 604800], fahrenheit: ['f'], celsius: ['c'],
};
const SHORT = { feet: 'foot', inches: 'inch', ft: 'foot', lb: 'pound', lbs: 'pound', kg: 'kilogram', kilo: 'kilogram', kilos: 'kilogram', km: 'kilometer', cm: 'centimeter', mm: 'millimeter', ml: 'milliliter', oz: 'ounce', tsp: 'teaspoon', tbsp: 'tablespoon', f: 'fahrenheit', c: 'celsius' };
const unit = (w) => { w = w.replace(/^degrees? /, '').replace(/metre/, 'meter').replace(/litre/, 'liter'); const k = SHORT[w] || w.replace(/s$/, ''); return UNITS[k] ? k : w === 'celsius' ? w : ''; };
const many = (n, k) => (/^[fc]/.test(k) && UNITS[k].length === 1 ? `degrees ${cap(k)}` : Math.abs(n) === 1 ? k : { foot: 'feet', inch: 'inches' }[k] || `${k}s`);
function convert(t) {
  const u = '((?:degrees? )?(?:fluid )?[a-z]+)', n = '(an?|\\d+(?:\\.\\d+)?)';
  const m = t.match(new RegExp(`^how many ${u} (?:are |is |are there |make |does it take to make )?(?:in )?${n} ${u}(?: have)?$`));
  const k = m ? null : t.match(new RegExp(`^(?:convert |what(?:'s| is) |how much is )?${n} ${u} (?:in|to|into) ${u}$`));
  if (!m && !k) return null;
  const [amount, from, to] = m ? [m[2], unit(m[3]), unit(m[1])] : [k[1], unit(k[2]), unit(k[3])];
  if (!from || !to || from === to) return null;
  const x = /^a/.test(amount) ? 1 : +amount, [kind, f] = UNITS[from], [other, g] = UNITS[to];
  let y;
  if (kind === 'f' && other === 'c') y = (x - 32) * 5 / 9; else if (kind === 'c' && other === 'f') y = x * 9 / 5 + 32;
  else if (kind === other) y = x * f / g; else return null;
  return { a: `${round(x)} ${many(x, from)}`, n: y, unit: many(+y.toFixed(2), to) };
}

// ---------- Lists ----------

const LIST = "(?:(?:to|on|onto|in|into|from|off|off of) )?(?:my |the |our |a )?(shopping |grocery |groceries |to-?do |to do )?list";
const things = (t) => t.replace(/\b(mac|macaroni|peanut butter|salt|fish|bread) and (cheese|jelly|pepper|chips|butter)\b/g, '$1 & $2').split(/\s*,\s*(?:and )?|\s+and\s+/).map((x) => x.replace(/^(some|an?|the|more)\s+/, '').replace(' & ', ' and ').trim()).filter(Boolean);
function lists(t) {
  const which = (w) => (/to.?do/.test(w || '') ? 'to-do' : 'shopping');
  let m = t.match(new RegExp(`^(?:add|put|write|include) (.+?) ${LIST}$`));
  if (m && !/^(an?|the|my) (item|thing|list)$/.test(m[1])) return { do: 'add', list: which(m[2]), items: things(m[1]).map(own) };
  m = t.match(new RegExp(`^(?:remove|delete|take|cross|check) (.+?) ${LIST}$`));
  if (m && !/^(my|the|everything|all)$/.test(m[1])) return { do: 'remove', list: which(m[2]), items: things(m[1]).map(own) };
  m = t.match(new RegExp(`^(?:clear|empty|delete|erase|remove everything|remove all) ${LIST}$`));
  if (m) return { do: 'clear', list: which(m[1]) };
  m = t.match(new RegExp(`^(?:what(?:'s| is)(?: there)?(?: on| in)?|show(?: me)?|read(?: me)?|open|check|tell me|see|view) (?:what's )?${LIST}$`));
  return m ? { do: 'list', list: which(m[1]) } : null;
}

// ---------- Things one tap opens ----------

const PLACES = 'restaurants?|pharmac(?:y|ies)|drug ?stores?|stores?|shops?|supermarkets?|cafes?|coffee(?: shops?)?|gas stations?|hospitals?|clinics?|atms?|banks?|hotels?|librar(?:y|ies)|parks?|gyms?|post offices?|malls?|bakery|bakeries|bars?|movie theaters?|dentists?|doctors?|vets?|airports?|zoo|museums?|walmart|target|costco|starbucks|mcdonald\'?s|walgreens|cvs';
const q = encodeURIComponent;
const map = (what) => ({ do: 'open', text: `Here is the map for “${what}”. Tap to open it.`, label: 'Open the map', url: `https://www.google.com/maps/search/?api=1&query=${q(what)}` });
const SITES = { youtube: 'https://www.youtube.com/', netflix: 'https://www.netflix.com/', amazon: 'https://www.amazon.com/', 'amazon prime video': 'https://www.primevideo.com/', 'prime video': 'https://www.primevideo.com/', hulu: 'https://www.hulu.com/', 'disney plus': 'https://www.disneyplus.com/', gmail: 'https://mail.google.com/', email: 'https://mail.google.com/', facebook: 'https://www.facebook.com/', instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/', whatsapp: 'https://web.whatsapp.com/', messages: 'https://messages.google.com/web', zoom: 'https://app.zoom.us/wc', cnn: 'https://www.cnn.com/', espn: 'https://www.espn.com/', google: 'https://www.google.com/', maps: 'https://www.google.com/maps', 'google maps': 'https://www.google.com/maps', calendar: 'https://calendar.google.com/', 'google calendar': 'https://calendar.google.com/', wikipedia: 'https://en.wikipedia.org/' };
function opens(t) {
  let m = t.match(/^(?:open|go to|launch|start|show me|take me to)(?: up)?(?: the| my)? (.+?)(?: app| website| please|\.com)*$/);
  if (m && SITES[m[1]]) return { do: 'open', text: `${cap(own(m[1]))} is ready. Tap to open it.`, label: 'Open it', url: SITES[m[1]] };
  m = t.match(/^(?:how far is(?: it)?(?: from)?|(?:give me |get |show me )?directions from|(?:how (?:do|can|would) (?:i|we) |i need to )?(?:get|go|drive) from) (.+) to (.+)$/);
  if (m && !/^(to|you|me|the way)\b/.test(m[1])) return { do: 'open', text: `Here is the way from ${own(m[1])} to ${own(m[2])}. Tap to open the map.`, label: 'Open the map', url: `https://www.google.com/maps/dir/?api=1&origin=${q(m[1])}&destination=${q(m[2])}` };
  m = t.match(/^(?:how (?:do|can|would|should) (?:i|we|you) (?:get|go|drive|walk) to|(?:give me |get |get me |show me |find )?(?:the )?directions? (?:to|for)|navigate to|drive to|take me to|(?:what(?:'s| is) )?(?:the )?(?:fastest|best|quickest) (?:way|route) to|how far is it to|how long (?:is the (?:drive|walk)|(?:does|will|would) it take to (?:get|drive|walk)) to|how far(?: away)? is) (.+)$/);
  if (m && !/\b(moon|sun|mars|settings|home ?screen|next|sleep|youtube|netflix|level|page)\b/.test(m[1])) { const to = own(m[1]).replace(/ from (here|my house|home)$/i, ''); return { do: 'open', text: `Here is the way to ${to}. Tap to open the map.`, label: 'Open the map', url: `https://www.google.com/maps/dir/?api=1&destination=${q(to)}` }; }
  m = t.match(new RegExp(`^(?:what time|when) (?:does|do|will|is|are) (?:the |my )?(.+?) (?:open|close|closing|opening)\\b`)) || t.match(new RegExp(`^(?:is|are) (?:the |my )?(.*\\b(?:${PLACES})) (?:still )?(?:open|closed)\\b`));
  if (m && !/^(it|you|we|they)$/.test(m[1])) return { do: 'open', text: `The map shows opening hours for ${own(m[1])}. Tap to open it.`, label: 'See the hours', url: `https://www.google.com/maps/search/?api=1&query=${q(m[1])}` };
  const near = /\b(near(by)?( me| here)?(?!\w)(?= *$)|nearby|(nearest|closest)( to (me|here))?|around here|close to me|in my area)\b/;
  if (/^(where|find|show|what|which|locate|search|look|are there|is there|any|the|nearest|closest|nearby|i need|get me)\b/.test(t) && (near.test(t) || new RegExp(`^(?:where(?:'s| is| can i find) (?:an? )|find (?:me )?(?:an? |some )?)(?:[a-z]+ ){0,2}(?:${PLACES})$`).test(t)) && !/\b(my phone|news|movies?|videos?|recipes?|flights?|should i|my home|is my)\b/.test(t)) {
    const what = t.replace(near, ' ').replace(/^(where( is|'s| are| can i (find|get|buy))?|find( me)?|show( me)?|what(('s| is| are)( the| some| there)?)?|which|locate|search( for)?|look( for)?|are there( any)?|is there( an?)?|any|i need|get me)\b/, ' ').replace(/\s+/g, ' ').replace(/^( ?(an?|the|some|any|good))+ /, '').replace(/^ | (that is|that's|are|is|open)?$/g, '').trim();
    if (what) return map(`${own(what)} near me`);
  }
  if (/\bvideos?\b/.test(t) && /^(find|show|play|search|watch|look|i want|open|get|pull)\b/.test(t)) {
    const what = t.replace(/^(find|show|play|search|watch|look up|look|i want|open|get|pull up)( me)?( for)?( to see| to watch)?\b/, ' ').replace(/\b(an?|some|the|any)? ?videos?\b( (about|of|on|for|that shows?|showing))?/, ' ').replace(/ on youtube$/, '').replace(/\s+/g, ' ').replace(/^ ?(an?|the|some) /, '').trim();
    return { do: 'open', text: what ? `Here are ${own(what)} videos with captions. Tap to watch.` : 'Here are videos with captions. Tap to watch.', label: 'Watch videos', url: `https://www.youtube.com/results?search_query=${q(what || 'captioned videos')}&sp=EgIoAQ%253D%253D` };
  }
  if (/^(what('s| is|'s in| is in)|show me|read me|tell me|give me|play|google|press)?( the| any| today's)?( latest| top| world| local)? ?news( from today| today| headlines)?$/.test(t) || /^what('s| is) (happening in )?(in )?the (news|world)( today)?$/.test(t)) return { do: 'open', text: 'Here is today’s news. Tap to read it.', label: 'Read the news', url: 'https://news.google.com/' };
  m = t.match(/^(?:(?:show me|tell me|read me|give me|what('?s| is)) )?(?:the |any )?(?:latest |big |breaking )?news (?:about|on|for|from|in) (?!today|now)(.+?)(?: (?:for |from )?today)?$/) || t.match(/^(?:show me |i want to see |what's the )?(?!what|is|any|press|see|open|google|watch|play|read)()([a-z ]{3,30}) news$/);
  if (m) return { do: 'open', text: `Here is the news about ${own(m[2])}. Tap to read it.`, label: 'Read the news', url: `https://news.google.com/search?q=${q(m[2])}` };
  m = t.match(/^(?:search(?: the web| online| google| the internet)?(?: for)?|google|look up|find)\s+(?:me )?(?!my\b|me$|more$)(.+)$/);
  if (m) return search(own(m[1]));
  return null;
}
// Things only another assistant or a phone can do.
export const needsHelp = (text) => /^(turn|switch|dim|lock|unlock|play|call|text|send|order|buy|pause|skip|next|stop|volume|open|close|start|mute)\b/.test(clean(text));
export const search = (what) => ({ do: 'open', text: `I can look up “${what}”. Tap to search.`, label: 'Search the web', url: `https://www.google.com/search?q=${q(what)}` });

// ---------- Facts, from Wikipedia ----------

function about(t) {
  const m = t.match(/^(?:tell me about (?:the |an? )?|who (?:is|was|are|were) (?!the |a |better)|what (?:is|was) an? )(.+)$/);
  return m && m[1].split(' ').length <= 6 && !/'s\b|\?|\b(better|best|or|my|your|you|playing|today|tomorrow|yesterday|now|this|that|it|here|he|she|they|time|on|update|winning|for)\b/.test(m[1]) ? { do: 'fact', about: own(m[1]) } : null;
}
export async function fact(name) {
  const api = 'https://en.wikipedia.org/w/api.php?origin=*&format=json&action=query';
  const f = await getJson(`${api}&generator=search&gsrlimit=1&gsrsearch=${q(name)}&prop=extracts%7Cinfo%7Cpageprops&ppprop=disambiguation&inprop=url&exintro=1&explaintext=1&exsentences=4`);
  const p = Object.values(f.query?.pages || {})[0];
  if (!p?.extract || p.pageprops) return null;
  // Brackets with dates and sounds are hard to read and hard to sign.
  let text = p.extract.replace(/\s+/g, ' ');
  for (let was = ''; was !== text;) { was = text; text = text.replace(/ ?\([^()]*\)/g, ''); }
  text = text.replace(/ ([,.;])/g, '$1').trim();
  // The search always finds something. Only use it if it's really about this.
  const all = `${p.title} ${p.extract}`.toLowerCase();
  if (!name.toLowerCase().split(/[^\p{L}\d]+/u).every((w) => w.length < 3 || all.includes(w))) return null;
  const [one, two = ''] = text.split(/(?<=[\p{L}\d]{2}[.!?])(?<!\b(?:No|St|Mr|Dr|Jr|Sr|Inc|vs|U\.S)\.) (?=\p{Lu})/u);
  text = one.length + two.length < 230 ? `${one} ${two}`.trim() : one;
  if (text.length > 300) text = `${text.slice(0, Math.max(text.lastIndexOf(', ', 300), 120))}.`;
  return { text, url: p.fullurl };
}

// ---------- All of it ----------

const HOLIDAYS = { christmas: [11, 25], 'christmas eve': [11, 24], halloween: [9, 31], "new year's": [0, 1], "new year's day": [0, 1], "new year's eve": [11, 31], "new year": [0, 1], "valentine's day": [1, 14], 'independence day': [6, 4] };

export function think(text, now = new Date()) {
  const t = clean(text);
  said = digits(text.replace(/[’‘]/g, "'").replace(/\s+/g, ' '));
  if (!t || t.length > 200) return null;
  if (/\b(call|text|dial|phone|get)\b.*\b(911|999|112|ambulance|police|fire department)\b|^(emergency|help me)$/.test(t)) return { do: 'say', text: 'I can’t call for help. In the US, try a text message to 911. You can also ask a person near you.' };
  if (/^(what (can|do) you do|help|what can i (ask|say|sign))$/.test(t)) return { do: 'say', text: 'I can set timers, alarms and reminders. I can check the weather, keep your lists and do sums. I can find maps, videos and news.' };
  const soon = reminders(t, now) || lists(t);
  if (soon) return soon;
  let m = t.match(/^(?:what(?:'s| is)? (?:the )?(?:current )?time(?: is it)?|what time is it|(?:tell me|show)(?: me)? the time|time)(?: (?:right )?now)?(?:(?: in|,) (.+?))?(?: (?:right )?now)?$/);
  if (m) return { do: 'time', place: /^(the|my)\b/.test(m[1] || '') ? '' : own(m[1] || '') };
  if (/^(what('s| is)|tell me) (today's|the|today) ?(date|day)?( today| is it)?$/.test(t) && /date|day/.test(t) || /^what (day|date)( of the week)? is (it|today|it today)$/.test(t)) return { do: 'say', text: `Today is ${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}.` };
  m = t.match(/^how (?:many days|long)(?: (?:is it|are there|left))? (?:until|till|to|before) (.+)$/);
  if (m && HOLIDAYS[m[1]]) {
    const [mo, d] = HOLIDAYS[m[1]], day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const then = new Date(now.getFullYear(), mo, d);
    if (then < day) then.setFullYear(then.getFullYear() + 1);
    const left = Math.round((then - day) / 86400000), name = m[1].replace(/\b[a-z]/g, (c, i, s) => (s[i - 1] === "'" ? c : c.toUpperCase()));
    return { do: 'say', text: left ? `${name} is in ${some(left, 'day')}.` : `${name} is today.` };
  }
  const total = sum(t) || convert(t);
  if (total) return { do: 'say', text: total.n === null ? `${total.a}.` : `${total.a} is ${round(total.n)}${total.unit ? ` ${total.unit}` : ''}.` };
  return weather(t) || opens(t) || about(t);
}
