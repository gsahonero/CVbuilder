const fs = require('fs');

function stripStringsAndComments(code) {
  let result = '';
  let i = 0;
  const len = code.length;
  
  while (i < len) {
    const ch = code[i];
    const next = code[i + 1];
    
    // Line comment
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && code[i] !== '\n') i++;
      result += '\n';
      continue;
    }
    
    // Block comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) {
        if (code[i] === '\n') result += '\n';
        i++;
      }
      i += 2;
      continue;
    }
    
    // Single or double quote string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i++;
      while (i < len && code[i] !== quote) {
        if (code[i] === '\\') i++; // skip escaped char
        if (code[i] === '\n') result += '\n';
        i++;
      }
      i++; // closing quote
      result += '""';
      continue;
    }
    
    // Template string with backticks
    if (ch === '`') {
      i++;
      while (i < len && code[i] !== '`') {
        if (code[i] === '\\') i++;
        if (code[i] === '\n') result += '\n';
        // Note: we can ignore ${} for now because templates here are HTML/LaTeX templates
        i++;
      }
      i++;
      result += '""';
      continue;
    }
    
    result += ch;
    i++;
  }
  return result;
}

const scriptFiles = [
  'js/section_defs.js',
  'js/constants.js',
  'js/translations.js',
  'js/compiler.js',
  'js/database.js',
  'js/importer.js',
  'js/integrity.js',
  'js/exporter.js',
  'js/ats.js',
  'js/ai_tools.js',
  'js/ai.js',
  'js/editor.js',
  'presets/tours.js',
  'js/tour.js',
  'configs/guide_scratch.js',
  'configs/guide_usage.js',
  'configs/guide_templates.js',
  'js/app.js'
];

console.log('Testing stripStringsAndComments...');
const strippedConstants = stripStringsAndComments(fs.readFileSync('js/constants.js', 'utf8'));
console.log('constants.js lines before/after:', fs.readFileSync('js/constants.js', 'utf8').split('\n').length, strippedConstants.split('\n').length);
console.log('Contains getElementPath in stripped constants?', strippedConstants.includes('getElementPath'));
