/**
 * 统一日志工具模块
 *
 * 支持：
 * - 时间戳前缀（ISO 8601 格式）
 * - 日志级别：debug, info, warn, error
 * - 环境区分：production, test, development
 */

/**
 * 日志级别枚举
 */
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  SILENT = 4,
}

/**
 * 环境类型
 */
export type Environment = 'production' | 'test' | 'development';

/**
 * 日志配置接口
 */
export interface LoggerConfig {
  /** 当前环境 */
  environment: Environment;
  /** 日志级别（可选，不设置则根据环境自动推断） */
  level?: LogLevel;
  /** 是否启用颜色输出 */
  colorize?: boolean;
  /** 是否在日志中包含环境信息 */
  showEnv?: boolean;
}

/**
 * 根据环境获取默认日志级别
 */
function getDefaultLevel(env: Environment): LogLevel {
  switch (env) {
    case 'production':
      return LogLevel.WARN; // 生产环境：只显示 warn 和 error
    case 'test':
      return LogLevel.INFO; // 测试环境：显示 info、warn、error
    case 'development':
    default:
      return LogLevel.DEBUG; // 开发/调试环境：显示所有日志
  }
}

/**
 * 日志颜色（ANSI 颜色代码）
 */
const COLORS = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
};

/**
 * 日志级别对应的颜色
 */
const LEVEL_COLORS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: COLORS.cyan,
  [LogLevel.INFO]: COLORS.green,
  [LogLevel.WARN]: COLORS.yellow,
  [LogLevel.ERROR]: COLORS.red,
  [LogLevel.SILENT]: COLORS.white,
};

/**
 * 日志级别对应的标签
 */
const LEVEL_LABELS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: 'DEBUG',
  [LogLevel.INFO]: 'INFO',
  [LogLevel.WARN]: 'WARN',
  [LogLevel.ERROR]: 'ERROR',
  [LogLevel.SILENT]: 'SILENT',
};

/**
 * 环境对应的颜色
 */
const ENV_COLORS: Record<Environment, string> = {
  production: COLORS.red,
  test: COLORS.yellow,
  development: COLORS.green,
};

/**
 * Logger 类
 */
export class Logger {
  private _environment?: Environment;
  private _level?: LogLevel;
  private _colorize?: boolean;
  private _showEnv?: boolean;
  private prefix: string;
  private config: Partial<LoggerConfig>;

  constructor(config: Partial<LoggerConfig> = {}) {
    this.config = config;
    this.prefix = '';
  }

  /**
   * 获取环境（延迟读取）
   */
  private get environment(): Environment {
    if (this._environment === undefined) {
      const nodeEnv = process.env.NODE_ENV as Environment;
      this._environment = this.config.environment || nodeEnv || 'development';
    }
    return this._environment;
  }

  /**
   * 获取日志级别（延迟读取）
   */
  private get level(): LogLevel {
    if (this._level === undefined) {
      // 优先级：config.level > LOG_LEVEL 环境变量 > 环境默认级别
      if (this.config.level !== undefined) {
        this._level = this.config.level;
      } else {
        const envLevel = process.env.LOG_LEVEL?.toLowerCase();
        if (envLevel) {
          this._level = this.parseLogLevel(envLevel);
        } else {
          this._level = getDefaultLevel(this.environment);
        }
      }
    }
    return this._level;
  }

  /**
   * 获取是否启用颜色（延迟读取）
   */
  private get colorize(): boolean {
    if (this._colorize === undefined) {
      this._colorize = this.config.colorize ?? true;
    }
    return this._colorize;
  }

  /**
   * 获取是否显示环境（延迟读取）
   */
  private get showEnv(): boolean {
    if (this._showEnv === undefined) {
      this._showEnv = this.config.showEnv ?? true;
    }
    return this._showEnv;
  }

  /**
   * 创建带有前缀的子日志器
   */
  child(prefix: string): Logger {
    const childLogger = new Logger({
      // 不传递 level，让子 logger 自己延迟读取环境变量
      // 这样可以确保在 dotenv.config() 之后才读取
      colorize: this.colorize,
      showEnv: this.showEnv,
    });
    // 复制父 logger 的环境
    childLogger._environment = this._environment;
    // 复制父 logger 的级别（如果已经确定）
    childLogger._level = this._level;
    childLogger.prefix = this.prefix ? `${this.prefix}][${prefix}` : prefix;
    return childLogger;
  }

  /**
   * 解析日志级别字符串
   */
  private parseLogLevel(level: string): LogLevel {
    switch (level) {
      case 'debug':
        return LogLevel.DEBUG;
      case 'info':
        return LogLevel.INFO;
      case 'warn':
        return LogLevel.WARN;
      case 'error':
        return LogLevel.ERROR;
      default:
        return getDefaultLevel(this.environment);
    }
  }

  /**
   * 设置日志级别
   */
  setLevel(level: LogLevel): void {
    this._level = level;
  }

  /**
   * 设置环境
   */
  setEnvironment(env: Environment): void {
    this._environment = env;
    // 环境改变时，如果没有手动设置级别，则更新为默认级别
    if (this._level === undefined) {
      this._level = getDefaultLevel(env);
    }
  }

  /**
   * 获取当前环境
   */
  getEnvironment(): Environment {
    return this.environment;
  }

  /**
   * 获取当前日志级别
   */
  getLevel(): LogLevel {
    return this.level;
  }

  /**
   * 格式化时间戳
   */
  private getTimestamp(): string {
    return new Date().toISOString();
  }

  /**
   * 构建日志前缀
   */
  private buildPrefix(level: LogLevel): string {
    const timestamp = this.getTimestamp();
    const levelLabel = LEVEL_LABELS[level];
    const envLabel = this.showEnv ? this.environment.toUpperCase() : '';

    let prefix = `[${timestamp}]`;

    if (this.colorize) {
      prefix = `[${COLORS.bright}${timestamp}${COLORS.reset}]`;
    }

    // 添加日志级别
    if (this.colorize) {
      prefix += ` [${LEVEL_COLORS[level]}${levelLabel}${COLORS.reset}]`;
    } else {
      prefix += ` [${levelLabel}]`;
    }

    // 添加环境信息
    if (envLabel) {
      if (this.colorize) {
        prefix += ` [${ENV_COLORS[this.environment]}${envLabel}${COLORS.reset}]`;
      } else {
        prefix += ` [${envLabel}]`;
      }
    }

    // 添加自定义前缀
    if (this.prefix) {
      prefix += ` [${this.prefix}]`;
    }

    return prefix;
  }

  /**
   * 输出日志
   */
  private log(level: LogLevel, ...args: unknown[]): void {
    if (level < this.level) {
      return;
    }

    const prefix = this.buildPrefix(level);
    const method = this.getConsoleMethod(level);

    method(prefix, ...args);
  }

  /**
   * 获取对应的 console 方法
   */
  private getConsoleMethod(level: LogLevel): (...args: unknown[]) => void {
    switch (level) {
      case LogLevel.ERROR:
        return console.error.bind(console);
      case LogLevel.WARN:
        return console.warn.bind(console);
      case LogLevel.DEBUG:
        return console.debug ? console.debug.bind(console) : console.log.bind(console);
      case LogLevel.INFO:
      default:
        return console.log.bind(console);
    }
  }

  /**
   * 调试级别日志
   */
  debug(...args: unknown[]): void {
    this.log(LogLevel.DEBUG, ...args);
  }

  /**
   * 信息级别日志
   */
  info(...args: unknown[]): void {
    this.log(LogLevel.INFO, ...args);
  }

  /**
   * 警告级别日志
   */
  warn(...args: unknown[]): void {
    this.log(LogLevel.WARN, ...args);
  }

  /**
   * 错误级别日志
   */
  error(...args: unknown[]): void {
    this.log(LogLevel.ERROR, ...args);
  }

  /**
   * 格式化对象输出
   */
  private formatObject(obj: unknown): string {
    if (typeof obj === 'object' && obj !== null) {
      try {
        return JSON.stringify(obj, null, 2);
      } catch {
        return String(obj);
      }
    }
    return String(obj);
  }

  /**
   * 带格式的调试日志
   */
  debugFormat(message: string, data?: Record<string, unknown>): void {
    if (data) {
      this.debug(message, '\n' + this.formatObject(data));
    } else {
      this.debug(message);
    }
  }

  /**
   * 带格式的信息日志
   */
  infoFormat(message: string, data?: Record<string, unknown>): void {
    if (data) {
      this.info(message, '\n' + this.formatObject(data));
    } else {
      this.info(message);
    }
  }

  /**
   * 带格式的错误日志
   */
  errorFormat(message: string, error?: Error | unknown): void {
    if (error instanceof Error) {
      this.error(message, error.message, error.stack);
    } else if (error) {
      this.error(message, this.formatObject(error));
    } else {
      this.error(message);
    }
  }
}

// ==================== 默认 Logger 实例 ====================

/**
 * 默认 Logger 实例
 */
export const logger = new Logger();

/**
 * 创建模块专用日志器
 */
export function createLogger(prefix: string, config?: Partial<LoggerConfig>): Logger {
  const log = new Logger(config);
  return log.child(prefix);
}

// ==================== 便捷方法 ====================

/**
 * 快捷调试日志
 */
export function debug(...args: unknown[]): void {
  logger.debug(...args);
}

/**
 * 快捷信息日志
 */
export function info(...args: unknown[]): void {
  logger.info(...args);
}

/**
 * 快捷警告日志
 */
export function warn(...args: unknown[]): void {
  logger.warn(...args);
}

/**
 * 快捷错误日志
 */
export function error(...args: unknown[]): void {
  logger.error(...args);
}

export default logger;
