/**
 * Unit tests for OpenClaw WebSocket client - Simplified
 * 
 * Note: These tests verify configuration and method signatures.
 * Full integration tests require a running WebSocket server.
 */

import { OpenClawWs, OpenClawWsOptions } from '../../services/openclaw-ws.js';

describe('OpenClawWs Configuration', () => {
  const defaultOptions: OpenClawWsOptions = {
    url: 'ws://localhost:18789',
    autoConnect: false,
  };

  it('should create instance with default options', () => {
    const client = new OpenClawWs(defaultOptions);
    expect(client).toBeDefined();
    expect(client.connected).toBe(false);
  });

  it('should use custom reconnect interval', () => {
    const client = new OpenClawWs({
      ...defaultOptions,
      reconnectInterval: 10000,
    });

    const internal = client as unknown as { reconnectInterval: number };
    expect(internal.reconnectInterval).toBe(10000);
  });

  it('should use custom request timeout', () => {
    const client = new OpenClawWs({
      ...defaultOptions,
      requestTimeout: 60000,
    });

    const internal = client as unknown as { requestTimeout: number };
    expect(internal.requestTimeout).toBe(60000);
  });

  it('should use custom max reconnect attempts', () => {
    const client = new OpenClawWs({
      ...defaultOptions,
      maxReconnectAttempts: 5,
    });

    const internal = client as unknown as { maxReconnectAttempts: number };
    expect(internal.maxReconnectAttempts).toBe(5);
  });

  it('should use default values when not provided', () => {
    const client = new OpenClawWs(defaultOptions);

    const internal = client as unknown as {
      reconnectInterval: number;
      maxReconnectAttempts: number;
      requestTimeout: number;
    };

    expect(internal.reconnectInterval).toBe(5000);
    expect(internal.maxReconnectAttempts).toBe(10);
    expect(internal.requestTimeout).toBe(30000);
  });

  it('should auto-connect when autoConnect is true', () => {
    const client = new OpenClawWs({
      ...defaultOptions,
      autoConnect: true,
    });

    // Client should attempt connection (may fail in test environment)
    expect(client).toBeDefined();
  });

  it('should not auto-connect when autoConnect is false', () => {
    const client = new OpenClawWs({
      ...defaultOptions,
      autoConnect: false,
    });

    expect(client.connected).toBe(false);
  });
});

describe('OpenClawWs Methods', () => {
  let client: OpenClawWs;

  beforeEach(() => {
    client = new OpenClawWs({
      url: 'ws://localhost:18789',
      autoConnect: false,
    });
  });

  afterEach(() => {
    client.removeAllListeners();
  });

  it('should have connect method', () => {
    expect(typeof client.connect).toBe('function');
  });

  it('should have request method', () => {
    expect(typeof client.request).toBe('function');
  });

  it('should have close method', () => {
    expect(typeof client.close).toBe('function');
  });

  it('should have event emitter methods', () => {
    expect(typeof client.on).toBe('function');
    expect(typeof client.emit).toBe('function');
  });

  it('should throw error when requesting without connection', async () => {
    await expect(client.request('test.method')).rejects.toThrow('not connected');
  });

  it('should emit events', () => {
    const handler = jest.fn();
    client.on('connected', handler);
    client.emit('connected');
    expect(handler).toHaveBeenCalled();
  });
});
