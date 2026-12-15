import { createApp } from './app.js';

export default {
  async fetch(request, env, ctx) {
    return createApp(env).fetch(request, env, ctx);
  }
};
