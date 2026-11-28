import type { GoogleOAuth, GoogleProfile } from '../../application/ports/dependencies';

/**
 * "Entrar com Google" with the authorization-code flow. Free; needs an OAuth client
 * (Google Cloud Console → APIs e serviços → Credenciais) whose redirect URI is
 * <SITE_URL>/api/auth/google/callback.
 *
 * The id_token comes straight from Google's token endpoint over HTTPS, so its claims can be
 * read without checking the signature (per Google's OpenID Connect docs); issuer, audience and
 * expiry are still checked.
 */
export class GoogleOAuthClient implements GoogleOAuth {
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  authorizationUrl(state: string, redirectUri: string) {
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }

  async exchangeCode(code: string, redirectUri: string): Promise<GoogleProfile> {
    const response = await this.fetcher('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: this.clientId, client_secret: this.clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
    });
    if (!response.ok) throw new Error(`Google token ${response.status}: ${await response.text()}`);
    const { id_token: idToken } = (await response.json()) as { id_token?: string };
    if (!idToken) throw new Error('Google did not return an id_token');
    const payload = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), (c) => c.charCodeAt(0)))) as {
      iss: string;
      aud: string;
      exp: number;
      sub: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) || claims.aud !== this.clientId || claims.exp * 1000 < Date.now()) {
      throw new Error('Invalid Google id_token');
    }
    if (!claims.email) throw new Error('Google account without e-mail');
    return { sub: claims.sub, email: claims.email.toLowerCase(), emailVerified: !!claims.email_verified, name: claims.name || claims.email.split('@')[0] };
  }
}
