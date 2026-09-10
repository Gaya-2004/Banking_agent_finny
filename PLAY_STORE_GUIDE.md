# 🚀 Google Play Store Deployment Guide
This guide provides a comprehensive, step-by-step walkthrough to publish the **Finny Banking Agent** mobile application to the Google Play Store.

---

## 📋 Prerequisites
Before you begin, ensure you have the following:
1. **Google Play Console Account**: Create one at [play.google.com/console](https://play.google.com/console/signup) ($25 one-time registration fee).
2. **Expo Account**: Create one at [expo.dev](https://expo.dev/signup).
3. **EAS CLI**: Installed globally on your computer.
   ```bash
   npm install -g eas-cli
   ```
4. **App Assets**: 
   - App Icon (1024x1024 PNG)
   - Splash Screen
   - Feature Graphic (1024x500 PNG)
   - Screenshots (Mobile, Tablet)

---

## 🛠️ Step 1: Configure Your Project
Your project is **already configured** with the necessary settings in `frontend/app.json` and `frontend/eas.json`.

### 1.1 Verify `app.json`
I have already updated your `frontend/app.json` with the following:
- **Package Name**: `com.finny.banking`
- **Version Code**: `1` (Must be incremented for every new Play Store upload)
- **Permissions**: `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`
- **Icons & Splash**: Linked to your existing assets.

### 1.2 EAS Build Configuration
I have created the `frontend/eas.json` file for you. You don't need to run `eas build:configure` unless you want to change the build profiles.

---

## 📦 Step 2: Build the Production App
Google Play requires an **Android App Bundle (.aab)** for production.

### 2.1 Login to Expo
```bash
eas login
```

### 2.2 Run the Build
**Important:** The EAS build command **must** be run from the `frontend/` directory (where `app.json` and `eas.json` are located).

```bash
cd frontend
npx eas build --platform android --profile production
```

**For testing on device (APK preview build):**
```bash
cd frontend
npx eas build --platform android --profile preview --clear-cache
```

- **Credentials**: If it's your first time, let Expo handle the generation of the Keystore/Upload Key.
- **Wait**: The build process can take 10-20 minutes. You will receive a URL to download the `.aab` (production) or `.apk` (preview) file once finished.

---

## 🏛️ Step 3: Create App on Google Play Console
1. Go to [Google Play Console](https://play.google.com/console).
2. Click **Create app**.
3. Fill in the **App details**:
   - **Name**: Finny Banking
   - **Default language**: English
   - **App or Game**: App
   - **Free or Paid**: Free
4. Accept the declarations and click **Create app**.

---

## 📝 Step 4: Complete the App Setup
Google Play requires you to complete several tasks before you can publish. Look for the **"Set up your app"** section on the dashboard:
1. **Set privacy policy**: Add a URL to your privacy policy.
2. **App access**: Declare if parts of your app are restricted based on login.
3. **Ads**: Declare if your app contains ads (usually "No").
4. **Content rating**: Complete the questionnaire to get an age rating.
5. **Target audience**: Select age groups (e.g., 18 and over).
6. **Data safety**: Complete the data safety form (explain what data you collect).

---

## 🖼️ Step 5: Store Listing
Under **Grow** > **Store presence** > **Main store listing**:
1. **Short description**: A brief summary of Finny Banking.
2. **Full description**: Detailed explanation of features (AI Banking Agent, Voice Chat, etc.).
3. **Graphics**:
   - Upload your 1024x1024 Icon.
   - Upload the 1024x500 Feature Graphic.
   - Upload at least 2-8 Screenshots for mobile.

---

## 🚀 Step 6: Release to Production
1. Navigate to **Release** > **Production**.
2. Click **Create new release**.
3. **App bundles**: Upload the `.aab` file you downloaded from Expo in Step 2.
4. **Release name**: e.g., "1.0.0".
5. **Release notes**: Explain what's new in this version.
6. Click **Save and examine**.
7. If there are no errors, click **Start rollout to Production**.

---

## 🧪 Recommendation: Start with Internal Testing
Before going straight to Production, it is highly recommended to use the **Internal Testing** track first:
1. Go to **Release** > **Testing** > **Internal testing**.
2. Upload your build there first.
3. Invite your team/friends (up to 100 people) using their email addresses to test the app instantly.

---

## 💡 Pro Tips
- **Environment Variables**: Ensure your `.env` variables for the backend URL are correctly configured for production.
- **Version Management**: Every time you build a new version for the Play Store, you MUST increment the `version` (e.g., "1.0.1") and `buildNumber` in `app.json`.
- **Review Time**: Your first app submission will take **4 to 7 days** for Google to review. Subsequent updates are faster.

## 🔧 Troubleshooting: Permission Denied / Prepare project Failed
If you see "Permission denied" or "Cannot open/mkdir" errors during the EAS build:
1. **Run from `frontend/`**: Always run `eas build` from the `frontend/` directory, not the repository root.
2. **Check OneDrive**: If your project is in OneDrive, ensure files are fully synced and not locked. Try pausing sync or moving the project outside OneDrive for the build.
3. **Clear cache**: Use `--clear-cache` when retrying: `npx eas build --platform android --profile preview --clear-cache`

---
*Created with ❤️ for Finny Banking Agent*
