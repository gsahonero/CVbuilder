const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const idMatches = html.match(/id=["']([^"']+)["']/g) || [];
const ids = {};
idMatches.forEach(m => {
  const match = m.match(/id=["']([^"']+)["']/);
  if (match) {
    const id = match[1];
    ids[id] = (ids[id] || 0) + 1;
  }
});
let dup = 0;
for (const [id, count] of Object.entries(ids)) {
  if (count > 1) {
    dup++;
    console.log(`Duplicate ID in index.html: '${id}' (${count} times)`);
  }
}
if (dup === 0) console.log('No duplicate IDs in index.html! Total unique IDs: ' + Object.keys(ids).length);
