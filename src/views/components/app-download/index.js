import { useState } from "react";
import { useTranslation } from "react-i18next";
import appIcon from "../../../assets/images/app/app-icon.png";
import qrAppStore from "../../../assets/images/app/qr-app-store.svg";
import qrGooglePlay from "../../../assets/images/app/qr-google-play.svg";
import { getMobilePlatform, getStoreUrl, isIOSSafari } from "./appLinks";
import { AppStoreBadge, GooglePlayBadge, trackStoreClick } from "./StoreBadges";
import "./AppDownload.css";

const DISMISS_KEY = "hct.appBannerDismissedAt";
// After the visitor closes the banner, keep it hidden for this long.
const DISMISS_FOR_MS = 30 * 24 * 60 * 60 * 1000;

const wasDismissedRecently = () => {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY));
    return Boolean(at) && Date.now() - at < DISMISS_FOR_MS;
  } catch (e) {
    return false;
  }
};

const rememberDismissal = () => {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch (e) {
    // localStorage may be unavailable (private mode, blocked storage).
  }
};

// Desktop / tablet: a strip under the header with both store badges and QR
// codes so visitors can scan with their phone.
export const AppDownloadSection = () => {
  const { t } = useTranslation();
  return (
    <section className="app-download-section" aria-label={t("app_download.title")}>
      <div className="app-download-intro">
        <img src={appIcon} alt="" className="app-download-icon" />
        <div>
          <div className="app-download-title">{t("app_download.title")}</div>
          <div className="app-download-subtitle">{t("app_download.subtitle")}</div>
        </div>
      </div>
      <div className="app-download-stores">
        <div className="app-download-store">
          <img
            src={qrAppStore}
            className="app-download-qr"
            alt={t("app_download.qr_ios")}
            title={t("app_download.qr_ios")}
          />
          <AppStoreBadge placement="desktop_section" />
        </div>
        <div className="app-download-store">
          <img
            src={qrGooglePlay}
            className="app-download-qr"
            alt={t("app_download.qr_android")}
            title={t("app_download.qr_android")}
          />
          <GooglePlayBadge placement="desktop_section" />
        </div>
        <div className="app-download-scan-hint">{t("app_download.scan_hint")}</div>
      </div>
    </section>
  );
};

// Phones: a dismissible banner at the very top of the page that links
// straight to the store for the visitor's platform. It sits in the page flow
// (not fixed), so it never covers the map or other content.
export const MobileAppBanner = ({ platform }) => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(
    () => Boolean(platform) && !isIOSSafari() && !wasDismissedRecently()
  );
  if (!visible) return null;

  const close = () => {
    rememberDismissal();
    setVisible(false);
  };
  const storeName = platform === "ios" ? "App Store" : "Google Play";

  return (
    <div className="mobile-app-banner" role="region" aria-label={t("app_download.title")}>
      <button
        type="button"
        className="mobile-app-banner-close"
        aria-label={t("app_download.dismiss")}
        onClick={close}
      >
        ×
      </button>
      <img src={appIcon} alt="" className="mobile-app-banner-icon" />
      <div className="mobile-app-banner-text">
        <div className="mobile-app-banner-title">{t("app_download.banner_title")}</div>
        <div className="mobile-app-banner-subtitle">
          {t("app_download.banner_subtitle", { store: storeName })}
        </div>
      </div>
      <a
        className="mobile-app-banner-cta"
        href={getStoreUrl(platform)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackStoreClick(platform === "ios" ? "app_store" : "google_play", "mobile_banner")}
      >
        {t("app_download.get")}
      </a>
    </div>
  );
};

// Link for the mobile hamburger menu, so the app stays reachable after the
// banner is dismissed.
export const MobileMenuAppLink = () => {
  const { t } = useTranslation();
  const platform = getMobilePlatform();
  return (
    <div className="mobile-menu-app-links">
      <div className="mobile-menu-app-title">{t("app_download.title")}</div>
      {platform !== "android" && <AppStoreBadge placement="mobile_menu" />}
      {platform !== "ios" && <GooglePlayBadge placement="mobile_menu" />}
    </div>
  );
};

export { getMobilePlatform };
