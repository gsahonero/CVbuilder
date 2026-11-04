const fs = require('fs');

// 1. Update js/constants.js
let constants = fs.readFileSync('js/constants.js', 'utf8');
const eol = constants.includes('\r\n') ? '\r\n' : '\n';

const topUtils = [
  '// ── CORE FOUNDATION UTILITY FUNCTIONS ──',
  'function isObj(x) { return Boolean(x && typeof x === \'object\' && !Array.isArray(x)); }',
  'function clone(x) { return JSON.parse(JSON.stringify(x)); }',
  'function human(s) {',
  '  if (!s) return \'\';',
  '  var clean = String(s).replace(/_/g, \' \');',
  '  return clean.charAt(0).toUpperCase() + clean.slice(1);',
  '}',
  'function esc(s) {',
  '  return String(s == null ? \'\' : s)',
  '    .replace(/&/g, \'&amp;\')',
  '    .replace(/</g, \'&lt;\')',
  '    .replace(/>/g, \'&gt;\')',
  '    .replace(/"/g, \'&quot;\')',
  '    .replace(/\'/g, \'&#039;\');',
  '}',
  ''
].join(eol);

// Remove any earlier topUtils block if present
constants = constants.replace(/\/\/ ── CORE FOUNDATION UTILITY FUNCTIONS ──[\s\S]*?var esc = htmlEscape;\s*/, '');
constants = constants.replace(/\/\/ ── CORE FOUNDATION UTILITY FUNCTIONS ──[\s\S]*?function esc\(s\) \{[\s\S]*?\}\s*/, '');

constants = topUtils + eol + constants;

fs.writeFileSync('js/constants.js', constants, 'utf8');
console.log('Updated js/constants.js with esc, human, clone, isObj');

// 2. Remove duplicate isObj in js/integrity.js
let integrity = fs.readFileSync('js/integrity.js', 'utf8');
integrity = integrity.replace(/\s*\/\/ Helper to check if a value is a plain object\s*function isObj\(val\) \{\s*return val !== null && typeof val === 'object' && !Array\.isArray\(val\);\s*\}/, '');
fs.writeFileSync('js/integrity.js', integrity, 'utf8');
console.log('Updated js/integrity.js (removed duplicate isObj)');

// 3. Remove duplicate isObj in js/ats.js
let ats = fs.readFileSync('js/ats.js', 'utf8');
ats = ats.replace(/\s*function isObj\(o\) \{\s*return typeof o === 'object' && o !== null;\s*\}/, '');
fs.writeFileSync('js/ats.js', ats, 'utf8');
console.log('Updated js/ats.js (removed duplicate isObj)');
