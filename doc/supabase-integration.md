# Onlook Supabase 集成指南

## 概述

Onlook使用Supabase作为后端服务，提供认证、数据存储和实时数据同步功能。本文档详细说明了Supabase的集成方式、配置步骤和使用方法。

## Supabase服务组件

Onlook主要使用以下Supabase服务：

1. **认证服务(Auth)**：处理用户注册、登录和会话管理
2. **数据库(Database)**：存储用户数据和应用数据
3. **存储(Storage)**：管理文件和媒体资源
4. **实时订阅(Realtime)**：提供实时数据更新功能

## 配置Supabase

### 创建Supabase项目

1. 访问[Supabase官网](https://supabase.com/)并登录
2. 创建新项目
3. 记录项目URL和anon key

### 环境变量设置

在Onlook项目中配置以下环境变量：

```
VITE_SUPABASE_API_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 本地开发配置

Onlook支持使用本地Supabase开发环境，配置方法：

1. 安装Supabase CLI：

```bash
npm install -g supabase
```

2. 初始化本地开发环境：

```bash
supabase init
```

3. 启动本地服务：

```bash
supabase start
```

4. 更新环境变量指向本地服务：

```
VITE_SUPABASE_API_URL=http://localhost:54321
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

## 数据库结构

### 主要表结构

Onlook在Supabase中使用以下主要表：

#### users

存储用户相关信息，自动与auth.users表关联。

```sql
create table public.users (
  id uuid references auth.users not null primary key,
  email text not null,
  name text,
  avatar_url text,
  created_at timestamp with time zone default now()
);
```

#### projects

存储项目信息。

```sql
create table public.projects (
  id uuid default uuid_generate_v4() primary key,
  name text not null,
  description text,
  user_id uuid references public.users not null,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);
```

#### organizations

存储组织/团队信息。

```sql
create table public.organizations (
  id uuid default uuid_generate_v4() primary key,
  name text not null,
  slug text unique not null,
  created_at timestamp with time zone default now()
);
```

#### users_on_organization

用户与组织的关联表。

```sql
create table public.users_on_organization (
  user_id uuid references public.users not null,
  organization_id uuid references public.organizations not null,
  membership_role text not null,
  primary key (user_id, organization_id)
);
```

### 行级安全策略(RLS)

所有表都配置了行级安全策略，确保用户只能访问其有权限的数据：

```sql
-- 用户表RLS策略
create policy "用户可以读取自己的信息"
  on public.users for select
  using (auth.uid() = id);

-- 项目表RLS策略
create policy "用户可以CRUD自己的项目"
  on public.projects for all
  using (auth.uid() = user_id);

-- 组织成员RLS策略
create policy "组织成员可以读取组织信息"
  on public.organizations for select
  using (
    exists (
      select 1 from public.users_on_organization
      where organization_id = id and user_id = auth.uid()
    )
  );
```

## 认证集成

### 认证流程

Onlook使用Supabase提供的OAuth认证服务，支持以下认证方式：

1. **GitHub登录**
2. **Google登录**
3. **电子邮件登录**（备用方式）

认证流程如下：

1. 用户点击登录按钮
2. 应用调用Supabase OAuth方法
3. 用户在OAuth提供商页面完成认证
4. 认证成功后重定向回应用
5. 应用从URL中提取token
6. 使用token初始化Supabase会话

### 在Electron中处理OAuth

由于Electron是桌面应用，需要特殊处理OAuth回调，主要步骤：

1. 注册自定义协议（例如`onlook://`）
2. 配置OAuth回调URL为该协议
3. 捕获协议激活事件
4. 解析URL中的token

```typescript
// 注册协议
app.setAsDefaultProtocolClient('onlook');

// 处理OAuth回调
app.on('open-url', (event, url) => {
    event.preventDefault();
    handleAuthCallback(url);
});

// 解析回调URL
function getTokenFromCallbackUrl(url: string): AuthTokens {
    // 提取并返回token...
}
```

### 会话管理

Onlook实现了以下会话管理功能：

1. **自动刷新令牌**：定期刷新访问令牌
2. **持久化存储**：将令牌安全存储在本地
3. **会话恢复**：应用启动时自动恢复会话

```typescript
// 启动自动刷新
export async function startAuthAutoRefresh() {
    if (!supabase || isAutoRefreshEnabled) {
        return;
    }

    await supabase.auth.startAutoRefresh();
    isAutoRefreshEnabled = true;
}

// 获取并刷新令牌
export async function getRefreshedAuthTokens(): Promise<AuthTokens | null> {
    // 实现令牌刷新逻辑...
}
```

## 数据访问层

### Supabase客户端配置

Onlook在`packages/supabase/clients.ts`中配置Supabase客户端：

```typescript
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_API_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        autoRefreshToken: true,
        persistSession: true,
    },
});

export default supabase;
```

### 数据访问方法

Onlook实现了多种数据访问方法，例如：

```typescript
// 获取用户项目
export async function getUserProjects(userId: string) {
    const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });
    
    if (error) {
        throw error;
    }
    
    return data;
}

// 更新项目
export async function updateProject(projectId: string, data: Partial<Project>) {
    const { error } = await supabase
        .from('projects')
        .update(data)
        .eq('id', projectId);
    
    if (error) {
        throw error;
    }
}
```

## 实时数据同步

### 订阅数据变更

Onlook使用Supabase的实时功能来监听数据变更：

```typescript
// 订阅项目更新
export function subscribeToProjectUpdates(projectId: string, callback: (payload: any) => void) {
    return supabase
        .channel(`project:${projectId}`)
        .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'projects',
            filter: `id=eq.${projectId}`,
        }, callback)
        .subscribe();
}
```

### 协作编辑

对于协作编辑功能，Onlook结合Supabase实时功能和自定义冲突解决策略：

```typescript
// 发送编辑事件
export async function sendEditEvent(projectId: string, filePath: string, change: any) {
    await supabase
        .from('edit_events')
        .insert({
            project_id: projectId,
            file_path: filePath,
            change,
            created_by: userId,
        });
}

// 订阅编辑事件
export function subscribeToEditEvents(projectId: string, callback: (payload: any) => void) {
    return supabase
        .channel(`edit-events:${projectId}`)
        .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'edit_events',
            filter: `project_id=eq.${projectId}`,
        }, callback)
        .subscribe();
}
```

## 离线支持

### 本地缓存

Onlook实现了离线支持功能，主要通过以下机制：

1. **本地数据存储**：使用Electron的本地存储
2. **数据同步机制**：网络恢复后自动同步
3. **冲突解决策略**：合并本地和远程更改

```typescript
// 本地存储类
export class PersistentStorage {
    static PROJECTS = new StorageItem('projects');
    static USER_SETTINGS = new StorageItem('user-settings');
    static AUTH_TOKENS = new StorageItem('auth-tokens');
    static USER_METADATA = new StorageItem('user-metadata');
    static APP_STATE = new StorageItem('app-state');
}
```

## 安全最佳实践

### 认证安全

1. **使用OAuth**：避免直接存储用户密码
2. **安全存储令牌**：加密存储认证令牌
3. **定期刷新令牌**：限制令牌有效期

### 数据安全

1. **严格的RLS策略**：限制用户只能访问自己的数据
2. **输入验证**：客户端和服务器端都验证输入
3. **最小权限原则**：使用anon key只提供必要的数据库权限

## 本地开发与测试

### 使用本地Supabase

对于开发和测试，推荐使用本地Supabase实例：

```bash
# 启动本地Supabase
supabase start

# 获取连接信息
supabase status
```

### 测试数据

使用Supabase迁移和种子功能创建测试数据：

```bash
# 创建迁移
supabase migration new create_test_data

# 编辑迁移文件添加测试数据

# 应用迁移
supabase db reset
```

## 常见问题

### Supabase连接问题

1. **检查环境变量**：确认VITE_SUPABASE_API_URL和VITE_SUPABASE_ANON_KEY正确
2. **网络问题**：确保网络连接稳定
3. **CORS配置**：检查Supabase项目的CORS设置

### 认证问题

1. **OAuth配置**：确认OAuth提供商配置正确
2. **令牌管理**：检查令牌刷新逻辑
3. **协议处理**：确保Electron正确处理自定义协议

### 数据访问问题

1. **RLS策略**：检查行级安全策略是否限制了数据访问
2. **权限问题**：确认用户有适当的权限
3. **数据模型**：检查数据模型是否与期望一致 