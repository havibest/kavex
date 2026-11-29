import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import { loadRuntimeConfig } from './lib/runtime-config';
import { initializeSupabase } from './lib/supabase';

async function bootstrap() {
  const config = await loadRuntimeConfig();
  initializeSupabase(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
  document.title = config.APP_NAME;
  const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (description) description.content = config.APP_DESCRIPTION;

  const { default: App } = await import('./App');
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode><App /></React.StrictMode>,
  );
}

void bootstrap();
