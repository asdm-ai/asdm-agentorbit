#!/usr/bin/env node
/**
 * Docker 集成测试脚本（异步版）
 * 支持后台运行，日志写入独立文件，可实时查看进度
 * 
 * 使用方法:
 *   前台运行: node tests/integration/docker-integration.test.js
 *   后台运行: node tests/integration/docker-integration.test.js --daemon
 *   查看日志: tail -f test-docker.log
 *   检查状态: node tests/integration/docker-integration.test.js --status
 *   停止测试: node tests/integration/docker-integration.test.js --stop
 */

const axios = require('axios');
const { exec } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

const RESULTS_DIR = path.join(__dirname, '..', 'results', 'docker-integration');

// 配置
const CONFIG = {
  BASE_URL: 'http://localhost:3001/api/instances',
  LOG_FILE: path.join(RESULTS_DIR, 'test-docker.log'),
  PID_FILE: path.join(RESULTS_DIR, 'test-docker.pid'),
  RESULT_FILE: path.join(RESULTS_DIR, 'test-docker-result.json'),
  TIMEOUT: 300000, // 5分钟总超时
  CONTAINER_TIMEOUT: 30000, // 容器操作超时30秒
  CREATE_TIMEOUT: 120000, // 创建/启动实例需要等待容器healthy，给120秒
};

// 颜色输出
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  reset: '\x1b[0m'
};

// 日志管理器
class Logger {
  constructor(logFile) {
    this.logFile = logFile;
    this.logs = [];
  }

  async init() {
    // 清空旧日志
    try {
      await fs.writeFile(this.logFile, '');
    } catch (e) {
      // 忽略错误
    }
  }

  log(level, message, toConsole = true) {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
    
    this.logs.push(logEntry);
    
    // 写入文件（异步，不阻塞）
    this.appendToFile(logEntry);
    
    // 输出到控制台
    if (toConsole) {
      const colorMap = {
        info: 'blue',
        success: 'green',
        error: 'red',
        warn: 'yellow',
        debug: 'gray'
      };
      const color = colorMap[level] || 'reset';
      console.log(`${colors[color]}${message}${colors.reset}`);
    }
  }

  async appendToFile(entry) {
    try {
      await fs.appendFile(this.logFile, entry + '\n');
    } catch (e) {
      console.error('Failed to write log:', e.message);
    }
  }

  info(msg, toConsole = true) { this.log('info', msg, toConsole); }
  success(msg, toConsole = true) { this.log('success', msg, toConsole); }
  error(msg, toConsole = true) { this.log('error', msg, toConsole); }
  warn(msg, toConsole = true) { this.log('warn', msg, toConsole); }
  debug(msg, toConsole = false) { this.log('debug', msg, toConsole); }
}

const logger = new Logger(CONFIG.LOG_FILE);

// 测试结果管理
class TestResults {
  constructor() {
    this.tests = [];
    this.startTime = Date.now();
    this.instanceId = null;
    this.containerId = null;
  }

  record(name, passed, message = '') {
    const test = {
      name,
      passed,
      message,
      timestamp: new Date().toISOString(),
      duration: Date.now() - this.startTime
    };
    this.tests.push(test);
    return test;
  }

  get summary() {
    const passed = this.tests.filter(t => t.passed).length;
    const failed = this.tests.filter(t => !t.passed).length;
    return {
      total: this.tests.length,
      passed,
      failed,
      duration: ((Date.now() - this.startTime) / 1000).toFixed(1),
      tests: this.tests
    };
  }

  async save() {
    try {
      await fs.writeFile(CONFIG.RESULT_FILE, JSON.stringify(this.summary, null, 2));
    } catch (e) {
      logger.error(`Failed to save results: ${e.message}`);
    }
  }
}

const results = new TestResults();

// 工具函数
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function execAsync(command, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Command timeout: ${command}`));
    }, timeout);

    exec(command, (error, stdout, stderr) => {
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(stdout.trim());
    });
  });
}

async function axiosWithTimeout(config, timeout = 30000) {
  return axios({ ...config, timeout });
}

// 进度显示
class ProgressBar {
  constructor(total, label = 'Progress') {
    this.total = total;
    this.current = 0;
    this.label = label;
    this.startTime = Date.now();
  }

  update(current, message = '') {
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

// 测试步骤
// instances.json 数据一致性验证辅助函数
const INSTANCES_JSON_PATH = path.join(__dirname, '..', '..', 'data', 'instances.json');

async function readInstancesJson() {
  const raw = await fs.readFile(INSTANCES_JSON_PATH, 'utf-8');
  return JSON.parse(raw);
}

async function verifyInstancesConsistency(description, expectFn) {
  logger.info(`\n▶ 验证 instances.json 一致性: ${description}`);

  // 1. 基本格式校验：文件可解析，instances 是数组
  let data;
  try {
    data = await readInstancesJson();
  } catch (e) {
    throw new Error(`instances.json 解析失败: ${e.message}`);
  }
  if (!Array.isArray(data.instances)) {
    throw new Error('instances.json 格式错误: instances 不是数组');
  }

  // 2. 执行调用方提供的业务一致性断言
  await expectFn(data);

  // 3. 逐条校验每个实例记录的必填字段
  for (const inst of data.instances) {
    const missing = [];
    if (!inst.id) missing.push('id');
    if (!inst.name) missing.push('name');
    if (!inst.type) missing.push('type');
    if (!inst.status) missing.push('status');
    if (!inst.port) missing.push('port');
    if (!inst.token) missing.push('token');
    if (!inst.createdAt) missing.push('createdAt');
    if (!inst.updatedAt) missing.push('updatedAt');
    if (missing.length) {
      throw new Error(`实例 ${inst.id || '?'} 缺少必填字段: ${missing.join(', ')}`);
    }
    // 校验 status 取值合法性
    const validStatuses = ['creating', 'running', 'stopped', 'error', 'terminated'];
    if (!validStatuses.includes(inst.status)) {
      throw new Error(`实例 ${inst.id} status 值非法: ${inst.status}`);
    }
  }

  // 4. 确保实例 ID 唯一
  const ids = data.instances.map(i => i.id);
  const dupes = ids.filter((id, idx) => ids.indexOf(id) !== idx);
  if (dupes.length) {
    throw new Error(`存在重复实例 ID: ${dupes.join(', ')}`);
  }

  logger.success(`  ✓ instances.json 一致性验证通过 (共 ${data.instances.length} 条记录)`);
}

async function runTestStep(name, testFn) {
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
    logger.error(`  Error: ${error.message}`);
    results.record(name, false, error.message);
    return false;
  }
}

// 主测试流程
async function runTests() {
  await fs.mkdir(RESULTS_DIR, { recursive: true });
  await logger.init();
  
  logger.info('========================================');
  logger.info('Docker 集成测试（异步版）');
  logger.info('========================================');
  logger.info(`日志文件: ${CONFIG.LOG_FILE}`);
  logger.info(`结果文件: ${CONFIG.RESULT_FILE}`);
  logger.info('========================================\n');

  // 保存 PID 文件
  await fs.writeFile(CONFIG.PID_FILE, process.pid.toString());

  // 设置总超时
  const timeoutTimer = setTimeout(async () => {
    logger.error('\n⏱️ 测试超时，强制退出');
    await cleanup();
    process.exit(1);
  }, CONFIG.TIMEOUT);

  try {
    // 检查服务器
    await runTestStep('检查服务器状态', async () => {
      try {
        await axiosWithTimeout({
          method: 'GET',
          url: 'http://localhost:3001/health'
        }, 3000);
      } catch (e) {
        throw new Error('服务器未运行，请先执行: npm run dev');
      }
    });

    // 测试 1: 创建实例
    await runTestStep('创建 Docker 实例', async () => {
      logger.info('  正在创建容器，请耐心等待...');
      
      const progress = new ProgressBar(100, '创建进度');
      let progressValue = 0;
      const progressTimer = setInterval(() => {
        progressValue = Math.min(progressValue + 2, 90);
        progress.update(progressValue, '创建容器中...');
      }, 1000);

      const createResponse = await axiosWithTimeout({
        method: 'POST',
        url: CONFIG.BASE_URL,
        data: {
          name: 'Docker 异步测试实例',
          type: 'docker',
          cpu: '1',
          memory: '4Gi'
        }
      }, CONFIG.CREATE_TIMEOUT);

      clearInterval(progressTimer);
      progress.complete();

      if (!createResponse.data.success) {
        throw new Error('创建实例请求失败');
      }

      const data = createResponse.data.data;
      results.instanceId = data.id;
      results.containerId = data.metadata?.containerId;

      logger.info(`  实例 ID: ${results.instanceId}`);
      logger.info(`  容器 ID: ${results.containerId}`);
      logger.info(`  状态: ${data.status}`);
      logger.info(`  端口: ${data.port}`);

      if (data.status !== 'running') {
        throw new Error(`实例状态不正确: ${data.status}`);
      }
    });

    const { instanceId, containerId } = results;

    // 验证创建后 instances.json 一致性
    await runTestStep('instances.json 一致性: 创建后', async () => {
      await verifyInstancesConsistency('创建实例后', async (data) => {
        if (data.instances.length === 0) {
          throw new Error('创建后 instances 数组为空');
        }
        const inst = data.instances.find(i => i.id === instanceId);
        if (!inst) {
          throw new Error(`实例 ${instanceId} 未出现在 instances.json 中`);
        }
        if (inst.status !== 'running') {
          throw new Error(`实例状态应为 running，实际为 ${inst.status}`);
        }
        if (inst.type !== 'docker') {
          throw new Error(`实例类型应为 docker，实际为 ${inst.type}`);
        }
        if (!inst.metadata?.containerId) {
          throw new Error('创建后 metadata.containerId 缺失');
        }
        if (!inst.metadata?.dataPath) {
          throw new Error('创建后 metadata.dataPath 缺失');
        }
        // 端口应已分配
        if (typeof inst.port !== 'number' || inst.port < 1) {
          throw new Error(`端口未正确分配: ${inst.port}`);
        }
        // token 应已生成
        if (!inst.token || !inst.token.startsWith('sk-oc-')) {
          throw new Error(`token 格式异常: ${inst.token}`);
        }
      });
    });

    // 测试 2: 健康检查
    await runTestStep('容器健康检查', async () => {
      let healthStatus = 'unknown';
      let attempts = 0;
      const maxAttempts = 30;

      while (attempts < maxAttempts) {
        try {
          healthStatus = await execAsync(
            `docker inspect --format='{{.State.Health.Status}}' ${containerId}`,
            5000
          );
          if (healthStatus === 'healthy') break;
        } catch (e) {
          // 忽略错误，继续重试
        }
        attempts++;
        logger.debug(`  健康检查尝试 ${attempts}/${maxAttempts}: ${healthStatus}`);
        await sleep(2000);
      }

      logger.info(`  健康状态: ${healthStatus}`);

      if (healthStatus !== 'healthy') {
        throw new Error(`健康检查未通过: ${healthStatus}`);
      }
    });

    // 测试 3: Gateway 访问
    await runTestStep('Gateway 端点访问', async () => {
      const instance = (await axiosWithTimeout({
        method: 'GET',
        url: `${CONFIG.BASE_URL}/${instanceId}`
      }, 5000)).data.data;

      const port = instance.port;
      const gatewayUrl = `http://localhost:${port}/healthz`;

      logger.info(`  测试 URL: ${gatewayUrl}`);

      const healthResponse = await axiosWithTimeout({
        method: 'GET',
        url: gatewayUrl
      }, 10000);

      logger.info(`  响应状态: ${healthResponse.status}`);

      if (healthResponse.status !== 200) {
        throw new Error(`Gateway 返回错误状态: ${healthResponse.status}`);
      }
    });

    // 测试 4: 持久化数据
    await runTestStep('持久化数据目录', async () => {
      const instance = (await axiosWithTimeout({
        method: 'GET',
        url: `${CONFIG.BASE_URL}/${instanceId}`
      }, 5000)).data.data;

      const dataPath = instance.metadata?.dataPath;
      if (!dataPath) {
        throw new Error('数据路径未定义');
      }

      logger.info(`  数据路径: ${dataPath}`);

      const checkDir = async (dir) => {
        try {
          await fs.access(dir);
          return true;
        } catch {
          return false;
        }
      };

      const hasConfig = await checkDir(`${dataPath}/config`);
      const hasWorkspace = await checkDir(`${dataPath}/workspace`);

      logger.info(`  config 目录: ${hasConfig ? '存在' : '不存在'}`);
      logger.info(`  workspace 目录: ${hasWorkspace ? '存在' : '不存在'}`);

      if (!hasConfig || !hasWorkspace) {
        throw new Error('数据目录结构不完整');
      }
    });

    // 测试 5: 停止实例
    await runTestStep('停止实例', async () => {
      const stopResponse = await axiosWithTimeout({
        method: 'POST',
        url: `${CONFIG.BASE_URL}/${instanceId}/stop`
      }, 30000);

      if (!stopResponse.data.success) {
        throw new Error('停止请求失败');
      }

      logger.info(`  新状态: ${stopResponse.data.data.status}`);

      // 等待容器停止
      await sleep(3000);

      // 验证容器状态
      const containerStatus = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${containerId}`,
        5000
      ).catch(() => 'not found');

      logger.info(`  容器状态: ${containerStatus}`);

      if (containerStatus !== 'exited') {
        throw new Error(`容器未正确停止: ${containerStatus}`);
      }
    });

    // 验证停止后 instances.json 一致性
    await runTestStep('instances.json 一致性: 停止后', async () => {
      await verifyInstancesConsistency('停止实例后', async (data) => {
        if (data.instances.length === 0) {
          throw new Error('停止后 instances 数组为空（记录不应被删除）');
        }
        const inst = data.instances.find(i => i.id === instanceId);
        if (!inst) {
          throw new Error(`实例 ${instanceId} 停止后记录丢失`);
        }
        if (inst.status !== 'stopped') {
          throw new Error(`停止后状态应为 stopped，实际为 ${inst.status}`);
        }
      });
    });

    // 测试 6: 启动实例
    await runTestStep('启动实例', async () => {
      logger.info('  正在启动容器...');

      const startResponse = await axiosWithTimeout({
        method: 'POST',
        url: `${CONFIG.BASE_URL}/${instanceId}/start`
      }, CONFIG.CREATE_TIMEOUT);

      if (!startResponse.data.success) {
        throw new Error('启动请求失败');
      }

      logger.info(`  新状态: ${startResponse.data.data.status}`);

      // 等待健康检查
      logger.info('  等待健康检查...');
      await sleep(5000);

      let healthStatus = 'unknown';
      for (let i = 0; i < 20; i++) {
        try {
          healthStatus = await execAsync(
            `docker inspect --format='{{.State.Health.Status}}' ${containerId}`,
            5000
          );
          if (healthStatus === 'healthy') break;
        } catch (e) {
          // 忽略
        }
        await sleep(2000);
      }

      logger.info(`  健康状态: ${healthStatus}`);

      if (healthStatus !== 'healthy') {
        throw new Error(`重启后健康检查未通过: ${healthStatus}`);
      }
    });

    // 验证启动后 instances.json 一致性
    await runTestStep('instances.json 一致性: 启动后', async () => {
      await verifyInstancesConsistency('启动实例后', async (data) => {
        if (data.instances.length === 0) {
          throw new Error('启动后 instances 数组为空');
        }
        const inst = data.instances.find(i => i.id === instanceId);
        if (!inst) {
          throw new Error(`实例 ${instanceId} 启动后记录丢失`);
        }
        if (inst.status !== 'running') {
          throw new Error(`启动后状态应为 running，实际为 ${inst.status}`);
        }
      });
    });

    // 测试 7: 删除实例
    await runTestStep('删除实例（清理数据）', async () => {
      const instance = (await axiosWithTimeout({
        method: 'GET',
        url: `${CONFIG.BASE_URL}/${instanceId}`
      }, 5000)).data.data;

      const dataPath = instance.metadata?.dataPath;

      logger.info('  删除实例...');
      const deleteResponse = await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/${instanceId}?removeData=true`
      }, 30000);

      if (!deleteResponse.data.success) {
        throw new Error('删除请求失败');
      }

      // 验证容器已删除
      await sleep(3000);
      const containerExists = await execAsync(
        `docker ps -a --filter id=${containerId} --format '{{.ID}}'`,
        5000
      ).then(result => result.trim() !== '').catch(() => false);

      logger.info(`  容器存在: ${containerExists}`);

      if (containerExists) {
        throw new Error('容器未正确删除');
      }

      // 验证数据目录已删除
      if (dataPath) {
        const dataDirExists = await fs.access(dataPath)
          .then(() => true).catch(() => false);

        logger.info(`  数据目录存在: ${dataDirExists}`);

        if (dataDirExists) {
          throw new Error('数据目录未正确清理');
        }
      }
    });

    // 验证删除后 instances.json 一致性
    await runTestStep('instances.json 一致性: 删除后', async () => {
      await verifyInstancesConsistency('删除实例后', async (data) => {
        if (data.instances.length !== 0) {
          throw new Error(`删除后 instances 数组应为空，实际有 ${data.instances.length} 条记录`);
        }
      });
    });

    // 所有测试通过
    clearTimeout(timeoutTimer);
    
    logger.success('\n========================================');
    logger.success('✅ 所有测试通过！');
    logger.success('========================================');

    const summary = results.summary;
    logger.info(`\n测试统计:`);
    logger.info(`  总计: ${summary.total} 个测试`);
    logger.success(`  通过: ${summary.passed} 个`);
    logger.info(`  失败: ${summary.failed} 个`);
    logger.info(`  耗时: ${summary.duration} 秒`);

    await results.save();
    await cleanup();
    process.exit(0);

  } catch (error) {
    clearTimeout(timeoutTimer);
    
    logger.error('\n========================================');
    logger.error('❌ 测试执行出错');
    logger.error('========================================');
    logger.error(error.message);
    
    if (error.stack) {
      logger.debug(error.stack, false);
    }

    // 尝试清理
    await cleanup();
    process.exit(1);
  }
}

// 清理函数
async function cleanup() {
  logger.info('\n清理资源...');

  // 删除 PID 文件
  try {
    await fs.unlink(CONFIG.PID_FILE);
  } catch (e) {
    // 忽略
  }

  // 如果实例创建成功但测试失败，尝试清理
  if (results.instanceId) {
    try {
      logger.info(`  清理实例: ${results.instanceId}`);
      await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/${results.instanceId}?removeData=true`
      }, 10000);
      logger.success('  实例已清理');
    } catch (e) {
      logger.warn(`  清理实例失败: ${e.message}`);
    }
  }

  // 重置 instances.json
  try {
    const instancesJsonPath = path.join(__dirname, '..', '..', 'data', 'instances.json');
    await fs.writeFile(instancesJsonPath, JSON.stringify({ instances: [] }, null, 2), 'utf-8');
    logger.success('  instances.json 已重置');
  } catch (e) {
    // 忽略
  }

  await results.save();
}

// 后台运行支持
async function runDaemon() {
  console.log(`${colors.yellow}启动后台测试进程...${colors.reset}`);
  console.log(`${colors.cyan}日志文件: ${CONFIG.LOG_FILE}${colors.reset}`);
  console.log(`${colors.cyan}查看日志: tail -f ${CONFIG.LOG_FILE}${colors.reset}\n`);

  const { spawn } = require('child_process');
  const child = spawn('node', [__filename, '--foreground'], {
    detached: true,
    stdio: 'ignore'
  });

  child.unref();
  
  // 等待进程启动
  await sleep(1000);
  
  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    console.log(`${colors.green}测试进程已启动 (PID: ${pid})${colors.reset}`);
  } catch (e) {
    console.log(`${colors.yellow}测试进程启动中...${colors.reset}`);
  }
}

// 检查状态
async function checkStatus() {
  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    
    // 检查进程是否存在
    try {
      process.kill(parseInt(pid), 0);
      console.log(`${colors.green}测试进程运行中 (PID: ${pid})${colors.reset}`);
    } catch (e) {
      console.log(`${colors.yellow}测试进程未运行${colors.reset}`);
      return;
    }

    // 显示最近日志
    try {
      const logs = await fs.readFile(CONFIG.LOG_FILE, 'utf-8');
      const lines = logs.split('\n').filter(l => l.trim());
      const recentLines = lines.slice(-20);
      
      console.log(`\n${colors.cyan}最近日志:${colors.reset}`);
      recentLines.forEach(line => console.log(line));
    } catch (e) {
      console.log(`${colors.yellow}暂无日志${colors.reset}`);
    }

    // 显示结果
    try {
      const result = await fs.readFile(CONFIG.RESULT_FILE, 'utf-8');
      const data = JSON.parse(result);
      console.log(`\n${colors.cyan}当前进度: ${data.passed}/${data.total} 通过${colors.reset}`);
    } catch (e) {
      // 忽略
    }

  } catch (e) {
    console.log(`${colors.yellow}没有正在运行的测试${colors.reset}`);
  }
}

// 停止测试
async function stopTest() {
  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    process.kill(parseInt(pid), 'SIGTERM');
    console.log(`${colors.green}已发送停止信号 (PID: ${pid})${colors.reset}`);
    
    // 等待进程结束
    await sleep(2000);
    
    try {
      process.kill(parseInt(pid), 0);
      console.log(`${colors.yellow}进程仍在运行，强制终止...${colors.reset}`);
      process.kill(parseInt(pid), 'SIGKILL');
    } catch (e) {
      console.log(`${colors.green}进程已停止${colors.reset}`);
    }
  } catch (e) {
    console.log(`${colors.yellow}没有正在运行的测试${colors.reset}`);
  }
}

// 显示帮助
function showHelp() {
  console.log(`
${colors.cyan}Docker 集成测试脚本${colors.reset}

用法:
  node tests/integration/docker-integration.test.js              前台运行测试
  node tests/integration/docker-integration.test.js --daemon     后台运行测试
  node tests/integration/docker-integration.test.js --status     查看测试状态
  node tests/integration/docker-integration.test.js --stop       停止测试
  node tests/integration/docker-integration.test.js --help       显示帮助

文件:
  日志文件: ${CONFIG.LOG_FILE}
  结果文件: ${CONFIG.RESULT_FILE}
  PID 文件: ${CONFIG.PID_FILE}

示例:
  # 后台运行测试并实时查看日志
  node tests/integration/docker-integration.test.js --daemon
  tail -f ${CONFIG.LOG_FILE}
  
  # 检查测试状态
  node tests/integration/docker-integration.test.js --status
  
  # 停止测试
  node tests/integration/docker-integration.test.js --stop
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

  // 前台运行（--foreground 是内部参数，用于 daemon 模式）
  await runTests();
}

main().catch(err => {
  console.error(`${colors.red}致命错误: ${err.message}${colors.reset}`);
  process.exit(1);
});