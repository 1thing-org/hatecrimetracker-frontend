// Store listings for the Hate Crime Tracker mobile app.
// iOS bundle id / Android package: org.onething.hatecrimetracker
export const IOS_APP_ID = "6504161404";
export const APP_STORE_URL =
  "https://apps.apple.com/us/app/anti-asian-hate-crime-tracker/id6504161404";
export const GOOGLE_PLAY_URL =
  "https://play.google.com/store/apps/details?id=org.onething.hatecrimetracker";

const getUA = () =>
  (typeof navigator !== "undefined" && navigator.userAgent) || "";

// Returns "ios", "android" or null (desktop / unknown).
export const getMobilePlatform = () => {
  const ua = getUA();
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  // iPadOS 13+ reports itself as a Mac; tell it apart by touch support.
  if (
    typeof navigator !== "undefined" &&
    navigator.platform === "MacIntel" &&
    navigator.maxTouchPoints > 1
  ) {
    return "ios";
  }
  return null;
};

// Plain iOS Safari shows Apple's native Smart App Banner (from the
// apple-itunes-app meta tag in public/index.html), so we skip our own banner
// there to avoid showing two. Other iOS browsers and in-app webviews
// (Chrome, Firefox, Facebook, Instagram, LINE, WeChat...) don't, so they get ours.
export const isIOSSafari = () => {
  const ua = getUA();
  return (
    getMobilePlatform() === "ios" &&
    /Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|FBAN|FBAV|Instagram|Line\/|MicroMessenger/i.test(
      ua
    )
  );
};

export const getStoreUrl = (platform) =>
  platform === "ios" ? APP_STORE_URL : GOOGLE_PLAY_URL;
