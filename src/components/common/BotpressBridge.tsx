import React, { useEffect } from 'react';

const DEFAULT_BOTPRESS_INJECT_URL = 'https://cdn.botpress.cloud/webchat/v3.7/inject.js';
const DEFAULT_BOTPRESS_CONFIG_URL = 'https://files.bpcontent.cloud/2026/12/01/15/20261201151349-WTUVFGN8.js';

/**
 * Mounts the live Masna3ak Botpress Webchat v3.7 widget automatically,
 * with optional override via VITE_BOTPRESS_CONFIG_URL or localStorage.
 */
export const BotpressBridge: React.FC = () => {
  useEffect(() => {
    const mountScripts = () => {
      const configUrl =
        localStorage.getItem('masna3ak_botpress_config_url') ||
        import.meta.env.VITE_BOTPRESS_CONFIG_URL ||
        DEFAULT_BOTPRESS_CONFIG_URL;
      const injectUrl =
        import.meta.env.VITE_BOTPRESS_INJECT_URL ||
        DEFAULT_BOTPRESS_INJECT_URL;

      if (!configUrl || typeof configUrl !== 'string' || !configUrl.startsWith('http')) {
        return;
      }

      if (!document.getElementById('bp-webchat-inject')) {
        const injectScript = document.createElement('script');
        injectScript.id = 'bp-webchat-inject';
        injectScript.src = injectUrl;
        injectScript.async = true;
        injectScript.onload = () => {
          if (!document.getElementById('bp-webchat-config')) {
            const cfgScript = document.createElement('script');
            cfgScript.id = 'bp-webchat-config';
            cfgScript.src = configUrl;
            cfgScript.defer = true;
            document.body.appendChild(cfgScript);
          }
        };
        document.body.appendChild(injectScript);
      }
    };

    mountScripts();
    window.addEventListener('masna3ak-botpress-updated', mountScripts);
    return () => window.removeEventListener('masna3ak-botpress-updated', mountScripts);
  }, []);

  return null;
};
