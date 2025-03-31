import { useAuthManager, useUserManager } from '@/components/Context';
import { Dunes } from '@/components/ui/dunes';
import { invokeMainChannel } from '@/lib/utils';
import { MainChannels } from '@onlook/models/constants';
import { Alert, AlertDescription, AlertTitle } from '@onlook/ui/alert';
import { Button } from '@onlook/ui/button';
import { Icons } from '@onlook/ui/icons';
import { cn } from '@onlook/ui/utils';
import { checkAuthSession } from '@onlook/supabase/clients';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

enum SignInMethod {
    GITHUB = 'github',
    GOOGLE = 'google',
}

export const SignIn = observer(() => {
    const { t } = useTranslation();
    const authManager = useAuthManager();
    const userManager = useUserManager();
    const [lastSignInMethod, setLastSignInMethod] = useState<SignInMethod | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [loginError, setLoginError] = useState<string | null>(null);
    const [authStatus, setAuthStatus] = useState<string>('正在检查认证状态...');
    const [debugInfo, setDebugInfo] = useState<string>('');

    useEffect(() => {
        // 页面加载时检查认证状态
        const checkAuth = async () => {
            try {
                const session = await checkAuthSession();
                setAuthStatus(session ? '已通过Supabase认证' : '未认证');
                setDebugInfo(
                    `Supabase状态: ${authManager.isAuthEnabled ? '启用' : '未启用'}, 会话: ${session ? '存在' : '不存在'}`,
                );
                console.log('认证状态检查:', authStatus);
            } catch (error) {
                console.error('认证状态检查失败:', error);
                setAuthStatus('认证状态检查失败');
                setDebugInfo(`错误: ${error instanceof Error ? error.message : String(error)}`);
            }
        };

        checkAuth();
    }, []);

    useEffect(() => {
        if (userManager.settings && userManager.settings.settings?.signInMethod) {
            setLastSignInMethod(userManager.settings.settings.signInMethod as SignInMethod);
        }
    }, [authManager.authenticated]);

    useEffect(() => {
        // 如果已经认证，重置加载状态
        if (authManager.authenticated) {
            setIsLoading(false);
            setAuthStatus('已认证');
            console.log('用户已认证:', authManager.userMetadata);
        }
    }, [authManager.authenticated]);

    const handleLogin = async (method: SignInMethod) => {
        setIsLoading(true);
        setLoginError(null);
        setAuthStatus(`正在使用${method}登录...`);
        console.log(`开始${method}登录流程`);

        try {
            console.log(`调用authManager.signIn(${method})`);
            await authManager.signIn(method);
            console.log(`${method}登录API调用成功`);
            userManager.settings.update({ signInMethod: method });
            setAuthStatus('登录请求已发送，等待回调...');
        } catch (error) {
            console.error('登录失败:', error);
            setLoginError(`登录失败: ${error instanceof Error ? error.message : String(error)}`);
            setAuthStatus('登录失败');
            setIsLoading(false);
        }
    };

    function openExternalLink(url: string) {
        invokeMainChannel(MainChannels.OPEN_EXTERNAL_WINDOW, url);
    }

    return (
        <div className="flex h-[calc(100vh-2.5rem)]">
            <div className="flex flex-col justify-between w-full h-full max-w-xl p-16 space-y-8 overflow-auto">
                <div className="flex items-center space-x-2">
                    <Icons.OnlookTextLogo viewBox="0 0 139 17" />
                    {authManager.isAuthEnabled && (
                        <span className="text-xs font-medium bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full dark:bg-blue-900 dark:text-blue-200">
                            Supabase
                        </span>
                    )}
                </div>
                <div className="space-y-8">
                    <div className="space-y-2 uppercase rounded-full p-1 px-2 w-auto inline-block text-micro border-[0.5px] text-blue-400 border-blue-400">
                        <p>{t('welcome.alpha')}</p>
                    </div>
                    <div className="space-y-4">
                        <h1 className="text-title1 leading-tight">
                            {lastSignInMethod ? t('welcome.titleReturn') : t('welcome.title')}
                        </h1>
                        <p className="text-foreground-onlook text-regular">
                            {t('welcome.description')}
                        </p>
                        {authManager.isAuthEnabled ? (
                            <p className="text-foreground-onlook text-sm bg-green-50 dark:bg-green-950 p-2 rounded border border-green-200 dark:border-green-800">
                                使用Supabase进行安全授权，包括用户验证和权限管理
                            </p>
                        ) : (
                            <p className="text-foreground-onlook text-sm bg-yellow-50 dark:bg-yellow-950 p-2 rounded border border-yellow-200 dark:border-yellow-800">
                                Supabase未启用，将使用应用内授权
                            </p>
                        )}
                        <div className="text-foreground-onlook text-xs bg-gray-50 dark:bg-gray-900 p-2 rounded border border-gray-200 dark:border-gray-700">
                            <p>认证状态: {authStatus}</p>
                            {debugInfo && <p className="mt-1 font-mono">{debugInfo}</p>}
                            {authManager.userMetadata && (
                                <div className="mt-1">
                                    <p>用户ID: {authManager.userMetadata.id}</p>
                                    <p>邮箱: {authManager.userMetadata.email}</p>
                                </div>
                            )}
                        </div>
                    </div>
                    {loginError && (
                        <Alert variant="destructive">
                            <AlertTitle>登录失败</AlertTitle>
                            <AlertDescription>{loginError}</AlertDescription>
                        </Alert>
                    )}
                    <div className="space-x-2 flex flex-row">
                        <div className="flex flex-col items-center w-full">
                            <Button
                                variant="outline"
                                className={`w-full text-active text-small ${lastSignInMethod === SignInMethod.GITHUB ? 'bg-teal-100 dark:bg-teal-950 border-teal-300 dark:border-teal-700 text-teal-900 dark:text-teal-100 text-small hover:bg-teal-200/50 dark:hover:bg-teal-800 hover:border-teal-500/70 dark:hover:border-teal-500' : 'bg-background-onlook'}`}
                                onClick={() => handleLogin(SignInMethod.GITHUB)}
                                disabled={isLoading}
                            >
                                {isLoading && lastSignInMethod === SignInMethod.GITHUB ? (
                                    <Icons.Spinner className="w-4 h-4 mr-2 animate-spin" />
                                ) : (
                                    <Icons.GitHubLogo className="w-4 h-4 mr-2" />
                                )}{' '}
                                {t('welcome.login.github')}
                            </Button>
                            {lastSignInMethod === SignInMethod.GITHUB && (
                                <p className="text-teal-500 text-small mt-1">
                                    {t('welcome.login.lastUsed')}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-col items-center w-full">
                            <Button
                                variant="outline"
                                className={`w-full text-active text-small ${lastSignInMethod === SignInMethod.GOOGLE ? 'bg-teal-100 dark:bg-teal-950 border-teal-300 dark:border-teal-700 text-teal-900 dark:text-teal-100 text-small hover:bg-teal-200/50 dark:hover:bg-teal-800 hover:border-teal-500/70 dark:hover:border-teal-500' : 'bg-background-onlook'}`}
                                onClick={() => handleLogin(SignInMethod.GOOGLE)}
                                disabled={isLoading}
                            >
                                {isLoading && lastSignInMethod === SignInMethod.GOOGLE ? (
                                    <Icons.Spinner className="w-4 h-4 mr-2 animate-spin" />
                                ) : (
                                    <Icons.GoogleLogo
                                        viewBox="0 0 24 24"
                                        className="w-4 h-4 mr-2"
                                    />
                                )}{' '}
                                {t('welcome.login.google')}
                            </Button>
                            {lastSignInMethod === SignInMethod.GOOGLE && (
                                <p className="text-teal-500 text-small mt-1">
                                    {t('welcome.login.lastUsed')}
                                </p>
                            )}
                        </div>
                    </div>
                    <p className="text-small text-foreground-onlook">
                        {t('welcome.terms.agreement')}{' '}
                        <button
                            onClick={() => openExternalLink('https://onlook.com/privacy-policy')}
                            className="text-gray-300 hover:text-gray-50 underline transition-colors duration-200"
                        >
                            {t('welcome.terms.privacy')}
                        </button>{' '}
                        {t('welcome.terms.and')}{' '}
                        <button
                            onClick={() => openExternalLink('https://onlook.com/terms-of-service')}
                            className="text-gray-300 hover:text-gray-50 underline transition-colors duration-200"
                        >
                            {t('welcome.terms.tos')}
                        </button>
                    </p>
                </div>
                <div className="flex flex-row space-x-1 text-small text-gray-600">
                    <p>{t('welcome.version', { version: window.env.APP_VERSION })}</p>
                    {authManager.authenticated && (
                        <p className="ml-2 bg-green-100 text-green-800 px-2 py-0.5 rounded-full dark:bg-green-900 dark:text-green-200 text-xs">
                            已登录
                        </p>
                    )}
                </div>
            </div>
            <Dunes />
        </div>
    );
});
