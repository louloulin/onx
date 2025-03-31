# Onlook 开发指南

## 环境设置

### 系统要求

- **操作系统**：Windows 10/11、macOS 10.15+ 或 Linux
- **Node.js**：版本 20.x 或更高
- **Bun**：最新版本
- **Git**：最新版本

### 开发工具

- **IDE**：推荐使用 Visual Studio Code
- **扩展**：
  - ESLint
  - Prettier
  - Tailwind CSS IntelliSense
  - TypeScript Vue Plugin (Volar)

### 安装步骤

1. **克隆仓库**：

```bash
git clone https://github.com/onlook-dev/onlook.git
cd onlook
```

2. **安装依赖**：

```bash
bun install
```

3. **下载Bun二进制文件**（用于应用内集成）：

```bash
bun run download_bun
```

## 项目结构说明

### 关键目录

- **apps/studio**：主要的Electron应用
- **packages/foundation**：基础组件和工具函数
- **packages/ui**：UI组件库
- **packages/supabase**：Supabase集成
- **packages/models**：数据模型定义

### 关键文件

- **package.json**：项目配置和依赖
- **apps/studio/vite.config.ts**：Vite构建配置
- **apps/studio/electron/main/index.ts**：Electron主进程入口
- **apps/studio/src/main.tsx**：渲染进程入口

## 开发流程

### 启动开发环境

```bash
# 开发基础组件
bun run dev:foundation

# 开发Studio应用
bun run dev:studio
```

### 构建项目

```bash
# 构建基础组件
bun run build:foundation

# 构建Studio应用
bun run build:studio

# 打包Electron应用
cd apps/studio && bun run package
```

### 调试流程

1. **渲染进程调试**：
   - 使用Chrome DevTools调试渲染进程
   - 在开发模式下自动启用

2. **主进程调试**：
   - 使用VS Code调试配置
   - 设置断点并启动调试会话

3. **使用日志**：
   - 使用`console.log`记录关键信息
   - 检查Electron应用日志文件

## 代码规范

### TypeScript规范

- 使用类型定义，避免`any`
- 使用接口定义对象结构
- 使用枚举定义常量集合

### React组件规范

- 使用函数组件和Hooks
- 使用TypeScript定义Props
- 使用MobX进行状态管理
- 遵循组件命名规范

### 样式规范

- 使用Tailwind CSS定义样式
- 遵循命名约定
- 使用主题变量
- 保持响应式设计

### 代码格式化

使用Prettier和ESLint保持代码风格一致：

```bash
# 格式化代码
bun run format

# 运行Lint检查
bun run lint
```

## 测试指南

### 单元测试

使用Bun Test进行单元测试：

```bash
# 运行所有测试
bun run test

# 生成测试覆盖率报告
bun run coverage
```

### E2E测试

使用Playwright进行端到端测试：

```bash
# 运行E2E测试
bun run e2e
```

## 提交代码

### 提交规范

遵循Angular的提交消息规范：

```
<type>(<scope>): <subject>

<body>

<footer>
```

类型包括：
- **feat**: 新功能
- **fix**: 修复
- **docs**: 文档更新
- **style**: 代码样式调整
- **refactor**: 代码重构
- **perf**: 性能优化
- **test**: 测试相关
- **chore**: 构建过程或辅助工具变动

### Pull Request流程

1. 确保本地分支与主分支同步
2. 创建功能分支进行开发
3. 提交更改并遵循提交规范
4. 推送分支并创建Pull Request
5. 等待代码评审和CI检查通过
6. 合并到主分支

## 常见问题

### 依赖问题

如果遇到依赖问题，尝试：

```bash
# 清理依赖
bun run clean
bun run clean:workspaces

# 重新安装
bun install
```

### Electron构建问题

对于Electron打包问题，检查：

1. 确保有正确的签名证书配置
2. 检查`builder-config`中的配置是否正确
3. 查看构建日志获取详细错误信息

### 资源路径问题

- 在渲染进程中使用相对路径
- 在主进程中使用绝对路径
- 使用`path.join(__dirname, ...)`构建路径 