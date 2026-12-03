// Loads every src/*.js into one shared scope the way Apps Script does, with Google's services faked,
// and checks the Square requests: URLs, headers, the day's time window, paging and error messages.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(responder, props = { SQUARE_TOKEN: 'EAAA-test-token' }) {
  const calls = [];
  const ctx = {
    console: { warn() {}, log() {} },
    UrlFetchApp: {
      fetch(url, opts) {
        const body = opts.payload ? JSON.parse(opts.payload) : null;
        calls.push({ url, opts, body });
        const [code, data] = responder(url, body, calls.length);
        return { getResponseCode: () => code, getContentText: () => JSON.stringify(data) };
      },
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null }) },
    Session: { getScriptTimeZone: () => 'America/Los_Angeles' },
    Utilities: {
      // Enough of formatDate for the 'XXX' offset pattern: Pacific is -08:00 in winter, -07:00 in summer.
      formatDate(date, tz, pattern) {
        assert.equal(pattern, 'XXX');
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(date);
        const name = parts.find((p) => p.type === 'timeZoneName').value; // "GMT-08:00"
        return name === 'GMT' ? 'Z' : name.replace('GMT', '');
      },
    },
  };
  vm.createContext(ctx);
  const dir = path.join(__dirname, '..', 'src');
  for (const f of ['Core.js', 'Sample.js', 'Square.js', 'Sheet.js']) {
    vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  }
  return { ctx, calls };
}

const LOCATIONS = [200, { locations: [
  { id: 'L-closed', name: 'Old cart', status: 'INACTIVE', timezone: 'America/Los_Angeles' },
  { id: 'L1', name: 'Sample Café', status: 'ACTIVE', timezone: 'America/Los_Angeles' },
] }];

const usd = (amount) => ({ amount, currency: 'USD' });

test('reads one day from Square with paging, the right window, headers and labor', () => {
  const { ctx, calls } = load((url, body) => {
    if (url.endsWith('/v2/locations')) return LOCATIONS;
    if (url.endsWith('/v2/orders/search')) {
      if (!body.cursor) return [200, { orders: [{ line_items: [{ name: 'Latte', quantity: '1', gross_sales_money: usd(575) }], tenders: [{ type: 'CARD', amount_money: usd(575) }] }], cursor: 'page2' }];
      return [200, { orders: [{ line_items: [{ name: 'Drip coffee', quantity: '2', gross_sales_money: usd(650) }], tenders: [{ type: 'CASH', amount_money: usd(650) }] }] }];
    }
    if (url.endsWith('/v2/labor/shifts/search')) {
      return [200, { shifts: [{ start_at: '2026-12-02T06:00:00-08:00', end_at: '2026-12-02T12:00:00-08:00', wage: { hourly_rate: usd(2000) } }] }];
    }
    return [404, {}];
  });
  const { day, location } = ctx.squareDay_('2026-12-02', '');
  assert.equal(location.id, 'L1', 'skips inactive locations');
  assert.equal(day.orders, 2);
  assert.equal(day.gross, 1225);
  assert.deepEqual([day.card, day.cash], [575, 650]);
  assert.equal(day.laborCost, 12000);

  const search = calls.filter((c) => c.url.endsWith('/v2/orders/search'));
  assert.equal(search.length, 2);
  assert.equal(search[1].body.cursor, 'page2');
  assert.deepEqual(search[0].body.location_ids, ['L1']);
  assert.deepEqual(search[0].body.query.filter.state_filter.states, ['COMPLETED']);
  assert.deepEqual(search[0].body.query.filter.date_time_filter.closed_at,
    { start_at: '2026-12-02T00:00:00-08:00', end_at: '2026-12-03T00:00:00-08:00' });
  for (const c of calls) {
    assert.ok(c.url.startsWith('https://connect.squareup.com/'));
    assert.equal(c.opts.headers.Authorization, 'Bearer EAAA-test-token');
    assert.match(c.opts.headers['Square-Version'], /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(c.opts.muteHttpExceptions, true);
  }
});

test('summer days use the summer offset', () => {
  const { ctx, calls } = load((url) => url.endsWith('/v2/locations') ? LOCATIONS : [200, {}]);
  ctx.squareDay_('2026-07-04', '');
  const search = calls.find((c) => c.url.endsWith('/v2/orders/search'));
  assert.equal(search.body.query.filter.date_time_filter.closed_at.start_at, '2026-07-04T00:00:00-07:00');
});

test('no labor access still gives the sales numbers', () => {
  const { ctx } = load((url) => {
    if (url.endsWith('/v2/locations')) return LOCATIONS;
    if (url.endsWith('/v2/orders/search')) return [200, { orders: [{ line_items: [{ name: 'Latte', quantity: '1', gross_sales_money: usd(575) }] }] }];
    return [403, { errors: [{ code: 'INSUFFICIENT_SCOPES' }] }];
  });
  const { day } = ctx.squareDay_('2026-12-02', '');
  assert.equal(day.gross, 575);
  assert.equal(day.laborMinutes, 0);
});

test('plain-English errors for a bad token, a missing token and a wrong location', () => {
  let { ctx } = load(() => [401, { errors: [{ code: 'UNAUTHORIZED' }] }]);
  assert.throws(() => ctx.squareDay_('2026-12-02', ''), /refused the access token/);
  ({ ctx } = load(() => LOCATIONS, {}));
  assert.throws(() => ctx.squareDay_('2026-12-02', ''), /No Square access token yet/);
  ({ ctx } = load(() => LOCATIONS));
  assert.throws(() => ctx.squareDay_('2026-12-02', 'L-nope'), /location L-nope was not found/);
});

test('sandbox tokens go to the sandbox host when SQUARE_SANDBOX is yes', () => {
  const { ctx, calls } = load((url) => url.endsWith('/v2/locations') ? LOCATIONS : [200, {}], { SQUARE_TOKEN: 't', SQUARE_SANDBOX: 'yes' });
  ctx.squareDay_('2026-12-02', '');
  assert.ok(calls.every((c) => c.url.startsWith('https://connect.squareupsandbox.com/')));
});

test('the one-file paste version (dist/DailyNumbers.gs) is up to date and works the same', () => {
  const { bundle } = require('../tools/bundle.js');
  const file = path.join(__dirname, '..', 'dist', 'DailyNumbers.gs');
  assert.equal(fs.readFileSync(file, 'utf8'), bundle(), 'run npm run bundle');
  const calls = [];
  const ctx = {
    console: { warn() {}, log() {} },
    UrlFetchApp: { fetch(url, opts) { calls.push(url); const data = url.endsWith('/v2/locations') ? LOCATIONS[1] : { orders: [{ line_items: [{ name: 'Latte', quantity: '1', gross_sales_money: usd(575) }] }] }; return { getResponseCode: () => 200, getContentText: () => JSON.stringify(data) }; } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'SQUARE_TOKEN' ? 't' : null) }) },
    Session: { getScriptTimeZone: () => 'America/Los_Angeles' },
    Utilities: { formatDate: () => '-08:00' },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: 'DailyNumbers.gs' });
  for (const fn of ['onOpen', 'setUp', 'connectSquare', 'runDaily', 'backfill30', 'importCsvFolder', 'loadSampleData', 'turnOff']) {
    assert.equal(typeof ctx[fn], 'function', fn + ' is in the menu file');
  }
  assert.equal(ctx.squareDay_('2026-12-02', '').day.gross, 575);
});
