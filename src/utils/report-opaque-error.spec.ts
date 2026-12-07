import {
  isOpaqueApiErrorCode,
  opaqueRequestKey,
  reportOpaqueError,
} from 'src/utils/report-opaque-error';

describe('opaque api errors', () => {
  it('treats a missing code and OtherError as opaque', () => {
    expect(isOpaqueApiErrorCode(undefined)).toBe(true);
    expect(isOpaqueApiErrorCode(null)).toBe(true);
    expect(isOpaqueApiErrorCode(0)).toBe(true);
    expect(isOpaqueApiErrorCode('0')).toBe(true);
    expect(isOpaqueApiErrorCode(3)).toBe(false);
  });

  it('collapses ids so one endpoint stays one Sentry issue', () => {
    expect(
      opaqueRequestKey(
        'rent/my-details/3f1c2a8e-1111-4222-8333-abcdefabcdef?tenantId=9',
      ),
    ).toBe('rent/my-details/:id');
  });
});

describe('reportOpaqueError', () => {
  const sentry = () => {
    const captureException = jest.fn(() => '');
    return {
      captureException,
      client: {
        getClient: () => ({}),
        captureException,
      },
    };
  };

  it('sends the response and redacts secrets', () => {
    const { captureException, client } = sentry();

    reportOpaqueError(
      {
        reason: 'api-other-error',
        error: new Error('Failed to fetch'),
        fingerprint: ['api-other-error', 'POST', 'rent'],
        extra: {
          method: 'POST',
          url: 'rent?accessToken=abc&tenantId=1',
          status: 500,
          body: { password: 'secret', message: 'boom' },
        },
      },
      client,
    );

    expect(captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Failed to fetch' }),
      expect.objectContaining({
        fingerprint: ['api-other-error', 'POST', 'rent'],
        extra: expect.objectContaining({
          status: 500,
          url: 'rent?accessToken=[redacted]&tenantId=1',
          body: { password: '[redacted]', message: 'boom' },
        }),
      }),
    );
  });

  it('does nothing before Sentry starts', () => {
    const captureException = jest.fn();
    reportOpaqueError(
      { reason: 'api-exception' },
      { getClient: () => undefined, captureException },
    );
    expect(captureException).not.toHaveBeenCalled();
  });
});
