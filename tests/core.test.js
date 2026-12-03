const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/Core.js');
const sample = require('../src/Sample.js');

const usd = (amount) => ({ amount, currency: 'USD' });

// Shaped like Square Orders API "COMPLETED" orders.
const ORDERS = [
  {
    line_items: [
      { name: 'Latte', quantity: '2', gross_sales_money: usd(1150) },
      { name: 'Blueberry muffin', quantity: '1', gross_sales_money: usd(395) },
    ],
    total_discount_money: usd(100), total_tax_money: usd(84), total_tip_money: usd(200),
    tenders: [{ type: 'CARD', amount_money: usd(1729) }],
  },
  {
    line_items: [{ name: 'Latte', quantity: '1', gross_sales_money: usd(575) }],
    total_discount_money: usd(0), total_tax_money: usd(42), total_tip_money: usd(0),
    tenders: [{ type: 'CASH', amount_money: usd(617) }],
    refunds: [{ status: 'COMPLETED', amount_money: usd(575) }, { status: 'FAILED', amount_money: usd(999) }],
  },
  {
    line_items: [{ name: 'Cold brew', quantity: '1', base_price_money: usd(495) }],
    tenders: [{ type: 'SQUARE_GIFT_CARD', amount_money: usd(495) }],
  },
];

test('adds up Square orders: gross, discounts, refunds, net, tax, tips, tenders, items', () => {
  const day = core.summarizeSquareOrders('2026-12-02', ORDERS);
  assert.equal(day.orders, 3);
  assert.equal(day.gross, 1150 + 395 + 575 + 495);
  assert.equal(day.discounts, 100);
  assert.equal(day.refunds, 575, 'failed refunds are not counted');
  assert.equal(day.net, day.gross - 100 - 575);
  assert.equal(day.tax, 126);
  assert.equal(day.tips, 200);
  assert.deepEqual([day.card, day.cash, day.other], [1729, 617, 495]);
  assert.deepEqual(day.items, { Latte: 3, 'Blueberry muffin': 1, 'Cold brew': 1 });
});

test('a day with no orders is all zeros, not an error', () => {
  const row = core.dayToRow(core.summarizeSquareOrders('2026-12-01', []));
  assert.equal(row[0], '2026-12-01');
  assert.equal(row[1], 'Tuesday');
  assert.equal(row[2], 0);
  assert.equal(row[14], '', 'no labor % without sales');
  assert.equal(row[15], 0);
});

test('labor counts paid time only and skips open shifts', () => {
  const day = core.summarizeSquareOrders('2026-12-02', ORDERS);
  core.addShifts(day, [
    { start_at: '2026-12-02T06:00:00-08:00', end_at: '2026-12-02T14:30:00-08:00', wage: { hourly_rate: usd(2000) },
      breaks: [{ is_paid: false, start_at: '2026-12-02T10:00:00-08:00', end_at: '2026-12-02T10:30:00-08:00' },
        { is_paid: true, start_at: '2026-12-02T12:00:00-08:00', end_at: '2026-12-02T12:10:00-08:00' }] },
    { start_at: '2026-12-02T11:00:00-08:00', end_at: '2026-12-02T15:00:00-08:00', wage: { hourly_rate: usd(1800) } },
    { start_at: '2026-12-02T15:00:00-08:00' },
  ]);
  assert.equal(day.laborMinutes, 8 * 60 + 4 * 60);
  assert.equal(day.laborCost, 8 * 2000 + 4 * 1800);
});

test('row has the headers order, dollars, labor % and top items', () => {
  const day = core.summarizeSquareOrders('2026-12-02', ORDERS);
  day.laborCost = 1000;
  const row = core.dayToRow(day);
  assert.equal(row.length, core.DAILY_HEADERS.length);
  assert.equal(row[core.DAILY_HEADERS.indexOf('Net sales')], 19.40);
  assert.equal(row[core.DAILY_HEADERS.indexOf('Labor %')], 0.515);
  assert.equal(row[core.DAILY_HEADERS.indexOf('Average ticket')], 6.47);
  assert.equal(row[core.DAILY_HEADERS.indexOf('Top items')], 'Latte (3), Blueberry muffin (1), Cold brew (1)');
});

test('reads a Square Transactions CSV export by column name', () => {
  const rows = [
    ['Date', 'Time', 'Time Zone', 'Gross Sales', 'Discounts', 'Service Charges', 'Net Sales', 'Gift Card Sales', 'Tax', 'Tip', 'Partial Refunds', 'Total Collected', 'Source', 'Card', 'Cash', 'Other Tender', 'Description'],
    ['12/02/2026', '07:01:12', 'Pacific Time', '$11.50', '($1.00)', '$0.00', '$10.50', '$0.00', '$0.84', '$2.00', '$0.00', '$13.34', 'Point of Sale', '$13.34', '$0.00', '$0.00', '2 x Latte'],
    ['12/02/2026', '08:15:40', 'Pacific Time', '$1,150.00', '$0.00', '$0.00', '$1,150.00', '$0.00', '$0.00', '$0.00', '($50.00)', '$1,100.00', 'Point of Sale', '$0.00', '$1,100.00', '$0.00', 'Catering tray, Latte'],
    ['2026-12-03', '', '', '4.95', '', '', '', '', '', '', '', '', '', '', '', '4.95', 'Cold brew'],
    ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ];
  const days = core.summarizeTransactionsCsv(rows);
  assert.deepEqual(days.map((d) => d.date), ['2026-12-02', '2026-12-03']);
  const [a, b] = days;
  assert.equal(a.orders, 2);
  assert.equal(a.gross, 116150);
  assert.equal(a.discounts, 100);
  assert.equal(a.refunds, 5000);
  assert.equal(a.net, 116150 - 100 - 5000);
  assert.deepEqual([a.card, a.cash], [1334, 110000]);
  assert.deepEqual(a.items, { Latte: 3, 'Catering tray': 1 });
  assert.equal(b.other, 495);
});

test('an Items export (wrong file) gives a plain-English error', () => {
  assert.throws(() => core.summarizeTransactionsCsv([['Item', 'Qty'], ['Latte', '2']]), /Export Transactions from Square/);
});

test('money and dates in the formats Square and Sheets use', () => {
  assert.equal(core.parseMoney('$1,234.50'), 123450);
  assert.equal(core.parseMoney('($3.00)'), -300);
  assert.equal(core.parseMoney('-2.5'), -250);
  assert.equal(core.parseMoney(''), 0);
  assert.equal(core.parseMoney(12.345), 1235);
  assert.equal(core.normalizeDate('12/2/26'), '2026-12-02');
  assert.equal(core.normalizeDate(new Date(2026, 11, 2)), '2026-12-02');
  assert.equal(core.normalizeDate('not a date'), '');
  assert.equal(core.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(core.addDays('2026-12-31', 1), '2027-01-01');
});

test('day bounds use the location offset', () => {
  assert.deepEqual(core.dayBounds('2026-12-02', '-08:00'), { start: '2026-12-02T00:00:00-08:00', end: '2026-12-03T00:00:00-08:00' });
});

test('compares yesterday with the same weekday last week', () => {
  const rows = sample.sampleDays('2026-12-02', 14).map(core.dayToRow);
  const cmp = core.compareToLastWeek(rows, '2026-12-02');
  assert.equal(cmp.weekday, 'Wednesday');
  assert.equal(cmp.lastWeek, '2026-11-25');
  const net = cmp.lines.find((l) => l.field === 'Net sales');
  assert.ok(net.value > 0 && net.before > 0);
  assert.equal(Math.round(net.change * 1e6), Math.round((net.value - net.before) / net.before * 1e6));
  const first = core.compareToLastWeek(rows, '2026-11-19');
  assert.equal(first.lastWeek, null);
  assert.equal(first.lines[0].change, '');
  assert.equal(core.compareToLastWeek(rows, '2027-01-01'), null);
});

test('monthly totals add up the daily rows', () => {
  const rows = sample.sampleDays('2026-12-02', 40).map(core.dayToRow);
  const months = core.monthlyTotals(rows);
  assert.deepEqual(months.map((m) => m[0]), ['2026-10', '2026-11', '2026-12']);
  assert.deepEqual(months.map((m) => m[1]), [8, 30, 2]);
  const nov = rows.filter((r) => r[0].startsWith('2026-11'));
  const netSum = nov.reduce((s, r) => s + r[6], 0);
  assert.ok(Math.abs(months[1][6] - netSum) < 0.01);
});

test('sample data is repeatable and looks like a café', () => {
  const a = sample.sampleDay('2026-12-05');
  const b = sample.sampleDay('2026-12-05');
  assert.deepEqual(a, b);
  const week = sample.sampleDays('2026-12-05', 7);
  const sat = week[6];
  const mon = week[1];
  assert.equal(core.weekdayOf(sat.date), 'Saturday');
  assert.ok(sat.net > mon.net, 'Saturdays are busier than Mondays');
  week.forEach((d) => {
    assert.equal(d.net, d.gross - d.discounts - d.refunds);
    assert.equal(d.card + d.cash + d.other, d.net + d.tax + d.tips);
    const pct = d.laborCost / d.net;
    assert.ok(pct > 0.15 && pct < 0.5, `labor % ${pct}`);
  });
});

test('morning email shows the comparison and escapes the business name', () => {
  const rows = sample.sampleDays('2026-12-02', 14).map(core.dayToRow);
  const mail = core.morningEmail('Ben & Jo\'s <Café>', core.compareToLastWeek(rows, '2026-12-02'));
  assert.match(mail.subject, /^Ben & Jo's <Café>: Wednesday 2026-12-02, \$[\d,]+\.\d\d net$/);
  assert.match(mail.html, /Ben &amp; Jo&#39;s &lt;Café&gt;/);
  assert.doesNotMatch(mail.html, /<Café>/);
  assert.match(mail.text, /Net sales: \$[\d,.]+ \(last Wednesday \$[\d,.]+\) [▲▼] \d+%/);
  assert.match(mail.text, /Labor %: \d+(\.\d)?%/);
});

test('the sample CSV reads back to the same day totals as the sample data', () => {
  const fs = require('node:fs');
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, [require('node:path').join(__dirname, '..', 'tools', 'make_sample_csv.js'), '2026-12-02']);
  const text = fs.readFileSync(require('node:path').join(__dirname, '..', 'sample', 'square-transactions-sample.csv'), 'utf8');
  const rows = text.trim().split('\n').map((l) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, -1).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')));
  const days = core.summarizeTransactionsCsv(rows);
  const expected = sample.sampleDays('2026-12-02', 7);
  assert.equal(days.length, 7);
  days.forEach((d, i) => {
    for (const k of ['orders', 'gross', 'discounts', 'refunds', 'net', 'tax', 'tips', 'card', 'cash', 'other']) {
      assert.equal(d[k], expected[i][k], `${d.date} ${k}`);
    }
  });
});

test('the ChatGPT instructions match the Claude skill, and the skill zip exists', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const ai = require('../tools/build_ai.js');
  const root = path.join(__dirname, '..');
  const skill = fs.readFileSync(path.join(root, 'ai', 'claude', ai.name, 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: [a-z0-9-]+\ndescription: .{40,1024}\n---\n/, 'skill frontmatter');
  assert.equal(fs.readFileSync(path.join(root, 'ai', 'chatgpt', 'instructions.md'), 'utf8'), ai.gptInstructions(), 'run npm run build-ai');
  assert.ok(ai.gptInstructions().length < 8000, 'ChatGPT instructions are limited to 8,000 characters');
  assert.ok(fs.existsSync(path.join(root, 'dist', ai.name + '-claude-skill.zip')));
});
