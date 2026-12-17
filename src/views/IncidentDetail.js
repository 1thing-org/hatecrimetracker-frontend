import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useCookies } from "react-cookie";
import { useTranslation } from "react-i18next";
import { Spinner } from "reactstrap";
import "rsuite/dist/rsuite.min.css";
import * as incidentsService from "../services/incidents";
import { getBrowserLang, SUPPORTED_LANGUAGES } from "../utility/Languages";
import { stateFullName } from "../utility/Utils";
import TopNavbar from "./components/navbar/TopNavbar";
import MobileMenu from "./components/navbar/MobileMenu";
import { MobileAppBanner, getMobilePlatform } from "./components/app-download";
import IncidentDetailContent, { getIncidentTitle } from "./IncidentDetailContent";
import "./IncidentDetail.css";

const isAbortError = (err) =>
  err?.name === "CanceledError" ||
  err?.name === "AbortError" ||
  err?.code === "ERR_CANCELED";

const IncidentDetail = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const [cookies, setCookie] = useCookies(["lang"]);
  const { t, i18n } = useTranslation();

  const initialLang = searchParams.get("lang") || cookies.lang || getBrowserLang();
  const [selectedLangCode, setSelectedLangCode] = useState(initialLang);
  const [deviceSize, setDeviceSize] = useState(window.innerWidth);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);

  const mobilePlatform = getMobilePlatform();
  const supportLanguages = useMemo(
    () =>
      Object.entries(SUPPORTED_LANGUAGES).map(([value, label]) => ({
        value,
        label,
      })),
    []
  );

  const setSelectedLang = (langCode) => {
    setCookie("lang", langCode, { path: "/" });
    setSelectedLangCode(langCode);
  };

  useEffect(() => {
    i18n.changeLanguage(selectedLangCode);
  }, [i18n, selectedLangCode]);

  useEffect(() => {
    const onResize = () => {
      const next = window.innerWidth;
      setDeviceSize(next);
      if (next > 786) {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setError(null);

    incidentsService
      .getIncidentById(id, selectedLangCode, controller.signal)
      .then((data) => {
        if (!data || !data.id) {
          setNotFound(true);
          setIncident(null);
        } else {
          setIncident(data);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (isAbortError(err)) return;
        const status = err?.response?.status;
        if (status === 404) {
          setNotFound(true);
        } else {
          console.error("Failed to load incident detail:", err);
          setError(t("incident_detail.error_load"));
        }
        setLoading(false);
      });

    return () => controller.abort();
  }, [id, selectedLangCode, t]);

  useEffect(() => {
    const previousTitle = document.title;
    const headline = getIncidentTitle(incident);
    if (headline) {
      document.title = `${headline} - ${t("website.name")}`;
    }
    return () => {
      document.title = previousTitle;
    };
  }, [incident, t]);

  const stateName = incident?.incident_location
    ? stateFullName(incident.incident_location)
    : null;

  return (
    <div className="incident-detail-page">
      <MobileAppBanner platform={mobilePlatform} />
      <div className="header">
        <TopNavbar
          deviceSize={deviceSize}
          selectedLangCode={selectedLangCode}
          supportLanguages={supportLanguages}
          setSelectedLang={setSelectedLang}
          t={t}
          onOpenMenu={() => setIsMobileMenuOpen(true)}
        />
      </div>

      <MobileMenu
        isOpen={isMobileMenuOpen && deviceSize <= 786}
        onClose={() => setIsMobileMenuOpen(false)}
        supportLanguages={supportLanguages}
        selectedLangCode={selectedLangCode}
        setSelectedLang={setSelectedLang}
        t={t}
      />

      <main className="incident-detail-main">
        <div className="incident-detail-nav">
          <Link to="/home" className="incident-detail-back">
            &larr; {t("incident_detail.back_to_tracker")}
          </Link>
          {incident?.incident_location && stateName && (
            <Link
              to={`/home?state=${encodeURIComponent(incident.incident_location)}`}
              className="incident-detail-state-link"
            >
              {t("incident_detail.view_more_in_state", { state: stateName })}
            </Link>
          )}
        </div>

        {loading ? (
          <div className="incident-detail-status">
            <Spinner color="warning" />
          </div>
        ) : notFound ? (
          <div className="incident-detail-status">
            <h3>{t("incident_detail.not_found_title")}</h3>
            <p>{t("incident_detail.not_found_body")}</p>
            <Link to="/home" className="incident-detail-back">
              {t("incident_detail.explore_all")}
            </Link>
          </div>
        ) : error ? (
          <div className="incident-detail-status">
            <h3>{t("incident_detail.error_title")}</h3>
            <p>{error}</p>
            <Link to="/home" className="incident-detail-back">
              {t("incident_detail.back_to_tracker")}
            </Link>
          </div>
        ) : (
          <div className="incident-detail-card">
            <IncidentDetailContent incident={incident} />
          </div>
        )}
      </main>
    </div>
  );
};

export default IncidentDetail;
