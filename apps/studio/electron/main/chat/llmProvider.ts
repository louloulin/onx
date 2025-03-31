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
                        'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation';

                    // 构建请求体
                    const requestBody = {
                        model: model,
                        input: {
                            messages: options.messages.map((msg: CoreMessage) => ({
                                role: msg.role,
                                content: Array.isArray(msg.content)
                                    ? msg.content.map((part: any) => {
                                          if (part.type === 'text') {
                                              return { type: 'text', text: part.text };
                                          } else {
                                              // Qwen API可能需要不同的图像格式，这里假设使用base64
                                              return {
                                                  type: 'image',
                                                  image: part.image,
                                              };
                                          }
                                      })
                                    : msg.content,
                            })),
                        },
                        parameters: {
                            temperature: options.temperature || 0.7,
                            stream: options.stream ? true : false,
                        },
                    };

                    try {
                        if (options.stream) {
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

                            // 返回异步迭代器
                            const stream = {
                                async *[Symbol.asyncIterator]() {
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
                                            if (
                                                line.startsWith('data: ') &&
                                                line !== 'data: [DONE]'
                                            ) {
                                                try {
                                                    const data = JSON.parse(line.slice(6));

                                                    // 提取生成的文本
                                                    const content =
                                                        data.output?.text ||
                                                        data.choices?.[0]?.delta?.content ||
                                                        '';

                                                    if (content) {
                                                        yield {
                                                            type: 'text' as const,
                                                            text: content,
                                                        };
                                                    }
                                                } catch (e) {
                                                    console.error('Error parsing SSE message:', e);
                                                }
                                            }
                                        }
                                    }
                                },
                            };

                            return {
                                text: '',
                                stream,
                                finishReason: null,
                                usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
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

                            // 提取生成的文本
                            const generatedText =
                                data.output?.text || data.choices?.[0]?.message?.content || '';

                            return {
                                text: generatedText,
                                finishReason: data.choices?.[0]?.finish_reason || 'stop',
                                usage: {
                                    promptTokens: data.usage?.input_tokens || 0,
                                    completionTokens: data.usage?.output_tokens || 0,
                                    totalTokens:
                                        (data.usage?.input_tokens || 0) +
                                        (data.usage?.output_tokens || 0),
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
