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
