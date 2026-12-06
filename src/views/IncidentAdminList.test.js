import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import IncidentListPage from "./IncidentAdminList";
import { UserContext } from "../providers/UserProvider";
import * as incidentsService from "../services/incidents";

jest.mock("../firebase", () => ({
	auth: { signOut: jest.fn() },
}));

jest.mock("./IncidentAdmin", () => () => <div data-testid="news-admin-tab" />);
jest.mock("./IncidentEdit", () => () => <div data-testid="incident-edit-view" />);

jest.mock("../services/incidents", () => ({
	getIncidents: jest.fn(),
}));

const adminUser = {
	email: "admin@1thing.org",
	displayName: "Admin",
	photoURL: "",
	isadmin: true,
};

const makeReport = (id, status, location = "CA") => ({
	id,
	type: "self_report",
	self_report_status: status,
	incident_time: "2026-12-01T00:00:00Z",
	incident_location: location,
	abstract: `Report summary for ${id}`,
	attachments: [],
});

const renderSelfReportPage = (initialEntry = "/admin/selfreport") =>
	render(
		<MemoryRouter initialEntries={[initialEntry]}>
			<UserContext.Provider value={adminUser}>
				<IncidentListPage />
			</UserContext.Provider>
		</MemoryRouter>
	);

describe("IncidentListPage (User Reported review)", () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	test("shows skeleton loading rows and status indicator while fetching", async () => {
		let resolveFetch;
		incidentsService.getIncidents.mockImplementation(
			() => new Promise((resolve) => { resolveFetch = resolve; })
		);

		renderSelfReportPage();

		expect(screen.getByText("Loading reports...")).toBeInTheDocument();
		expect(screen.getAllByTestId("table-skeleton-row")).toHaveLength(7);

		resolveFetch([makeReport("sr-1", "new")]);

		await waitFor(() => {
			expect(screen.getByText("sr-1")).toBeInTheDocument();
		});
		expect(screen.queryByText("Loading reports...")).not.toBeInTheDocument();
		expect(screen.queryByTestId("table-skeleton-row")).not.toBeInTheDocument();
	});

	test("fetches all self-reports once and handles status filtering + pagination locally without extra API calls", async () => {
		const reports = [
			...Array.from({ length: 8 }, (_, i) => makeReport(`pending-${i + 1}`, "new")),
			makeReport("approved-1", "approved", "NY"),
		];
		incidentsService.getIncidents.mockResolvedValue(reports);

		renderSelfReportPage();

		await waitFor(() => {
			expect(screen.getByText("pending-1")).toBeInTheDocument();
		});

		// Single fetch with self_report_status="all"
		expect(incidentsService.getIncidents).toHaveBeenCalledTimes(1);
		expect(incidentsService.getIncidents.mock.calls[0][4]).toBe("all");
		expect(incidentsService.getIncidents.mock.calls[0][5]).toBe("self_report");

		// Page 1 shows 7 pending items; clicking Next goes to Page 2 with 0 extra fetches
		expect(screen.queryByText("pending-8")).not.toBeInTheDocument();
		fireEvent.click(screen.getByLabelText("Next page"));
		expect(screen.getByText("pending-8")).toBeInTheDocument();
		expect(incidentsService.getIncidents).toHaveBeenCalledTimes(1);

		// Switching status filter to Approved happens instantaneously with 0 extra fetches
		fireEvent.change(screen.getByLabelText("Status:"), { target: { value: "approved" } });
		expect(screen.getByText("approved-1")).toBeInTheDocument();
		expect(incidentsService.getIncidents).toHaveBeenCalledTimes(1);

		// Switching to Rejected (0 items) shows a friendly empty state
		fireEvent.change(screen.getByLabelText("Status:"), { target: { value: "rejected" } });
		expect(screen.getByText("No rejected user reports found.")).toBeInTheDocument();
		expect(incidentsService.getIncidents).toHaveBeenCalledTimes(1);
	});

	test("manual Refresh keeps existing rows visible while refreshing with skip_cache=true", async () => {
		incidentsService.getIncidents.mockResolvedValueOnce([makeReport("sr-1", "new")]);

		let resolveRefresh;
		incidentsService.getIncidents.mockImplementationOnce(
			() => new Promise((resolve) => { resolveRefresh = resolve; })
		);

		renderSelfReportPage();

		await waitFor(() => {
			expect(screen.getByText("sr-1")).toBeInTheDocument();
		});

		fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

		// Existing row stays visible while refreshing indicator is shown
		expect(screen.getByText("sr-1")).toBeInTheDocument();
		expect(screen.getByRole("status")).toHaveTextContent("Refreshing...");
		expect(incidentsService.getIncidents).toHaveBeenCalledTimes(2);
		expect(incidentsService.getIncidents.mock.calls[1][6]).toBe(true); // skip_cache=true

		resolveRefresh([makeReport("sr-1", "new"), makeReport("sr-2", "new")]);

		await waitFor(() => {
			expect(screen.getByText("sr-2")).toBeInTheDocument();
		});
		expect(screen.queryByRole("status")).not.toBeInTheDocument();
	});
});
