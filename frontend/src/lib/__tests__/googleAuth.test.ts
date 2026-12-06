import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleSignInCancelledError, getGoogleClientId, requestGoogleAccessToken } from '@/lib/googleAuth';

type TokenClientConfig = {
  callback: (response: { access_token?: string; error?: string; error_description?: string }) => void;
  error_callback?: (error: { type?: string; message?: string }) => void;
};

function installFakeGis(onRequest: (config: TokenClientConfig) => void) {
  const initTokenClient = vi.fn((config: TokenClientConfig) => ({
    requestAccessToken: vi.fn(() => onRequest(config)),
  }));
  window.google = { accounts: { oauth2: { initTokenClient } } } as unknown as Window['google'];
  return initTokenClient;
}

describe('getGoogleClientId', () => {
  it('accepts a real Google web client ID', () => {
    expect(getGoogleClientId(' 1234-abc.apps.googleusercontent.com ')).toBe('1234-abc.apps.googleusercontent.com');
  });

  it.each([undefined, '', '   ', 'your_google_oauth_client_id.apps.googleusercontent.com', 'mock-google-client-id.apps.googleusercontent.com', 'not-a-client-id'])(
    'treats %p as not configured',
    (value) => {
      expect(getGoogleClientId(value)).toBeNull();
    },
  );
});

describe('requestGoogleAccessToken', () => {
  afterEach(() => {
    delete window.google;
  });

  it('resolves with the access token Google returns', async () => {
    const initTokenClient = installFakeGis((config) => config.callback({ access_token: 'ya29.token' }));

    await expect(requestGoogleAccessToken('1234-abc.apps.googleusercontent.com')).resolves.toBe('ya29.token');
    expect(initTokenClient).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: '1234-abc.apps.googleusercontent.com', scope: 'openid email profile' }),
    );
  });

  it('rejects with a cancellation error when the popup is closed', async () => {
    installFakeGis((config) => config.error_callback?.({ type: 'popup_closed' }));

    await expect(requestGoogleAccessToken('1234-abc.apps.googleusercontent.com')).rejects.toBeInstanceOf(
      GoogleSignInCancelledError,
    );
  });

  it('explains a blocked popup', async () => {
    installFakeGis((config) => config.error_callback?.({ type: 'popup_failed_to_open' }));

    await expect(requestGoogleAccessToken('1234-abc.apps.googleusercontent.com')).rejects.toThrow(/popup was blocked/);
  });

  it('rejects when Google returns an error instead of a token', async () => {
    installFakeGis((config) => config.callback({ error: 'access_denied', error_description: 'User denied access' }));

    await expect(requestGoogleAccessToken('1234-abc.apps.googleusercontent.com')).rejects.toThrow('User denied access');
  });
});
