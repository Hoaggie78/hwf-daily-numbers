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
