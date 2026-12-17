import express from 'express';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createStimulusRoutes } from '../../src/server/routes/stimulus.js';
import { StimulusDialogueService } from '../../src/server/services/stimulus-dialogue-service.js';
import type { ConsciousnessInternals } from '../../src/server/services/consciousness-internals.js';

describe('Stimulus API routes', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const service = new StimulusDialogueService({} as ConsciousnessInternals);
    const app = express();
    app.use(express.json());
    app.use('/api', createStimulusRoutes(service));
    server = createServer(app);
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}/api`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  });

  async function submit(body: object) {
    return fetch(`${baseUrl}/stimulus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }

  it('reports unimplemented processing without issuing IDs', async () => {
    const response = await submit({ content: 'Hello, Aenea' });

    expect(response.status).toBe(501);
    expect(await response.json()).toEqual({
      success: false,
      status: 'not_implemented',
      message: '刺激の保存と処理は未実装です。'
    });
  });

  it('still rejects invalid content', async () => {
    const response = await submit({ content: 123 });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'Invalid request',
      message: 'Content is required and must be a string'
    });
  });

  it('reports unimplemented for GET /api/response/:cycleId', async () => {
    const response = await fetch(`${baseUrl}/response/cycle-123`);

    expect(response.status).toBe(501);
    expect(await response.json()).toEqual({
      success: false,
      status: 'not_implemented',
      message: '観測可能な応答の取得は未実装です。'
    });
  });

  it('reports unimplemented for GET /api/dialogue/history on stimulus router', async () => {
    const response = await fetch(`${baseUrl}/dialogue/history?limit=10&offset=0`);

    expect(response.status).toBe(501);
    expect(await response.json()).toEqual({
      success: false,
      status: 'not_implemented',
      message: '刺激対話履歴の取得は未実装です。'
    });
  });

  it('reports unimplemented for GET /api/dialogue/latest', async () => {
    const response = await fetch(`${baseUrl}/dialogue/latest`);

    expect(response.status).toBe(501);
    expect(await response.json()).toEqual({
      success: false,
      status: 'not_implemented',
      message: '最新の観測可能な応答の取得は未実装です。'
    });
  });
});
