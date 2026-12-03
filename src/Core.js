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
