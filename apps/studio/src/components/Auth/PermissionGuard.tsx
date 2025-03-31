import { useAuthManager } from '@/components/Context';
import type { ReactNode } from 'react';

interface PermissionGuardProps {
    permission?: string;
    organizationRole?: 'owner' | 'write' | 'read';
    fallback?: ReactNode;
    children: ReactNode;
}

/**
 * 权限守卫组件，根据用户权限控制内容的展示
 *
 * @param permission 需要的权限名称
 * @param organizationRole 需要的组织角色
 * @param fallback 没有权限时显示的内容
 * @param children 有权限时显示的内容
 */
export function PermissionGuard({
    permission,
    organizationRole,
    fallback = null,
    children,
}: PermissionGuardProps) {
    const authManager = useAuthManager();

    // 如果未登录，显示fallback
    if (!authManager.authenticated) {
        return <>{fallback}</>;
    }

    // 检查权限
    if (permission && !authManager.hasPermission(permission)) {
        return <>{fallback}</>;
    }

    // 检查组织角色
    if (organizationRole && !authManager.hasOrganizationRole(organizationRole)) {
        return <>{fallback}</>;
    }

    // 通过所有检查，显示children
    return <>{children}</>;
}
