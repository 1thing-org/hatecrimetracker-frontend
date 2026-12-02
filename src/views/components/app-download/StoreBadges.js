import ReactGA from "react-ga4";
import { FaApple } from "react-icons/fa";
import { APP_STORE_URL, GOOGLE_PLAY_URL } from "./appLinks";

const GooglePlayLogo = () => (
  <svg viewBox="0 0 24 26" width="22" height="24" aria-hidden="true">
    <path fill="#00A0FF" d="M1 1 L13 13 L1 25 Z" />
    <path fill="#00F076" d="M1 1 L17 9.73 L13 13 Z" />
    <path fill="#FF3A44" d="M1 25 L13 13 L17 16.27 Z" />
    <path fill="#FFD500" d="M17 9.73 L23 13 L17 16.27 L13 13 Z" />
  </svg>
);

export const trackStoreClick = (store, placement) => {
  try {
    ReactGA.event({ category: "app_download", action: `click_${store}`, label: placement });
  } catch (e) {
    // analytics must never break navigation
  }
};

export const AppStoreBadge = ({ placement }) => (
  <a
    className="store-badge"
    href={APP_STORE_URL}
    target="_blank"
    rel="noopener noreferrer"
    aria-label="Download on the App Store"
    onClick={() => trackStoreClick("app_store", placement)}
  >
    <FaApple className="store-badge-icon" size={26} aria-hidden="true" />
    <span className="store-badge-text">
      <span className="store-badge-small">Download on the</span>
      <span className="store-badge-large">App Store</span>
    </span>
  </a>
);

export const GooglePlayBadge = ({ placement }) => (
  <a
    className="store-badge"
    href={GOOGLE_PLAY_URL}
    target="_blank"
    rel="noopener noreferrer"
    aria-label="Get it on Google Play"
    onClick={() => trackStoreClick("google_play", placement)}
  >
    <span className="store-badge-icon">
      <GooglePlayLogo />
    </span>
    <span className="store-badge-text">
      <span className="store-badge-small">GET IT ON</span>
      <span className="store-badge-large">Google Play</span>
    </span>
  </a>
);
