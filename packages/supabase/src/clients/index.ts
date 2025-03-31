import { createClient } from '@supabase/supabase-js';

let supabase: ReturnType<typeof createClient> | undefined;

function getSupabaseClient(): ReturnType<typeof createClient> | undefined {
    if (supabase) return supabase;

    try {
        if (!import.meta.env.VITE_SUPABASE_API_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
            console.warn('Supabase环境变量未设置，以离线模式运行');
            throw new Error('Supabase environment variables not set, running in offline mode');
        }

        console.log(
            '正在初始化Supabase客户端:',
            import.meta.env.VITE_SUPABASE_API_URL ? '(URL已设置)' : '(URL未设置)',
            import.meta.env.VITE_SUPABASE_ANON_KEY ? '(KEY已设置)' : '(KEY未设置)',
        );

        // 增加选项配置，处理跨域问题并启用持久化会话
        supabase = createClient(
            import.meta.env.VITE_SUPABASE_API_URL,
            import.meta.env.VITE_SUPABASE_ANON_KEY,
            {
                auth: {
                    persistSession: true,
                    storageKey: 'onlook_auth_token',
                    autoRefreshToken: true,
                    detectSessionInUrl: true,
                    flowType: 'implicit',
                },
            },
        );

        console.log('Supabase客户端初始化成功');
        return supabase;
    } catch (error) {
        console.error('初始化Supabase时出错:', error);
        return undefined;
    }
}

// 立即初始化客户端并导出
const client = getSupabaseClient();

// 添加会话状态检查函数
export async function checkAuthSession() {
    if (!client) {
        console.error('无法检查会话状态: Supabase客户端未初始化');
        return null;
    }

    try {
        const { data, error } = await client.auth.getSession();
        if (error) {
            console.error('获取会话状态失败:', error);
            return null;
        }

        console.log('当前会话状态:', data.session ? '已登录' : '未登录');
        return data.session;
    } catch (err) {
        console.error('检查会话状态时出错:', err);
        return null;
    }
}

export default client;
