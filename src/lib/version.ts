/**
 * One place for the product's name and version.
 *
 * The About panel used to hard-code "SCRAYPR v2.4" and the APK hard-coded its
 * own label, so the two drifted apart and the web app kept announcing a name
 * that no longer exists. Both now read from here (the Android shell mirrors it
 * in android/app/build.gradle — bump both when shipping a build).
 */
export const APP_NAME = "Sportykit";
export const APP_TAGLINE = "Predict · Win · Enjoy";
export const APP_VERSION = "2.5.1";
