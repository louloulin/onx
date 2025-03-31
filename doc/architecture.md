# Onlook 架构设计

## 项目结构

Onlook采用Monorepo结构，使用pnpm workspaces管理多个包：

```
onlook/
├── apps/                  # 应用目录
│   └── studio/           # 主要Electron应用
├── packages/              # 共享包
│   ├── ai/               # AI相关功能
│   ├── foundation/       # 基础组件和工具
│   ├── git/              # Git集成
│   ├── growth/           # 增长相关功能
│   ├── models/           # 数据模型定义
│   ├── supabase/         # Supabase集成
│   ├── types/            # TypeScript类型定义
│   ├── ui/               # UI组件库
│   └── utility/          # 通用工具函数
├── tooling/              # 开发工具
└── scripts/              # 构建和部署脚本
```

## 核心架构

Onlook采用了多层架构设计，主要分为以下几层：

### 1. 界面层 (UI Layer)

- 基于React和Tailwind CSS构建
- 组件化设计，所有UI组件在`packages/ui`中定义
- 使用Electron的BrowserWindow渲染界面

### 2. 状态管理层 (State Management Layer)

- 使用MobX进行状态管理
- 主要Store:
  - `AuthManager`: 认证管理
  - `ProjectsManager`: 项目管理
  - `EditorEngine`: 编辑器引擎
  - `RouteManager`: 路由管理

### 3. 业务逻辑层 (Business Logic Layer)

- 编辑器核心逻辑
- 项目管理
- 代码生成与解析
- 版本控制集成

### 4. 服务层 (Service Layer)

- Electron主进程服务
- IPC通信
- 文件系统操作
- 系统集成

### 5. 数据层 (Data Layer)

- Supabase集成：认证、存储和数据库
- 本地存储：项目文件和用户设置
- 分析数据：用户行为跟踪

## 通信机制

### IPC通信

Electron应用中，渲染进程和主进程之间通过IPC (Inter-Process Communication) 进行通信：

1. **主进程到渲染进程**：
   - 使用`mainWindow.webContents.send(channel, ...args)`发送消息
   - 在`MainChannels`枚举中定义所有通道名称

2. **渲染进程到主进程**：
   - 使用`ipcMain.handle`和`ipcMain.on`在主进程注册处理程序
   - 使用`window.electron.invoke`从渲染进程调用主进程方法

## 认证流程

1. 使用Supabase提供的OAuth认证服务
2. 支持GitHub和Google登录
3. 在Electron环境中使用自定义协议处理OAuth回调
4. 存储认证令牌并自动刷新

## 数据存储

1. **远程数据**：存储在Supabase中
   - 用户信息和元数据
   - 项目共享和协作数据

2. **本地数据**：存储在用户电脑上
   - 项目文件和代码
   - 用户设置和偏好
   - 缓存的项目数据

## 扩展性设计

Onlook设计了多个扩展点，使其易于扩展：

1. **插件系统**：允许添加新功能而不修改核心代码
2. **主题支持**：可自定义UI主题
3. **命令系统**：可扩展的命令集
4. **工具集成**：可以集成外部工具和服务

## 安全性考虑

1. 使用Supabase提供的安全认证机制
2. 敏感数据加密存储
3. 应用签名和更新验证
4. 权限控制系统 