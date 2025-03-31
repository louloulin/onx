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
        return hasPermission(this.userMetadata, permission);
    }

    // 检查用户是否有特定组织角色
    hasOrganizationRole(role: 'owner' | 'write' | 'read'): boolean {
        if (!this.authenticated || !this.userMetadata || !this.userMetadata.organizationId) {
            return false;
        }

        return hasOrganizationPermission(this.userMetadata, this.userMetadata.organizationId, role);
    }

    async signIn(provider: 'github' | 'google') {
        if (this.isAuthEnabled && supabase) {
            await supabase.auth.signInWithOAuth({
                provider,
                options: {
                    redirectTo: window.location.origin,
                },
            });
        } else {
            // Fallback to electron IPC
            await invokeMainChannel(MainChannels.SIGN_IN, { provider });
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
