const fs = require('fs');
const path = require('path');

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
        if (code[i] === '\\') i += 2; // skip escape
        else {
          if (code[i] === '\n') result += '\n';
          i++;
        }
      }
      i++; // closing quote
      result += '""';
      continue;
    }
    
    // Template string with backticks
    if (ch === '`') {
      i++;
      while (i < len && code[i] !== '`') {
        if (code[i] === '\\') i += 2;
        else {
          if (code[i] === '\n') result += '\n';
          i++;
        }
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

const rawContents = {};
const strippedContents = {};
scriptFiles.forEach(f => {
  rawContents[f] = fs.readFileSync(f, 'utf8');
  strippedContents[f] = stripStringsAndComments(rawContents[f]);
});

const indexHtml = fs.readFileSync('index.html', 'utf8');

// Find all top-level functions and variables
const allTopLevelVars = {};
const allTopLevelFuncs = {};
const allFuncs = {};

scriptFiles.forEach(f => {
  const stripped = strippedContents[f];
  const lines = stripped.split('\n');

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    
    // Top-level var declaration: line starts with 0-2 spaces, then 'var foo'
    const topVarMatch = line.match(/^(\s{0,2})var\s+([a-zA-Z0-9_$]+)\s*=/);
    if (topVarMatch) {
      const varName = topVarMatch[2];
      if (!allTopLevelVars[varName]) allTopLevelVars[varName] = [];
      allTopLevelVars[varName].push({ file: f, line: lineNum });
    }

    // Function declaration: (async)? function name(...)
    const fnMatch = line.match(/^(\s*)(?:async\s+)?function\s+([a-zA-Z0-9_$]+)\s*\(([^)]*)\)/);
    if (fnMatch) {
      const indent = fnMatch[1].length;
      const fnName = fnMatch[2];
      const params = fnMatch[3].trim();
      const isTopLevel = indent <= 2;
      const item = { file: f, line: lineNum, name: fnName, params, isTopLevel };
      
      if (!allFuncs[fnName]) allFuncs[fnName] = [];
      allFuncs[fnName].push(item);
      
      if (isTopLevel) {
        if (!allTopLevelFuncs[fnName]) allTopLevelFuncs[fnName] = [];
        allTopLevelFuncs[fnName].push(item);
      }
    }
  });
});

console.log('========================================================');
console.log('1. DUPLICATE FUNCTION DEFINITIONS (CROSS-FILE & IN-FILE)');
console.log('========================================================');
let dupFuncCount = 0;
for (const [name, defs] of Object.entries(allFuncs)) {
  if (defs.length > 1) {
    dupFuncCount++;
    console.log(`Function '${name}' defined ${defs.length} times:`);
    defs.forEach(d => console.log(`  - ${d.file}:${d.line} (${d.params}) [top-level: ${d.isTopLevel}]`));
  }
}
if (dupFuncCount === 0) console.log('None found.');

console.log('\n========================================================');
console.log('2. TOP-LEVEL VARIABLES DECLARED IN MULTIPLE FILES');
console.log('========================================================');
let dupVarCount = 0;
for (const [name, defs] of Object.entries(allTopLevelVars)) {
  const uniqueFiles = new Set(defs.map(d => d.file));
  if (uniqueFiles.size > 1) {
    dupVarCount++;
    console.log(`Top-level variable '${name}' declared across ${uniqueFiles.size} files:`);
    defs.forEach(d => console.log(`  - ${d.file}:${d.line}`));
  }
}
if (dupVarCount === 0) console.log('None found.');

console.log('\n========================================================');
console.log('3. UNUSED / DEAD TOP-LEVEL FUNCTIONS');
console.log('========================================================');
// Search if function name appears anywhere outside its declaration in all scriptFiles and index.html
let unusedCount = 0;
for (const [name, defs] of Object.entries(allTopLevelFuncs)) {
  let usageCount = 0;
  const wordRe = new RegExp('\\b' + name + '\\b', 'g');
  
  // Check index.html
  const htmlMatches = (indexHtml.match(wordRe) || []).length;
  usageCount += htmlMatches;

  // Check all scripts (raw contents)
  for (const [f, raw] of Object.entries(rawContents)) {
    const fileMatches = (raw.match(wordRe) || []).length;
    usageCount += fileMatches;
  }

  // If usageCount is equal to number of definitions, it is never called or passed anywhere!
  if (usageCount <= defs.length) {
    unusedCount++;
    console.log(`Potentially unused function '${name}' (only defined at ${defs.map(d => `${d.file}:${d.line}`).join(', ')})`);
  }
}
if (unusedCount === 0) console.log('None found.');
