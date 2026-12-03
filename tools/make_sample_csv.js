// Writes sample/square-transactions-sample.csv: 7 made-up days shaped like a Square "Transactions" export,
// for trying the CSV-folder route without a Square account. Usage: node tools/make_sample_csv.js [end YYYY-MM-DD]
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/Core.js');
const sample = require('../src/Sample.js');

const end = process.argv[2] || new Date(Date.now() - 864e5).toISOString().slice(0, 10);
const money = (c) => (c < 0 ? '($' + (-c / 100).toFixed(2) + ')' : '$' + (c / 100).toFixed(2));
const head = ['Date', 'Time', 'Time Zone', 'Gross Sales', 'Discounts', 'Net Sales', 'Tax', 'Tip', 'Partial Refunds', 'Total Collected', 'Card', 'Cash', 'Other Tender', 'Description'];
const lines = [head];
for (const day of sample.sampleDays(end, 7)) {
  // Spread the day's totals over its tickets; the last ticket takes the rounding remainder.
  const [y, m, d] = day.date.split('-');
  const n = day.orders;
  const names = Object.keys(day.items);
  const share = (total, i) => (i < n - 1 ? Math.floor(total / n) : total - Math.floor(total / n) * (n - 1));
  for (let i = 0; i < n; i++) {
    const gross = share(day.gross, i), disc = share(day.discounts, i), refund = i === n - 1 ? day.refunds : 0;
    const tax = share(day.tax, i), tip = share(day.tips, i);
    const card = share(day.card, i), cash = share(day.cash, i), other = share(day.other, i);
    const minute = 7 * 60 + Math.floor(i * (12 * 60) / n);
    lines.push([`${m}/${d}/${y}`, `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00`, 'Pacific Time',
      money(gross), money(-disc), money(gross - disc), money(tax), money(tip), money(-refund), money(card + cash + other),
      money(card), money(cash), money(other), names[i % names.length]]);
  }
}
const out = path.join(__dirname, '..', 'sample', 'square-transactions-sample.csv');
fs.writeFileSync(out, lines.map((r) => r.map((v) => (/[",]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v)).join(',')).join('\n') + '\n');
const check = core.summarizeTransactionsCsv(lines);
console.log(`wrote ${path.relative(process.cwd(), out)}: ${lines.length - 1} tickets, ${check.length} days, ${check[0].date} to ${check[check.length - 1].date}`);
