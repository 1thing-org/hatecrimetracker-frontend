import JwtService from './jwtService';

describe('JwtService.isPublicReadRequest', () => {
  const jwt = new JwtService({});

  test('treats public GET /incidents and /stats as public read requests', () => {
    expect(
      jwt.isPublicReadRequest({
        method: 'get',
        url: 'https://api.hatecrimetracker.1thing.org/incidents?start=2025-01-01&end=2026-01-01&type=news&self_report_status=approved',
      })
    ).toBe(true);

    expect(
      jwt.isPublicReadRequest({
        method: 'GET',
        url: 'https://api.hatecrimetracker.1thing.org/stats?start=2025-01-01&end=2026-01-01&type=both',
      })
    ).toBe(true);

    expect(
      jwt.isPublicReadRequest({
        method: 'GET',
        url: 'https://api.hatecrimetracker.1thing.org/incidents/abc123?lang=en',
      })
    ).toBe(true);
  });

  test('keeps Authorization on admin, skip_cache, and mutating requests', () => {
    expect(
      jwt.isPublicReadRequest({
        method: 'get',
        url: 'https://api.hatecrimetracker.1thing.org/incidents?self_report_status=new',
      })
    ).toBe(false);

    expect(
      jwt.isPublicReadRequest({
        method: 'get',
        url: 'https://api.hatecrimetracker.1thing.org/incidents?skip_cache=true',
      })
    ).toBe(false);

    expect(
      jwt.isPublicReadRequest({
        method: 'get',
        url: 'https://api.hatecrimetracker.1thing.org/isadmin',
      })
    ).toBe(false);

    expect(
      jwt.isPublicReadRequest({
        method: 'post',
        url: 'https://api.hatecrimetracker.1thing.org/incidents',
      })
    ).toBe(false);

    expect(
      jwt.isPublicReadRequest({
        method: 'delete',
        url: 'https://api.hatecrimetracker.1thing.org/incidents/123',
      })
    ).toBe(false);
  });
});
