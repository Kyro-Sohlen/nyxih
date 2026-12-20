'use strict';

const { createApiClient, errorPayload } = require('./services/api');

const WAR_VARIANT_IDS = new Set(['sc', 'hc', 'ssf', 'hc-ssf']);

function warVariant(value) {
  const variant = String(value || '').trim().toLowerCase();
  return WAR_VARIANT_IDS.has(variant) ? variant : '';
}

/**
 * Main-process client for the public War Atlas data. It deliberately uses the
 * Services base-URL resolution (env/settings, with an automatic workers.dev
 * fallback) but never requires a Services account or bearer token.
 */
function createWarAtlasClient(options = {}) {
  const api = createApiClient({
    getSettings: options.getSettings || (() => ({})),
    env: options.env || process.env,
    fetchImpl: options.fetchImpl,
    primaryBaseUrl: options.primaryBaseUrl,
    fallbackBaseUrl: options.fallbackBaseUrl,
    timeoutMs: options.timeoutMs || 12000
  });

  async function get(path, query) {
    try {
      const { data } = await api.request('GET', path, {
        auth: false,
        token: '',
        query
      });
      return { ...data, baseUrl: api.baseUrl() };
    } catch (error) {
      return { ...errorPayload(error), baseUrl: error?.baseUrl || api.baseUrl() };
    }
  }

  function invalidVariant() {
    return {
      ok: false,
      error: { code: 'variant_not_found', message: 'Unknown War Atlas league variant.' },
      message: 'Unknown War Atlas league variant.'
    };
  }

  return {
    baseUrl: () => api.baseUrl(),
    async leagues() {
      return get('/war-atlas');
    },
    async view(variantId, query = {}) {
      const variant = warVariant(variantId);
      if (!variant) return invalidVariant();
      return get(`/war-atlas/${variant}`, {
        historyLimit: query.historyLimit,
        eventsLimit: query.eventsLimit
      });
    },
    async snapshot(variantId, query = {}) {
      const variant = warVariant(variantId);
      if (!variant) return invalidVariant();
      return get(`/war-atlas/${variant}/snapshot`, {
        id: query.id,
        at: query.at
      });
    },
    async history(variantId, query = {}) {
      const variant = warVariant(variantId);
      if (!variant) return invalidVariant();
      return get(`/war-atlas/${variant}/history`, {
        limit: query.limit,
        before: query.before
      });
    },
    async events(variantId, query = {}) {
      const variant = warVariant(variantId);
      if (!variant) return invalidVariant();
      return get(`/war-atlas/${variant}/events`, {
        limit: query.limit,
        before: query.before
      });
    }
  };
}

module.exports = { createWarAtlasClient, WAR_VARIANT_IDS };
