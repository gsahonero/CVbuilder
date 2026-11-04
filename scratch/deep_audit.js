const fs = require('fs');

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

const raw = {};
scriptFiles.forEach(f => raw[f] = fs.readFileSync(f, 'utf8'));

// Extract all function implementations
const functions = [];
scriptFiles.forEach(f => {
  const code = raw[f];
  // Match: (async\s+)?function\s+([a-zA-Z0-9_$]+)\s*\(([^)]*)\)\s*\{
  const re = /(?:async\s+)?function\s+([a-zA-Z0-9_$]+)\s*\(([^)]*)\)\s*\{/g;
  let m;
  while ((m = re.exec(code)) !== null) {
    const fnName = m[1];
    const params = m[2].trim();
    const startIdx = m.index;
    
    // Find matching closing brace
    let braceCount = 1;
    let i = re.lastIndex;
    while (i < code.length && braceCount > 0) {
      if (code[i] === '{') braceCount++;
      else if (code[i] === '}') braceCount--;
      i++;
    }
    const body = code.substring(re.lastIndex, i - 1).trim();
    const line = code.substring(0, startIdx).split('\n').length;
    functions.push({ file: f, name: fnName, params, body, line });
  }
});

console.log(`Found ${functions.length} function declarations.`);

// 1. Check for identical or normalized identical function bodies
const bodyMap = {};
functions.forEach(fn => {
  // Normalize whitespace
  const normBody = fn.body.replace(/\s+/g, ' ').trim();
  if (normBody.length > 10) { // ignore empty or trivial
    if (!bodyMap[normBody]) bodyMap[normBody] = [];
    bodyMap[normBody].push(fn);
  }
});

console.log('\n=== IDENTICAL FUNCTION BODIES ===');
let identicalCount = 0;
for (const [body, fns] of Object.entries(bodyMap)) {
  if (fns.length > 1) {
    identicalCount++;
    console.log(`Identical body shared by: ${fns.map(f => `${f.name} (${f.file}:${f.line})`).join(', ')}`);
    console.log(`  Body: ${body.substring(0, 100)}...`);
  }
}
if (identicalCount === 0) console.log('None found.');

// 2. Check each function for total references across all files
console.log('\n=== USAGE AUDIT FOR ALL FUNCTIONS ===');
const unreferenced = [];
const allCode = Object.values(raw).join('\n') + '\n' + fs.readFileSync('index.html', 'utf8') + '\n' + fs.readFileSync('test_logic.html', 'utf8');

functions.forEach(fn => {
  const re = new RegExp('\\b' + fn.name + '\\b', 'g');
  const matches = (allCode.match(re) || []).length;
  // If matched only 1 time, it means it only appears at its declaration site!
  if (matches <= 1) {
    unreferenced.push(fn);
  }
});

console.log(`Found ${unreferenced.length} functions with NO calls / references anywhere:`);
unreferenced.forEach(f => {
  console.log(`  - ${f.name} in ${f.file}:${f.line}`);
});
