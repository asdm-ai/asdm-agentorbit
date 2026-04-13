#!/usr/bin/env bash
#
# Azure Container Registry 配置脚本
# 仅配置目标环境的 Docker 登录，不修改现有部署脚本
#

set -euo pipefail

# ACR 配置
ACR_REGISTRY="asdmimages.azurecr.io"
ACR_USERNAME="asdmimages"
ACR_PASSWORD="1FHoPfIjVU50Z6i2gNJuokxVCAGGV5gMj9lV7j1jNZgdbsqcDudTJQQJ99CCACqBBLyEqg7NAAACAZCRGbb2"

echo "=== Azure Container Registry 配置 ==="
echo "注册表: ${ACR_REGISTRY}"
echo "用户名: ${ACR_USERNAME}"
echo ""

# 检查 Docker 是否已安装
if ! command -v docker &>/dev/null; then
    echo "错误: Docker 未安装"
    exit 1
fi

echo "1. 配置 Docker 登录到 Azure Container Registry..."

# 登录到 ACR
echo "${ACR_PASSWORD}" | docker login "${ACR_REGISTRY}" --username "${ACR_USERNAME}" --password-stdin

if [[ $? -eq 0 ]]; then
    echo "✓ 成功登录到 ${ACR_REGISTRY}"
else
    echo "✗ 登录失败"
    exit 1
fi

echo ""
echo "2. 验证 ACR 连通性..."

# 测试拉取镜像
if docker pull "${ACR_REGISTRY}/agentorbit/asdm-agentorbit-server:latest" 2>/dev/null; then
    echo "✓ 镜像拉取成功"
else
    echo "⚠ 镜像不存在或拉取失败（可能镜像尚未推送）"
    
    # 测试基础连通性
    if curl -s -I "https://${ACR_REGISTRY}/v2/" > /dev/null 2>&1; then
        echo "✓ ACR 连通性测试通过"
    else
        echo "✗ ACR 连通性测试失败"
        exit 1
    fi
fi

echo ""
echo "=== 配置完成 ==="
echo ""
echo "现在可以运行部署脚本:"
echo "  bash deploy.sh"
echo ""
echo "部署脚本将自动使用 ACR 中的镜像:"
echo "  - ${ACR_REGISTRY}/agentorbit/asdm-agentorbit-web:latest"
echo "  - ${ACR_REGISTRY}/agentorbit/asdm-agentorbit-server:latest"