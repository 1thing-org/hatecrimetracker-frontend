import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { CookiesProvider } from "react-cookie";
import IncidentDetail from "./IncidentDetail";
import IncidentDetailContent from "./IncidentDetailContent";
import * as incidentsService from "../services/incidents";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: {
      language: "en",
      changeLanguage: jest.fn(),
    },
  }),
}));

jest.mock("./components/navbar/TopNavbar", () => () => <div data-testid="top-navbar" />);
jest.mock("./components/navbar/MobileMenu", () => () => null);

jest.mock("../services/incidents", () => ({
  getIncidentById: jest.fn(),
}));

const sampleNews = {
  id: "news-123",
  type: "news",
  title: "Subway Assault Reported",
  abstract: "Full details of the incident.",
  incident_location: "NY",
  incident_time: "2026-11-15T00:00:00Z",
  url: "https://example.com/article",
  donation_link: "https://gofundme.example/victim",
  police_tip_line: "800-555-0199",
  help_the_victim: "Share information with local authorities.",
};

const renderDetailRoute = (initialEntry = "/incidents/news-123") =>
  render(
    <CookiesProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/incidents/:id" element={<IncidentDetail />} />
          <Route path="/home" element={<div>Home Route</div>} />
        </Routes>
      </MemoryRouter>
    </CookiesProvider>
  );

describe("IncidentDetail page and shared IncidentDetailContent", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("fetches and renders incident details on /incidents/:id", async () => {
    incidentsService.getIncidentById.mockResolvedValue(sampleNews);
    renderDetailRoute("/incidents/news-123");

    expect(await screen.findByText("Subway Assault Reported")).toBeInTheDocument();
    expect(screen.getByText("Full details of the incident.")).toBeInTheDocument();
    expect(screen.getByText(/New York \| 11\/15\/2026/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /incident_detail\.view_more_in_state/ })).toHaveAttribute(
      "href",
      "/home?state=NY"
    );
    expect(screen.getByRole("link", { name: "link_to_news_source" })).toHaveAttribute(
      "href",
      "https://example.com/article"
    );
    expect(screen.getByRole("link", { name: "make_a_donation" })).toHaveAttribute(
      "href",
      "https://gofundme.example/victim"
    );
    expect(screen.getByText(/800-555-0199/)).toBeInTheDocument();
    expect(incidentsService.getIncidentById).toHaveBeenCalledWith(
      "news-123",
      expect.any(String),
      expect.anything()
    );
  });

  test("renders not-found state when backend returns 404", async () => {
    incidentsService.getIncidentById.mockRejectedValue({
      response: { status: 404 },
    });
    renderDetailRoute("/incidents/missing-id");

    expect(await screen.findByText("incident_detail.not_found_title")).toBeInTheDocument();
  });

  test("Copy link button copies the /incidents/:id permalink", async () => {
    const writeText = jest.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText } });

    render(<IncidentDetailContent incident={sampleNews} />);

    fireEvent.click(screen.getByRole("button", { name: /copy link to incident/i }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/incidents/news-123`
      );
    });
    expect(await screen.findByText("copied")).toBeInTheDocument();
  });
});
