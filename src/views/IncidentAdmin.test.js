import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Swal from 'sweetalert2';
import IncidentAdminPage from './IncidentAdmin';
import { UserContext } from '../providers/UserProvider';
import * as incidentsService from '../services/incidents';

jest.mock('sweetalert2', () => ({
  fire: jest.fn(() => Promise.resolve({ isConfirmed: true })),
}));

jest.mock('../firebase', () => ({
  signInWithGoogle: jest.fn(),
}));

jest.mock('../services/incidents', () => ({
  upsertIncident: jest.fn(),
  getIncidents: jest.fn(() => Promise.resolve([])),
  deleteIncident: jest.fn(() => Promise.resolve({})),
}));

const adminUser = {
  email: 'admin@1thing.org',
  displayName: 'Admin',
  isadmin: true,
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <UserContext.Provider value={adminUser}>
        <IncidentAdminPage />
      </UserContext.Provider>
    </MemoryRouter>
  );

describe('IncidentAdminPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    incidentsService.getIncidents.mockResolvedValue([]);
  });

  test('submits a new news incident with type="news" and normalized YYYY-MM-DD date', async () => {
    incidentsService.upsertIncident.mockResolvedValue('new-id-123');
    const { container } = renderPage();

    fireEvent.change(container.querySelector('input[name="incident_time"]'), {
      target: { value: '2026-12-05' },
    });
    fireEvent.change(container.querySelector('select[name="incident_location"]'), {
      target: { value: 'CA' },
    });
    fireEvent.change(container.querySelector('input[name="title"]'), {
      target: { value: 'Test News Headline' },
    });
    fireEvent.change(container.querySelector('input[name="url"]'), {
      target: { value: 'https://example.com/news/1' },
    });
    fireEvent.change(container.querySelector('textarea[name="abstract"]'), {
      target: { value: 'Summary of the incident' },
    });

    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(incidentsService.upsertIncident).toHaveBeenCalledTimes(1);
    });

    const payload = incidentsService.upsertIncident.mock.calls[0][0];
    expect(payload.type).toBe('news');
    expect(payload.incident_time).toBe('2026-12-05');
    expect(payload.incident_location).toBe('CA');
    expect(payload.title).toBe('Test News Headline');
    expect(payload.url).toBe('https://example.com/news/1');
    expect(payload.abstract).toBe('Summary of the incident');
    expect(payload.created_by).toBe('admin@1thing.org');
    expect(payload.id).toBeUndefined();
    expect(Swal.fire).toHaveBeenCalledWith('The incident has been saved successfully!');
  });

  test('displays error dialog when saving fails', async () => {
    incidentsService.upsertIncident.mockRejectedValue({
      response: { status: 400, data: { error: 'Bad request details' } },
    });
    const { container } = renderPage();

    fireEvent.change(container.querySelector('input[name="incident_time"]'), {
      target: { value: '2026-12-05' },
    });
    fireEvent.change(container.querySelector('select[name="incident_location"]'), {
      target: { value: 'NY' },
    });
    fireEvent.change(container.querySelector('input[name="title"]'), {
      target: { value: 'Failing News' },
    });
    fireEvent.change(container.querySelector('textarea[name="abstract"]'), {
      target: { value: 'Abstract' },
    });

    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(Swal.fire).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'error',
          title: 'Failed to save incident',
          text: 'Bad request details (HTTP 400)',
        })
      );
    });
  });

  test('renders form validation errors when required fields are empty', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    expect(await screen.findByText('Title is required')).toBeInTheDocument();
    expect(screen.getByText('Incident location is required')).toBeInTheDocument();
    expect(screen.getByText('incident abstract is required')).toBeInTheDocument();
    expect(incidentsService.upsertIncident).not.toHaveBeenCalled();
  });
});
