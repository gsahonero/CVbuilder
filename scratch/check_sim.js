const fs = require('fs');

const files = fs.readdirSync('js').filter(f => f.endsWith('.js')).map(f => 'js/' + f);

// Extract functions
const funcs = [];
files.forEach(file => {
  const code = fs.readFileSync(file, 'utf8');
  const re = /(?:async\s+)?function\s+([a-zA-Z0-9_$]+)\s*\(([^)]*)\)\s*\{([\s\S]*?)\n\}/g;
  let m;
  while ((m = re.exec(code)) !== null) {
    const name = m[1];
    const params = m[2].trim();
    const body = m[3].trim();
    const line = code.substring(0, m.index).split('\n').length;
    funcs.push({ file, name, params, body, line });
  }
});

console.log('Total functions extracted:', funcs.length);

// Check function name similarity
for (let i = 0; i < funcs.length; i++) {
  for (let j = i + 1; j < funcs.length; j++) {
    const f1 = funcs[i];
    const f2 = funcs[j];
    
    // Check identical body (ignoring whitespace and variable names if possible)
    const b1 = f1.body.replace(/\s+/g, ' ');
    const b2 = f2.body.replace(/\s+/g, ' ');
    if (b1 === b2 && b1.length > 15) {
      console.log(`\nExact same body in ${f1.name} (${f1.file}:${f1.line}) and ${f2.name} (${f2.file}:${f2.line})`);
      console.log('  Body:', b1.substring(0, 80));
    }
  }
}
