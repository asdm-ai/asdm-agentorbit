#!/usr/bin/env tsx
/**
 * OpenClaw Gateway 集成测试
 * 测试 Docker 容器中运行的 Gateway 服务的端到端功能
 *
 * 测试场景:
 *   1. 使用 API 启动容器
 *   2. 检查 Gateway 服务可用
 *   3. 通过 WebSocket 发送消息 "hello world" 给 Gateway，验证收到回复
 *
 * 使用方法:
 *   前台运行: npx tsx tests/integration/openclaw-integration.test.ts
 *   后台运行: npx tsx tests/integration/openclaw-integration.test.ts --daemon
 *   查看日志: tail -f tests/results/gateway-integration/test-gateway.log
 *   检查状态: npx tsx tests/integration/openclaw-integration.test.ts --status
 *   停止测试: npx tsx tests/integration/openclaw-integration.test.ts --stop
 */

import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import axios from 'axios';
import { exec } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { OpenClawWs } from '../../src/services/openclaw-ws.js';
import { getGatewayAuthConfig } from '../../src/services/index.js';
import type { ChatEventPayload } from '../../src/services/openclaw-ws.js';

const RESULTS_DIR = path.join(__dirname, '..', 'results', 'gateway-integration');

// 配置
const CONFIG = {
  BASE_URL: 'http://localhost:3001/api/instances',
  LOG_FILE: path.join(RESULTS_DIR, 'test-gateway.log'),
  PID_FILE: path.join(RESULTS_DIR, 'test-gateway.pid'),
  RESULT_FILE: path.join(RESULTS_DIR, 'test-gateway-result.json'),
  TIMEOUT: 300000, // 5 分钟总超时
  CREATE_TIMEOUT: 120000, // 创建/启动实例需要等待容器 healthy
  CHAT_TIMEOUT: 60000, // 大模型回复超时 60 秒
};

// 颜色输出
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  reset: '\x1b[0m',
};

// 日志管理器
class Logger {
  private logFile: string;
  private logs: string[] = [];

  constructor(logFile: string) {
    this.logFile = logFile;
  }

  async init() {
    try {
      await fs.writeFile(this.logFile, '');
    } catch {
      // ignore
    }
  }

  log(level: string, message: string, toConsole = true) {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
    this.logs.push(logEntry);
    this.appendToFile(logEntry);
    if (toConsole) {
      const colorMap: Record<string, string> = {
        info: 'blue',
        success: 'green',
        error: 'red',
        warn: 'yellow',
        debug: 'gray',
      };
      const color = colorMap[level] || 'reset';
      console.log(`${colors[color as keyof typeof colors]}${message}${colors.reset}`);
    }
  }

  async appendToFile(entry: string) {
    try {
      await fs.appendFile(this.logFile, entry + '\n');
    } catch (e) {
      console.error('Failed to write log:', (e as Error).message);
    }
  }

  info(msg: string, toConsole = true) { this.log('info', msg, toConsole); }
  success(msg: string, toConsole = true) { this.log('success', msg, toConsole); }
  error(msg: string, toConsole = true) { this.log('error', msg, toConsole); }
  warn(msg: string, toConsole = true) { this.log('warn', msg, toConsole); }
  debug(msg: string, toConsole = false) { this.log('debug', msg, toConsole); }
}

const logger = new Logger(CONFIG.LOG_FILE);

// 测试结果管理
class TestResults {
  tests: Array<{ name: string; passed: boolean; message: string; timestamp: string; duration: number }> = [];
  startTime = Date.now();
  instanceId: string | null = null;
  containerId: string | null = null;

  record(name: string, passed: boolean, message = '') {
    this.tests.push({
      name,
      passed,
      message,
      timestamp: new Date().toISOString(),
      duration: Date.now() - this.startTime,
    });
  }

  get summary() {
    const passed = this.tests.filter((t) => t.passed).length;
    const failed = this.tests.filter((t) => !t.passed).length;
    return {
      total: this.tests.length,
      passed,
      failed,
      duration: ((Date.now() - this.startTime) / 1000).toFixed(1),
      tests: this.tests,
    };
  }

  async save() {
    try {
      await fs.writeFile(CONFIG.RESULT_FILE, JSON.stringify(this.summary, null, 2));
    } catch (e) {
      logger.error(`Failed to save results: ${(e as Error).message}`);
    }
  }
}

const results = new TestResults();

// 工具函数
function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function execAsync(command: string, timeout = 30000): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Command timeout: ${command}`));
    }, timeout);

    exec(command, (error, stdout) => {
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(stdout.trim());
    });
  });
}

async function axiosWithTimeout(config: Parameters<typeof axios>[0], timeout = 30000) {
  return axios({ ...config, timeout });
}

// 进度显示
class ProgressBar {
  private total: number;
  private current = 0;
  private label: string;
  private startTime: number;

  constructor(total: number, label = 'Progress') {
    this.total = total;
    this.label = label;
    this.startTime = Date.now();
  }

  update(current: number, message = '') {
    this.current = current;
    const percent = Math.round((current / this.total) * 100);
    const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(0);
    const bar = '█'.repeat(Math.round(percent / 5)) + '░'.repeat(20 - Math.round(percent / 5));
    process.stdout.write(`\r${colors.cyan}${this.label}: [${bar}] ${percent}% | ${elapsed}s | ${message}${colors.reset}`);
    if (current >= this.total) {
      process.stdout.write('\n');
    }
  }

  complete(message = 'Done') {
    this.update(this.total, message);
  }
}

// 测试步骤封装
async function runTestStep(name: string, testFn: () => Promise<void>): Promise<boolean> {
  logger.info(`\n▶ ${name}`);
  const stepStart = Date.now();

  try {
    await testFn();
    const duration = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.success(`✓ ${name} (${duration}s)`);
    results.record(name, true, `耗时 ${duration}s`);
    return true;
  } catch (error) {
    const duration = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.error(`✗ ${name} (${duration}s)`);
    logger.error(`  Error: ${(error as Error).message}`);
    results.record(name, false, (error as Error).message);
    return false;
  }
}

// ==================== 主测试流程 ====================

async function runTests() {
  await fs.mkdir(RESULTS_DIR, { recursive: true });
  await logger.init();

  logger.info('========================================');
  logger.info('OpenClaw Gateway 集成测试');
  logger.info('========================================');
  logger.info(`日志文件: ${CONFIG.LOG_FILE}`);
  logger.info(`结果文件: ${CONFIG.RESULT_FILE}`);
  logger.info('========================================\n');

  // 保存 PID
  await fs.writeFile(CONFIG.PID_FILE, process.pid.toString());

  // 总超时
  const timeoutTimer = setTimeout(async () => {
    logger.error('\n⏱ 测试超时，强制退出');
    await cleanup();
    process.exit(1);
  }, CONFIG.TIMEOUT);

  // 保存 WS 实例用于清理
  let openclawWs: OpenClawWs | null = null;

  try {
    // ── 前置检查: 服务器状态 ──
    await runTestStep('检查 Channel Server 状态', async () => {
      try {
        const res = await axiosWithTimeout({ method: 'GET', url: 'http://localhost:3001/health' }, 3000);
        if (res.status !== 200) throw new Error(`健康检查返回 ${res.status}`);
      } catch (e) {
        if ((e as Error & { code?: string }).code === 'ECONNREFUSED') {
          throw new Error('服务器未运行，请先执行: npm run dev');
        }
        throw e;
      }
    });

    // ── 测试 1: 使用 API 启动容器 ──
    await runTestStep('使用 API 创建并启动 Docker 容器', async () => {
      logger.info('  正在创建容器，请耐心等待...');

      const progress = new ProgressBar(100, '创建进度');
      let progressValue = 0;
      const progressTimer = setInterval(() => {
        progressValue = Math.min(progressValue + 2, 90);
        progress.update(progressValue, '创建容器中...');
      }, 1000);

      const createResponse = await axiosWithTimeout(
        {
          method: 'POST',
          url: CONFIG.BASE_URL,
          data: {
            name: 'Gateway 集成测试实例',
            type: 'docker',
            cpu: '1',
            memory: '4Gi',
          },
        },
        CONFIG.CREATE_TIMEOUT,
      );

      clearInterval(progressTimer);
      progress.complete();

      if (!createResponse.data.success) {
        throw new Error(`创建实例请求失败: ${createResponse.data.error || '未知错误'}`);
      }

      const data = createResponse.data.data;
      results.instanceId = data.id;
      results.containerId = data.metadata?.containerId;

      logger.info(`  实例 ID: ${results.instanceId}`);
      logger.info(`  容器 ID: ${results.containerId}`);
      logger.info(`  状态: ${data.status}`);
      logger.info(`  端口: ${data.port}`);

      if (data.status !== 'running') {
        throw new Error(`实例状态不正确: 期望 running，实际 ${data.status}`);
      }
      if (!data.port) {
        throw new Error('实例端口未分配');
      }
    });

    const { instanceId, containerId } = results;

    // 获取实例详情（含端口）
    const instanceInfo = (
      await axiosWithTimeout(
        { method: 'GET', url: `${CONFIG.BASE_URL}/${instanceId!}` },
        5000,
      )
    ).data.data;

    const gatewayPort = instanceInfo.port;
    const gatewayBaseUrl = `http://localhost:${gatewayPort}`;

    // ── 测试 2: 检查 Gateway 服务可用 ──
    await runTestStep('检查 Gateway 服务可用 (healthz)', async () => {
      const healthUrl = `${gatewayBaseUrl}/healthz`;
      logger.info(`  Gateway 健康检查 URL: ${healthUrl}`);

      let healthy = false;
      const maxAttempts = 30;
      for (let i = 0; i < maxAttempts; i++) {
        try {
          const res = await axiosWithTimeout({ method: 'GET', url: healthUrl }, 3000);
          if (res.status === 200) {
            healthy = true;
            logger.info(`  健康检查通过 (第 ${i + 1} 次尝试)`);
            break;
          }
        } catch {
          // 继续重试
        }
        logger.debug(`  健康检查尝试 ${i + 1}/${maxAttempts}...`);
        await sleep(2000);
      }

      if (!healthy) {
        let dockerHealth = 'unknown';
        try {
          dockerHealth = await execAsync(
            `docker inspect --format='{{.State.Health.Status}}' ${containerId}`,
            5000,
          );
        } catch {
          // ignore
        }
        throw new Error(`Gateway 服务不可用 (Docker 健康: ${dockerHealth})`);
      }

      logger.info('  Gateway 服务运行正常');
    });

    // ── 测试 3: 通过 OpenClawWs 发送消息 "hello world" ──
    await runTestStep('通过 WebSocket 发送 "hello world" 并验证回复', async () => {
      const authConfig = getGatewayAuthConfig();
      logger.info(`  认证方式: ${authConfig.password ? 'password' : authConfig.token ? 'token' : authConfig.deviceToken ? 'deviceToken' : '无'}`);

      const wsUrl = `ws://localhost:${gatewayPort}/ws`;
      logger.info(`  WebSocket URL: ${wsUrl}`);

      // 使用 src/services/openclaw-ws.ts 中的 OpenClawWs
      // 它封装了 Gateway 协议: connect.challenge → connect → chat.send → chat 事件
      openclawWs = new OpenClawWs({
        url: wsUrl,
        autoConnect: false, // 手动控制连接流程
        requestTimeout: CONFIG.CHAT_TIMEOUT,
        caps: [], // 测试不需要 tool-events 能力
        clientId: 'test',
        clientVersion: '1.0.0',
        role: 'operator',
        scopes: ['operator.admin'],
        ...authConfig,
      });

      // 收集流式回复内容
      let fullReply = '';
      let chatFinalReceived = false;

      // 注册 chat 事件监听（在连接前注册，确保不丢事件）
      openclawWs.onChatEvent((payload: ChatEventPayload) => {
        if (payload.state === 'delta') {
          const textParts = (payload.message?.content || [])
            .filter((c) => c.type === 'text')
            .map((c) => c.text);
          const delta = textParts.join('');
          if (delta) {
            fullReply += delta;
            if (fullReply.length % 50 < delta.length) {
              process.stdout.write('.');
            }
          }
        } else if (payload.state === 'final') {
          const textParts = (payload.message?.content || [])
            .filter((c) => c.type === 'text')
            .map((c) => c.text);
          const finalText = textParts.join('');
          if (finalText) {
            fullReply = finalText;
          }
          chatFinalReceived = true;
          process.stdout.write('\n');
        } else if (payload.state === 'error') {
          logger.error(`  Chat 事件错误: ${payload.errorMessage || '未知'}`);
        }
      });

      // 通过 connectWithGateway 完成 Gateway 协议握手（challenge → connect 认证）
      logger.info('  正在连接 Gateway (OpenClawWs.connectWithGateway)...');
      await openclawWs.connectWithGateway();
      logger.info('  Gateway 连接成功');

      // 通过 chat.send 发送消息（使用 OpenClawWs.chatSend 方法）
      logger.info('  发送 "hello world" 给大模型，等待回复...');
      const chatResponse = await openclawWs.chatSend({
        sessionKey: 'test-session',
        message: 'hello world',
        idempotencyKey: randomUUID(),
        timeoutMs: CONFIG.CHAT_TIMEOUT,
      });

      logger.info(`  chat.send 响应: runId=${chatResponse.runId}, status=${chatResponse.status}`);

      if (chatResponse.status === 'error') {
        throw new Error(`chat.send 失败: ${chatResponse.summary || '未知错误'}`);
      }

      // 等待 chat final 事件（流式回复完成）
      const waitStart = Date.now();
      while (!chatFinalReceived && (Date.now() - waitStart) < CONFIG.CHAT_TIMEOUT) {
        await sleep(500);
      }

      if (!chatFinalReceived) {
        throw new Error(`等待 chat final 超时 (${CONFIG.CHAT_TIMEOUT / 1000}s)，已收到 ${fullReply.length} 字符`);
      }

      logger.info(`  收到回复 (${fullReply.length} 字符): ${fullReply.substring(0, 200)}${fullReply.length > 200 ? '...' : ''}`);

      if (!fullReply || fullReply.trim().length === 0) {
        throw new Error('Gateway 回复内容为空');
      }

      logger.success('  Gateway 成功通过 WebSocket 回复消息');
    });

    // ── 汇总测试结果 ──
    clearTimeout(timeoutTimer);

    // 关闭 WS 连接
    openclawWs?.close();

    const summary = results.summary;
    const allPassed = summary.failed === 0;

    if (allPassed) {
      logger.success('\n========================================');
      logger.success('所有测试通过！');
      logger.success('========================================');
    } else {
      logger.error('\n========================================');
      logger.error(`有 ${summary.failed} 个测试失败！`);
      logger.error('========================================');
    }

    logger.info('\n测试统计:');
    logger.info(`  总计: ${summary.total} 个测试`);
    logger.success(`  通过: ${summary.passed} 个`);
    if (summary.failed > 0) {
      logger.error(`  失败: ${summary.failed} 个`);
    } else {
      logger.info(`  失败: ${summary.failed} 个`);
    }
    logger.info(`  耗时: ${summary.duration} 秒`);

    await results.save();
    await cleanup();
    process.exit(allPassed ? 0 : 1);
  } catch (error) {
    clearTimeout(timeoutTimer);

    openclawWs?.close();

    logger.error('\n========================================');
    logger.error('测试执行出错');
    logger.error('========================================');
    logger.error((error as Error).message);

    if ((error as Error).stack) {
      logger.debug((error as Error).stack!, false);
    }

    await cleanup();
    process.exit(1);
  }
}

// 清理函数
async function cleanup() {
  logger.info('\n清理资源...');

  try {
    await fs.unlink(CONFIG.PID_FILE);
  } catch {
    // ignore
  }

  if (results.instanceId) {
    try {
      logger.info(`  清理实例: ${results.instanceId}`);
      await axiosWithTimeout(
        {
          method: 'DELETE',
          url: `${CONFIG.BASE_URL}/${results.instanceId}?removeData=true`,
        },
        10000,
      );
      logger.success('  实例已清理');
    } catch (e) {
      logger.warn(`  清理实例失败: ${(e as Error).message}`);
    }
  }

  try {
    const instancesJsonPath = path.join(__dirname, '..', '..', 'data', 'instances.json');
    await fs.writeFile(instancesJsonPath, JSON.stringify({ instances: [] }, null, 2), 'utf-8');
    logger.success('  instances.json 已重置');
  } catch {
    // ignore
  }

  await results.save();
}

// 后台运行支持
async function runDaemon() {
  console.log(`${colors.yellow}启动后台测试进程...${colors.reset}`);
  console.log(`${colors.cyan}日志文件: ${CONFIG.LOG_FILE}${colors.reset}`);
  console.log(`${colors.cyan}查看日志: tail -f ${CONFIG.LOG_FILE}${colors.reset}\n`);

  const { spawn } = require('child_process');
  const child = spawn('npx', ['tsx', __filename, '--foreground'], {
    detached: true,
    stdio: 'ignore',
  });

  child.unref();

  await sleep(1000);

  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    console.log(`${colors.green}测试进程已启动 (PID: ${pid})${colors.reset}`);
  } catch {
    console.log(`${colors.yellow}测试进程启动中...${colors.reset}`);
  }
}

// 检查状态
async function checkStatus() {
  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');

    try {
      process.kill(parseInt(pid), 0);
      console.log(`${colors.green}测试进程运行中 (PID: ${pid})${colors.reset}`);
    } catch {
      console.log(`${colors.yellow}测试进程未运行${colors.reset}`);
      return;
    }

    try {
      const logs = await fs.readFile(CONFIG.LOG_FILE, 'utf-8');
      const lines = logs.split('\n').filter((l) => l.trim());
      const recentLines = lines.slice(-20);
      console.log(`\n${colors.cyan}最近日志:${colors.reset}`);
      recentLines.forEach((line) => console.log(line));
    } catch {
      console.log(`${colors.yellow}暂无日志${colors.reset}`);
    }

    try {
      const result = await fs.readFile(CONFIG.RESULT_FILE, 'utf-8');
      const data = JSON.parse(result);
      console.log(`\n${colors.cyan}当前进度: ${data.passed}/${data.total} 通过${colors.reset}`);
    } catch {
      // ignore
    }
  } catch {
    console.log(`${colors.yellow}没有正在运行的测试${colors.reset}`);
  }
}

// 停止测试
async function stopTest() {
  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    process.kill(parseInt(pid), 'SIGTERM');
    console.log(`${colors.green}已发送停止信号 (PID: ${pid})${colors.reset}`);

    await sleep(2000);

    try {
      process.kill(parseInt(pid), 0);
      console.log(`${colors.yellow}进程仍在运行，强制终止...${colors.reset}`);
      process.kill(parseInt(pid), 'SIGKILL');
    } catch {
      console.log(`${colors.green}进程已停止${colors.reset}`);
    }
  } catch {
    console.log(`${colors.yellow}没有正在运行的测试${colors.reset}`);
  }
}

// 帮助
function showHelp() {
  console.log(`
${colors.cyan}OpenClaw Gateway 集成测试${colors.reset}

用法:
  npx tsx tests/integration/openclaw-integration.test.ts              前台运行测试
  npx tsx tests/integration/openclaw-integration.test.ts --daemon     后台运行测试
  npx tsx tests/integration/openclaw-integration.test.ts --status     查看测试状态
  npx tsx tests/integration/openclaw-integration.test.ts --stop       停止测试
  npx tsx tests/integration/openclaw-integration.test.ts --help       显示帮助

文件:
  日志文件: ${CONFIG.LOG_FILE}
  结果文件: ${CONFIG.RESULT_FILE}
  PID 文件:  ${CONFIG.PID_FILE}

测试场景:
  1. 使用 API 启动 Docker 容器
  2. 检查 Gateway 服务可用 (/healthz)
  3. 通过 OpenClawWs (src/services) 发送 "hello world" 并验证回复

示例:
  # 后台运行测试并实时查看日志
  npx tsx tests/integration/openclaw-integration.test.ts --daemon
  tail -f ${CONFIG.LOG_FILE}

  # 检查测试状态
  npx tsx tests/integration/openclaw-integration.test.ts --status

  # 停止测试
  npx tsx tests/integration/openclaw-integration.test.ts --stop
`);
}

// 主函数
async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    showHelp();
    return;
  }

  if (args.includes('--daemon') || args.includes('-d')) {
    await runDaemon();
    return;
  }

  if (args.includes('--status') || args.includes('-s')) {
    await checkStatus();
    return;
  }

  if (args.includes('--stop')) {
    await stopTest();
    return;
  }

  await runTests();
}

main().catch((err) => {
  console.error(`${colors.red}致命错误: ${err.message}${colors.reset}`);
  process.exit(1);
});
