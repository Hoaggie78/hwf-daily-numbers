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
