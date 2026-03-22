# 单元测试

按模块类型组织的 Jest 单元测试，无需运行完整 server 或 Docker 环境。

## 测试列表

### routes/ - API 路由测试

| 文件 | 说明 |
|------|------|
| `instances.test.ts` | 实例管理 API 路由（CRUD、启动/停止/删除、默认实例、类型/状态过滤） |

### services/ - 服务层单元测试

| 文件 | 说明 |
|------|------|
| `agent-runner.test.ts` | Agent Runner 配置、方法签名和执行测试 |
| `auth.test.ts` | 认证管理器令牌认证测试 |
| `openclaw-http.test.ts` | OpenClaw HTTP 客户端配置和方法测试 |
| `openclaw-ws.test.ts` | OpenClaw WebSocket 客户端配置和方法测试 |

### utils/ - 测试工具

| 文件 | 说明 |
|------|------|
| `testUtils.ts` | 测试 fixtures、mock 数据和辅助函数 |

## 运行

```bash
# 运行所有单元测试
npm test

# 运行指定文件
npm test -- src/__tests__/routes/instances.test.ts
npm test -- src/__tests__/services/auth.test.ts

# 生成覆盖率报告
npm run test:coverage
```

## 相关文档

- [server/TESTS.md](../../TESTS.md) - 完整测试文档
