# Onlook 部署与打包指南

## 打包概述

Onlook使用Electron Builder进行应用打包，可以生成适用于Windows、macOS和Linux的安装包。打包配置位于`apps/studio/builder-config/base.ts`文件中。

## 打包前准备

### 环境配置

确保以下环境变量已正确设置：

```bash
# Supabase配置
VITE_SUPABASE_API_URL=https://your-supabase-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key

# Mixpanel配置（可选）
VITE_MIXPANEL_TOKEN=your-mixpanel-token
```

### 证书准备

#### Windows签名

配置Windows代码签名需要：

1. 获取代码签名证书
2. 配置Azure签名服务或使用本地证书

在`builder-config/base.ts`中配置：

```typescript
win: {
    signtoolOptions: {
        publisherName: '您的公司名称',
    },
    azureSignOptions: {
        certificateProfileName: 'your-certificate-profile',
        codeSigningAccountName: 'your-signing-account',
        endpoint: 'https://eus.codesigning.azure.net',
        timestampDigest: 'SHA256',
        timestampRfc3161: 'http://timestamp.acs.microsoft.com',
    },
}
```

#### macOS签名

配置macOS代码签名需要：

1. 获取Apple开发者证书
2. 配置签名身份和团队ID

在`builder-config/base.ts`中配置：

```typescript
mac: {
    hardenedRuntime: true,
    gatekeeperAssess: false,
    identity: 'Developer ID Application: Your Company Name (TEAMID)',
    notarize: {
        teamId: 'TEAMID',
    }
}
```

## 构建流程

### 本地构建

按照以下步骤在本地构建Onlook应用：

1. **构建基础组件**：

```bash
bun run build:foundation
```

2. **构建Studio应用**：

```bash
bun run build:studio
```

3. **打包Electron应用**：

```bash
cd apps/studio
bun run package
```

打包后的应用将位于`apps/studio/release/{version}/`目录中。

### CI/CD构建

Onlook使用GitHub Actions进行CI/CD构建。配置文件位于`.github/workflows/build.yml`。

主要构建步骤：

1. 检出代码
2. 设置Node.js环境
3. 安装依赖
4. 下载Bun二进制文件
5. 设置环境变量
6. 构建应用
7. 使用Electron Builder打包
8. 发布版本（如果是标签构建）

触发CI/CD构建的方式：

- 推送到`main`分支
- 创建标签（格式：`v*.*.*`）

## 打包配置详解

### 基本配置

`builder-config/base.ts`中的主要配置项：

```typescript
const config: Configuration = {
    appId: 'dev.onlook.studio',
    asar: true,
    directories: {
        output: 'release/${version}',
    },
    files: ['dist-electron', 'dist'],
    extraResources: [
        {
            from: 'resources/bun',
            to: 'bun',
            filter: ['**/*'],
        },
    ],
    // 平台特定配置...
};
```

### 平台特定配置

#### Windows配置

```typescript
win: {
    target: [
        {
            target: 'nsis',
            arch: ['x64'],
        },
    ],
    artifactName: '${productName}-setup.${ext}',
    // 签名配置...
}
```

#### macOS配置

```typescript
mac: {
    artifactName: '${productName}-${arch}.${ext}',
    category: 'public.app-category.developer-tools',
    hardenedRuntime: true,
    gatekeeperAssess: false,
    target: [
        {
            target: 'dmg',
            arch: ['x64', 'arm64'],
        },
        {
            target: 'zip',
            arch: ['x64', 'arm64'],
        },
    ],
    // 签名配置...
}
```

#### Linux配置

```typescript
linux: {
    target: [
        {
            target: 'AppImage',
            arch: ['x64', 'arm64'],
        },
        {
            target: 'deb',
            arch: ['x64', 'arm64'],
        },
    ],
    artifactName: '${productName}-${arch}.${ext}',
    category: 'Utility',
    // 其他配置...
}
```

## 发布流程

### GitHub Release

当推送版本标签时，GitHub Actions工作流会自动构建应用并创建GitHub Release。

发布新版本的步骤：

1. 更新`package.json`中的版本号
2. 创建版本标签：

```bash
bun run increment_tag
```

3. 推送标签：

```bash
bun run publish_tag
```

### 自动更新

Onlook支持自动更新功能，通过`electron-updater`实现。

配置位于`apps/studio/electron/main/update.ts`：

```typescript
export class UpdateManager {
    constructor() {
        autoUpdater.setFeedURL({
            provider: 'github',
            owner: 'onlook-dev',
            repo: 'onlook',
        });
        // 其他配置...
    }
    // 方法实现...
}
```

## 版本管理

### 版本命名规则

Onlook使用语义化版本（SemVer）命名规则：

- 主版本号：不兼容的API变更
- 次版本号：向后兼容的功能新增
- 修订号：向后兼容的问题修复

### 版本更新内容

每个版本应包含以下信息：

1. 版本号
2. 发布日期
3. 新功能列表
4. 修复问题列表
5. 已知问题
6. 升级指南（如果需要）

## 部署后验证

发布新版本后，应进行以下验证：

1. 安装验证
2. 启动验证
3. 功能验证
4. 自动更新验证
5. 性能验证

确保所有平台（Windows、macOS、Linux）都经过测试验证。 