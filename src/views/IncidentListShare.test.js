import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import IncidentList from "./IncidentList";
import IncidentDetailContent from "./IncidentDetailContent";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

describe("Per-incident share links and controls", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(navigator, {
      clipboard: { writeText: jest.fn(() => Promise.resolve()) },
      share: undefined,
    });
  });

  test("renders Share button on both Media Reported and User Reported cards and copies permalink", async () => {
    const items = [
      {
        id: "news-101",
        type: "news",
        title: "Media Headline",
        abstract: "News summary",
        incident_location: "CA",
        incident_time: "2026-12-01T00:00:00Z",
        url: "https://example.com/article",
      },
      {
        id: "sr-202",
        type: "self_report",
        self_report_status: "approved",
        abstract: "Community report summary",
        incident_location: "NY",
        incident_time: "2026-12-02T00:00:00Z",
      },
    ];

    render(
      <MemoryRouter>
        <IncidentList data={items} showSelfReport={true} />
      </MemoryRouter>
    );

    const newsShareBtn = screen.getByRole("button", { name: "Share incident news-101" });
    const userShareBtn = screen.getByRole("button", { name: "Share incident sr-202" });
    expect(newsShareBtn).toBeInTheDocument();
    expect(userShareBtn).toBeInTheDocument();

    fireEvent.click(userShareBtn);

    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        `${window.location.origin}/incidents/sr-202`
      );
      expect(userShareBtn).toHaveTextContent("copied");
    });
  });

  test("IncidentDetailContent Share menu links to backend /share/<id> OG preview URL", () => {
    render(
      <MemoryRouter>
        <IncidentDetailContent
          incident={{
            id: "news-77",
            type: "news",
            title: "Important Report",
            abstract: "Summary text",
            incident_location: "CA",
            incident_time: "2026-12-01T00:00:00Z",
          }}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Share incident" }));

    const xLink = screen.getByRole("menuitem", { name: /share_on_x/i });
    const fbLink = screen.getByRole("menuitem", { name: /share_on_facebook/i });
    const liLink = screen.getByRole("menuitem", { name: /share_on_linkedin/i });

    expect(xLink.getAttribute("href")).toContain(encodeURIComponent("/share/news-77"));
    expect(fbLink.getAttribute("href")).toContain(encodeURIComponent("/share/news-77"));
    expect(liLink.getAttribute("href")).toContain(encodeURIComponent("/share/news-77"));
  });

  test("renders clickable donation link, police tip line, and other help info directly in IncidentList", () => {
    const items = [
      {
        id: "news-help-1",
        type: "news",
        title: "Help Needed Incident",
        abstract: "Incident details",
        incident_location: "CA",
        incident_time: "2026-12-04T00:00:00Z",
        donation_link: "https://example.com/donate/1",
        police_tip_line: "(415) 555-0192",
        help_the_victim: "Call local community center",
      },
      {
        id: "news-na-tip",
        type: "news",
        title: "No Police Tip Incident",
        abstract: "Other details",
        incident_location: "NY",
        incident_time: "2026-12-03T00:00:00Z",
        police_tip_line: "NA",
      },
    ];

    render(
      <MemoryRouter>
        <IncidentList data={items} showSelfReport={true} />
      </MemoryRouter>
    );

    const donateLink = screen.getByRole("link", { name: /make_a_donation/i });
    expect(donateLink).toHaveAttribute("href", "https://example.com/donate/1");
    expect(screen.getByText(/\(415\) 555-0192/)).toBeInTheDocument();
    expect(screen.getByText(/Call local community center/)).toBeInTheDocument();
    expect(screen.queryByText(/^NA$/)).not.toBeInTheDocument();
  });

  test("filters incident list to incidents with a donation link when toggle is enabled", () => {
    const items = [
      {
        id: "with-donation",
        type: "news",
        title: "Victim Fundraiser Story",
        abstract: "Has a fundraiser",
        incident_location: "CA",
        incident_time: "2026-12-04T00:00:00Z",
        donation_link: "https://example.com/donate/1",
      },
      {
        id: "without-donation",
        type: "news",
        title: "General News Story",
        abstract: "No fundraiser",
        incident_location: "NY",
        incident_time: "2026-12-03T00:00:00Z",
      },
      {
        id: "blank-donation",
        type: "news",
        title: "Whitespace Donation Story",
        abstract: "Blank donation link",
        incident_location: "TX",
        incident_time: "2026-12-02T00:00:00Z",
        donation_link: "   ",
      },
    ];

    render(
      <MemoryRouter>
        <IncidentList data={items} showSelfReport={true} />
      </MemoryRouter>
    );

    const toggle = screen.getByRole("button", { name: /donation_link_only/i });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle).toHaveTextContent("(1)");

    expect(screen.getByText("Victim Fundraiser Story")).toBeInTheDocument();
    expect(screen.getByText("General News Story")).toBeInTheDocument();
    expect(screen.getByText("Whitespace Donation Story")).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Victim Fundraiser Story")).toBeInTheDocument();
    expect(screen.queryByText("General News Story")).not.toBeInTheDocument();
    expect(screen.queryByText("Whitespace Donation Story")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("General News Story")).toBeInTheDocument();
  });

  test("shows empty state when donation-link-only filter matches zero incidents", () => {
    const items = [
      {
        id: "no-donation",
        type: "news",
        title: "No Donation Story",
        abstract: "Summary",
        incident_location: "WA",
        incident_time: "2026-12-03T00:00:00Z",
      },
    ];

    render(
      <MemoryRouter>
        <IncidentList data={items} showSelfReport={false} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /donation_link_only/i }));
    expect(screen.queryByText("No Donation Story")).not.toBeInTheDocument();
    expect(screen.getByText("no_incidents_with_donation_link")).toBeInTheDocument();
  });
});
