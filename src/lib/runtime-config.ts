export interface PublicRuntimeConfig {
  APP_NAME: string;
  APP_DESCRIPTION: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  DERIV_OAUTH_CLIENT_ID: string;
  DERIV_OAUTH_REDIRECT_URI: string;
  DERIV_PARTNER_LINK: string;
  DERIV_AFFILIATE_ID: string;
  DERIV_UTM_MEDIUM: string;
  DERIV_UTM_CAMPAIGN: string;
}

const defaults: PublicRuntimeConfig = {
  APP_NAME: import.meta.env.VITE_APP_NAME || 'KAVEX Trader',
  APP_DESCRIPTION: import.meta.env.VITE_APP_DESCRIPTION || 'A secure trading workspace for connected market accounts.',
  SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
  DERIV_OAUTH_CLIENT_ID: '',
  DERIV_OAUTH_REDIRECT_URI: '',
  DERIV_PARTNER_LINK: '',
  DERIV_AFFILIATE_ID: '',
  DERIV_UTM_MEDIUM: '',
  DERIV_UTM_CAMPAIGN: '',
};

let activeConfig = { ...defaults };

export function getRuntimeConfig(): PublicRuntimeConfig {
  return activeConfig;
}

export function getAppName(): string {
  return activeConfig.APP_NAME;
}

export async function loadRuntimeConfig(): Promise<PublicRuntimeConfig> {
  try {
    const response = await fetch('/api/config', { cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!response.ok) return activeConfig;
    const value: unknown = await response.json();
    if (!value || typeof value !== 'object') return activeConfig;
    const config = value as Partial<PublicRuntimeConfig>;
    const appName = typeof config.APP_NAME === 'string' ? config.APP_NAME.trim().slice(0, 80) : '';
    const appDescription = typeof config.APP_DESCRIPTION === 'string' ? config.APP_DESCRIPTION.trim().slice(0, 240) : '';
    const supabaseUrl = typeof config.SUPABASE_URL === 'string' ? config.SUPABASE_URL.trim() : '';
    const supabaseAnonKey = typeof config.SUPABASE_ANON_KEY === 'string' ? config.SUPABASE_ANON_KEY.trim() : '';
    if (!appName || !appDescription || !supabaseAnonKey || !supabaseUrl.startsWith('https://')) return activeConfig;

    const publicSetting = (setting: unknown, maxLength = 512) => typeof setting === 'string' ? setting.trim().slice(0, maxLength) : '';
    activeConfig = {
      APP_NAME: appName,
      APP_DESCRIPTION: appDescription,
      SUPABASE_URL: supabaseUrl,
      SUPABASE_ANON_KEY: supabaseAnonKey,
      DERIV_OAUTH_CLIENT_ID: publicSetting(config.DERIV_OAUTH_CLIENT_ID, 200),
      DERIV_OAUTH_REDIRECT_URI: publicSetting(config.DERIV_OAUTH_REDIRECT_URI, 512),
      DERIV_PARTNER_LINK: publicSetting(config.DERIV_PARTNER_LINK, 512),
      DERIV_AFFILIATE_ID: publicSetting(config.DERIV_AFFILIATE_ID, 128),
      DERIV_UTM_MEDIUM: publicSetting(config.DERIV_UTM_MEDIUM, 128),
      DERIV_UTM_CAMPAIGN: publicSetting(config.DERIV_UTM_CAMPAIGN, 128),
    };
  } catch {
    // Keep local build-time defaults available for development if the runtime endpoint is not configured.
  }
  return activeConfig;
}
