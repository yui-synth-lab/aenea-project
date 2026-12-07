import express from 'express';
import http from 'node:http';
import { YuiAgentsBridge } from '../../src/integration/yui-agents-bridge';
import yuiDialogueRouter, { initializeYuiDialogueRoute } from '../../src/server/routes/yui-dialogue';
import type ConsciousnessBackend from '../../src/server/consciousness-backend';

async function postYuiDialogue(
  app: express.Express,
  body: Record<string, unknown>
): Promise<{ status: number; json: any }> {
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind test server');
  }

  try {
    const res = await fetch(`http://127.0.0.1:${address.port}/api/yui/dialogue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    return { status: res.status, json };
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

describe('YuiAgentsBridge & POST /api/yui/dialogue fallback handling', () => {
  test('treats whitespace-only responses as fallback and marks session failed when all agents return whitespace', async () => {
    const bridge = new YuiAgentsBridge();
    const session = await bridge.startInternalDialogue(
      '空白応答テスト',
      'metacognitive',
      async () => ({ success: true, content: '   \n\t  ' })
    );

    expect(session.status).toBe('failed');
    expect(session.responses).toHaveLength(5);
    expect(session.responses.every(r => r.isFallback === true)).toBe(true);
    expect(session.responses.every(r => Boolean(r.error))).toBe(true);
  });

  test('marks session degraded when some agents return whitespace and others succeed', async () => {
    const bridge = new YuiAgentsBridge();
    const session = await bridge.startInternalDialogue(
      '混在応答テスト',
      'metacognitive',
      async (agentId) => {
        if (agentId === 'eiro') {
          return { success: true, content: '   ' };
        }
        return { success: true, content: `${agentId} からの有効な応答です。` };
      }
    );

    expect(session.status).toBe('degraded');
    const eiro = session.responses.find(r => r.agentId === 'eiro');
    const yui = session.responses.find(r => r.agentId === 'yui');
    expect(eiro?.isFallback).toBe(true);
    expect(yui?.isFallback).toBe(false);
  });

  test('POST /api/yui/dialogue returns success: false and propagates isFallback/error when all 5 agents fail', async () => {
    const bridge = new YuiAgentsBridge();
    const mockBackend = {
      startYuiAgentsDialogue: (q: string, c: string) =>
        bridge.startInternalDialogue(q, c, async () => ({
          success: false,
          error: 'LLM unavailable'
        }))
    } as unknown as ConsciousnessBackend;

    initializeYuiDialogueRoute(mockBackend);
    const app = express();
    app.use(express.json());
    app.use('/api/yui', yuiDialogueRouter);

    const { status, json } = await postYuiDialogue(app, { question: '全失敗テスト' });

    expect(status).toBe(200);
    expect(json.success).toBe(false);
    expect(json.degraded).toBe(false);
    expect(json.fallbackCount).toBe(5);
    expect(json.session.status).toBe('failed');
    expect(json.message).toContain('失敗');
    expect(json.session.responses.every((r: any) => r.isFallback === true && r.error === 'LLM unavailable')).toBe(true);
  });

  test('POST /api/yui/dialogue returns degraded: true for partial failures and clean success when all succeed', async () => {
    const bridge = new YuiAgentsBridge();
    const partialBackend = {
      startYuiAgentsDialogue: (q: string, c: string) =>
        bridge.startInternalDialogue(q, c, async (agentId) =>
          agentId === 'kanshi'
            ? { success: false, error: 'Timeout' }
            : { success: true, content: `${agentId} valid insight` }
        )
    } as unknown as ConsciousnessBackend;

    initializeYuiDialogueRoute(partialBackend);
    const app = express();
    app.use(express.json());
    app.use('/api/yui', yuiDialogueRouter);

    const partial = await postYuiDialogue(app, { question: '部分失敗テスト' });
    expect(partial.status).toBe(200);
    expect(partial.json.success).toBe(true);
    expect(partial.json.degraded).toBe(true);
    expect(partial.json.fallbackCount).toBe(1);
    expect(partial.json.session.status).toBe('degraded');
    const kanshi = partial.json.session.responses.find((r: any) => r.agentId === 'kanshi');
    expect(kanshi.isFallback).toBe(true);
    expect(kanshi.error).toBe('Timeout');

    const okBackend = {
      startYuiAgentsDialogue: (q: string, c: string) =>
        bridge.startInternalDialogue(q, c, async (agentId) => ({
          success: true,
          content: `${agentId} full insight`
        }))
    } as unknown as ConsciousnessBackend;
    initializeYuiDialogueRoute(okBackend);

    const ok = await postYuiDialogue(app, { question: '全成功テスト' });
    expect(ok.status).toBe(200);
    expect(ok.json.success).toBe(true);
    expect(ok.json.degraded).toBe(false);
    expect(ok.json.fallbackCount).toBe(0);
    expect(ok.json.session.status).toBe('completed');
  });

  test('POST /api/yui/dialogue marks all-mock responses as failed fallback session', async () => {
    const bridge = new YuiAgentsBridge();
    const mockOnlyBackend = {
      startYuiAgentsDialogue: (q: string, c: string) =>
        bridge.startInternalDialogue(q, c, async () => ({
          success: true,
          content: 'Mock response',
          isMock: true
        }))
    } as unknown as ConsciousnessBackend;

    initializeYuiDialogueRoute(mockOnlyBackend);
    const app = express();
    app.use(express.json());
    app.use('/api/yui', yuiDialogueRouter);

    const { status, json } = await postYuiDialogue(app, { question: 'モック5声テスト' });
    expect(status).toBe(200);
    expect(json.success).toBe(false);
    expect(json.fallbackCount).toBe(5);
    expect(json.session.status).toBe('failed');
    expect(json.session.responses.every((r: any) => r.isFallback === true)).toBe(true);
  });
});
