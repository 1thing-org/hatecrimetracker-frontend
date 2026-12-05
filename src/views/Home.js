import moment from "moment";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  Card,
  CardBody,
  Col,
  FormGroup,
  Label,
  Row,
  Spinner,
} from "reactstrap";
import "rsuite/dist/rsuite.min.css";
import * as incidentsService from "../services/incidents";
import DateRangeSelector from "./DateRangeSelector";
import IncidentCountTable from "./IncidentCountTable";
import IncidentList from "./IncidentList";
import StateSelection from "./StateSelection";
import { useLocation, useNavigate } from "react-router-dom";
import { getValidState, isObjEmpty } from "../utility/Utils";
import { useCookies } from "react-cookie";
import { getBrowserLang, SUPPORTED_LANGUAGES } from "../utility/Languages";
import { useSearchParams } from "react-router-dom";
import Head from "./components/head";
import { useTranslation } from "react-i18next";
import { Trans } from "react-i18next";
import "./Home.css";
import SocialMedia from "./components/social-media";
import SocialMediaPopup from "./components/social-media-pop-up";
import "../assets/scss/charts/recharts.scss";
// TODO: remove old chart lib when finalized
import IncidentChartD3 from "./IncidentChartD3";
import SelfReportToggle from "./components/self-report-toggle/SelfReportToggle";
import TimeToggle from "./components/time-toggle/TimeToggle";
import TopNavbar from "./components/navbar/TopNavbar";
import MobileMenu from "./components/navbar/MobileMenu";
import {
  MobileAppBanner,
  getMobilePlatform,
} from "./components/app-download";

// Lazy-load the heavy amCharts map chunk so the rest of the page and API data
// can render immediately while map geodata streams in parallel.
const IncidentMap = lazy(() => import("./IncidentMap"));

const isAbortError = (err) =>
  err?.name === "CanceledError" ||
  err?.name === "AbortError" ||
  err?.code === "ERR_CANCELED";

const Home = () => {
  let [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const changeLanguage = (lng) => {
    i18n.changeLanguage(lng);
  };

  //get default lang
  //parameter lang > cookie > browser default setting
  const [cookies, setCookie] = useCookies(["lang"]);
  const lang_code =
    searchParams.get("lang") || cookies.lang || getBrowserLang();
  const [selectedLangCode, setSelectedLangCode] = useState(lang_code);
  const support_languages = [];
  // Persist the "Show User Reported Incidents" toggle in localStorage so a
  // page refresh keeps the user's choice instead of snapping back to off.
  const SHOW_SELF_REPORT_KEY = "hct.showSelfReport";
  const [showSelfReport, setShowSelfReportState] = useState(() => {
    try {
      return window.localStorage.getItem(SHOW_SELF_REPORT_KEY) === "true";
    } catch (e) {
      return false;
    }
  });
  const setShowSelfReport = (next) => {
    setShowSelfReportState(next);
    try {
      window.localStorage.setItem(SHOW_SELF_REPORT_KEY, next ? "true" : "false");
    } catch (e) {
      // localStorage may be unavailable (private mode, quota); fall back silently.
    }
  };
  const [viewMode, setViewMode] = useState("monthly");

  Object.entries(SUPPORTED_LANGUAGES).forEach(([lang_code, lang_name]) => {
    support_languages.push({
      value: lang_code,
      label: lang_name,
    });
  });

  const isMobile = window.innerWidth <= 786;
  // "ios" | "android" | null, from the user agent (not the window width).
  const mobilePlatform = getMobilePlatform();
  const [isShowPer10kAsian, setIsShowPer10kAsian] = useState(false);
  const [incidents, setIncidents] = useState([]);
  // Initialize state and dateRange synchronously from URL params so the first
  // render triggers a single coordinated data fetch instead of double-fetching.
  const [selectedState, setSelectedState] = useState(() =>
    getValidState(searchParams.get("state"))
  );
  const [dateRange, setDateRange] = useState(() =>
    isObjEmpty(searchParams.get("from"))
      ? [moment().subtract(1, "years").toDate(), new Date()]
      : [
          moment(searchParams.get("from")).toDate(),
          moment(searchParams.get("to")).toDate(),
        ]
  );
  const [isFirstLoadData, setIsFirstLoadData] = useState(true);
  const [deviceSize, changeDeviceSize] = useState(window.innerWidth);
  const [incidentTimeSeries, setIncidentTimeSeries] = useState([
    {
      monthly_cases: 0,
      key: moment().format("YYYY-MM-DD"),
      value: 0,
    },
  ]);
  const [incidentAggregated, setIncidentAggregated] = useState([]);
  // Raw per-state breakdown: { [stateCode]: { news, self_report } }.
  // The map uses this when the Show User Reported Incidents toggle is on,
  // so the tooltip can split out news vs user-reported counts.
  const [incidentBreakdown, setIncidentBreakdown] = useState({});
  const [statsLoading, setStatsLoading] = useState(false);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [isShare, setIsShare] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const lastStatsKeyRef = useRef(null);
  const lastMapKeyRef = useRef(null);
  const setSelectedLang = (lang_code) => {
    console.log('Setting language to:', lang_code);
    setCookie("lang", lang_code);
    setSelectedLangCode(lang_code);
  };

  // "daily_statistics": {"2024-05-02": {"news": 1,"self_report": 0}},
  // Push each day from start_date to end_date, inserting missing days with default values
  // start_date, end_date: Date
  // monthly_statistics: { '2024-01': {news: 3, self_report: 2} }
  const buildTimeSeries = (dailyStats, start_date, end_date, monthly) => {
    const new_stats = [];
    let start = moment(start_date);
    const end = moment(end_date);

    // use statsMap to store the daily stats
    const statsMap = {};
    Object.entries(dailyStats || {}).forEach(([date, stats]) => {
      statsMap[date] = {
        news: stats.news || 0,
        self_report: stats.self_report || 0,
      };
    });

    while (start <= end) {
      const strDate = start.format("YYYY-MM-DD");
      const monthKey = start.format("YYYY-MM");
      const monthlyData = monthly[monthKey] || { news: 0, self_report: 0 };
      const dailyStat = statsMap[strDate];

      new_stats.push({
        key: strDate,
        daily_news: dailyStat?.news || 0,
        daily_self_report: dailyStat?.self_report || 0,
        monthly_news: monthlyData.news,
        monthly_self_report: monthlyData.self_report,
      });

      start.add(1, "days");
    }
    return new_stats;
  };

  const generateUrl = (from, to, state, lang) => {
    return `/home?from=${moment(from).format("YYYY-MM-DD")}&to=${moment(
      to
    ).format("YYYY-MM-DD")}${state ? "&state=" + state.toUpperCase() : ""}${lang ? "&lang=" + lang : ""
      }`;
  };

  const isParameterChanged = () => {
    if (dateRange?.length !== 2) {
      return true;
    }
    const cururl = generateUrl(
      searchParams.get("from"),
      searchParams.get("to"),
      searchParams.get("state"),
      searchParams.get("lang")
    );
    const newurl = generateUrl(
      dateRange[0],
      dateRange[1],
      selectedState,
      selectedLangCode
    );
    return cururl !== newurl;
  };
  const saveHistory = () => {
    if (!dateRange) return;
    //if date ranger or state is changed, save in router history
    if (!isParameterChanged()) return;
    const newurl = generateUrl(
      dateRange[0],
      dateRange[1],
      selectedState,
      selectedLangCode
    );
    const isInitialUrl = isObjEmpty(searchParams.get("from"));
    navigate(newurl, isInitialUrl ? { replace: true } : undefined);
  };

  // Sync browser back/forward navigation into component state when URL params differ.
  useEffect(() => {
    const urlFrom = searchParams.get("from");
    const urlTo = searchParams.get("to");
    const urlState = getValidState(searchParams.get("state"));
    const urlLang = searchParams.get("lang");

    if (urlLang && urlLang !== selectedLangCode) {
      setSelectedLangCode(urlLang);
    }
    if (!isObjEmpty(urlFrom) && !isObjEmpty(urlTo)) {
      if (urlState !== selectedState) {
        setSelectedState(urlState);
      }
      const curFrom = moment(dateRange[0]).format("YYYY-MM-DD");
      const curTo = moment(dateRange[1]).format("YYYY-MM-DD");
      if (urlFrom !== curFrom || urlTo !== curTo) {
        setDateRange([moment(urlFrom).toDate(), moment(urlTo).toDate()]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  useEffect(() => {
    changeLanguage(selectedLangCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLangCode]);

  // Single consolidated effect for loading incidents & stats with AbortController.
  // Eliminates duplicate fetches on mount and skips /stats when only language changed.
  useEffect(() => {
    if (dateRange?.length !== 2) return;

    saveHistory();

    const controller = new AbortController();
    const incidentType = showSelfReport ? "both" : "news";
    const fromKey = moment(dateRange[0]).format("YYYY-MM-DD");
    const toKey = moment(dateRange[1]).format("YYYY-MM-DD");
    const mapKey = `${fromKey}|${toKey}|${incidentType}`;
    const statsKey = `${mapKey}|${selectedState || ""}`;
    const shouldFetchStats = statsKey !== lastStatsKeyRef.current;
    const shouldUpdateMap = mapKey !== lastMapKeyRef.current;

    setIncidentsLoading(true);
    incidentsService
      .getIncidents(
        dateRange[0],
        dateRange[1],
        selectedState,
        selectedLangCode,
        "approved",
        incidentType,
        false,
        100000,
        controller.signal
      )
      .then((allIncidents) => {
        const sortedIncidents = allIncidents.sort(
          (a, b) => Date.parse(b.incident_time) - Date.parse(a.incident_time)
        );
        setIncidents(sortedIncidents);
        setIncidentsLoading(false);
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          console.error("Error loading incidents:", err);
          setIncidentsLoading(false);
        }
      });

    if (shouldFetchStats) {
      setStatsLoading(true);
      incidentsService
        .getStats(
          dateRange[0],
          dateRange[1],
          selectedState,
          "approved",
          incidentType,
          controller.signal
        )
        .then((response) => {
          if (!response || typeof response !== "object") {
            setStatsLoading(false);
            return;
          }

          lastStatsKeyRef.current = statsKey;

          const dailyStats = response.daily_statistics || {};
          const monthlyStats = response.monthly_statistics || {};
          const totalStats = response.insights || {};

          const timeSeries = buildTimeSeries(
            dailyStats,
            dateRange[0],
            dateRange[1],
            monthlyStats
          );

          setIncidentTimeSeries(timeSeries);

          if (shouldUpdateMap) {
            lastMapKeyRef.current = mapKey;
            if (Object.keys(totalStats).length > 0) {
              setIncidentAggregated(getAggregatedTotalByState(totalStats));
              setIncidentBreakdown(totalStats);
            }
          }
          setStatsLoading(false);
          setIsFirstLoadData(false);
        })
        .catch((err) => {
          if (!isAbortError(err)) {
            console.error("Error loading stats:", err);
            setStatsLoading(false);
          }
        });
    }

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateRange, selectedState, selectedLangCode, showSelfReport]);

  useEffect(() => {
    const resizeW = () => {
      const newSize = window.innerWidth;
      changeDeviceSize(newSize);

      // Auto-close mobile menu when resizing to desktop
      if (newSize > 786 && isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener("resize", resizeW);
    return () => window.removeEventListener("resize", resizeW);
  }, [isMobileMenuOpen]);

  // handle date change
  function handleDateRangeSelect(ranges) {
    if (ranges) {
      setDateRange(ranges);
    }
  }

  const stateToggled = (state) => {
    const newState = state === selectedState ? null : state;
    setSelectedState(newState);
  };

  // Aggregate total incidents per state (includes self-report if toggle is ON)
  const getAggregatedTotalByState = (totalStats) => {
    const result = {};
    Object.entries(totalStats).forEach(([state, data]) => {
      let total = data?.news || 0;
      if (showSelfReport) {
        total += data?.self_report || 0;
      }
      result[state] = total;
    });
    return result;
  };

  const isLoading = statsLoading || incidentsLoading;

  return (
    <>
      {deviceSize < 786 && (
        <>
          <div className="wrapper-floatting-button">
            <div
              className="floating-button-top"
              onClick={() => setIsShare(true)}
            >
              <p className="floating-text">Follow Us</p>
            </div>
          </div>
          {/* <div className='wrapper-floatting-button'>
          <div className='floating-button-bottom' onClick={() => setIsShare(true)}>
              <p className='floating-text'>Share</p>
          </div>
        </div>  */}
        </>
      )}
      {isShare && (
        <SocialMediaPopup
          setIsSharing={() => {
            setIsShare(false);
          }}
          deviceSize={deviceSize}
        />
      )}
      <Head />
      <MobileAppBanner platform={mobilePlatform} />
      <div>
        <div className="header">
          <TopNavbar
            deviceSize={deviceSize}
            selectedLangCode={selectedLangCode}
            supportLanguages={support_languages}
            setSelectedLang={setSelectedLang}
            t={t}
            onOpenMenu={() => setIsMobileMenuOpen(true)}
          />
        </div>

        <MobileMenu
          isOpen={isMobileMenuOpen && deviceSize <= 786}
          onClose={() => setIsMobileMenuOpen(false)}
          supportLanguages={support_languages}
          selectedLangCode={selectedLangCode}
          setSelectedLang={setSelectedLang}
          t={t}
        />
        <Row className="match-height">
          <Col xl="8" lg="6" md="12" className="left-panel">
            <div className="left-panel-wrapper">
              <FormGroup>
                <Row className="row-offset">
                  <Col xs="12" sm="12" md="auto" className="OneRowItem">
                    <Label className="SimpleLabel">{t("location")}:</Label>{" "}
                    <StateSelection
                      name="state"
                      value={selectedState}
                      onChange={setSelectedState}
                    />{" "}
                  </Col>
                  <Col xs="12" sm="12" md="auto" className="OneRowItem">
                    <Label className="SimpleLabel">{t("date_range")}:</Label>{" "}
                    <DateRangeSelector
                      name="date"
                      onChange={handleDateRangeSelect}
                      value={dateRange}
                      isMobile={isMobile}
                    />
                  </Col>
                </Row>
              </FormGroup>

              <div className="incident-controls">
                <div className="incident-count-title">
                  <h4 style={{ color: 'white', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    {t('incidents_have_been_reported', { count: incidents.length })}
                    {isLoading && <Spinner size="sm" color="warning" aria-label="Loading" />}
                  </h4>
                </div>
                <SelfReportToggle
                  isOn={showSelfReport}
                  handleToggle={setShowSelfReport}
                />
              </div>

              <div className="floating-social-media">
                <SocialMedia
                  size={32}
                  bgStyle={{ fill: "#1f2125" }}
                  iconFillColor={"#FEF753"}
                  isShare={false}
                />
              </div>
              <div className="map-section">
                <div className="map-content">
                  {/* Desktop: legend only (Geography title removed) */}
                  <div className="map-legend-wrapper">
                    <div id="map-legend-container" className="map-legend" />
                  </div>

                  <div className="map-container">
                    <Suspense fallback={<div style={{ minHeight: 300, display: "flex", alignItems: "center", justifyContent: "center" }}><Spinner color="warning" /></div>}>
                      <IncidentMap
                        mapData={incidentAggregated}
                        mapBreakdown={incidentBreakdown}
                        showSelfReport={showSelfReport}
                        selectedState={selectedState}
                        lang={i18n.language}
                        showPer10KAsian={isShowPer10kAsian}
                        stateToggled={stateToggled}
                      />
                    </Suspense>
                  </div>
                </div>
                {/* Mobile: Legend below map */}
                <div className="mobile-legend-wrapper">
                  <div id="map-legend-mobile" className="map-legend-mobile" />
                </div>
              </div>

              <div className="chart-section">
                {/* Mobile: TimeToggle only (Trend title removed) */}
                <div className="mobile-chart-header">
                  <TimeToggle viewMode={viewMode} setViewMode={setViewMode} />
                </div>

                <div className="chart-content">
                  {/* Desktop: legend only (Trend title removed) */}
                  <div className="chart-legend-wrapper">
                    <div id="chart-legend-container" className="chart-legend" />
                  </div>

                  <div className="chart-container">
                    <IncidentChartD3
                      rawTimeSeriesData={incidentTimeSeries}
                      showSelfReport={showSelfReport}
                      state={selectedState}
                      isFirstLoadData={isFirstLoadData}
                      viewMode={viewMode}
                      setViewMode={setViewMode}
                    />
                  </div>
                </div>
                {/* Mobile: Legend below map */}
                <div className="mobile-legend-wrapper">
                  <div id="chart-legend-mobile" className="chart-legend-mobile" />
                </div>
              </div>

              <IncidentCountTable
                title={t('incident_count_by_state')}
                data={incidentAggregated}
                selectedState={selectedState}
                stateToggled={stateToggled}
              />
            </div>
          </Col>
          <Col xl="4" lg="6" md="12" className="right-panel">
            <Card>
              {/* <CardHeader>
                            <CardTitle>Hate Crime Incidents</CardTitle>
                        </CardHeader> */}
              <CardBody className="incident-list-card">
                {incidentsLoading && incidents.length === 0 ? (
                  <div className="d-flex justify-content-center py-4">
                    <Spinner color="warning" />
                  </div>
                ) : (
                  /* Pass showSelfReport, so that when toggle on, news and self-report tag will show */
                  <IncidentList data={incidents} showSelfReport={showSelfReport} />
                )}
              </CardBody>
            </Card>
          </Col>
        </Row>

        <div className="footer-wrapper">
          <div className="footer">
            <Row>
              <Col sm="12" md={{ size: 6, offset: 3 }}>
                <Row>
                  <Col sm={{ size: "auto", offset: 1 }}>
                    {t("copyright")} &copy; {new Date().getFullYear()}{" "}
                    <a href="https://hatecrimetracker.1thing.org">
                      {" "}
                      {t("website.name")}{" "}
                    </a>
                  </Col>
                  <Col sm={{ size: "auto", offset: 1 }}>
                    <a
                      href="https://docs.google.com/forms/d/1pWp89Y6EThMHml1jYGkDj5J0YFO74K_37sIlOHKkWo0"
                      target="_blank"
                      className="contact_us"
                    >
                      {t("contact_us")}
                    </a>
                  </Col>
                </Row>
              </Col>
            </Row>
            <div className="disclaimer">
              {t("disclaimer.title")}:
              <ul>
                <li>{t("disclaimer.1")}</li>
                <li>
                  <Trans i18nKey="disclaimer.2">
                    disclaimer.2{" "}
                    <a
                      href="https://docs.google.com/forms/d/1pWp89Y6EThMHml1jYGkDj5J0YFO74K_37sIlOHKkWo0"
                      target="_blank"
                    >
                      here.
                    </a>
                  </Trans>
                </li>
                <li>{t("disclaimer.3")}</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default /*withRouter*/ Home;
