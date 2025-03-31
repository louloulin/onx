import type { UserMetadata } from '@onlook/models/settings';

/**
 * 预定义的权限常量
 */
export const Permissions = {
    // 项目权限
    PROJECT_CREATE: 'project:create',
    PROJECT_READ: 'project:read',
    PROJECT_UPDATE: 'project:update',
    PROJECT_DELETE: 'project:delete',

    // 组织权限
    ORGANIZATION_CREATE: 'organization:create',
    ORGANIZATION_MANAGE: 'organization:manage',

    // 支付权限
    PAYMENT_MANAGE: 'payment:manage',
};

/**
 * 角色权限映射
 */
export const RolePermissions: Record<string, string[]> = {
    admin: Object.values(Permissions), // 管理员拥有所有权限
    user: [
        Permissions.PROJECT_CREATE,
        Permissions.PROJECT_READ,
        Permissions.PROJECT_UPDATE,
        Permissions.PROJECT_DELETE,
        Permissions.ORGANIZATION_CREATE,
    ],
    guest: [Permissions.PROJECT_READ],
};

/**
 * 检查用户是否有特定权限
 */
export function hasPermission(userMetadata: UserMetadata | null, permission: string): boolean {
    if (!userMetadata) {
        return false;
    }

    // 管理员拥有所有权限
    if (userMetadata.role === 'admin') {
        return true;
    }

    // 检查用户显式权限
    if (userMetadata.permissions?.includes(permission)) {
        return true;
    }

    // 检查用户角色对应的权限
    if (userMetadata.role && RolePermissions[userMetadata.role]) {
        return RolePermissions[userMetadata.role].includes(permission);
    }

    return false;
}

/**
 * 检查用户在组织中的角色权限
 */
export function hasOrganizationPermission(
    userMetadata: UserMetadata | null,
    organizationId: string | null,
    minRole: 'owner' | 'write' | 'read' = 'read',
): boolean {
    if (!userMetadata || !organizationId) {
        return false;
    }

    // 检查用户是否在这个组织中
    if (userMetadata.organizationId !== organizationId) {
        return false;
    }

    const role = userMetadata.organizationRole;
    if (!role) {
        return false;
    }

    // 角色权限等级: owner > write > read
    if (role === 'owner') {
        return true;
    }

    if (role === 'write' && (minRole === 'write' || minRole === 'read')) {
        return true;
    }

    if (role === 'read' && minRole === 'read') {
        return true;
    }

    return false;
}
