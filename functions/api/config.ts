interface KvNamespace {
  get(key: string, type: 'text'): Promise<string | null>;
}

interface Env {
  KAVEX_CONFIG?: KvNamespace;
}

interface Context {
  request: Request;
  env: Env;
}

const responseHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

const safeText = (value: unknown, maxLength: number) => typeof value === 'string' ? value.trim().slice(0, maxLength) : '';

/** Returns only explicitly allowlisted browser-safe configuration from Cloudflare KV. */
export const onRequestGet = async ({ env }: Context): Promise<Response> => {
  if (!env.KAVEX_CONFIG) {
    return Response.json({ error: 'Public configuration is unavailable.' }, { status: 503, headers: responseHeaders });
  }

  try {
    const raw = await env.KAVEX_CONFIG.get('public', 'text');
    if (!raw) {
      return Response.json({ error: 'Public configuration is unavailable.' }, { status: 503, headers: responseHeaders });
    }

    const config = JSON.parse(raw) as Record<string, unknown>;
    const appName = safeText(config.APP_NAME, 80);
    const appDescription = safeText(config.APP_DESCRIPTION, 240);
    const supabaseUrl = safeText(config.SUPABASE_URL, 512);
    const supabaseAnonKey = safeText(config.SUPABASE_ANON_KEY, 512);
    if (!appName || !appDescription || !supabaseAnonKey) {
      return Response.json({ error: 'Public configuration is incomplete.' }, { status: 503, headers: responseHeaders });
    }

    let parsedSupabaseUrl: URL;
    try { parsedSupabaseUrl = new URL(supabaseUrl); }
    catch { return Response.json({ error: 'Public configuration is invalid.' }, { status: 503, headers: responseHeaders }); }
    if (parsedSupabaseUrl.protocol !== 'https:') {
      return Response.json({ error: 'Public configuration is invalid.' }, { status: 503, headers: responseHeaders });
    }

    const clientId = safeText(config.DERIV_OAUTH_CLIENT_ID, 200);
    const redirectUri = safeText(config.DERIV_OAUTH_REDIRECT_URI, 512);
    if (redirectUri) {
      let parsedRedirect: URL;
      try { parsedRedirect = new URL(redirectUri); }
      catch { return Response.json({ error: 'Public configuration is invalid.' }, { status: 503, headers: responseHeaders }); }
      if (parsedRedirect.protocol !== 'https:' || parsedRedirect.pathname !== '/deriv/callback' || parsedRedirect.search || parsedRedirect.hash) {
        return Response.json({ error: 'Public configuration is invalid.' }, { status: 503, headers: responseHeaders });
      }
    }
    if (clientId && !/^[A-Za-z0-9._-]{1,200}$/.test(clientId)) {
      return Response.json({ error: 'Public configuration is invalid.' }, { status: 503, headers: responseHeaders });
    }

    const partnerLink = safeText(config.DERIV_PARTNER_LINK, 512);
    if (partnerLink) {
      let parsedPartner: URL;
      try { parsedPartner = new URL(partnerLink); }
      catch { return Response.json({ error: 'Public configuration is invalid.' }, { status: 503, headers: responseHeaders }); }
      if (parsedPartner.protocol !== 'https:' || parsedPartner.hostname !== 't.deriv.link' || parsedPartner.searchParams.getAll('t').length !== 1 || !/^[A-Za-z0-9_-]{1,128}$/.test(parsedPartner.searchParams.get('t') ?? '')) {
        return Response.json({ error: 'Public configuration is invalid.' }, { status: 503, headers: responseHeaders });
      }
    }

    return Response.json({
      APP_NAME: appName,
      APP_DESCRIPTION: appDescription,
      SUPABASE_URL: supabaseUrl,
      SUPABASE_ANON_KEY: supabaseAnonKey,
      DERIV_OAUTH_CLIENT_ID: clientId,
      DERIV_OAUTH_REDIRECT_URI: redirectUri,
      DERIV_PARTNER_LINK: partnerLink,
      DERIV_AFFILIATE_ID: safeText(config.DERIV_AFFILIATE_ID, 128),
      DERIV_UTM_MEDIUM: safeText(config.DERIV_UTM_MEDIUM, 128),
      DERIV_UTM_CAMPAIGN: safeText(config.DERIV_UTM_CAMPAIGN, 128),
    }, { headers: responseHeaders });
  } catch {
    return Response.json({ error: 'Public configuration is unavailable.' }, { status: 503, headers: responseHeaders });
  }
};
