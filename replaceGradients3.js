const fs = require('fs');
const path = require('path');

const srcPath = path.join(__dirname, 'frontend', 'src', 'screens');
const targetFiles = ['BudgetScreen.js', 'LoanFormScreen.js', 'NewAccountScreen.js'];

for (const file of targetFiles) {
  const fullPath = path.join(srcPath, file);
  if (fs.existsSync(fullPath)) {
    let content = fs.readFileSync(fullPath, 'utf8');
    content = content.replace(/\['rgba\\(90, 64, 195, 1\\)',\s*'rgba\\(66, 155, 251, 1\\)'\]/g, "['#6A52FC', '#429BFB']");
    content = content.replace(/\['rgba\\(111, 80, 234, 1\\)',\s*'rgba\\(189, 221, 255, 1\\)'\]/g, "['#6A52FC', '#429BFB']");
    fs.writeFileSync(fullPath, content);
    console.log('Updated: ' + fullPath);
  }
}
