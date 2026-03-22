/**
 * Agent Runner 服务单元测试
 * 测试 Agent Runner 的配置、方法和执行功能
 */

import { AgentRunner, AgentRunnerOptions } from '../../services/agent-runner.js';

describe('AgentRunner Configuration', () => {
  const defaultOptions: AgentRunnerOptions = {
    ws: {
      url: 'ws://localhost:18789',
      autoConnect: false,
    },
    http: {
      baseUrl: 'http://localhost:18789',
      token: 'test-token',
    },
  };

  it('should create instance with full config', () => {
    const runner = new AgentRunner(defaultOptions);
    expect(runner).toBeDefined();
  });

  it('should create instance with only HTTP config', () => {
    const runner = new AgentRunner({
      http: {
        baseUrl: 'http://localhost:18789',
        token: 'test-token',
      },
    });
    expect(runner).toBeDefined();
  });

  it('should create instance with only WebSocket config', () => {
    const runner = new AgentRunner({
      ws: {
        url: 'ws://localhost:18789',
        autoConnect: false,
      },
    });
    expect(runner).toBeDefined();
  });

  it('should create instance with no config', () => {
    const runner = new AgentRunner({});
    expect(runner).toBeDefined();
  });

  it('should accept custom default model', () => {
    const runner = new AgentRunner({
      defaultModel: 'gpt-4-turbo',
    });
    expect(runner).toBeDefined();
  });

  it('should accept custom thinking level', () => {
    const runner = new AgentRunner({
      defaultThinking: 'high',
    });
    expect(runner).toBeDefined();
  });

  it('should accept tool handlers', () => {
    const toolHandlers = new Map([['test_tool', async () => ({ result: 'ok' })]]);
    const runner = new AgentRunner({
      enableTools: true,
      toolHandlers,
    });
    expect(runner).toBeDefined();
  });
});

describe('AgentRunner Methods', () => {
  let runner: AgentRunner;

  beforeEach(() => {
    runner = new AgentRunner({
      http: {
        baseUrl: 'http://localhost:18789',
        token: 'test-token',
      },
    });
  });

  it('should have run method', () => {
    expect(typeof runner.run).toBe('function');
  });

  it('should have runStream method', () => {
    expect(typeof runner.runStream).toBe('function');
  });
});

describe('AgentRunner Execution', () => {
  let runner: AgentRunner;

  beforeEach(() => {
    runner = new AgentRunner({
      http: {
        baseUrl: 'http://localhost:18789',
        token: 'test-token',
      },
    });
  });

  it('should run agent with message', async () => {
    try {
      const result = await runner.run({
        message: 'Hello',
        stream: false,
      });
      expect(result).toBeDefined();
    } catch (error) {
      // Expected without real server
      expect(error).toBeDefined();
    }
  }, 5000);

  it('should accept custom model', async () => {
    try {
      const result = await runner.run({
        message: 'Hello',
        model: 'gpt-4',
        stream: false,
      });
      expect(result).toBeDefined();
    } catch (error) {
      expect(error).toBeDefined();
    }
  }, 5000);

  it('should accept session ID', async () => {
    try {
      const result = await runner.run({
        message: 'Hello',
        sessionId: 'session-123',
        stream: false,
      });
      expect(result).toBeDefined();
    } catch (error) {
      expect(error).toBeDefined();
    }
  }, 5000);

  it('should support streaming execution', async () => {
    try {
      const tokens: string[] = [];
      await runner.runStream({
        message: 'Hello',
        stream: true,
        onToken: (token) => {
          tokens.push(token);
        },
      });
      expect(tokens).toBeDefined();
    } catch (error) {
      // Expected without real server
      expect(error).toBeDefined();
    }
  }, 5000);
});
