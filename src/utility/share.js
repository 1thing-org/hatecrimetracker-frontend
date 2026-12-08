import config from "../configs/appConfig";

export const SITE_ORIGIN = "https://hatecrimetracker.1thing.org";

export function getIncidentPermalink(id) {
  if (!id) return null;
  const origin =
    typeof window !== "undefined" && window.location && window.location.origin
      ? window.location.origin
      : SITE_ORIGIN;
  return `${origin}/incidents/${encodeURIComponent(id)}`;
}

/**
 * URL backed by the API's dynamic Open Graph preview endpoint (/share/<id>),
 * which renders per-incident og:title / og:description / og:image for social
 * crawlers (WeChat, X, LinkedIn, Facebook, iMessage) and redirects browsers
 * to /incidents/<id>.
 */
export function getIncidentSharePreviewUrl(id) {
  if (!id) return null;
  const apiBase = (config && config.api_endpoint) || "https://api.hatecrimetracker.1thing.org";
  return `${apiBase.replace(/\/+$/, "")}/share/${encodeURIComponent(id)}`;
}

export async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const input = document.createElement("input");
  input.value = text;
  document.body.appendChild(input);
  input.select();
  document.execCommand("copy");
  document.body.removeChild(input);
}

/**
 * Share an incident using the native Web Share API when available on mobile,
 * or fall back to copying the permalink to the clipboard.
 * Returns "shared" | "copied" | "cancelled".
 */
export async function shareOrCopyIncident(id, title) {
  const permalink = getIncidentPermalink(id);
  if (!permalink) return "cancelled";

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: title || "Anti-Asian Hate Crime Tracker",
        url: permalink,
      });
      return "shared";
    } catch (err) {
      if (err && err.name === "AbortError") {
        return "cancelled";
      }
      // Fall through to clipboard copy if navigator.share fails
    }
  }

  await copyTextToClipboard(permalink);
  return "copied";
}
