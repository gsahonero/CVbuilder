const fs = require('fs');
const css = fs.readFileSync('css/main.css', 'utf8');

// Check duplicate @keyframes
const keyframes = css.match(/@keyframes\s+([a-zA-Z0-9_-]+)/g) || [];
const kfMap = {};
keyframes.forEach(k => {
  const name = k.replace(/@keyframes\s+/, '');
  kfMap[name] = (kfMap[name] || 0) + 1;
});
for (const [name, count] of Object.entries(kfMap)) {
  if (count > 1) console.log(`Duplicate @keyframes: '${name}' (${count} times)`);
}

console.log('CSS audit complete.');
