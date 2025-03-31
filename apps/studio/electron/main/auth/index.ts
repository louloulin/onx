import { APP_SCHEMA, MainChannels } from '@onlook/models/constants';
import type { AuthTokens, UserMetadata } from '@onlook/models/settings';
import supabase from '@onlook/supabase/clients';
import type {
    AuthResponse,
    Session,
    Subscription,
    SupabaseClient,
    User,
} from '@supabase/supabase-js';
import { shell } from 'electron';
import { mainWindow } from '..';
import analytics, { sendAnalytics } from '../analytics';
import { PersistentStorage } from '../storage';

let isAutoRefreshEnabled = false;
let sessionSubscription: Subscription | undefined;

export async function startAuthAutoRefresh() {
    if (!supabase || isAutoRefreshEnabled) {
        return;
    }

    try {
        await supabase.auth.startAutoRefresh();
        isAutoRefreshEnabled = true;
        console.log('Started auto-refresh for auth session');
    } catch (error) {
        console.error('Failed to start auto-refresh:', error);
    }
}

export async function stopAuthAutoRefresh() {
    if (!supabase || !isAutoRefreshEnabled) {
        return;
    }

    try {
        if (mainWindow && !mainWindow.isDestroyed()) {
            await supabase.auth.stopAutoRefresh();
            isAutoRefreshEnabled = false;

            // 确保窗口未被销毁时才记录日志
            if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
                console.log('Stopped auto-refresh for auth session');
            }
        }
    } catch (error) {
        // 确保窗口未被销毁时才记录错误
        if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
            console.error('Failed to stop auto-refresh:', error);
        }
    }
}

export function setupAuthAutoRefresh() {
    if (!mainWindow || mainWindow.isDestroyed()) {
        return;
    }

    try {
        cleanupAuthAutoRefresh();
        mainWindow.on('focus', startAuthAutoRefresh);
        mainWindow.on('blur', stopAuthAutoRefresh);

        if (mainWindow.isFocused()) {
            startAuthAutoRefresh();
        }
    } catch (error) {
        if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
            console.error('Error setting up auth auto refresh:', error);
        }
    }
}

export function cleanupAuthAutoRefresh() {
    if (!mainWindow || mainWindow.isDestroyed()) {
        return;
    }

    try {
        mainWindow.removeListener('focus', startAuthAutoRefresh);
        mainWindow.removeListener('blur', stopAuthAutoRefresh);
        stopAuthAutoRefresh();
    } catch (error) {
        if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
            console.error('Error cleaning up auth auto refresh:', error);
        }
    }
}

export async function signIn(provider: 'github' | 'google') {
    if (!supabase) {
        throw new Error('No backend connected');
    }

    // Sign out any existing session
    await signOut();

    const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
            skipBrowserRedirect: true,
            redirectTo: APP_SCHEMA + '://auth',
        },
    });

    if (error) {
        console.error('Authentication error:', error);
        return;
    }

    shell.openExternal(data.url);
    sendAnalytics('sign in', { provider });
}

export async function handleAuthCallback(url: string) {
    if (!url.startsWith(APP_SCHEMA + '://auth')) {
        return;
    }

    if (!supabase) {
        throw new Error('No backend connected');
    }

    // Extract auth tokens from callback URL
    const authTokens = getTokenFromCallbackUrl(url);
    PersistentStorage.AUTH_TOKENS.replace(authTokens);

    // Set the session in Supabase
    const { data, error } = await supabase.auth.setSession({
        access_token: authTokens.accessToken,
        refresh_token: authTokens.refreshToken,
    });

    if (error) {
        console.error('Failed to set session:', error);
        throw error;
    }

    if (!data.user) {
        throw new Error('No user found');
    }

    const userMetadata = getUserMetadata(data.user);
    PersistentStorage.USER_METADATA.replace(userMetadata);

    analytics.identify(userMetadata);
    emitSignInEvent();
    listenForSessionChanges(supabase);
}

function emitSignInEvent() {
    mainWindow?.webContents.send(MainChannels.USER_SIGNED_IN);
}

function getTokenFromCallbackUrl(url: string): AuthTokens {
    const fragmentParams = new URLSearchParams(url.split('#')[1]);

    const accessToken = fragmentParams.get('access_token');
    const refreshToken = fragmentParams.get('refresh_token');
    const expiresAt = fragmentParams.get('expires_at');
    const expiresIn = fragmentParams.get('expires_in');
    const providerToken = fragmentParams.get('provider_token');
    const tokenType = fragmentParams.get('token_type');

    if (!accessToken || !refreshToken || !expiresAt || !expiresIn || !providerToken || !tokenType) {
        throw new Error('Invalid token');
    }

    return {
        accessToken,
        refreshToken,
        expiresAt,
        expiresIn,
        providerToken,
        tokenType,
    };
}

function getUserMetadata(user: User): UserMetadata {
    const userMetadata: UserMetadata = {
        id: user.id,
        email: user.email,
        name: user.user_metadata.full_name,
        avatarUrl: user.user_metadata.avatar_url,
    };

    // 添加角色和权限信息
    if (user.user_metadata.role) {
        userMetadata.role = user.user_metadata.role;
    }

    if (user.user_metadata.permissions) {
        userMetadata.permissions = user.user_metadata.permissions;
    }

    return userMetadata;
}

// Gets current session or attempts to refresh if expired
export async function getRefreshedAuthTokens(): Promise<AuthTokens> {
    if (!supabase) {
        throw new Error('No backend connected');
    }

    // Check if we have a current session
    const {
        data: { session: currentSession },
    } = await supabase.auth.getSession();

    if (currentSession) {
        const authTokens = getAuthTokensFromSession(currentSession);
        PersistentStorage.AUTH_TOKENS.replace(authTokens);
        return authTokens;
    }

    // Try to refresh with stored tokens
    const authTokens = PersistentStorage.AUTH_TOKENS.read();
    if (!authTokens) {
        throw new Error('No auth tokens found');
    }

    // Set the session with stored tokens to attempt refresh
    const {
        data: { session: refreshedSession },
        error,
    }: AuthResponse = await supabase.auth.setSession({
        access_token: authTokens.accessToken,
        refresh_token: authTokens.refreshToken,
    });

    if (error || !refreshedSession) {
        throw new Error('Failed to refresh session, you may need to sign in again. ' + error);
    }

    const refreshedAuthTokens = getAuthTokensFromSession(refreshedSession);

    // Save the refreshed auth tokens
    PersistentStorage.AUTH_TOKENS.replace(refreshedAuthTokens);
    return refreshedAuthTokens;
}

function getAuthTokensFromSession(session: Session): AuthTokens {
    const refreshedAuthTokens: AuthTokens = {
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
        expiresAt: session.expires_at?.toString() ?? '',
        expiresIn: session.expires_in.toString(),
        providerToken: session.provider_token ?? '',
        tokenType: session.token_type ?? '',
    };
    return refreshedAuthTokens;
}

export async function signOut() {
    sendAnalytics('sign out');
    analytics.signOut();

    if (supabase) {
        await supabase.auth.signOut();
    }

    PersistentStorage.USER_METADATA.clear();
    PersistentStorage.AUTH_TOKENS.clear();
    mainWindow?.webContents.send(MainChannels.USER_SIGNED_OUT);
    unsubscribeFromSessionChanges();
}

function listenForSessionChanges(supabase: SupabaseClient) {
    if (sessionSubscription) {
        console.log('Already listening for session changes');
        return;
    }

    const {
        data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session) {
            const authTokens = getAuthTokensFromSession(session);
            PersistentStorage.AUTH_TOKENS.replace(authTokens);
            emitSignInEvent();
        } else if (event === 'SIGNED_OUT') {
            PersistentStorage.AUTH_TOKENS.clear();
            PersistentStorage.USER_METADATA.clear();
            mainWindow?.webContents.send(MainChannels.USER_SIGNED_OUT);
        } else if (event === 'TOKEN_REFRESHED' && session) {
            const authTokens = getAuthTokensFromSession(session);
            PersistentStorage.AUTH_TOKENS.replace(authTokens);
        }
    });

    sessionSubscription = subscription;
}

function unsubscribeFromSessionChanges() {
    if (sessionSubscription) {
        sessionSubscription.unsubscribe();
        sessionSubscription = undefined;
    }
}
