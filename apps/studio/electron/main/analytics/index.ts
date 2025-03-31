import { MainChannels } from '@onlook/models/constants';
import type { UserMetadata } from '@onlook/models/settings';
import { app, ipcMain } from 'electron';
import * as Mixpanel from 'mixpanel';
import { nanoid } from 'nanoid/non-secure';
import { PersistentStorage } from '../storage';

// 判断是否为开发环境
const isDev = process.env.NODE_ENV === 'development';

export function sendAnalytics(event: string, data?: Record<string, any>) {
    ipcMain.emit(MainChannels.SEND_ANALYTICS, '', { event, data });
}

// 开发环境下的模拟 Mixpanel 客户端
const mockMixpanelClient = {
    track: (event: string, data: any, callback?: () => void) => {
        console.log(`[DEV] Mixpanel track:`, event, data);
        if (callback) {
            callback();
        }
        return true;
    },
    alias: (userId: string, previousId: string) => {
        console.log(`[DEV] Mixpanel alias: ${userId} (previous: ${previousId})`);
        return true;
    },
    people: {
        set: (userId: string, properties: any) => {
            console.log(`[DEV] Mixpanel people.set for ${userId}:`, properties);
            return true;
        },
    },
};

class Analytics {
    private static instance: Analytics;
    private mixpanel: ReturnType<typeof Mixpanel.init> | any;
    private id: string | undefined;

    private constructor() {
        this.restoreSettings();
    }

    public static getInstance(): Analytics {
        if (!Analytics.instance) {
            Analytics.instance = new Analytics();
        }
        return Analytics.instance;
    }

    private restoreSettings() {
        const settings = PersistentStorage.USER_SETTINGS.read() || {};
        const enable = settings.enableAnalytics !== undefined ? settings.enableAnalytics : true;
        this.id = settings.id;
        if (!this.id) {
            this.id = nanoid();
            PersistentStorage.USER_SETTINGS.update({ enableAnalytics: enable, id: this.id });
        }

        if (enable) {
            this.enable();
        } else {
            this.disable();
        }
    }

    public toggleSetting(enable: boolean) {
        const settings = PersistentStorage.USER_SETTINGS.read() || {};
        if (settings.enableAnalytics === enable) {
            return;
        }

        if (enable) {
            this.enable();
            this.track('enable analytics');
        } else {
            this.track('disable analytics');
            this.disable();
        }
        PersistentStorage.USER_SETTINGS.update({ enableAnalytics: enable, id: this.id });
    }

    private enable() {
        // 开发环境使用模拟客户端
        if (isDev) {
            console.log('开发模式：使用模拟 Mixpanel 客户端');
            this.mixpanel = mockMixpanelClient;
            return;
        }

        try {
            this.mixpanel = Mixpanel.init(import.meta.env.VITE_MIXPANEL_TOKEN || '');
            const settings = PersistentStorage.USER_METADATA.read();
            if (settings) {
                this.identify(settings);
            }
        } catch (error) {
            console.warn('Error initializing Mixpanel:', error);
            console.warn('No Mixpanel client, analytics will not be collected');
        }
    }

    private disable() {
        this.mixpanel = undefined;
    }

    public track(event: string, data?: Record<string, any>, callback?: () => void) {
        if (this.mixpanel) {
            const eventData = {
                distinct_id: this.id,
                ...data,
            };
            this.mixpanel.track(event, eventData, callback);
        } else if (isDev) {
            console.log(`[DEV] Analytics disabled, would track: ${event}`, data);
        }
    }

    public trackError(message: string, data?: Record<string, any>) {
        this.track('error', {
            message,
            ...data,
        });
    }

    public identify(user: UserMetadata) {
        if (this.mixpanel && this.id) {
            if (user.id !== this.id) {
                this.mixpanel.alias(user.id, this.id);
                PersistentStorage.USER_SETTINGS.update({ id: user.id });
            }

            this.mixpanel.people.set(this.id, {
                $name: user.name,
                $email: user.email,
                $avatar: user.avatarUrl,
                platform: process.platform,
                version: app.getVersion(),
                architecture: process.arch,
                plan: user.plan,
            });
        } else if (isDev) {
            console.log(`[DEV] Analytics disabled, would identify user:`, user);
        }
    }

    public updateUserMetadata(user: Partial<UserMetadata>) {
        if (this.mixpanel && this.id) {
            this.mixpanel.people.set(this.id, {
                ...user,
            });
        } else if (isDev) {
            console.log(`[DEV] Analytics disabled, would update user metadata:`, user);
        }
    }

    public signOut() {
        PersistentStorage.USER_SETTINGS.update({ id: undefined });
    }
}

export default Analytics.getInstance();
