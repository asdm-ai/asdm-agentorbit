# 集成测试

Docker 和 API 端到端集成测试，需要运行完整的 server 和 Docker 环境。

## 测试列表

| 文件 | 说明 | 运行命令 |
|------|------|---------|
| `quick-verify.sh` | Docker 集成快速验证（约 30s） | `./tests/integration/quick-verify.sh` |
| `api-integration.test.sh` | 实例管理 API 集成测试 | `./tests/integration/api-integration.test.sh` |
| `docker-integration.test.js` | Docker 完整集成测试（含数据一致性验证，约 1-2min） | `node tests/integration/docker-integration.test.js` |

## 前置条件

- 服务器已启动 (`npm run dev`)
- Docker 环境已运行
- 已安装 `jq` 和 `curl`

## 快速开始

```bash
# 快速验证 Docker 集成
chmod +x tests/integration/quick-verify.sh
./tests/integration/quick-verify.sh

# API 集成测试
chmod +x tests/integration/api-integration.test.sh
./tests/integration/api-integration.test.sh

# Docker 完整集成测试
node tests/integration/docker-integration.test.js

# Docker 完整集成测试（后台运行）
node tests/integration/docker-integration.test.js --daemon
node tests/integration/docker-integration.test.js --status
node tests/integration/docker-integration.test.js --stop
```

## 相关文档

- [server/TESTS.md](../TESTS.md) - 完整测试文档
- [docs/R02/R02-Phase2-TestGuide.md](../../docs/R02/R02-Phase2-TestGuide.md) - Phase 2 测试指南
- [docs/R02/R02-Phase2-TestReport.md](../../docs/R02/R02-Phase2-TestReport.md) - Phase 2 测试报告
