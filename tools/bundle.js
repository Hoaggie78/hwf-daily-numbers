// Builds dist/DailyNumbers.gs: every file in src/ joined into one file, so setting it up by hand means
// pasting ONE file into Extensions > Apps Script. Run: npm run bundle (the tests check it's up to date).
const fs = require('node:fs');
const path = require('node:path');

const ORDER = ['Core.js', 'Sample.js', 'Square.js', 'Sheet.js'];

function bundle() {
  const src = path.join(__dirname, '..', 'src');
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const head = [
    '/**',
    ' * @OnlyCurrentDoc',
    ' * Daily Numbers ' + pkg.version + ': a Hoagie Work Force demo. https://github.com/Hoaggie78/hwf-daily-numbers',
    ' * Paste this whole file into Extensions > Apps Script (replacing what is there), save, then reload the sheet.',
    ' * Generated from src/ by tools/bundle.js. Edit src/, not this file.',
    ' */',
    '',
  ].join('\n');
  return head + ORDER.map((f) => '// ===== ' + f + ' =====\n' + fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
}

if (require.main === module) {
  const out = path.join(__dirname, '..', 'dist', 'DailyNumbers.gs');
  fs.writeFileSync(out, bundle());
  console.log('wrote ' + path.relative(process.cwd(), out));
}
module.exports = { bundle, ORDER };
