export type OAuthCallback = { code: string; verifier: string };

/** Validate the one-time state/verifier pair before any server-side token exchange. */
export function validateDerivOAuthCallback(url: URL, expectedState: string | null, verifier: string | null): OAuthCallback {
  const oauthError = url.searchParams.get('error_description') || url.searchParams.get('error');
  if (oauthError) throw new Error(`Deriv OAuth was not completed: ${oauthError}`);
  const returnedState = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  if (!code || !returnedState || !expectedState || returnedState !== expectedState || !verifier) {
    throw new Error('Deriv OAuth state check failed. Start the connection again.');
  }
  return { code, verifier };
}
