# 测试总览

## 目录索引

| 目录 | 说明 | 详细文档 |
|------|------|---------|
| `src/__tests__/` | 单元测试（Jest，无需外部环境） | [README.md](./src/__tests__/README.md) |
| `tests/integration/` | 集成测试（需 server + Docker 环境） | [README.md](./tests/README.md) |

## 覆盖率配置

Jest 目标覆盖率：分支/函数/行/语句各 50%，报告输出到 `coverage/`。

## 测试数据

- 单元测试使用内存/模拟数据，存储在 `./test-data/`
- 集成测试操作 `data/instances.json`，测试后自动清理

## 故障排除

| 问题 | 解决 |
|------|------|
| 服务器未运行 | `npm run dev` |
| 依赖未安装 | `npm install` |
| Docker 未运行 | `sudo systemctl start docker` |
| 端口 3001 冲突 | 检查占用或修改 `src/config/server.ts` |

## 相关文档

- [Phase 2 测试指南](./docs/R02/R02-Phase2-TestGuide.md)
- [Phase 2 测试报告](./docs/R02/R02-Phase2-TestReport.md)
