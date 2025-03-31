# Supabase 授权系统

本模块实现了基于 Supabase 的完整授权解决方案，包括用户认证、角色和权限管理以及组织成员关系管理。

## 设置

1. 确保 `.env` 文件中配置了 Supabase 连接信息：

```
VITE_SUPABASE_API_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

2. 应用数据库授权策略：

```bash
# 设置环境变量
export SUPABASE_URL=your_supabase_url
export SUPABASE_KEY=your_service_role_key

# 运行授权策略脚本
bash ./scripts/apply-auth-policies.sh
```

## 功能特性

### 用户角色和权限

系统支持三种用户角色：

- **admin**: 拥有所有权限
- **user**: 普通用户权限
- **guest**: 仅有阅读权限

权限列表在 `src/lib/auth/permissions.ts` 中定义。

### 组织成员角色

在组织内，用户可以有三种角色：

- **owner**: 可以管理组织、成员和所有项目
- **write**: 可以编辑和创建项目，但不能管理组织
- **read**: 仅能查看项目和内容

### 组件使用方法

1. **权限守卫组件**

```tsx
import { PermissionGuard } from '@/components/Auth';
import { Permissions } from '@/lib/auth/permissions';

// 基于权限控制访问
<PermissionGuard permission={Permissions.PROJECT_CREATE} fallback={<访问被拒绝内容/>}>
  <创建项目表单/>
</PermissionGuard>

// 基于组织角色控制访问
<PermissionGuard organizationRole="write" fallback={<只读提示/>}>
  <编辑项目按钮/>
</PermissionGuard>
```

2. **使用 AuthManager**

```tsx
import { useAuthManager } from '@/components/Context';

function MyComponent() {
    const authManager = useAuthManager();

    // 检查是否已登录
    if (!authManager.authenticated) {
        return <请先登录 />;
    }

    // 检查权限
    if (!authManager.hasPermission(Permissions.PROJECT_DELETE)) {
        return <没有删除权限 />;
    }

    // 检查组织角色
    if (!authManager.hasOrganizationRole('owner')) {
        return <只有组织所有者可访问 />;
    }

    return <受保护内容 />;
}
```

## 数据库安全

授权系统使用 Supabase 的 Row Level Security (RLS) 策略确保数据安全：

- 用户只能访问自己的数据
- 组织成员只能根据角色访问组织资源
- 系统级操作需要管理员权限

详细的 RLS 策略定义在 `sql/auth_policies.sql` 文件中。
