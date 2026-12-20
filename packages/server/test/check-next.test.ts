import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig, type ServerConfig } from '../src/config.js';
import { Store } from '../src/store.js';

process.env.NODE_ENV = 'test';

function makeClient() {
  const base = loadConfig();
  const config: Partial<ServerConfig> = {
    adminToken: 'admin-test-token',
    provider: {
      ...base.provider,
      active: 'demo',
      deepseek: { ...base.provider.deepseek, apiKey: null },
    },
  };
  const { app } = createApp({ store: new Store(null), config });
  const agent = request.agent(app);
  let csrf = '';
  return {
    agent,
    async init() {
      const res = await agent.get('/api/me');
      const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
      csrf = cookies.find((x) => x.startsWith('lg_csrf='))!.split(';')[0].split('=')[1];
    },
    put: (url: string, body: unknown) => agent.put(url).set('x-csrf-token', csrf).send(body as object),
    post: (url: string, body: unknown = {}) => agent.post(url).set('x-csrf-token', csrf).send(body as object),
    async session() {
      const r = await agent.post('/api/sessions').set('x-csrf-token', csrf).send({});
      return r.body.session.id as string;
    },
  };
}

describe('Check my work matches Next', () => {
  it('does not mark plants like light Good on Check and then block Next', async () => {
    const c = makeClient();
    await c.init();
    const id = await c.session();
    await c.put(`/api/sessions/${id}/stages/theme`, { value: { theme: 'light-needed', customTitle: '' } });
    await c.put(`/api/sessions/${id}/stages/hypothesis`, { value: 'plants like light' });

    const check = await c.post(`/api/sessions/${id}/chat`, { type: 'check', stage: 'hypothesis' });
    expect(check.status).toBe(200);
    const reply = check.body.messages.at(-1);
    expect(reply.text.startsWith('Not yet.')).toBe(true);
    expect(reply.text).not.toMatch(/\bGood\b/);
    expect(check.body.session.stageReviews.hypothesis.passed).toBe(false);

    const next = await c.put(`/api/sessions/${id}/progress`, { currentStage: 'variables' });
    expect(next.status).toBe(409);
    expect(next.body.review.passed).toBe(false);
    expect(next.body.session.stageReviews.hypothesis.passed).toBe(false);
  });

  it('lets a simple on-topic hypothesis pass both Check and Next', async () => {
    const c = makeClient();
    await c.init();
    const id = await c.session();
    await c.put(`/api/sessions/${id}/stages/theme`, { value: { theme: 'light-needed', customTitle: '' } });
    await c.put(`/api/sessions/${id}/stages/hypothesis`, { value: 'Light is needed to make starch.' });

    const check = await c.post(`/api/sessions/${id}/chat`, { type: 'check', stage: 'hypothesis' });
    expect(check.body.messages.at(-1).text.startsWith('Good.')).toBe(true);
    expect(check.body.session.stageReviews.hypothesis.passed).toBe(true);

    const next = await c.put(`/api/sessions/${id}/progress`, { currentStage: 'variables' });
    expect(next.status).toBe(200);
    expect(next.body.session.currentStage).toBe('variables');
  });
});
