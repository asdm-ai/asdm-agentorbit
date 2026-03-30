#!/usr/bin/env tsx
/**
 * Phase 4 - Step 2: 多实例会话隔离测试
 * 验证不同 Docker 实例之间的会话完全隔离
 *
 * 使用方法:
 *   前台运行: npx tsx tests/integration/session-isolation.test.ts
 *   后台运行: npx tsx tests/integration/session-isolation.test.ts --daemon
 *   查看日志: tail -f tests/results/session-isolation/test-isolation.log
 *   检查状态: npx tsx tests/integration/session-isolation.test.ts --status
 *   停止测试: npx tsx tests/integration/session-isolation.test.ts --stop
 */

import dotenv from 'dotenv';
dotenv.config({ path: require('path').resolve(__dirname, '../../.env') });

import axios from 'axios';
import { WebSocket } from 'ws';
import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';

const RESULTS_DIR = path.join(__dirname, '..', 'results', 'session-isolation');

const CONFIG = {
  BASE_URL: 'http://localhost:3001/api/instances',
  LOG_FILE: path.join(RESULTS_DIR, 'test-isolation.log'),
  PID_FILE: path.join(RESULTS_DIR, 'test-isolation.pid'),
  RESULT_FILE: path.join(RESULTS_DIR, 'test-isolation-result.json'),
  TIMEOUT: 300000,
  CREATE_TIMEOUT: 120000,
  CHAT_TIMEOUT: 60000,
  WS_CONNECT_TIMEOUT: 15000,
  RPC_TIMEOUT: 30000,
};

const colors = { green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m', blue: '\x1b[34m', cyan: '\x1b[36m', gray: '\x1b[90m', reset: '\x1b[0m' };

class Logger {
  private logFile: string;
  constructor(logFile: string) { this.logFile = logFile; }
  async init() { try { await fs.writeFile(this.logFile, ''); } catch { /* */ } }
  async appendToFile(entry: string) { try { await fs.appendFile(this.logFile, entry + '\n'); } catch { /* */ } }
  private log(level: string, message: string, toConsole = true) {
    const ts = new Date().toISOString();
    this.appendToFile(`[${ts}] [${level.toUpperCase()}] ${message}`);
    if (toConsole) {
      const cm: Record<string, string> = { info: 'blue', success: 'green', error: 'red', warn: 'yellow', debug: 'gray' };
      console.log(`${colors[cm[level] as keyof typeof colors] || colors.reset}${message}${colors.reset}`);
    }
  }
  info(m: string) { this.log('info', m); }
  success(m: string) { this.log('success', m); }
  error(m: string) { this.log('error', m); }
  warn(m: string) { this.log('warn', m); }
  debug(m: string) { this.log('debug', m, false); }
}
const logger = new Logger(CONFIG.LOG_FILE);

class TestResults {
  tests: Array<{ name: string; passed: boolean; message: string; timestamp: string; duration: number }> = [];
  startTime = Date.now();
  instanceIds: string[] = [];
  record(name: string, passed: boolean, message = '') {
    this.tests.push({ name, passed, message, timestamp: new Date().toISOString(), duration: Date.now() - this.startTime });
  }
  get summary() {
    const passed = this.tests.filter(t => t.passed).length;
    const failed = this.tests.filter(t => !t.passed).length;
    return { total: this.tests.length, passed, failed, duration: ((Date.now() - this.startTime) / 1000).toFixed(1), tests: this.tests };
  }
  async save() { try { await fs.writeFile(CONFIG.RESULT_FILE, JSON.stringify(this.summary, null, 2)); } catch { /* */ } }
}
const results = new TestResults();

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }
async function axiosWithTimeout(config: any, timeout = 30000) { return axios({ ...config, timeout }); }

class ProgressBar {
  private total: number; private current = 0; private label: string; private startTime: number;
  constructor(total: number, label = 'Progress') { this.total = total; this.label = label; this.startTime = Date.now(); }
  update(current: number, message = '') {
    this.current = current;
    const percent = Math.round((current / this.total) * 100);
    const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(0);
    const bar = '█'.repeat(Math.round(percent / 5)) + '░'.repeat(20 - Math.round(percent / 5));
    process.stdout.write(`\r${colors.cyan}${this.label}: [${bar}] ${percent}% | ${elapsed}s | ${message}${colors.reset}`);
    if (current >= this.total) process.stdout.write('\n');
  }
  complete(message = 'Done') { this.update(this.total, message); }
}

async function runTestStep(name: string, testFn: () => Promise<void>): Promise<boolean> {
  logger.info(`\n▶ ${name}`);
  const stepStart = Date.now();
  try {
    await testFn();
    const d = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.success(`✓ ${name} (${d}s)`);
    results.record(name, true, `耗时 ${d}s`);
    return true;
  } catch (error) {
    const d = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.error(`✗ ${name} (${d}s)`);
    logger.error(`  Error: ${(error as Error).message}`);
    results.record(name, false, (error as Error).message);
    return false;
  }
}

// ==================== Gateway RPC 辅助 (多连接) ====================

class GatewayConnection {
  private ws: WebSocket | null = null;
  private reqId = 0;
  private pendingRequests = new Map<string, { resolve: (v: any) => void; reject: (r: any) => void; timer: NodeJS.Timeout }>();
  private eventHandlers = new Map<string, Array<(data: any) => void>>();
  public leakedEvents: string[] = [];

  async connect(port: number): Promise<void> {
    const url = `ws://localhost:3001/_instance/${port}/ws`;
    logger.info(`  连接: ${url}`);
    this.ws = new WebSocket(url);

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WS 连接超时')), CONFIG.WS_CONNECT_TIMEOUT);
      this.ws!.on('error', (err) => { clearTimeout(timer); reject(err); });
      this.ws!.on('message', (data: Buffer) => {
        try {
          const msg = JSON.parse(data.toString());
          if (msg.type === 'connected') { clearTimeout(timer); resolve(); return; }
          if (msg.type === 'res') {
            const id = String(msg.id);
            if (this.pendingRequests.has(id)) {
              const entry = this.pendingRequests.get(id)!;
              clearTimeout(entry.timer);
              this.pendingRequests.delete(id);
              if (msg.error) entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
              else entry.resolve(msg.payload || msg);
            }
            return;
          }
          if (msg.event) {
            this.eventHandlers.get(msg.event)?.forEach(h => h(msg));
            // Track sessions.changed events for leak detection
            if (msg.event === 'sessions.changed') {
              this.leakedEvents.push(JSON.stringify(msg).substring(0, 200));
            }
            return;
          }
          // 代理转换的 chat 事件 -> token/complete/error 格式
          if (msg.type === 'token' || msg.type === 'complete' || msg.type === 'error') {
            this.eventHandlers.get('chat')?.forEach(h => h({
              event: 'chat',
              converted: true,
              payload: {
                state: msg.type === 'token' ? 'delta' : msg.type === 'complete' ? 'final' : 'error',
                ...(msg.type === 'token' ? { message: { content: [{ type: 'text', text: msg.content || '' }] } } : {}),
                ...(msg.type === 'error' ? { errorMessage: msg.error || 'Chat error' } : {}),
              },
            }));
            return;
          }
        } catch { /* */ }
      });
    });
    logger.info('  WebSocket 连接成功');
  }

  request(method: string, params?: Record<string, unknown>, timeout = CONFIG.RPC_TIMEOUT): Promise<any> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) throw new Error('WebSocket not connected');
    const id = String(++this.reqId);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pendingRequests.delete(id); reject(new Error(`"${method}" 超时`)); }, timeout);
      this.pendingRequests.set(id, { resolve, reject, timer });
      this.ws!.send(JSON.stringify({ type: 'req', id, method, ...params && { params } }));
    });
  }

  onEvent(event: string, handler: (data: any) => void) {
    if (!this.eventHandlers.has(event)) this.eventHandlers.set(event, []);
    this.eventHandlers.get(event)!.push(handler);
  }

  clearLeakedEvents() { this.leakedEvents = []; }

  close() {
    this.pendingRequests.forEach(e => { clearTimeout(e.timer); e.reject(new Error('closed')); });
    this.pendingRequests.clear();
    this.eventHandlers.clear();
    if (this.ws) { try { this.ws.close(); } catch { /* */ } this.ws = null; }
  }
}

// ==================== 主测试 ====================

async function runTests() {
  await fs.mkdir(RESULTS_DIR, { recursive: true });
  await logger.init();

  logger.info('========================================');
  logger.info('Phase 4 - 多实例会话隔离测试');
  logger.info('========================================');
  logger.info(`日志: ${CONFIG.LOG_FILE}`);
  logger.info(`结果: ${CONFIG.RESULT_FILE}`);
  logger.info('========================================\n');

  await fs.writeFile(CONFIG.PID_FILE, process.pid.toString());

  const timeoutTimer = setTimeout(async () => {
    logger.error('\n⏱ 测试超时');
    await cleanup();
    process.exit(1);
  }, CONFIG.TIMEOUT);

  const connA = new GatewayConnection();
  const connB = new GatewayConnection();
  let portA = 0, portB = 0;
  let sessionKeyA = '', sessionKeyB = '';

  try {
    // Step 1: 服务器健康检查
    if (!await runTestStep('服务器健康检查', async () => {
      const res = await axiosWithTimeout({ method: 'GET', url: 'http://localhost:3001/health' }, 3000);
      if (res.status !== 200) throw new Error(`返回 ${res.status}`);
    })) throw new Error('服务器健康检查失败');

    // Step 2: 创建实例 A
    if (!await runTestStep('创建实例 A', async () => {
      logger.info('  创建实例 A...');
      const res = await axiosWithTimeout({
        method: 'POST', url: CONFIG.BASE_URL,
        data: { name: '隔离测试-A', type: 'docker', cpu: '1', memory: '4Gi' },
      }, CONFIG.CREATE_TIMEOUT);
      if (!res.data.success) throw new Error(`失败: ${res.data.error}`);
      results.instanceIds.push(res.data.data.id);
      portA = res.data.data.port;
      logger.info(`  实例 A: ${res.data.data.id}, 端口: ${portA}`);
    })) throw new Error('创建实例 A 失败');

    // Step 3: 创建实例 B
    if (!await runTestStep('创建实例 B', async () => {
      logger.info('  创建实例 B...');
      const res = await axiosWithTimeout({
        method: 'POST', url: CONFIG.BASE_URL,
        data: { name: '隔离测试-B', type: 'docker', cpu: '1', memory: '4Gi' },
      }, CONFIG.CREATE_TIMEOUT);
      if (!res.data.success) throw new Error(`失败: ${res.data.error}`);
      results.instanceIds.push(res.data.data.id);
      portB = res.data.data.port;
      logger.info(`  实例 B: ${res.data.data.id}, 端口: ${portB}`);
    })) throw new Error('创建实例 B 失败');

    // Gateway 健康检查
    for (const [label, port] of [['A', portA], ['B', portB]]) {
      let ok = false;
      for (let i = 0; i < 30; i++) {
        try { const r = await axiosWithTimeout({ method: 'GET', url: `http://localhost:${port}/healthz` }, 3000); if (r.status === 200) { ok = true; break; } } catch { /* */ }
        await sleep(2000);
      }
      if (!ok) throw new Error(`Gateway ${label} 不可用`);
    }

    // Step 4: 连接实例 A
    if (!await runTestStep('连接实例 A WebSocket', async () => {
      await connA.connect(portA);
    })) throw new Error('连接 A 失败');

    // Step 5: 连接实例 B
    if (!await runTestStep('连接实例 B WebSocket', async () => {
      await connB.connect(portB);
    })) throw new Error('连接 B 失败');

    // Step 6: 实例 A 创建会话
    if (!await runTestStep('实例 A 创建会话', async () => {
      const payload = await connA.request('sessions.create', {});
      if (!payload?.ok) throw new Error(`创建失败`);
      sessionKeyA = payload.key || '';
      if (!sessionKeyA) throw new Error('未返回 key');
      logger.info(`  sessionKey-A: ${sessionKeyA}`);
    })) throw new Error('A 创建会话失败');

    // Step 7: 实例 B 创建会话
    if (!await runTestStep('实例 B 创建会话', async () => {
      const payload = await connB.request('sessions.create', {});
      if (!payload?.ok) throw new Error(`创建失败`);
      sessionKeyB = payload.key || '';
      if (!sessionKeyB) throw new Error('未返回 key');
      logger.info(`  sessionKey-B: ${sessionKeyB}`);
    })) throw new Error('B 创建会话失败');

    // Step 8: 实例 A 会话列表隔离
    if (!await runTestStep('实例 A 会话列表隔离', async () => {
      const payload = await connA.request('sessions.list');
      const sessions = (payload?.sessions || []).filter((s: any) => !s.key?.startsWith('heartbeat') && !s.key?.startsWith('cron'));
      const keys = sessions.map((s: any) => s.key);
      if (!keys.includes(sessionKeyA)) throw new Error(`A 列表不含 session-A`);
      if (keys.includes(sessionKeyB)) throw new Error(`A 列表不应含 session-B (泄漏!)`);
      logger.info(`  实例 A 会话: ${keys.join(', ')}`);
    })) { /* continue */ }

    // Step 9: 实例 B 会话列表隔离
    if (!await runTestStep('实例 B 会话列表隔离', async () => {
      const payload = await connB.request('sessions.list');
      const sessions = (payload?.sessions || []).filter((s: any) => !s.key?.startsWith('heartbeat') && !s.key?.startsWith('cron'));
      const keys = sessions.map((s: any) => s.key);
      if (!keys.includes(sessionKeyB)) throw new Error(`B 列表不含 session-B`);
      if (keys.includes(sessionKeyA)) throw new Error(`B 列表不应含 session-A (泄漏!)`);
      logger.info(`  实例 B 会话: ${keys.join(', ')}`);
    })) { /* continue */ }

    // Step 10: 实例 A 发送消息
    if (!await runTestStep('实例 A 发送消息', async () => {
      let reply = '';
      let done = false;
      connA.onEvent('chat', (data: any) => {
        const p = data.payload || data;
        if (p.state === 'delta') { const t = p.message?.content?.[0]?.text || ''; if (t) { reply += t; process.stdout.write('.'); } }
        else if (p.state === 'final') { const t = p.message?.content?.[0]?.text || ''; if (t) reply = t; done = true; process.stdout.write('\n'); }
      });
      await connA.request('sessions.send', { key: sessionKeyA, message: '你好，这是实例 A', idempotencyKey: randomUUID() });
      const start = Date.now();
      while (!done && (Date.now() - start) < CONFIG.CHAT_TIMEOUT) await sleep(500);
      if (!done) throw new Error('等待回复超时');
      if (!reply.trim()) throw new Error('回复为空');
      logger.info(`  A 回复: ${reply.substring(0, 150)}`);
    })) { /* continue */ }

    // Step 11: 实例 B 发送消息
    if (!await runTestStep('实例 B 发送消息', async () => {
      let reply = '';
      let done = false;
      connB.onEvent('chat', (data: any) => {
        const p = data.payload || data;
        if (p.state === 'delta') { const t = p.message?.content?.[0]?.text || ''; if (t) { reply += t; process.stdout.write('.'); } }
        else if (p.state === 'final') { const t = p.message?.content?.[0]?.text || ''; if (t) reply = t; done = true; process.stdout.write('\n'); }
      });
      await connB.request('sessions.send', { key: sessionKeyB, message: '你好，这是实例 B', idempotencyKey: randomUUID() });
      const start = Date.now();
      while (!done && (Date.now() - start) < CONFIG.CHAT_TIMEOUT) await sleep(500);
      if (!done) throw new Error('等待回复超时');
      if (!reply.trim()) throw new Error('回复为空');
      logger.info(`  B 回复: ${reply.substring(0, 150)}`);
    })) { /* continue */ }

    // Step 12: 实例 A 消息历史隔离
    if (!await runTestStep('实例 A 消息历史隔离', async () => {
      const payload = await connA.request('sessions.get', { key: sessionKeyA });
      const messages = payload?.messages || [];
      if (messages.length === 0) throw new Error('A 应有消息历史');
      // 检查不含 B 的内容
      const text = JSON.stringify(messages);
      if (text.includes('实例 B')) throw new Error('A 消息历史包含实例 B 内容 (泄漏!)');
      logger.info(`  A 消息数: ${messages.length}`);
    })) { /* continue */ }

    // Step 13: 实例 B 消息历史隔离
    if (!await runTestStep('实例 B 消息历史隔离', async () => {
      const payload = await connB.request('sessions.get', { key: sessionKeyB });
      const messages = payload?.messages || [];
      if (messages.length === 0) throw new Error('B 应有消息历史');
      const text = JSON.stringify(messages);
      if (text.includes('实例 A')) throw new Error('B 消息历史包含实例 A 内容 (泄漏!)');
      logger.info(`  B 消息数: ${messages.length}`);
    })) { /* continue */ }

    // Step 14: 删除实例 A 会话
    if (!await runTestStep('删除实例 A 会话', async () => {
      const payload = await connA.request('sessions.delete', { key: sessionKeyA });
      if (!payload?.ok || !payload?.deleted) throw new Error('删除失败');
    })) { /* continue */ }

    // Step 15: 实例 A 删除不影响实例 B
    if (!await runTestStep('实例 A 删除不影响实例 B', async () => {
      const payloadA = await connA.request('sessions.list');
      const sessionsA = (payloadA?.sessions || []).filter((s: any) => !s.key?.startsWith('heartbeat') && !s.key?.startsWith('cron'));
      const keysA = sessionsA.map((s: any) => s.key);
      if (keysA.includes(sessionKeyA)) throw new Error('A 删除后 session-A 仍存在');

      const payloadB = await connB.request('sessions.list');
      const sessionsB = (payloadB?.sessions || []).filter((s: any) => !s.key?.startsWith('heartbeat') && !s.key?.startsWith('cron'));
      const keysB = sessionsB.map((s: any) => s.key);
      if (!keysB.includes(sessionKeyB)) throw new Error('B 的 session-B 被意外删除');
      logger.info(`  A 列表: ${keysA.length} 个, B 列表: ${keysB.length} 个 (含 session-B)`);
    })) { /* continue */ }

    clearTimeout(timeoutTimer);
    connA.close();
    connB.close();

    const summary = results.summary;
    const allPassed = summary.failed === 0;
    if (allPassed) {
      logger.success('\n========================================');
      logger.success('所有测试通过！');
      logger.success('========================================');
    } else {
      logger.error('\n========================================');
      logger.error(`${summary.failed} 个测试失败！`);
      logger.error('========================================');
    }
    logger.info(`\n总计: ${summary.total} | 通过: ${summary.passed} | 失败: ${summary.failed} | 耗时: ${summary.duration}s`);

    await results.save();
    await cleanup();
    process.exit(allPassed ? 0 : 1);
  } catch (error) {
    clearTimeout(timeoutTimer);
    connA.close(); connB.close();
    logger.error(`\n测试出错: ${(error as Error).message}`);
    await cleanup();
    process.exit(1);
  }
}

async function cleanup() {
  logger.info('\n清理资源...');
  try { await fs.unlink(CONFIG.PID_FILE); } catch { /* */ }
  for (const id of results.instanceIds) {
    try {
      await axiosWithTimeout({ method: 'DELETE', url: `${CONFIG.BASE_URL}/${id}?removeData=true` }, 10000);
      logger.success(`  实例 ${id} 已清理`);
    } catch (e) { logger.warn(`  清理 ${id} 失败: ${(e as Error).message}`); }
  }
  try {
    const p = path.join(__dirname, '..', '..', 'data', 'instances.json');
    await fs.writeFile(p, JSON.stringify({ instances: [] }, null, 2), 'utf-8');
    logger.success('  instances.json 已重置');
  } catch { /* */ }
  await results.save();
}

async function runDaemon() {
  console.log(`${colors.yellow}启动后台测试...${colors.reset}`);
  const { spawn } = require('child_process');
  spawn('npx', ['tsx', __filename, '--foreground'], { detached: true, stdio: 'ignore' }).unref();
  await sleep(1000);
  console.log(`${colors.green}已启动${colors.reset}`);
}

async function checkStatus() {
  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    try { process.kill(parseInt(pid), 0); console.log(`${colors.green}运行中 (PID: ${pid})${colors.reset}`); }
    catch { console.log(`${colors.yellow}未运行${colors.reset}`); return; }
    try {
      const logs = await fs.readFile(CONFIG.LOG_FILE, 'utf-8');
      logs.split('\n').filter(l => l.trim()).slice(-20).forEach(l => console.log(l));
    } catch { /* */ }
    try { const r = JSON.parse(await fs.readFile(CONFIG.RESULT_FILE, 'utf-8')); console.log(`\n进度: ${r.passed}/${r.total} 通过`); } catch { /* */ }
  } catch { console.log(`${colors.yellow}无运行中的测试${colors.reset}`); }
}

async function stopTest() {
  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    process.kill(parseInt(pid), 'SIGTERM');
    await sleep(2000);
    try { process.kill(parseInt(pid), 0); process.kill(parseInt(pid), 'SIGKILL'); } catch { console.log(`${colors.green}已停止${colors.reset}`); }
  } catch { console.log(`${colors.yellow}无运行中的测试${colors.reset}`); }
}

function showHelp() {
  console.log(`${colors.cyan}Phase 4 - 多实例会话隔离测试${colors.reset}\n用法:\n  npx tsx tests/integration/session-isolation.test.ts              前台\n  npx tsx tests/integration/session-isolation.test.ts --daemon     后台\n  npx tsx tests/integration/session-isolation.test.ts --status     状态\n  npx tsx tests/integration/session-isolation.test.ts --stop       停止`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) { showHelp(); return; }
  if (args.includes('--daemon') || args.includes('-d')) { await runDaemon(); return; }
  if (args.includes('--status') || args.includes('-s')) { await checkStatus(); return; }
  if (args.includes('--stop')) { await stopTest(); return; }
  await runTests();
}

main().catch(err => { console.error(`${colors.red}致命错误: ${err.message}${colors.reset}`); process.exit(1); });
