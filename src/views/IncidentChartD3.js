import React, { useEffect, useRef } from "react";
import * as d3 from "d3";
import dayjs from "dayjs";
import { Card, CardBody } from 'reactstrap'
import { Trans, useTranslation } from "react-i18next";
import TimeToggle from "./components/time-toggle/TimeToggle";
import './IncidentChartD3.css';

// Keys
const KEY_NEWS = "news";
const KEY_SELF_REPORT = "self_report";

// View modes
const VIEW_MODE_MONTHLY = "monthly";
const VIEW_MODE_DAILY = "daily";

// Colors
const COLOR_NEWS_MONTHLY = "#514f81";
const COLOR_NEWS_DAILY = "#FEF753";
const COLOR_SELF_REPORT = "#ffab91";
const COLOR_TOOLTIP_BG = "#283046";

const IncidentChartD3 = ({
  rawTimeSeriesData,
  showSelfReport,
  state,
  isFirstLoadData,
  viewMode = VIEW_MODE_MONTHLY,
  setViewMode
}) => {
  const chartRef = useRef();
  const { t, i18n } = useTranslation();

  // Update chart legends for both desktop and mobile
  const updateChartLegend = () => {
    // Desktop legend (vertical)
    const legendContainer = d3.select("#chart-legend-container");
    legendContainer.selectAll("*").remove();

    // Mobile legend (horizontal)
    const mobileLegendContainer = d3.select("#chart-legend-mobile");
    mobileLegendContainer.selectAll("*").remove();

    if (!showSelfReport) {
      return;
    }

    const legendData = [
      {
        name: t("media_reported"),
        color: viewMode === VIEW_MODE_MONTHLY ? COLOR_NEWS_MONTHLY : COLOR_NEWS_DAILY
      },
      {
        name: t("user_reported"),
        color: COLOR_SELF_REPORT
      }
    ];

    // Create desktop legend (vertical)
    if (!legendContainer.empty()) {
      const desktopWrapper = legendContainer
        .append("div")
        .style("margin-top", "1rem");

      const desktopItems = desktopWrapper
        .selectAll(".legend-item")
        .data(legendData)
        .enter()
        .append("div")
        .attr("class", "legend-item")
        .style("display", "flex")
        .style("align-items", "center")
        .style("margin-bottom", "15px")
        .style("margin-left", "1rem");

      desktopItems
        .append("div")
        .style("width", "20px")
        .style("height", "17px")
        .style("background-color", d => d.color)
        .style("margin-right", "8px")
        .style("margin-left", "1rem")
        .style("border-radius", "2px");

      desktopItems
        .append("span")
        .text(d => d.name)
        .style("color", "white")
        .style("font-size", "13px")
        .style("white-space", "nowrap");
    }

    // Create mobile legend (horizontal)
    if (!mobileLegendContainer.empty()) {
      const mobileWrapper = mobileLegendContainer
        .append("div")
        .style("display", "flex")
        .style("align-items", "flex-start")
        .style("justify-content", "center")
        .style("flex-wrap", "wrap")
        .style("gap", "16px");

      const mobileItems = mobileWrapper
        .selectAll(".mobile-legend-item")
        .data(legendData)
        .enter()
        .append("div")
        .attr("class", "mobile-legend-item")
        .style("display", "flex")
        .style("flex-direction", "row")
        .style("align-items", "center")
        .style("margin-right", "16px");

      mobileItems
        .append("div")
        .style("width", "17px")
        .style("height", "14px")
        .style("background-color", d => d.color)
        .style("margin-right", "8px")
        .style("border-radius", "2px");

      mobileItems
        .append("span")
        .text(d => d.name)
        .style("color", "white")
        .style("font-size", "13px")
        .style("white-space", "nowrap");
    }
  };

  // Data formatting
  const formatChartData = (rawData, viewMode) => {
    return rawData
      .filter((d, idx, arr) => {
        if (viewMode === VIEW_MODE_DAILY) return true;

        // Keep first entry for each month even if it's 0
        const currentMonth = dayjs(d.key).format("YYYY-MM");
        const isFirstInMonth = !arr.slice(0, idx).some(prev =>
          dayjs(prev.key).format("YYYY-MM") === currentMonth
        );

        return isFirstInMonth;
      })
      .map(d => ({
        key: d.key,
        [KEY_NEWS]: viewMode === VIEW_MODE_MONTHLY ? d.monthly_news : d.daily_news,
        [KEY_SELF_REPORT]: viewMode === VIEW_MODE_MONTHLY ? d.monthly_self_report : d.daily_self_report,
      }));
  };

  const chartData = formatChartData(rawTimeSeriesData || [], viewMode);
  const totalCases = chartData.reduce((sum, d) => sum + d[KEY_NEWS] + d[KEY_SELF_REPORT], 0);
  const isAllZero = totalCases === 0;

  useEffect(() => {
    const svgId = chartRef.current;
    d3.select(svgId).selectAll("*").remove();

    // Early return only for truly invalid data
    if (!chartData) return;

    // Set chart dimension - make it responsive to container width
    const margin = { top: 20, right: 20, bottom: 40, left: 40 };
    const containerWidth = chartRef.current.offsetWidth || 600; // Get actual container width
    const width = Math.min(750, containerWidth) - margin.left - margin.right;
    const height = 300 - margin.top - margin.bottom;

    // Initialize svg
    const svg = d3
      .select(svgId)
      .append("svg")
      .attr("width", width + margin.left + margin.right)
      .attr("height", height + margin.top + margin.bottom)
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const tooltip = d3.select(chartRef.current)
      .append("div")
      .attr("id", "d3-tooltip")
      .style("position", "absolute")
      .style("background", COLOR_TOOLTIP_BG)
      .style("color", "#fff")
      .style("padding", "6px 10px")
      .style("border-radius", "4px")
      .style("pointer-events", "none")
      .style("font-size", "12px")
      .style("box-shadow", "0 2px 4px rgba(0,0,0,0.3)")
      .style("display", "none");

    // Prepare stacked keys (by default self-report not showing)
    const keys = [KEY_NEWS];
    if (showSelfReport) keys.push(KEY_SELF_REPORT);
    const stackedData = d3.stack().keys(keys)(chartData);

    // Set up x and y scales
    const x = d3
      .scaleBand()
      .domain(chartData.map((d) => d.key))
      .range([0, width])
      .padding(0.6);

    const y = d3
      .scaleLinear()
      .domain([
        0,
        d3.max(chartData, (d) => d[KEY_NEWS] + (viewMode === VIEW_MODE_MONTHLY ? d[KEY_SELF_REPORT] : 0)),
      ])
      .nice()
      .range([height, 0]);

    // Draw axes
    svg
      .append("g")
      .attr("transform", `translate(0,${height})`)
      .call(
        d3
          .axisBottom(x)
          .tickFormat((d) => dayjs(d).format("MM/YYYY"))
          .tickValues(x.domain().filter((d, i) => i % Math.ceil(chartData.length / 8) === 0))
      )
      .call((g) => g.selectAll(".tick line").remove())
      .selectAll("text")
      .attr("transform", "rotate(0)")
      .style("text-anchor", "center");

    svg.append("g").call(d3.axisLeft(y).ticks(5));

    // Draw bars
    svg
      .selectAll("g.layer")
      .data(stackedData)
      .join("g")
      .attr("fill", d => {
        if (d.key === KEY_NEWS) {
          return viewMode === VIEW_MODE_MONTHLY ? COLOR_NEWS_MONTHLY : COLOR_NEWS_DAILY;
        }
        if (d.key === KEY_SELF_REPORT) return COLOR_SELF_REPORT;
        return "#ccc";
      })
      .style("stroke", "none")
      .selectAll("rect")
      .data((d) => d)
      .join("rect")
      .attr("x", (d) => x(d.data.key))
      .attr("y", (d) => y(d[1]))
      .attr("height", (d) => {
        const height = y(d[0]) - y(d[1]);
        return isNaN(height) ? 0 : height;
      })
      .attr("width", x.bandwidth())
      .attr("shape-rendering", "geometricPrecision")
      .on("mouseover", function (event, d) {
        let dateStr;
        if (viewMode === VIEW_MODE_MONTHLY) {
          try {
            dateStr = new Intl.DateTimeFormat(i18n.language || "en", {
              year: "numeric",
              month: "short",
            }).format(dayjs(d.data.key).toDate());
          } catch {
            dateStr = dayjs(d.data.key).format("MMM YYYY");
          }
        } else {
          dateStr = dayjs(d.data.key).format("YYYY-MM-DD");
        }

        let html = `<strong>${dateStr}</strong><br/>`;
        if (showSelfReport) {
          html += `${t("news_cases")}: ${d.data[KEY_NEWS]}`;
          if (d.data[KEY_SELF_REPORT] !== undefined) {
            html += `<br/>${t("user_reported_incidents")}: ${d.data[KEY_SELF_REPORT]}`;
          }
        } else {
          html += `${t("incident_map.cases")}: ${d.data[KEY_NEWS]}`;
        }

        tooltip
          .style("display", "block")
          .style("background", COLOR_TOOLTIP_BG)
          .html(html);
      })
      .on("mousemove", function (event) {
        tooltip
          .style("left", event.offsetX + 10 + "px")
          .style("top", event.offsetY - 30 + "px");
      })
      .on("mouseout", function () {
        tooltip.style("display", "none");
      });

  }, [chartData, viewMode, showSelfReport, i18n.language, t]);

  // Update legend when viewMode, showSelfReport, or language changes
  useEffect(() => {
    updateChartLegend();
  }, [viewMode, showSelfReport, i18n.language, t]);

  return (
    <Card>
      <CardBody>
        <div className="incident-chart">
          {isAllZero && !isFirstLoadData ? (
            <>
              <p className="add-data-button">
                <Trans i18nKey="no_data_please_report">
                  There is no data collected in the selected location and date
                  range yet. Please click
                  <a
                    href="https://forms.gle/HRkVKW2Sfp7BytXj8"
                    target="_blank"
                  >
                    here
                  </a>
                  to report incidents to us.
                </Trans>
              </p>
              <div className="drop-down" />
            </>
          ) : null}
          <div ref={chartRef} id="chart_1yaxis" style={{ width: "100%" }} />
          <div className="desktop-time-toggle-container">
            <TimeToggle viewMode={viewMode} setViewMode={setViewMode} />
          </div>
        </div>
      </CardBody>
    </Card>
  );
};

export default IncidentChartD3;
