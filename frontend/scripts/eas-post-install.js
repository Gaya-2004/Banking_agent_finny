/**
 * EAS lifecycle hook: runs when `frontend/` is the EAS project root.
 * If `android/gradlew` is missing (e.g. shallow clone issue), run prebuild for the build platform.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const appRoot = path.join(__dirname, '..');
const gradlew = path.join(appRoot, 'android', 'gradlew');
const gradlewBat = path.join(appRoot, 'android', 'gradlew.bat');
const platform = process.env.EAS_BUILD_PLATFORM || 'android';

function hasGradleWrapper() {
  return fs.existsSync(gradlew) || fs.existsSync(gradlewBat);
}

if (hasGradleWrapper()) {
  console.log('[eas-post-install] android/gradlew present, skipping expo prebuild.');
  process.exit(0);
}

console.log('[eas-post-install] Missing android/gradlew; running expo prebuild...');
execSync(`npx expo prebuild --platform ${platform} --no-install`, {
  cwd: appRoot,
  stdio: 'inherit',
  shell: true,
});
