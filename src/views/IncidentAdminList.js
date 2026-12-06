import React, { useState, useEffect, useContext, useMemo, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import moment from 'moment';
import { UserContext } from "../providers/UserProvider";
import { auth } from "../firebase";
import * as incidentsService from "../services/incidents";
import "./IncidentAdminList.css";
import IncidentEdit from "./IncidentEdit";
import CustomTable from "./CustomTable";
import IncidentAdminPage from "./IncidentAdmin";

const PAGE_SIZE = 7;

// Derive the tab to show from the URL. /admin defaults to news so the
// tab-based admin is the new default landing page.
const tabFromPath = (pathname) => {
	if (pathname && pathname.indexOf('/admin/selfreport') === 0) return 'selfreport';
	return 'news';
};

// Allowed values for the self-report status filter (backend also accepts "all").
const VALID_STATUSES = new Set(["new", "approved", "rejected", "all"]);

const EMPTY_STATUS_MESSAGES = {
	new: "No pending user reports to review.",
	approved: "No approved user reports found.",
	rejected: "No rejected user reports found.",
	all: "No user reports found.",
};

// Parse `?status=...&page=...` so refreshes / deep links restore the view
// instead of resetting the filter to "Pending" and the page to 1.
const parseQueryString = (search) => {
	const sp = new URLSearchParams(search || "");
	const rawStatus = sp.get("status");
	const rawPage = parseInt(sp.get("page") || "1", 10);
	return {
		status: VALID_STATUSES.has(rawStatus) ? rawStatus : "new",
		page: Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1,
	};
};

// Defensive: even though we ask the backend for type=self_report, drop
// anything whose `type` field doesn't normalize to "self_report". We
// can't fall back to other shape signals (attachments, contact, status)
// because the backend model defaults `self_report_status` to "new" for
// EVERY record — so news rows would also pass any such heuristic. If a
// row has no explicit type, it's treated as news and excluded.
const isSelfReportRow = (row) => {
	if (!row) return false;
	const t = String(row.type || "").toLowerCase();
	return t === "self_report";
};

const IncidentListPage = () => {
	const user = useContext(UserContext) || { photoURL: "", displayName: "Guest", email: "guest@example.com" };
	const location = useLocation();
	const initialQuery = parseQueryString(location.search);
	// Full list of self-reported incidents across all statuses, fetched once
	// per tab visit (and refreshed after saves or manual Refresh clicks).
	// Status filtering and pagination happen instantaneously in-memory.
	const [allSelfReports, setAllSelfReports] = useState([]);
	const [currentPage, setCurrentPage] = useState(initialQuery.page);
	const [isSmallScreen, setIsSmallScreen] = useState(window.innerWidth < 768);
	const [selectedIncident, setSelectedIncident] = useState(null);
	const [listError, setListError] = useState(null);
	const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [isRefreshing, setIsRefreshing] = useState(false);
	// Initialise the tab from the current URL so deep links land on the
	// correct tab (e.g. /admin/selfreport opens the User Reported tab).
	const [selectedTab, setSelectedTab] = useState(tabFromPath(location.pathname));
	// Bumping this value forces a reload of the active tab's data, e.g.
	// after returning from the edit page or clicking Refresh.
	const [reloadKey, setReloadKey] = useState(0);
	// Self-report status filter for the User Reported tab.
	// Initial value comes from the URL (?status=...) so a refresh keeps the view.
	const [statusFilter, setStatusFilter] = useState(initialQuery.status);

	const hasLoadedOnceRef = useRef(false);
	const requestSeqRef = useRef(0);
	const retryTimerRef = useRef(null);

	const navigate = useNavigate();//enable url change according to clicked tab

	// Keep tab state in sync with the URL when the user uses the browser's
	// back/forward buttons or navigates between /admin/news and /admin/selfreport.
	useEffect(() => {
		const next = tabFromPath(location.pathname);
		if (next !== selectedTab) {
			setSelectedTab(next);
			setCurrentPage(1);
			setSelectedIncident(null);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [location.pathname]);

	// Track viewport width for responsive table layout independently of data fetches.
	useEffect(() => {
		const handleResize = () => {
			setIsSmallScreen(window.innerWidth < 768);
		};
		window.addEventListener("resize", handleResize);
		return () => window.removeEventListener("resize", handleResize);
	}, []);

	// Mirror the User Reported view's filter + page into the URL so a
	// refresh restores the same state.
	useEffect(() => {
		if (selectedTab !== 'selfreport') return;
		const current = parseQueryString(location.search);
		if (current.status === statusFilter && current.page === currentPage) return;
		const params = new URLSearchParams(location.search);
		params.set("status", statusFilter);
		params.set("page", String(currentPage));
		navigate(`${location.pathname}?${params.toString()}`, { replace: true });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [statusFilter, currentPage, selectedTab]);

	// Reverse: when the URL search changes externally (browser back/forward
	// or a deep link), pull the new values into component state.
	useEffect(() => {
		if (selectedTab !== 'selfreport') return;
		const next = parseQueryString(location.search);
		if (next.status !== statusFilter) setStatusFilter(next.status);
		if (next.page !== currentPage) setCurrentPage(next.page);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [location.search, selectedTab]);

	// Fetch all self-reported incidents once when entering the selfreport tab
	// or when reloadKey is bumped (after a save or manual Refresh).
	// Pagination and status filter changes do NOT trigger network requests.
	useEffect(() => {
		if (selectedTab !== 'selfreport') return;

		const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
		const reqId = ++requestSeqRef.current;
		const skipCache = reloadKey > 0;

		const fetchAllSelfReports = async (_retry = 0) => {
			setListError(null);
			if (hasLoadedOnceRef.current) {
				setIsRefreshing(true);
			} else {
				setIsLoading(true);
			}

			try {
				// Service signature:
				//   (startDate, endDate, state, lang, self_report_status, type, skip_cache, page_size, signal)
				// Fetching self_report_status="all" once lets status filtering and
				// pagination respond instantaneously on the client with zero extra
				// round-trips.
				const list = await incidentsService.getIncidents(
					moment().subtract(10, 'year'),
					moment().add(1, 'days'),
					null,           // state
					'en',           // lang
					'all',          // self_report_status
					'self_report',  // type
					skipCache,      // skip_cache
					100000,         // page_size
					controller ? controller.signal : undefined
				);
				if (reqId !== requestSeqRef.current) return;
				const safeList = Array.isArray(list) ? list.filter(isSelfReportRow) : [];
				setAllSelfReports(safeList);
				hasLoadedOnceRef.current = true;
				setHasLoadedOnce(true);
				setIsLoading(false);
				setIsRefreshing(false);
			} catch (error) {
				if (
					reqId !== requestSeqRef.current ||
					(error && (error.name === "CanceledError" || error.name === "AbortError" || error.code === "ERR_CANCELED"))
				) {
					return;
				}
				console.error("Error loading incidents:", error);
				// On the very first attempt, the JWT interceptor may not have
				// attached the auth token yet (UserProvider's onAuthStateChanged
				// fires asynchronously). Retry once after a short delay before
				// surfacing the error to the user.
				if (!hasLoadedOnceRef.current && _retry === 0) {
					retryTimerRef.current = setTimeout(() => fetchAllSelfReports(1), 400);
					return;
				}
				if (!hasLoadedOnceRef.current) {
					setAllSelfReports([]);
				}
				setIsLoading(false);
				setIsRefreshing(false);
				const httpStatus = error && error.response && error.response.status;
				const apiMsg =
					error && error.response && error.response.data && error.response.data.error;
				if (httpStatus === 401 || httpStatus === 403) {
					setListError(
						"You don't have permission to view user-reported incidents. " +
						"Please sign in with an admin account."
					);
				} else if (apiMsg) {
					setListError(`Failed to load incidents: ${apiMsg}`);
				} else {
					setListError(
						`Failed to load incidents${httpStatus ? ` (HTTP ${httpStatus})` : ""}. ` +
						`Please try again.`
					);
				}
			}
		};

		fetchAllSelfReports(0);

		return () => {
			if (retryTimerRef.current) {
				clearTimeout(retryTimerRef.current);
				retryTimerRef.current = null;
			}
			if (controller) {
				controller.abort();
			}
		};
	}, [selectedTab, reloadKey]);

	const statusCounts = useMemo(() => {
		const counts = { new: 0, approved: 0, rejected: 0, all: allSelfReports.length };
		for (const row of allSelfReports) {
			const st = row.self_report_status || "new";
			if (Object.prototype.hasOwnProperty.call(counts, st)) {
				counts[st] += 1;
			}
		}
		return counts;
	}, [allSelfReports]);

	const filteredIncidents = useMemo(() => {
		if (statusFilter === "all") return allSelfReports;
		return allSelfReports.filter((row) => (row.self_report_status || "new") === statusFilter);
	}, [allSelfReports, statusFilter]);

	const totalPages = Math.max(1, Math.ceil(filteredIncidents.length / PAGE_SIZE));
	const safeCurrentPage = Math.min(currentPage, totalPages);

	const incidents = useMemo(() => {
		const startIndex = (safeCurrentPage - 1) * PAGE_SIZE;
		return filteredIncidents.slice(startIndex, startIndex + PAGE_SIZE);
	}, [filteredIncidents, safeCurrentPage]);

	const handlePageChange = (page) => {
		setCurrentPage(page);
	};

	const handleDetailClick = (incident) => {
		setSelectedIncident(incident);
	};

	// onBack is called by the edit page after Save / Cancel. When `didSave`
	// is true:
	//   1. We optimistically replace the matching row in `allSelfReports` so
	//      the new status pill / filter bucket updates immediately when we
	//      drop back to the list — no waiting on the network round-trip.
	//   2. We bump reloadKey to re-fetch from the server (with cache bypass)
	//      in the background so the optimistic state is reconciled with server truth.
	const handleBackClick = (didSave, savedIncident) => {
		setSelectedIncident(null);
		if (didSave) {
			if (savedIncident && savedIncident.id) {
				setAllSelfReports((prev) =>
					prev.map((row) => row.id === savedIncident.id ? { ...row, ...savedIncident } : row)
				);
			}
			setReloadKey((k) => k + 1);
		}
	};

	const handleTabClick = (tab, event) => {
		event.preventDefault(); // Modified line: Prevent default anchor behavior

		setSelectedTab(tab);
		setCurrentPage(1);

		navigate(`/admin/${tab}`); // Update the URL without reloading the page
	};

	const handleManualRefresh = () => {
		setReloadKey((k) => k + 1);
	};

	if (!user) {
		return <div>Loading...</div>;
	}

	const formatStatusOption = (label, key) =>
		hasLoadedOnce ? `${label} (${statusCounts[key]})` : label;

	return (
		<div className="incident-list-page-container">
			<div className="incident-list-page">
				{/* Admin Info */}
				<div className="d-flex align-items-center admin-info">
					<div className="avatar">
						<img src={user.photoURL} alt="User Avatar" onError={(e) => (e.target.style.backgroundColor = "#D9D9D9")} />{" "}
						{/*storage format?*/}
					</div>
					<div className="user-info">
						<p className="custom-margin">
							Name: <span>{user.displayName}</span>
						</p>
						<p className="custom-margin">
							ID: <span>{user.email}</span>
						</p>
						<Link to="/home" onClick={() => auth.signOut()} className="signout">
							Sign Out
						</Link>
					</div>
				</div>
				<div className="d-flex">
					{/* Left Sidebar */}
					<div className="left-sidebar px-3">
						<nav className="nav flex-column">
							<div className="tab news">
								<div className="bullet"></div>
								<a className="nav-link" href="/admin/news" onClick={(e) => handleTabClick('news', e)}>News</a>
								<i className={`fas fa-angle-${selectedTab === 'news' ? 'down' : 'right'} fa-lg`} style={{ color: "#d9d9d9" }}></i>
							</div>
							<div className="tab">
								<div className="bullet"></div>
								<a className="nav-link" href="/admin/selfreport" onClick={(e) => handleTabClick('selfreport', e)}>User Reported</a>
								<i className={`fas fa-angle-${selectedTab === 'selfreport' ? 'down' : 'right'} fa-lg`} style={{ color: "#d9d9d9" }}></i>
							</div>
						</nav>
					</div>

					<div className="flex-grow-1 main-content">
						{selectedTab === 'news' ? (
							<IncidentAdminPage />
						) : selectedIncident ? (
							<IncidentEdit
								incident={selectedIncident}
								onBack={handleBackClick}
								reviewer={user.displayName || user.email}
							/>
						) : (
							<>
								<div className="list-toolbar">
									<div className="list-toolbar-heading">
										<h5 className="list-toolbar-title">User Reported Incidents</h5>
										{(isLoading || isRefreshing) && (
											<span className="list-loading-indicator" role="status" aria-live="polite">
												<span className="inline-spinner" aria-hidden="true" />
												{isLoading ? "Loading reports..." : "Refreshing..."}
											</span>
										)}
									</div>
									<div className="list-toolbar-controls">
										<div className="list-toolbar-filter">
											<label htmlFor="status-filter" className="list-toolbar-filter-label">
												Status:
											</label>
											<select
												id="status-filter"
												className="list-toolbar-select"
												value={statusFilter}
												onChange={(e) => {
													setStatusFilter(e.target.value);
													setCurrentPage(1);
												}}
											>
												<option value="new">{formatStatusOption("Pending", "new")}</option>
												<option value="approved">{formatStatusOption("Approved", "approved")}</option>
												<option value="rejected">{formatStatusOption("Rejected", "rejected")}</option>
												<option value="all">{formatStatusOption("All", "all")}</option>
											</select>
										</div>
										<button
											type="button"
											className="list-refresh-btn"
											onClick={handleManualRefresh}
											disabled={isLoading || isRefreshing}
											title="Refresh user reports"
										>
											{isRefreshing ? "Refreshing..." : "Refresh"}
										</button>
									</div>
								</div>
								{listError && (
									<div className="list-error" role="alert">{listError}</div>
								)}
								<CustomTable
									title=""
									data={incidents}
									isSmallScreen={isSmallScreen}
									handleDetailClick={handleDetailClick}
									currentPage={safeCurrentPage}
									totalPages={totalPages}
									handlePageChange={handlePageChange}
									selectedTab={selectedTab} // Pass the selectedTab prop here
									isLoading={isLoading}
									isRefreshing={isRefreshing}
									emptyMessage={EMPTY_STATUS_MESSAGES[statusFilter] || EMPTY_STATUS_MESSAGES.all}
								/>
							</>
						)}
					</div>
				</div>
			</div>
		</div>
	);
};

export default IncidentListPage;
