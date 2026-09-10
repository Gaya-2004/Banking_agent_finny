/**
 * EAS lifecycle hook when the monorepo *root* is the EAS project root:
 * install frontend deps if missing, then ensure android/gradlew via frontend script.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const frontendDir = path.join(__dirname, 'frontend');
const childScript = path.join(frontendDir, 'scripts', 'eas-post-install.js');
const expoPkg = path.join(frontendDir, 'node_modules', 'expo', 'package.json');

if (!fs.existsSync(expoPkg)) {
  console.log('[eas-build-post-install] Installing frontend dependencies (npm ci)...');
  execSync('npm ci', { cwd: frontendDir, stdio: 'inherit' });
}

console.log('[eas-build-post-install] Running frontend eas-post-install...');
execSync(`node "${childScript}"`, { stdio: 'inherit' });
