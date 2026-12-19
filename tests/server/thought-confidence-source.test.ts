import fs from 'fs';
import os from 'os';
import path from 'path';
import { ConnectionProvider } from '../../src/server/persistence/connection.js';
import { ThoughtRepository } from '../../src/server/persistence/thought-repository.js';

describe('significant_thoughts.confidence_source (Issue #30)', () => {
  let tmpDir: string;
  let dbPath: string;
  let conn: ConnectionProvider;
  let repo: ThoughtRepository;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aenea-issue30-'));
    dbPath = path.join(tmpDir, 'test.db');
    conn = new ConnectionProvider(dbPath);
    repo = new ThoughtRepository(conn);
  });

  afterEach(() => {
    conn.cleanup();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('persists ai, heuristic, and default unknown confidence_source values', () => {
    repo.recordSignificantThought({
      id: 't_ai',
      content: 'AI evaluated thought',
      confidence: 0.88,
      confidenceSource: 'ai',
      significanceScore: 0.88,
      agentId: 'theoria',
      category: 'existential',
      timestamp: 1000,
    });
    repo.recordSignificantThought({
      id: 't_heur',
      content: 'Heuristic evaluated thought',
      confidence: 0.72,
      confidenceSource: 'heuristic',
      significanceScore: 0.72,
      agentId: 'pathia',
      category: 'existential',
      timestamp: 2000,
    });
    repo.recordSignificantThought({
      id: 't_default',
      content: 'Legacy caller without source',
      confidence: 0.7,
      significanceScore: 0.7,
      agentId: 'kinesis',
      category: 'general',
      timestamp: 3000,
    });

    const rows = repo.getSignificantThoughts(10);
    const byId = new Map(rows.map(r => [r.id, r]));
    expect(byId.get('t_ai')?.confidence_source).toBe('ai');
    expect(byId.get('t_heur')?.confidence_source).toBe('heuristic');
    expect(byId.get('t_default')?.confidence_source).toBe('unknown');
  });
});
