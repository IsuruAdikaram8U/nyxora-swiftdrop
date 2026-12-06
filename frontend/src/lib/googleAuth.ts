/**
 * Google sign-in through Google Identity Services (GIS).
 *
 * The GIS token client opens Google's account chooser in a popup and returns an OAuth 2.0
 * access token. auth-service verifies that token against Google's UserInfo endpoint
 * (POST /api/v1/auth/google) and issues SwiftDrop JWTs.
 */

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GOOGLE_SCOPES = 'openid email profile';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrides?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleAccountsOAuth2 } };
  }
}

/** Raised when the user closes the Google popup; not worth an error message. */
export class GoogleSignInCancelledError extends Error {
  constructor() {
    super('Google sign-in was cancelled.');
    this.name = 'GoogleSignInCancelledError';
  }
}

/** The Google OAuth client ID baked in at build time, or null when it is missing or still a placeholder. */
export function getGoogleClientId(raw: string | undefined = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (!value.endsWith('.apps.googleusercontent.com')) return null;
  if (value.startsWith('your_') || value.startsWith('mock-')) return null;
  return value;
}

let gisScriptPromise: Promise<void> | null = null;

function loadGisScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      script.remove();
      reject(new Error('Could not reach Google sign-in. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });
  return gisScriptPromise;
}

/** Opens Google's account chooser and resolves with the access token for the chosen account. */
export async function requestGoogleAccessToken(clientId: string): Promise<string> {
  await loadGisScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google sign-in did not load. Refresh the page and try again.');
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_SCOPES,
      callback: (response) => {
        if (response.access_token) {
          resolve(response.access_token);
        } else {
          reject(new Error(response.error_description || 'Google did not return a sign-in token.'));
        }
      },
      error_callback: (error) => {
        if (error?.type === 'popup_closed') {
          reject(new GoogleSignInCancelledError());
        } else if (error?.type === 'popup_failed_to_open') {
          reject(new Error('The Google sign-in popup was blocked. Allow popups for this site and try again.'));
        } else {
          reject(new Error(error?.message || 'Google sign-in failed.'));
        }
      },
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });
}
