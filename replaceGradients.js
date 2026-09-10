const fs = require('fs');
const path = require('path');

const srcPath = path.join(__dirname, 'frontend', 'src');

const replacements = [
  { from: /\['#8875FF',\s*'#2BD1D1'\]/g, to: "['#6A52FC', '#429BFB']" },
  { from: /\['#429BFB',\s*'#2BD1D1'\]/g, to: "['#6A52FC', '#429BFB']" },
  { from: /\['#8F55FF',\s*'#429BFB'\]/g, to: "['#6A52FC', '#429BFB']" },
  { from: /\['#15192B',\s*'#8875FF'\]/g, to: "['#6A52FC', '#429BFB']" },
  { from: /\['rgba\\(90, 64, 195, 1\\)',\s*'rgba\\(66, 155, 251, 1\\)'\]/g, to: "['#6A52FC', '#429BFB']" },
  { from: /\['rgba\\(111, 80, 234, 1\\)',\s*'rgba\\(189, 221, 255, 1\\)'\]/g, to: "['#6A52FC', '#429BFB']" },
  { from: /\['#A8E6CF',\s*'#88D8B0'\]/g, to: "['#9DE8D7', '#86D7C3']" }
];

function processDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      processDir(fullPath);
    } else if (fullPath.endsWith('.js')) {
      let content = fs.readFileSync(fullPath, 'utf8');
      let changed = false;
      for (const rep of replacements) {
        if (content.match(rep.from)) {
          content = content.replace(rep.from, rep.to);
          changed = true;
        }
      }
      if (changed) {
        fs.writeFileSync(fullPath, content);
        console.log('Updated: ' + fullPath);
      }
    }
  }
}

processDir(srcPath);
