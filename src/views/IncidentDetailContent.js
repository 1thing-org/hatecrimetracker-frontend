import React, { useEffect, useRef, useState } from "react";
import Modal from "react-modal";
import moment from "moment";
import { Row, Col, CardImg } from "reactstrap";
import { useTranslation } from "react-i18next";
import {
  FaUser,
  FaNewspaper,
  FaLink,
  FaCheck,
  FaShareAlt,
  FaTwitter,
  FaFacebookF,
  FaLinkedinIn,
} from "react-icons/fa";
import { stateFullName } from "../utility/Utils";
import {
  copyTextToClipboard,
  getIncidentPermalink,
  getIncidentSharePreviewUrl,
} from "../utility/share";
import donationIcon from "../assets/images/icons/donation.svg";
import policeTipLineIcon from "../assets/images/icons/police-line.svg";
import helpTheVictimIcon from "../assets/images/icons/victim-support.svg";
import openInNewTab from "../assets/images/icons/launch_black_24dp.svg";
import "./IncidentDetail.css";

const VIDEO_EXT_RE = /\.(mp4|mov|m4v|avi|wmv|mkv|webm|3gp)(?:\?|$)/i;
export const isVideoUrl = (url) => VIDEO_EXT_RE.test(url || "");

export const isUserReportIncident = (incident) => {
  if (!incident) return false;
  const normalizedType = String(incident.type || "").toLowerCase();
  if (normalizedType === "self_report") return true;
  if (!incident.type && !incident.url) {
    return (
      (Array.isArray(incident.attachments) && incident.attachments.length > 0) ||
      !!incident.contact_name ||
      !!incident.contact_email ||
      !!incident.contact_phone_number ||
      incident.self_report_status === "approved" ||
      incident.self_report_status === "new"
    );
  }
  return false;
};

export const getIncidentTitle = (incident) => {
  if (incident?.title_translate) {
    for (const [, value] of Object.entries(incident.title_translate)) {
      if (value) return value;
    }
  }
  return incident?.title || "";
};

export const getIncidentAbstract = (incident) => {
  if (incident?.abstract_translate) {
    for (const [, value] of Object.entries(incident.abstract_translate)) {
      if (value) return value;
    }
  }
  return incident?.abstract || "";
};

/**
 * Shared detail view rendered identically inside both the /home incident modal
 * and the standalone /incidents/:id page.
 */
const IncidentDetailContent = ({ incident, onOpenGallery }) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const shareMenuRef = useRef(null);

  // Built-in lightbox fallback used on the standalone /incidents/:id page
  // (when parent doesn't supply onOpenGallery).
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);

  const attachments = Array.isArray(incident?.attachments) ? incident.attachments : [];

  useEffect(() => {
    setCopied(false);
    setShareMenuOpen(false);
  }, [incident?.id]);

  useEffect(() => {
    if (!shareMenuOpen) return;
    const handleOutside = (e) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target)) {
        setShareMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setShareMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [shareMenuOpen]);

  useEffect(() => {
    if (!galleryOpen || attachments.length === 0) return;
    const onKey = (e) => {
      if (e.key === "ArrowRight") setGalleryIndex((i) => (i + 1) % attachments.length);
      else if (e.key === "ArrowLeft") setGalleryIndex((i) => (i - 1 + attachments.length) % attachments.length);
      else if (e.key === "Escape") setGalleryOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [galleryOpen, attachments.length]);

  if (!incident) return null;

  const isUserReport = isUserReportIncident(incident);
  const title = getIncidentTitle(incident);
  const abstract = getIncidentAbstract(incident);
  const locationLabel = stateFullName(incident.incident_location) || incident.incident_location || "";
  const dateLabel = incident.incident_time ? moment(incident.incident_time).format("MM/DD/YYYY") : "";
  const hasHelp = Boolean(
    incident.donation_link ||
      (incident.police_tip_line && incident.police_tip_line !== "NA") ||
      incident.help_the_victim
  );

  const permalink = getIncidentPermalink(incident.id);
  const sharePreviewUrl = getIncidentSharePreviewUrl(incident.id) || permalink;
  const shareHeadline =
    title ||
    (isUserReport
      ? t("incident_detail.user_reported_incident")
      : t("website.name"));

  const handleCopyLink = async () => {
    if (!permalink) return;
    try {
      await copyTextToClipboard(permalink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Failed to copy link:", e);
    }
  };

  const handleShareClick = async () => {
    if (!permalink) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: shareHeadline,
          url: permalink,
        });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    setShareMenuOpen((open) => !open);
  };

  const handleAttachmentClick = (idx) => {
    if (typeof onOpenGallery === "function") {
      onOpenGallery(attachments, idx);
    } else {
      setGalleryIndex(idx);
      setGalleryOpen(true);
    }
  };

  return (
    <div className="incident-detail-content">
      <div className="incident-detail-topbar">
        <span className={`incident-detail-badge ${isUserReport ? "user-report" : "news-report"}`}>
          {isUserReport ? <FaUser aria-hidden="true" /> : <FaNewspaper aria-hidden="true" />}
          {isUserReport ? t("user_reported") : t("media_reported")}
        </span>

        {permalink && (
          <div className="incident-detail-actions" ref={shareMenuRef}>
            <button
              type="button"
              className="incident-detail-copy-btn"
              onClick={handleCopyLink}
              aria-label="Copy link to incident"
            >
              {copied ? <FaCheck aria-hidden="true" /> : <FaLink aria-hidden="true" />}
              {copied ? t("copied") : t("copy_link")}
            </button>

            <div className="incident-share-wrapper">
              <button
                type="button"
                className="incident-detail-share-btn"
                onClick={handleShareClick}
                aria-label="Share incident"
                aria-expanded={shareMenuOpen}
                aria-haspopup="menu"
              >
                <FaShareAlt aria-hidden="true" />
                {t("share")}
              </button>

              {shareMenuOpen && (
                <div className="incident-share-menu" role="menu" aria-label="Share options">
                  <a
                    role="menuitem"
                    className="incident-share-menu-item"
                    href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareHeadline)}&url=${encodeURIComponent(sharePreviewUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShareMenuOpen(false)}
                  >
                    <FaTwitter aria-hidden="true" /> {t("share_on_x")}
                  </a>
                  <a
                    role="menuitem"
                    className="incident-share-menu-item"
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(sharePreviewUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShareMenuOpen(false)}
                  >
                    <FaFacebookF aria-hidden="true" /> {t("share_on_facebook")}
                  </a>
                  <a
                    role="menuitem"
                    className="incident-share-menu-item"
                    href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(sharePreviewUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShareMenuOpen(false)}
                  >
                    <FaLinkedinIn aria-hidden="true" /> {t("share_on_linkedin")}
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <h2 className="incident-title">
        {title || (isUserReport ? t("user_reported_incidents") : t("media_reported"))}
      </h2>

      <p className="location-time">
        {[locationLabel, dateLabel].filter(Boolean).join(" | ")}
      </p>

      {abstract && <p className="description">{abstract}</p>}

      {attachments.length > 0 && (
        <div className="incident-detail-attachments">
          <Row className="gx-2 gy-2">
            {attachments.map((url, i) => (
              <Col xs="4" md="3" key={`${i}-${url}`}>
                {isVideoUrl(url) ? (
                  <video
                    src={url}
                    muted
                    playsInline
                    preload="metadata"
                    className="incident-detail-thumb"
                    onClick={() => handleAttachmentClick(i)}
                  />
                ) : (
                  <CardImg
                    alt={`attachment-${i + 1}`}
                    src={url}
                    loading="lazy"
                    className="incident-detail-thumb"
                    onClick={() => handleAttachmentClick(i)}
                  />
                )}
              </Col>
            ))}
          </Row>
        </div>
      )}

      {incident.url && (
        <div className="incident-detail-source-row">
          <a
            className="link-text"
            href={incident.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("link_to_news_source")}
          </a>
          <img className="open-in-new" src={openInNewTab} alt="open in new tab" />
        </div>
      )}

      {hasHelp && (
        <div className="support">
          <div className="title-with-line">
            <div className="title">{t("how_to_help")}</div>
            <div className="divider" />
          </div>
          {incident.donation_link && (
            <div className="support-item">
              <img className="icon" src={donationIcon} alt="donation link" />
              <div>
                <a
                  className="donation-link link-text"
                  href={incident.donation_link}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("make_a_donation")}
                </a>
                <img className="open-in-new" src={openInNewTab} alt="open in new tab" />
              </div>
            </div>
          )}
          {incident.police_tip_line && incident.police_tip_line !== "NA" && (
            <div className="support-item">
              <img className="icon" src={policeTipLineIcon} alt="police tip line" />
              <p className="support-text">
                <b>{t("police_tip_line")}</b>: {incident.police_tip_line}
              </p>
            </div>
          )}
          {incident.help_the_victim && (
            <div className="support-item">
              <img className="icon" src={helpTheVictimIcon} alt="help the victim" />
              <p className="support-text">
                <b>{t("other_ways_to_help")}</b>: {incident.help_the_victim}
              </p>
            </div>
          )}
        </div>
      )}

      {typeof onOpenGallery !== "function" && galleryOpen && (
        <Modal
          isOpen={galleryOpen}
          onRequestClose={() => setGalleryOpen(false)}
          ariaHideApp={false}
          contentLabel="Attachment gallery"
          style={{
            overlay: {
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "rgba(0, 0, 0, 0.9)",
              zIndex: 1000,
            },
            content: {
              position: "fixed",
              inset: 0,
              background: "transparent",
              border: "none",
              padding: 0,
              overflow: "hidden",
            },
          }}
          className="gallery-modal"
        >
          <div className="gallery-root" onClick={() => setGalleryOpen(false)}>
            <button
              type="button"
              className="gallery-close"
              onClick={(e) => {
                e.stopPropagation();
                setGalleryOpen(false);
              }}
              aria-label="Close"
            >
              ×
            </button>
            {attachments.length > 1 && (
              <button
                type="button"
                className="gallery-nav gallery-prev"
                onClick={(e) => {
                  e.stopPropagation();
                  setGalleryIndex((i) => (i - 1 + attachments.length) % attachments.length);
                }}
                aria-label="Previous"
              >
                ‹
              </button>
            )}
            <div className="gallery-stage" onClick={(e) => e.stopPropagation()}>
              {attachments[galleryIndex] &&
                (isVideoUrl(attachments[galleryIndex]) ? (
                  <video
                    key={attachments[galleryIndex]}
                    src={attachments[galleryIndex]}
                    controls
                    autoPlay
                    playsInline
                    className="gallery-media"
                  />
                ) : (
                  <img
                    key={attachments[galleryIndex]}
                    src={attachments[galleryIndex]}
                    alt={`attachment ${galleryIndex + 1}`}
                    className="gallery-media"
                  />
                ))}
            </div>
            {attachments.length > 1 && (
              <button
                type="button"
                className="gallery-nav gallery-next"
                onClick={(e) => {
                  e.stopPropagation();
                  setGalleryIndex((i) => (i + 1) % attachments.length);
                }}
                aria-label="Next"
              >
                ›
              </button>
            )}
            {attachments.length > 1 && (
              <div className="gallery-counter" onClick={(e) => e.stopPropagation()}>
                {galleryIndex + 1} / {attachments.length}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default IncidentDetailContent;
