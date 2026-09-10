# Capture Android crash logs for com.finny.banking (requires USB debugging + adb in PATH).
# Usage: .\scripts\android-logcat.ps1
$ErrorActionPreference = "Stop"
if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
  Write-Host "adb not found. Install Android SDK Platform-Tools and add to PATH." -ForegroundColor Red
  Write-Host "https://developer.android.com/tools/releases/platform-tools" -ForegroundColor Yellow
  exit 1
}
adb devices
adb logcat -c
Write-Host "Launch the app on the phone now. Press Ctrl+C when done.`n" -ForegroundColor Cyan
adb logcat *:S ReactNative:V ReactNativeJS:V AndroidRuntime:E libc:F DEBUG:F ActivityManager:I | Select-String -Pattern "finny|AndroidRuntime|ReactNativeJS|FATAL|com.finny.banking"
