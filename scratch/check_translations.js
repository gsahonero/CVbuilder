const fs = require('fs');
const content = fs.readFileSync('js/translations.js', 'utf8');

// Find all keys in en and es blocks
function getKeysFromBlock(blockText) {
  const keys = {};
  const re = /"([^"]+)"\s*:/g;
  let m;
  while ((m = re.exec(blockText)) !== null) {
    const k = m[1];
    keys[k] = (keys[k] || 0) + 1;
  }
  return keys;
}

const enBlock = content.match(/"en":\s*\{([\s\S]*?)\n\s*\},/);
const esBlock = content.match(/"es":\s*\{([\s\S]*?)\n\s*\}/);

if (enBlock) {
  const enKeys = getKeysFromBlock(enBlock[1]);
  for (const [k, count] of Object.entries(enKeys)) {
    if (count > 1) console.log(`Duplicate key in EN translations: '${k}' (${count} times)`);
  }
}

if (esBlock) {
  const esKeys = getKeysFromBlock(esBlock[1]);
  for (const [k, count] of Object.entries(esKeys)) {
    if (count > 1) console.log(`Duplicate key in ES translations: '${k}' (${count} times)`);
  }
}

console.log('Translation key audit complete.');
