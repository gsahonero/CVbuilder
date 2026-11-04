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

const fileContents = {};
scriptFiles.forEach(f => {
  fileContents[f] = fs.readFileSync(f, 'utf8');
});

// 1. Check global variables (top-level `var foo`)
const allVars = {};
scriptFiles.forEach(f => {
  const code = fileContents[f];
  const reVar = /(?:^|\n)\s*var\s+([a-zA-Z0-9_$]+)\s*=/g;
  let m;
  while ((m = reVar.exec(code)) !== null) {
    const varName = m[1];
    const line = code.substring(0, m.index).split('\n').length;
    if (!allVars[varName]) allVars[varName] = [];
    allVars[varName].push({ file: f, line });
  }
});

console.log('=== GLOBAL VARIABLE DECLARATIONS IN MULTIPLE FILES ===');
for (const [name, defs] of Object.entries(allVars)) {
  const uniqueFiles = new Set(defs.map(d => d.file));
  if (uniqueFiles.size > 1) {
    console.log(`Variable '${name}' declared across ${uniqueFiles.size} files:`);
    defs.forEach(d => console.log(`  - ${d.file}:${d.line}`));
  }
}

// 2. Search for common utility patterns: clone, esc, isObj, format, etc.
console.log('\n=== REPEATED UTILITY PATTERNS ===');

// Check escape functions
const escapeFuncs = [];
for (const [f, code] of Object.entries(fileContents)) {
  const matches = code.match(/(?:function\s+([a-zA-Z0-9_$]*esc[a-zA-Z0-9_$]*)|var\s+([a-zA-Z0-9_$]*esc[a-zA-Z0-9_$]*)\s*=)/gi);
  if (matches) {
    matches.forEach(m => escapeFuncs.push({ file: f, match: m.trim() }));
  }
}
console.log('Escape functions:', escapeFuncs);

// Check clone functions
const cloneFuncs = [];
for (const [f, code] of Object.entries(fileContents)) {
  const matches = code.match(/(?:function\s+([a-zA-Z0-9_$]*clone[a-zA-Z0-9_$]*)|var\s+([a-zA-Z0-9_$]*clone[a-zA-Z0-9_$]*)\s*=)/gi);
  if (matches) {
    matches.forEach(m => cloneFuncs.push({ file: f, match: m.trim() }));
  }
}
console.log('Clone functions:', cloneFuncs);

// Check date functions
const dateFuncs = [];
for (const [f, code] of Object.entries(fileContents)) {
  const matches = code.match(/(?:function\s+([a-zA-Z0-9_$]*date[a-zA-Z0-9_$]*)|var\s+([a-zA-Z0-9_$]*date[a-zA-Z0-9_$]*)\s*=)/gi);
  if (matches) {
    matches.forEach(m => dateFuncs.push({ file: f, match: m.trim() }));
  }
}
console.log('Date functions:', dateFuncs);

// Check el() or DOM helper
const elFuncs = [];
for (const [f, code] of Object.entries(fileContents)) {
  const matches = code.match(/(?:function\s+(el)\s*\(|var\s+(el)\s*=\s*function)/g);
  if (matches) {
    matches.forEach(m => elFuncs.push({ file: f, match: m.trim() }));
  }
}
console.log('el() helpers:', elFuncs);
