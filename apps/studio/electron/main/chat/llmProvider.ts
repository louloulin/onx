import { createAnthropic } from '@ai-sdk/anthropic';
import type { StreamRequestType } from '@onlook/models/chat';
import { BASE_PROXY_ROUTE, FUNCTIONS_ROUTE, ProxyRoutes } from '@onlook/models/constants';
import { CLAUDE_MODELS, LLMProvider, QWEN_MODELS } from '@onlook/models/llm';
import { type CoreMessage, type LanguageModelV1, type LanguageModelV1CallOptions } from 'ai';
import { getRefreshedAuthTokens } from '../auth';
export interface OnlookPayload {
    requestType: StreamRequestType;
}

export async function initModel(
    provider: LLMProvider,
    model: CLAUDE_MODELS | QWEN_MODELS,
    payload: OnlookPayload,
): Promise<LanguageModelV1> {
    switch (provider) {
        case LLMProvider.ANTHROPIC:
            return await getAnthropicProvider(model as CLAUDE_MODELS, payload);
        case LLMProvider.QWEN:
            return await getQwenProvider(model as QWEN_MODELS, payload);
        default:
            throw new Error(`Unsupported provider: ${provider}`);
    }
}

async function getAnthropicProvider(
    model: CLAUDE_MODELS,
    payload: OnlookPayload,
): Promise<LanguageModelV1> {
    const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY;
    const proxyUrl = `${import.meta.env.VITE_SUPABASE_API_URL}${FUNCTIONS_ROUTE}${BASE_PROXY_ROUTE}${ProxyRoutes.ANTHROPIC}`;

    const config: {
        apiKey?: string;
        baseURL?: string;
        headers?: Record<string, string>;
    } = {};

    if (apiKey) {
        config.apiKey = apiKey;
    } else {
        const authTokens = await getRefreshedAuthTokens();
        if (!authTokens) {
            throw new Error('No auth tokens found');
        }
        config.apiKey = '';
        config.baseURL = proxyUrl;
        config.headers = {
            Authorization: `Bearer ${authTokens.accessToken}`,
            'X-Onlook-Request-Type': payload.requestType,
        };
    }

    const anthropic = createAnthropic(config);
    return anthropic(model, {
        cacheControl: true,
    });
}

async function getQwenProvider(
    model: QWEN_MODELS,
    payload: OnlookPayload,
): Promise<LanguageModelV1> {
    const apiKey = import.meta.env.VITE_QWEN_API_KEY;
    const proxyUrl = `${import.meta.env.VITE_SUPABASE_API_URL}${FUNCTIONS_ROUTE}${BASE_PROXY_ROUTE}${ProxyRoutes.QWEN}`;

    // 创建用于通过 AI SDK 与 Qwen API 通信的自定义适配器
    const createQwen = (config: {
        apiKey?: string;
        baseURL?: string;
        headers?: Record<string, string>;
    }) => {
        return (
            model: string,
            options?: { temperature?: number; cacheControl?: boolean },
        ): LanguageModelV1 => {
            return {
                doGenerate: async (options: LanguageModelV1CallOptions) => {
                    // 构建API请求头
                    const headers: Record<string, string> = {
                        'Content-Type': 'application/json',
                        ...(config.headers || {}),
                    };

                    if (config.apiKey) {
                        headers['Authorization'] = `Bearer ${config.apiKey}`;
                    }

                    // 构建API请求URL
                    const url =
                        config.baseURL ||
                        'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

                    // 构建请求体 - 使用兼容模式的OpenAI格式
                    const requestBody = {
                        model: model,
                        messages: options.inputs?.messages || [],
                        temperature: options.temperature || 0.7,
                        stream: !!options.streaming,
                    };

                    try {
                        if (options.streaming) {
                            // 处理流式响应
                            const response = await fetch(url, {
                                method: 'POST',
                                headers,
                                body: JSON.stringify(requestBody),
                            });

                            if (!response.ok) {
                                const errorText = await response.text();
                                throw new Error(`Qwen API error: ${response.status} ${errorText}`);
                            }

                            // 确保响应是可读流
                            if (!response.body) {
                                throw new Error('Qwen API response body is null');
                            }

                            const reader = response.body.getReader();
                            const decoder = new TextDecoder();

                            let fullContent = '';

                            // 处理流式数据
                            (async () => {
                                let buffer = '';

                                while (true) {
                                    const { done, value } = await reader.read();
                                    if (done) {
                                        break;
                                    }

                                    buffer += decoder.decode(value, { stream: true });

                                    // 处理SSE格式响应
                                    const lines = buffer.split('\n');
                                    buffer = lines.pop() || '';

                                    for (const line of lines) {
                                        if (line.startsWith('data: ') && line !== 'data: [DONE]') {
                                            try {
                                                const data = JSON.parse(line.slice(6));

                                                // 提取生成的文本 (兼容模式返回格式)
                                                const content =
                                                    data.choices?.[0]?.delta?.content || '';

                                                if (content && options.onTokenStream) {
                                                    fullContent += content;
                                                    options.onTokenStream({
                                                        type: 'text',
                                                        text: content,
                                                    });
                                                }
                                            } catch (e) {
                                                console.error('Error parsing SSE message:', e);
                                            }
                                        }
                                    }
                                }
                            })();

                            // 立即返回结果，实际内容通过回调提供
                            return {
                                text: '',
                                finishReason: 'stop',
                                usage: {
                                    promptTokens: 0,
                                    completionTokens: 0,
                                    totalTokens: 0,
                                },
                                rawCall: requestBody,
                            };
                        } else {
                            // 处理非流式响应
                            const response = await fetch(url, {
                                method: 'POST',
                                headers,
                                body: JSON.stringify(requestBody),
                            });

                            if (!response.ok) {
                                const errorText = await response.text();
                                throw new Error(`Qwen API error: ${response.status} ${errorText}`);
                            }

                            const data = await response.json();

                            // 提取生成的文本 (兼容模式返回格式)
                            const generatedText = data.choices?.[0]?.message?.content || '';

                            return {
                                text: generatedText,
                                finishReason: data.choices?.[0]?.finish_reason || 'stop',
                                usage: {
                                    promptTokens: data.usage?.prompt_tokens || 0,
                                    completionTokens: data.usage?.completion_tokens || 0,
                                    totalTokens: data.usage?.total_tokens || 0,
                                },
                                rawCall: requestBody,
                            };
                        }
                    } catch (error) {
                        console.error('Error calling Qwen API:', error);
                        throw error;
                    }
                },
            };
        };
    };

    const config: {
        apiKey?: string;
        baseURL?: string;
        headers?: Record<string, string>;
    } = {};

    if (apiKey) {
        config.apiKey = apiKey;
    } else {
        const authTokens = await getRefreshedAuthTokens();
        if (!authTokens) {
            throw new Error('No auth tokens found');
        }
        config.baseURL = proxyUrl;
        config.headers = {
            Authorization: `Bearer ${authTokens.accessToken}`,
            'X-Onlook-Request-Type': payload.requestType,
        };
    }

    const qwen = createQwen(config);
    return qwen(model, {
        temperature: 0.7,
        cacheControl: true,
    });
}
