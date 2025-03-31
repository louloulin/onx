import { MainChannels } from '@onlook/models/constants';
import type { UserMetadata } from '@onlook/models/settings';
import supabase from '@onlook/supabase/clients';
import { makeAutoObservable } from 'mobx';
import { invokeMainChannel } from '../utils';
import { hasOrganizationPermission, hasPermission } from './permissions';

export class AuthManager {
    authenticated = false;
    userMetadata: UserMetadata | null = null;
    isAuthEnabled = !!supabase && !!supabase.auth;

    constructor() {
        makeAutoObservable(this);

        // 开发模式下使用模拟用户数据
        if (process.env.NODE_ENV === 'development') {
            console.log('开发模式：使用模拟用户数据');
            this.authenticated = true;
            this.userMetadata = {
                id: 'dev-user-123',
                email: 'dev@example.com',
                name: '开发测试用户',
                avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4',
                role: 'admin',
                organizationId: 'dev-org-123',
                organizationRole: 'owner',
                permissions: ['*'], // 所有权限
            };
            return;
        }

        this.fetchUserMetadata();
        this.listenForAuthEvents();

        // Add Supabase auth state listener
        if (this.isAuthEnabled && supabase) {
            supabase.auth.onAuthStateChange((event, session) => {
                if (event === 'SIGNED_IN' && session) {
                    this.authenticated = true;
                    this.setUserMetadata(session.user);
                    this.fetchUserOrganizationData(session.user.id);
                } else if (event === 'SIGNED_OUT') {
                    this.authenticated = false;
                    this.userMetadata = null;
                }
            });
        }
    }

    async fetchUserMetadata() {
        if (this.isAuthEnabled && supabase) {
            const {
                data: { session },
            } = await supabase.auth.getSession();
            if (session) {
                this.authenticated = true;
                this.setUserMetadata(session.user);
                this.fetchUserOrganizationData(session.user.id);
            } else {
                // Fallback to electron IPC if no session in browser
                this.userMetadata = (await invokeMainChannel(
                    MainChannels.GET_USER_METADATA,
                )) as UserMetadata;

                const signedIn = (await invokeMainChannel(
                    MainChannels.IS_USER_SIGNED_IN,
                )) as boolean;
                if (this.userMetadata && signedIn) {
                    this.authenticated = true;
                }
            }
        } else {
            // Fallback to electron IPC if Supabase is not available
            this.userMetadata = (await invokeMainChannel(
                MainChannels.GET_USER_METADATA,
            )) as UserMetadata;

            const signedIn = (await invokeMainChannel(MainChannels.IS_USER_SIGNED_IN)) as boolean;
            if (this.userMetadata && signedIn) {
                this.authenticated = true;
            }
        }
    }

    async fetchUserOrganizationData(userId: string) {
        if (!this.isAuthEnabled || !supabase || !userId || !this.userMetadata) {
            return;
        }

        try {
            // 获取用户所属的组织及其角色
            const { data: orgData, error: orgError } = await supabase
                .from('users_on_organization')
                .select('organization_id, membership_role')
                .eq('user_id', userId)
                .limit(1)
                .single();

            if (orgError) {
                console.error('Error fetching user organization data:', orgError);
                return;
            }

            if (orgData) {
                this.userMetadata.organizationId = String(orgData.organization_id);
                this.userMetadata.organizationRole = orgData.membership_role as
                    | 'owner'
                    | 'write'
                    | 'read';
            }
        } catch (error) {
            console.error('Error in fetchUserOrganizationData:', error);
        }
    }

    setUserMetadata(user: any) {
        if (!user) {
            return;
        }

        // 基本用户信息
        this.userMetadata = {
            id: user.id,
            email: user.email,
            name: user.user_metadata?.full_name,
            avatarUrl: user.user_metadata?.avatar_url,
        };

        // 从用户元数据中获取角色和权限信息
        if (user.user_metadata) {
            if (user.user_metadata.role) {
                this.userMetadata.role = user.user_metadata.role;
            }

            if (user.user_metadata.permissions) {
                this.userMetadata.permissions = user.user_metadata.permissions;
            }
        }
    }

    listenForAuthEvents() {
        window.api.on(MainChannels.USER_SIGNED_IN, async (e, args) => {
            this.authenticated = true;
            this.fetchUserMetadata();
        });

        window.api.on(MainChannels.USER_SIGNED_OUT, async (e, args) => {
            this.authenticated = false;
            this.userMetadata = null;
        });
    }

    // 检查用户是否有特定权限
    hasPermission(permission: string): boolean {
        // 开发模式下跳过权限检查
        if (process.env.NODE_ENV === 'development') {
            return true;
        }
        return hasPermission(this.userMetadata, permission);
    }

    // 检查用户是否有特定组织角色
    hasOrganizationRole(role: 'owner' | 'write' | 'read'): boolean {
        // 开发模式下跳过角色检查
        if (process.env.NODE_ENV === 'development') {
            return true;
        }

        if (!this.authenticated || !this.userMetadata || !this.userMetadata.organizationId) {
            return false;
        }

        return hasOrganizationPermission(this.userMetadata, this.userMetadata.organizationId, role);
    }

    async signIn(provider: 'github' | 'google') {
        console.log(
            `开始${provider}登录流程，Supabase状态:`,
            this.isAuthEnabled ? '启用' : '未启用',
        );

        if (this.isAuthEnabled && supabase) {
            try {
                console.log(`使用Supabase OAuth进行${provider}登录`);
                const { data, error } = await supabase.auth.signInWithOAuth({
                    provider,
                    options: {
                        redirectTo: window.location.origin,
                        scopes: provider === 'github' ? 'user:email' : 'email profile',
                    },
                });

                if (error) {
                    console.error(`Supabase ${provider}登录错误:`, error);
                    throw error;
                }

                if (data) {
                    console.log(`Supabase OAuth返回数据:`, data);
                }
            } catch (error) {
                console.error(`Supabase ${provider}登录异常:`, error);
                throw error;
            }
        } else {
            // Fallback to electron IPC
            console.log(`使用Electron IPC进行${provider}登录`);
            try {
                await invokeMainChannel(MainChannels.SIGN_IN, { provider });
            } catch (error) {
                console.error(`Electron IPC ${provider}登录错误:`, error);
                throw error;
            }
        }
    }

    async signOut() {
        if (this.isAuthEnabled && supabase) {
            await supabase.auth.signOut();
            this.authenticated = false;
            this.userMetadata = null;
        } else {
            // Fallback to electron IPC
            await invokeMainChannel(MainChannels.SIGN_OUT);
        }
    }
}
