/**
 * @OnlyCurrentDoc
 * Daily Numbers 0.1.0: a Hoagie Work Force demo. https://github.com/Hoaggie78/hwf-daily-numbers
 * Paste this whole file into Extensions > Apps Script (replacing what is there), save, then reload the sheet.
 * Generated from src/ by tools/bundle.js. Edit src/, not this file.
 */
// ===== Core.js =====
/**
 * Daily Numbers: the arithmetic. No Google or Square calls in this file, so it runs the same in
 * Apps Script and in Node (tests). Money is handled in cents (integers) and only turned into dollars
 * when a row is written.
 */

var DAILY_HEADERS = [
  'Date', 'Weekday', 'Orders', 'Gross sales', 'Discounts', 'Refunds', 'Net sales', 'Tax', 'Tips',
  'Card', 'Cash', 'Other payments', 'Labor hours', 'Labor cost', 'Labor %', 'Average ticket', 'Top items',
];

var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function emptyDay(date) {
  return {
    date: date, orders: 0, gross: 0, discounts: 0, refunds: 0, net: 0, tax: 0, tips: 0,
    card: 0, cash: 0, other: 0, laborMinutes: 0, laborCost: 0, items: {},
  };
}

function cents(money) {
  return money && typeof money.amount === 'number' ? money.amount : 0;
}

/**
 * Adds up one day of Square orders (the Orders API "COMPLETED" orders closed that day).
 * Gross = line items before discounts; Net = Gross - Discounts - Refunds; Tips and Tax are separate.
 * Payments are split by tender type: CARD, CASH, everything else (gift cards, other, wallets) is Other.
 */
function summarizeSquareOrders(date, orders) {
  var day = emptyDay(date);
  (orders || []).forEach(function (order) {
    day.orders += 1;
    (order.line_items || []).forEach(function (item) {
      day.gross += cents(item.gross_sales_money) || cents(item.base_price_money) * Number(item.quantity || 1);
      var name = item.name || 'Custom amount';
      day.items[name] = (day.items[name] || 0) + Number(item.quantity || 1);
    });
    day.discounts += cents(order.total_discount_money);
    day.tax += cents(order.total_tax_money);
    day.tips += cents(order.total_tip_money);
    (order.tenders || []).forEach(function (tender) {
      var paid = cents(tender.amount_money);
      if (tender.type === 'CARD') day.card += paid;
      else if (tender.type === 'CASH') day.cash += paid;
      else day.other += paid;
    });
    (order.refunds || []).forEach(function (refund) {
      if (!refund.status || refund.status === 'COMPLETED') day.refunds += cents(refund.amount_money);
    });
  });
  day.net = day.gross - day.discounts - day.refunds;
  return day;
}

/** Adds Square Labor shifts (paid time only) to a day: hours and wage cost. */
function addShifts(day, shifts) {
  (shifts || []).forEach(function (shift) {
    if (!shift.start_at || !shift.end_at) return; // still clocked in: not counted
    var minutes = (Date.parse(shift.end_at) - Date.parse(shift.start_at)) / 60000;
    (shift.breaks || []).forEach(function (b) {
      if (b.is_paid === false && b.start_at && b.end_at) minutes -= (Date.parse(b.end_at) - Date.parse(b.start_at)) / 60000;
    });
    minutes = Math.max(0, minutes);
    day.laborMinutes += minutes;
    var rate = shift.wage ? cents(shift.wage.hourly_rate) : 0;
    day.laborCost += Math.round(rate * minutes / 60);
  });
  return day;
}

/**
 * Reads a Square "Transactions" CSV export (one row per payment) and returns one day per date.
 * Columns are found by name, so extra or reordered columns are fine. Money like "$1,234.50" or
 * "($3.00)" is understood.
 */
function summarizeTransactionsCsv(rows) {
  if (!rows || rows.length < 2) return [];
  var head = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
  function col(name) { return head.indexOf(name); }
  var c = {
    date: col('date'), gross: col('gross sales'), discounts: col('discounts'), refunds: col('partial refunds'),
    tax: col('tax'), tip: col('tip'), card: col('card'), cash: col('cash'), other: col('other tender'),
    desc: col('description'),
  };
  if (c.date < 0 || c.gross < 0) throw new Error('This file has no "Date" and "Gross Sales" columns. Export Transactions from Square, not Items.');
  var days = {};
  rows.slice(1).forEach(function (r) {
    if (!r || !r[c.date]) return;
    var date = normalizeDate(r[c.date]);
    if (!date) return;
    var day = days[date] || (days[date] = emptyDay(date));
    day.orders += 1;
    day.gross += parseMoney(r[c.gross]);
    day.discounts += Math.abs(parseMoney(r[c.discounts]));
    if (c.refunds >= 0) day.refunds += Math.abs(parseMoney(r[c.refunds]));
    if (c.tax >= 0) day.tax += parseMoney(r[c.tax]);
    if (c.tip >= 0) day.tips += parseMoney(r[c.tip]);
    if (c.card >= 0) day.card += parseMoney(r[c.card]);
    if (c.cash >= 0) day.cash += parseMoney(r[c.cash]);
    if (c.other >= 0) day.other += parseMoney(r[c.other]);
    if (c.desc >= 0 && r[c.desc]) parseDescription(r[c.desc], day.items);
  });
  return Object.keys(days).sort().map(function (d) {
    var day = days[d];
    day.net = day.gross - day.discounts - day.refunds;
    return day;
  });
}

/** "2 x Latte, Muffin" -> {Latte: 2, Muffin: 1} */
function parseDescription(text, items) {
  String(text).split(',').forEach(function (part) {
    var m = part.trim().match(/^(\d+)\s*x\s+(.+)$/i);
    var name = (m ? m[2] : part).trim();
    if (!name) return;
    items[name] = (items[name] || 0) + (m ? Number(m[1]) : 1);
  });
}

function parseMoney(value) {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Math.round(value * 100);
  var s = String(value).trim();
  var negative = /^\(.*\)$/.test(s) || /^-/.test(s);
  var n = parseFloat(s.replace(/[^0-9.]/g, ''));
  if (isNaN(n)) return 0;
  return Math.round(n * 100) * (negative ? -1 : 1);
}

/** Accepts 2026-12-02, 12/2/2026, 12/02/26 or a Date. Returns YYYY-MM-DD or ''. */
function normalizeDate(value) {
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return value.getFullYear() + '-' + pad(value.getMonth() + 1) + '-' + pad(value.getDate());
  }
  var s = String(value).trim();
  var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad(m[1]) + '-' + pad(m[2]);
  return '';
}

function pad(n) { return ('0' + n).slice(-2); }

function weekdayOf(date) {
  var p = date.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
}

function addDays(date, n) {
  var p = date.split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

function topItems(items, n) {
  return Object.keys(items || {})
    .map(function (k) { return [k, items[k]]; })
    .sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); })
    .slice(0, n || 5);
}

/** One spreadsheet row in DAILY_HEADERS order. Dollars as numbers, Labor % as a fraction (0.28). */
function dayToRow(day) {
  var laborPct = day.net > 0 && day.laborCost > 0 ? Math.round(day.laborCost / day.net * 1000) / 1000 : '';
  var avg = day.orders ? Math.round(day.net / day.orders) / 100 : 0;
  return [
    day.date, weekdayOf(day.date), day.orders, day.gross / 100, day.discounts / 100, day.refunds / 100,
    day.net / 100, day.tax / 100, day.tips / 100, day.card / 100, day.cash / 100, day.other / 100,
    Math.round(day.laborMinutes / 60 * 100) / 100, day.laborCost / 100, laborPct, avg,
    topItems(day.items, 5).map(function (t) { return t[0] + ' (' + t[1] + ')'; }).join(', '),
  ];
}

/** Reads a row back into named numbers (for comparisons and monthly totals). */
function rowToFigures(row) {
  var f = {};
  DAILY_HEADERS.forEach(function (h, i) { f[h] = row[i]; });
  f.Date = normalizeDate(row[0]);
  return f;
}

var COMPARE_FIELDS = ['Net sales', 'Orders', 'Average ticket', 'Tips', 'Labor %'];

/**
 * Yesterday vs the same weekday a week earlier. Returns lines like
 * {field, value, before, change} where change is a fraction (0.12 = up 12%) or '' when there's no base.
 */
function compareToLastWeek(rows, date) {
  var byDate = {};
  rows.forEach(function (r) { var f = rowToFigures(r); byDate[f.Date] = f; });
  var now = byDate[date];
  if (!now) return null;
  var then = byDate[addDays(date, -7)] || null;
  return {
    date: date, weekday: weekdayOf(date), lastWeek: then ? then.Date : null,
    lines: COMPARE_FIELDS.map(function (field) {
      var value = now[field];
      var before = then ? then[field] : '';
      var change = (typeof value === 'number' && typeof before === 'number' && before !== 0) ? (value - before) / before : '';
      return { field: field, value: value, before: before, change: change };
    }),
    top: now['Top items'] || '',
  };
}

/** Month totals for the bookkeeper: one row per YYYY-MM. */
var MONTHLY_HEADERS = ['Month', 'Days', 'Orders', 'Gross sales', 'Discounts', 'Refunds', 'Net sales', 'Tax', 'Tips', 'Card', 'Cash', 'Other payments', 'Labor cost', 'Labor %'];

function monthlyTotals(rows) {
  var months = {};
  rows.forEach(function (r) {
    var f = rowToFigures(r);
    if (!f.Date) return;
    var key = f.Date.slice(0, 7);
    var m = months[key] || (months[key] = { days: 0, sums: {} });
    m.days += 1;
    ['Orders', 'Gross sales', 'Discounts', 'Refunds', 'Net sales', 'Tax', 'Tips', 'Card', 'Cash', 'Other payments', 'Labor cost'].forEach(function (h) {
      m.sums[h] = (m.sums[h] || 0) + (Number(f[h]) || 0);
    });
  });
  return Object.keys(months).sort().map(function (k) {
    var s = months[k].sums;
    function r2(x) { return Math.round(x * 100) / 100; }
    return [k, months[k].days, s.Orders, r2(s['Gross sales']), r2(s.Discounts), r2(s.Refunds), r2(s['Net sales']),
      r2(s.Tax), r2(s.Tips), r2(s.Card), r2(s.Cash), r2(s['Other payments']), r2(s['Labor cost']),
      s['Net sales'] > 0 && s['Labor cost'] > 0 ? Math.round(s['Labor cost'] / s['Net sales'] * 1000) / 1000 : ''];
  });
}

/** Start and end of a local calendar day as RFC 3339, given the location's UTC offset like "-08:00". */
function dayBounds(date, offset) {
  return { start: date + 'T00:00:00' + offset, end: addDays(date, 1) + 'T00:00:00' + offset };
}

/** Plain-text and HTML morning email. */
function morningEmail(business, cmp) {
  function money(x) { return typeof x === 'number' ? '$' + x.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '–'; }
  function fmt(field, x) {
    if (x === '' || x === null || x === undefined) return '–';
    if (field === 'Orders') return String(x);
    if (field === 'Labor %') return Math.round(x * 1000) / 10 + '%';
    return money(x);
  }
  function arrow(change) { return change === '' ? '' : (change >= 0 ? ' ▲ ' : ' ▼ ') + Math.abs(Math.round(change * 100)) + '%'; }
  var subject = business + ': ' + cmp.weekday + ' ' + cmp.date + ', ' + fmt('Net sales', cmp.lines[0].value) + ' net';
  var text = [subject, ''];
  var html = ['<h2 style="margin:0 0 8px">' + escapeHtml(business) + ': ' + cmp.weekday + ' ' + cmp.date + '</h2>',
    '<table cellpadding="6" style="border-collapse:collapse"><tr><th align="left"></th><th align="right">Yesterday</th><th align="right">' + (cmp.lastWeek ? 'Last ' + cmp.weekday : 'No data a week ago') + '</th><th></th></tr>'];
  cmp.lines.forEach(function (l) {
    text.push(l.field + ': ' + fmt(l.field, l.value) + (cmp.lastWeek ? ' (last ' + cmp.weekday + ' ' + fmt(l.field, l.before) + ')' + arrow(l.change) : ''));
    html.push('<tr><td>' + l.field + '</td><td align="right"><b>' + fmt(l.field, l.value) + '</b></td><td align="right">' + fmt(l.field, l.before) + '</td><td>' + arrow(l.change) + '</td></tr>');
  });
  html.push('</table>');
  if (cmp.top) { text.push('', 'Top items: ' + cmp.top); html.push('<p>Top items: ' + escapeHtml(cmp.top) + '</p>'); }
  return { subject: subject, text: text.join('\n'), html: html.join('') };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; });
}

if (typeof module !== 'undefined') {
  module.exports = {
    DAILY_HEADERS: DAILY_HEADERS, MONTHLY_HEADERS: MONTHLY_HEADERS, summarizeSquareOrders: summarizeSquareOrders,
    addShifts: addShifts, summarizeTransactionsCsv: summarizeTransactionsCsv, parseMoney: parseMoney,
    normalizeDate: normalizeDate, weekdayOf: weekdayOf, addDays: addDays, topItems: topItems, dayToRow: dayToRow,
    compareToLastWeek: compareToLastWeek, monthlyTotals: monthlyTotals, dayBounds: dayBounds,
    morningEmail: morningEmail, emptyDay: emptyDay,
  };
}

// ===== Sample.js =====
/**
 * Daily Numbers: made-up sample days for the demo. Nothing here comes from a real business.
 * Seeded by date, so the same day always gets the same numbers.
 */

var SAMPLE_MENU = [
  ['Drip coffee', 325, 80], ['Latte', 575, 70], ['Breakfast burrito', 1150, 38], ['Oat milk mocha', 650, 32],
  ['Blueberry muffin', 395, 36], ['Avocado toast', 1050, 24], ['Chai latte', 550, 26], ['Clam chowder bowl', 1295, 20],
  ['Turkey pesto sandwich', 1350, 22], ['Cold brew', 495, 30],
];

// Busier weekends, quieter Mondays and Tuesdays.
var SAMPLE_WEEKDAY_FACTOR = [1.25, 0.8, 0.85, 0.95, 1.0, 1.2, 1.35];

function sampleRandom_(seed) {
  var x = 0;
  for (var i = 0; i < seed.length; i++) x = (x * 31 + seed.charCodeAt(i)) % 2147483647;
  return function () { x = (x * 48271) % 2147483647; return x / 2147483647; };
}

function sampleDay(date) {
  var rnd = sampleRandom_('hwf-sample-' + date);
  var p = date.split('-').map(Number);
  var factor = SAMPLE_WEEKDAY_FACTOR[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()] * (0.85 + rnd() * 0.3);
  var day = emptyDay(date);
  SAMPLE_MENU.forEach(function (m) {
    var qty = Math.max(0, Math.round(m[2] * factor * (0.7 + rnd() * 0.6)));
    if (!qty) return;
    day.items[m[0]] = qty;
    day.gross += qty * m[1];
  });
  day.orders = Math.round(day.gross / (1150 + rnd() * 300));
  day.discounts = Math.round(day.gross * (0.01 + rnd() * 0.02));
  day.refunds = rnd() < 0.2 ? Math.round(500 + rnd() * 1500) : 0;
  day.net = day.gross - day.discounts - day.refunds;
  day.tax = Math.round(day.net * 0.0725 * 0.45); // food to go is mostly untaxed in California; drinks and hot food are taxed
  day.tips = Math.round(day.net * (0.11 + rnd() * 0.05));
  var collected = day.net + day.tax + day.tips;
  day.cash = Math.round(collected * (0.08 + rnd() * 0.07));
  day.other = Math.round(collected * 0.02);
  day.card = collected - day.cash - day.other;
  var hours = 26 + factor * 10 + rnd() * 4;
  day.laborMinutes = Math.round(hours * 60);
  day.laborCost = Math.round(hours * 2050); // about $20.50 an hour
  return day;
}

/** n days ending on endDate (YYYY-MM-DD), oldest first. */
function sampleDays(endDate, n) {
  var out = [];
  for (var i = n - 1; i >= 0; i--) out.push(sampleDay(addDays(endDate, -i)));
  return out;
}

if (typeof module !== 'undefined') {
  var core = require('./Core.js');
  emptyDay = core.emptyDay; addDays = core.addDays; // eslint-disable-line no-global-assign
  module.exports = { sampleDay: sampleDay, sampleDays: sampleDays };
}

// ===== Square.js =====
/**
 * Daily Numbers: reading from Square (Apps Script only).
 * The access token lives in Script Properties (SQUARE_TOKEN), never in a cell.
 * Read-only use: Locations, Orders search, Labor shifts search.
 */

var SQUARE_VERSION = '2024-01-18'; // pinned so a Square API change can't break the sheet; check the changelog before bumping
var SQUARE_BASE = 'https://connect.squareup.com';
var SQUARE_SANDBOX_BASE = 'https://connect.squareupsandbox.com';

function squareBase_() {
  return PropertiesService.getScriptProperties().getProperty('SQUARE_SANDBOX') === 'yes' ? SQUARE_SANDBOX_BASE : SQUARE_BASE;
}

function squareCall_(method, path, body) {
  var token = PropertiesService.getScriptProperties().getProperty('SQUARE_TOKEN');
  if (!token) throw new Error('No Square access token yet. Use Daily Numbers > Connect Square.');
  var res = UrlFetchApp.fetch(squareBase_() + path, {
    method: method,
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token, 'Square-Version': SQUARE_VERSION },
    payload: body ? JSON.stringify(body) : undefined,
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  var data = {};
  try { data = JSON.parse(res.getContentText() || '{}'); } catch (e) { /* not JSON */ }
  if (code === 401) throw new Error('Square refused the access token (401). Make a new token in the Square Developer Dashboard and connect again.');
  if (code === 403) throw new Error('Square says this token is missing a permission (403). The token needs ORDERS_READ, PAYMENTS_READ, MERCHANT_PROFILE_READ and TIMECARD_READ.');
  if (code >= 300) {
    var detail = data.errors && data.errors[0] ? data.errors[0].detail || data.errors[0].code : 'HTTP ' + code;
    throw new Error('Square error on ' + path + ': ' + detail);
  }
  return data;
}

/** The first active location, or the one named in Settings. Returns {id, name, timezone}. */
function squareLocation_(wantedId) {
  var list = (squareCall_('get', '/v2/locations').locations || []).filter(function (l) { return l.status === 'ACTIVE'; });
  if (!list.length) throw new Error('This Square account has no active locations.');
  var loc = wantedId ? list.filter(function (l) { return l.id === wantedId; })[0] : list[0];
  if (!loc) throw new Error('Square location ' + wantedId + ' was not found. Clear "Square location ID" in Settings to use the first one.');
  return { id: loc.id, name: loc.name, timezone: loc.timezone || Session.getScriptTimeZone() };
}

function offsetFor_(date, timezone) {
  // Offset on that date (read at 12:00 UTC), so DST change days still get the right offset.
  var p = date.split('-').map(Number);
  var noon = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12));
  return Utilities.formatDate(noon, timezone, 'XXX').replace(/^Z$/, '+00:00');
}

function squareOrdersFor_(loc, date) {
  var b = dayBounds(date, offsetFor_(date, loc.timezone));
  var orders = [];
  var cursor = null;
  do {
    var body = {
      location_ids: [loc.id],
      limit: 500,
      query: {
        filter: {
          state_filter: { states: ['COMPLETED'] },
          date_time_filter: { closed_at: { start_at: b.start, end_at: b.end } },
        },
        sort: { sort_field: 'CLOSED_AT', sort_order: 'ASC' },
      },
    };
    if (cursor) body.cursor = cursor;
    var page = squareCall_('post', '/v2/orders/search', body);
    orders = orders.concat(page.orders || []);
    cursor = page.cursor;
  } while (cursor);
  return orders;
}

function squareShiftsFor_(loc, date) {
  var b = dayBounds(date, offsetFor_(date, loc.timezone));
  var shifts = [];
  var cursor = null;
  try {
    do {
      var body = { limit: 200, query: { filter: { location_ids: [loc.id], start: { start_at: b.start, end_at: b.end } } } };
      if (cursor) body.cursor = cursor;
      var page = squareCall_('post', '/v2/labor/shifts/search', body);
      shifts = shifts.concat(page.shifts || []);
      cursor = page.cursor;
    } while (cursor);
  } catch (e) {
    // Labor is optional: businesses that don't clock in through Square still get sales numbers.
    console.warn('Labor not read: ' + e.message);
    return null;
  }
  return shifts;
}

/** One finished day from Square: sales plus labor (when the business uses Square timecards). */
function squareDay_(date, locationId) {
  var loc = squareLocation_(locationId);
  var day = summarizeSquareOrders(date, squareOrdersFor_(loc, date));
  var shifts = squareShiftsFor_(loc, date);
  if (shifts) addShifts(day, shifts);
  return { day: day, location: loc };
}

// ===== Sheet.js =====
/**
 * Daily Numbers: the spreadsheet (Apps Script only).
 * Tabs: Settings, Daily (one row per day), Today (yesterday vs the same weekday last week),
 * Monthly (totals for the bookkeeper). The 6 a.m. trigger runs runDaily().
 */

var SETTINGS = [
  ['Business name', 'Sample Café', 'Shown in the morning email.'],
  ['Email the summary to', '', 'One or more addresses, separated by commas. Leave blank for no email.'],
  ['Where the numbers come from', 'Square', 'Square (connected with an access token) or CSV folder (Square Transactions exports dropped in a Google Drive folder).'],
  ['CSV folder link', '', 'Only for CSV folder: the Google Drive folder link.'],
  ['Square location ID', '', 'Optional. Blank uses your first active Square location.'],
  ['Run at (hour, 0-23)', 6, 'When the daily run happens (6 = between 6 and 7 a.m.). Uses the time zone in Extensions > Apps Script > Project Settings. Run Set up again after changing it.'],
];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Daily Numbers')
    .addItem('Set up (first time)', 'setUp')
    .addItem('Connect Square…', 'connectSquare')
    .addItem('Run now for yesterday', 'runDaily')
    .addItem('Fill in the last 30 days', 'backfill30')
    .addItem('Import CSV files now', 'importCsvFolder')
    .addSeparator()
    .addItem('Load sample data (demo)', 'loadSampleData')
    .addItem('Turn off the daily run', 'turnOff')
    .addToUi();
}

function setUp() {
  var ss = SpreadsheetApp.getActive();
  var s = sheet_('Settings');
  if (s.getLastRow() < 2) {
    s.getRange(1, 1, 1, 3).setValues([['Setting', 'Value', 'What it means']]).setFontWeight('bold');
    s.getRange(2, 1, SETTINGS.length, 3).setValues(SETTINGS);
    s.setColumnWidth(1, 220); s.setColumnWidth(2, 260); s.setColumnWidth(3, 520);
    s.getRange('B4').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Square', 'CSV folder']).build());
  }
  var d = sheet_('Daily');
  if (d.getLastRow() < 1) {
    d.getRange(1, 1, 1, DAILY_HEADERS.length).setValues([DAILY_HEADERS]).setFontWeight('bold');
    d.setFrozenRows(1);
    formatDaily_(d);
  }
  sheet_('Today'); sheet_('Monthly');
  scheduleTrigger_();
  ss.setActiveSheet(s);
  SpreadsheetApp.getUi().alert('Set up. Fill in the Settings tab, then use Daily Numbers > Connect Square (or set "Where the numbers come from" to CSV folder). The daily run is on at ' + setting_('Run at (hour, 0-23)') + ':00.');
}

function connectSquare() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Connect Square', 'Paste a Square access token (Square Developer Dashboard > your app > Credentials > Production access token). It is stored in this script\'s private properties, not in the sheet.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var token = r.getResponseText().trim();
  if (!token) return;
  var props = PropertiesService.getScriptProperties();
  props.setProperty('SQUARE_TOKEN', token);
  try {
    var loc = squareLocation_(setting_('Square location ID'));
    ui.alert('Connected to Square location "' + loc.name + '" (' + loc.timezone + '). Use Run now to test.');
  } catch (e) {
    props.deleteProperty('SQUARE_TOKEN');
    ui.alert('Square did not accept that token: ' + e.message);
  }
}

function runDaily() {
  var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  var yesterday = Utilities.formatDate(new Date(Date.now() - 24 * 3600 * 1000), tz, 'yyyy-MM-dd');
  if (String(setting_('Where the numbers come from')).toLowerCase().indexOf('csv') === 0) {
    importCsvFolder();
  } else {
    writeDay_(squareDay_(yesterday, setting_('Square location ID')).day);
  }
  refreshViews_();
  sendMorningEmail_(yesterday);
}

function backfill30() {
  var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  if (String(setting_('Where the numbers come from')).toLowerCase().indexOf('csv') === 0) return importCsvFolder();
  for (var i = 30; i >= 1; i--) {
    var date = Utilities.formatDate(new Date(Date.now() - i * 24 * 3600 * 1000), tz, 'yyyy-MM-dd');
    writeDay_(squareDay_(date, setting_('Square location ID')).day);
  }
  refreshViews_();
}

/** Reads every new CSV in the folder; files already read are remembered by ID and skipped. */
function importCsvFolder() {
  var link = String(setting_('CSV folder link') || '');
  var id = (link.match(/folders\/([\w-]+)/) || [])[1] || link.trim();
  if (!id) throw new Error('Put the Google Drive folder link in Settings > CSV folder link.');
  var props = PropertiesService.getScriptProperties();
  var seen = JSON.parse(props.getProperty('CSV_SEEN') || '{}');
  var files = DriveApp.getFolderById(id).getFiles();
  var count = 0;
  while (files.hasNext()) {
    var f = files.next();
    if (seen[f.getId()] || !/\.csv$/i.test(f.getName())) continue;
    summarizeTransactionsCsv(Utilities.parseCsv(f.getBlob().getDataAsString())).forEach(writeDay_);
    seen[f.getId()] = f.getName();
    count++;
  }
  props.setProperty('CSV_SEEN', JSON.stringify(seen));
  refreshViews_();
  return count;
}

/** Writes or replaces the row for that date, so running twice never doubles a day. */
function writeDay_(day) {
  var d = sheet_('Daily');
  var row = dayToRow(day);
  var last = d.getLastRow();
  if (last >= 2) {
    var dates = d.getRange(2, 1, last - 1, 1).getDisplayValues().map(function (r) { return normalizeDate(r[0]); });
    var at = dates.indexOf(day.date);
    if (at >= 0) { d.getRange(at + 2, 1, 1, row.length).setValues([row]); return; }
  }
  d.appendRow(row);
  if (d.getLastRow() > 2) d.getRange(2, 1, d.getLastRow() - 1, DAILY_HEADERS.length).sort(1);
}

function dailyRows_() {
  var d = sheet_('Daily');
  if (d.getLastRow() < 2) return [];
  return d.getRange(2, 1, d.getLastRow() - 1, DAILY_HEADERS.length).getValues().map(function (r) {
    r[0] = normalizeDate(r[0]);
    return r;
  });
}

function refreshViews_() {
  var rows = dailyRows_();
  var m = sheet_('Monthly');
  m.clear();
  m.getRange(1, 1, 1, MONTHLY_HEADERS.length).setValues([MONTHLY_HEADERS]).setFontWeight('bold');
  var totals = monthlyTotals(rows);
  if (totals.length) {
    m.getRange(2, 1, totals.length, MONTHLY_HEADERS.length).setValues(totals);
    m.getRange(2, 4, totals.length, 10).setNumberFormat('$#,##0.00');
    m.getRange(2, 14, totals.length, 1).setNumberFormat('0.0%');
  }
  m.setFrozenRows(1);

  var t = sheet_('Today');
  t.clear();
  var latest = rows.length ? rows[rows.length - 1][0] : null;
  var cmp = latest ? compareToLastWeek(rows, latest) : null;
  if (!cmp) { t.getRange('A1').setValue('No days yet. Use Daily Numbers > Run now, or Load sample data.'); return; }
  t.getRange('A1').setValue(cmp.weekday + ' ' + cmp.date).setFontSize(16).setFontWeight('bold');
  t.getRange('A3:D3').setValues([['', 'That day', cmp.lastWeek ? 'Same day last week (' + cmp.lastWeek + ')' : 'No data a week earlier', 'Change']]).setFontWeight('bold');
  var lines = cmp.lines.map(function (l) { return [l.field, l.value, l.before, l.change]; });
  t.getRange(4, 1, lines.length, 4).setValues(lines);
  cmp.lines.forEach(function (l, i) {
    var fmt = l.field === 'Orders' ? '0' : l.field === 'Labor %' ? '0.0%' : '$#,##0.00';
    t.getRange(4 + i, 2, 1, 2).setNumberFormat(fmt);
    t.getRange(4 + i, 4).setNumberFormat('+0%;-0%;0%');
  });
  t.getRange(5 + lines.length, 1, 1, 2).setValues([['Top items', cmp.top]]);
  t.setColumnWidth(1, 160); t.setColumnWidth(2, 140); t.setColumnWidth(3, 260);
}

function sendMorningEmail_(date) {
  var to = String(setting_('Email the summary to') || '').trim();
  if (!to) return;
  var cmp = compareToLastWeek(dailyRows_(), date);
  if (!cmp) return;
  var mail = morningEmail(String(setting_('Business name') || 'Your business'), cmp);
  MailApp.sendEmail({ to: to, subject: mail.subject, body: mail.text, htmlBody: mail.html, name: 'Daily Numbers' });
}

function loadSampleData() {
  var ui = SpreadsheetApp.getUi();
  if (dailyRows_().length && ui.alert('Replace the Daily tab with 60 days of made-up sample numbers?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  var d = sheet_('Daily');
  if (d.getLastRow() < 1) setUp();
  if (d.getLastRow() > 1) d.getRange(2, 1, d.getLastRow() - 1, d.getLastColumn()).clearContent();
  var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  var end = Utilities.formatDate(new Date(Date.now() - 24 * 3600 * 1000), tz, 'yyyy-MM-dd');
  var rows = sampleDays(end, 60).map(dayToRow);
  d.getRange(2, 1, rows.length, DAILY_HEADERS.length).setValues(rows);
  formatDaily_(d);
  refreshViews_();
}

function turnOff() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'runDaily') ScriptApp.deleteTrigger(t); });
  SpreadsheetApp.getUi().alert('The daily run is off. Use Set up to turn it back on.');
}

function scheduleTrigger_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'runDaily') ScriptApp.deleteTrigger(t); });
  var hour = Number(setting_('Run at (hour, 0-23)'));
  ScriptApp.newTrigger('runDaily').timeBased().everyDays(1).atHour(isNaN(hour) ? 6 : hour).create();
}

function formatDaily_(d) {
  var n = Math.max(1, d.getMaxRows() - 1);
  d.getRange(2, 1, n, 1).setNumberFormat('yyyy-mm-dd');
  d.getRange(2, 4, n, 9).setNumberFormat('$#,##0.00');
  d.getRange(2, 14, n, 1).setNumberFormat('$#,##0.00');
  d.getRange(2, 15, n, 1).setNumberFormat('0.0%');
  d.getRange(2, 16, n, 1).setNumberFormat('$#,##0.00');
}

function sheet_(name) {
  var ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function setting_(name) {
  var s = SpreadsheetApp.getActive().getSheetByName('Settings');
  if (!s) return '';
  var values = s.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) if (values[i][0] === name) return values[i][1];
  return '';
}
