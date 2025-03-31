# Onlook API 参考

## IPC通信API

Onlook使用IPC通信在Electron的主进程和渲染进程之间传递消息。下面是主要的IPC通道和方法。

### 主进程处理器

以下是主进程中注册的主要IPC处理器：

#### 认证相关

```typescript
// 登录
ipcMain.handle(MainChannels.SIGN_IN, (e: Electron.IpcMainInvokeEvent, args) => {
    signIn(args.provider);
});

// 登出
ipcMain.handle(MainChannels.SIGN_OUT, (e: Electron.IpcMainInvokeEvent) => {
    signOut();
});

// 获取用户元数据
ipcMain.handle(MainChannels.GET_USER_METADATA, (e: Electron.IpcMainInvokeEvent) => {
    return PersistentStorage.USER_METADATA.read();
});

// 检查用户是否已登录
ipcMain.handle(MainChannels.IS_USER_SIGNED_IN, async (e: Electron.IpcMainInvokeEvent) => {
    try {
        const tokens = await getRefreshedAuthTokens();
        return !!tokens;
    } catch (error) {
        console.log('User is not signed in or token refresh failed:', error);
        return false;
    }
});
```

#### 项目相关

```typescript
// 获取项目列表
ipcMain.handle(MainChannels.GET_PROJECTS, (e: Electron.IpcMainInvokeEvent) => {
    return PersistentStorage.PROJECTS.read();
});

// 更新项目
ipcMain.handle(MainChannels.UPDATE_PROJECTS, (e: Electron.IpcMainInvokeEvent, args: any) => {
    PersistentStorage.PROJECTS.update(args);
});

// 获取创建项目路径
ipcMain.handle(MainChannels.GET_CREATE_PROJECT_PATH, () => {
    return path.join(app.getPath('documents'), 'Onlook Projects');
});
```

#### 文件系统相关

```typescript
// 在资源管理器中打开
ipcMain.handle(MainChannels.OPEN_IN_EXPLORER, (e: Electron.IpcMainInvokeEvent, args: string) => {
    return shell.showItemInFolder(args);
});

// 打开外部窗口
ipcMain.handle(MainChannels.OPEN_EXTERNAL_WINDOW, (e: Electron.IpcMainInvokeEvent, args: string) => {
    return shell.openExternal(args);
});

// 删除文件夹
ipcMain.handle(MainChannels.DELETE_FOLDER, (e: Electron.IpcMainInvokeEvent, args: string) => {
    return shell.trashItem(args);
});
```

### 渲染进程API

以下是渲染进程中可用的主要API方法：

#### 认证API

```typescript
// AuthManager类中的方法
async signIn(provider: 'github' | 'google'): Promise<void>
async signOut(): Promise<void>
hasPermission(permission: string): boolean
hasOrganizationRole(role: 'owner' | 'write' | 'read'): boolean
```

#### 项目管理API

```typescript
// ProjectsManager类中的方法
createProject(name: string, url: string, folderPath: string, commands: object): Project
updateProject(newProject: Project): void
deleteProject(project: Project, deleteProjectFolder?: boolean): void
```

#### 编辑器API

```typescript
// EditorEngine类中的方法
openFile(filePath: string): Promise<void>
saveFile(filePath: string, content: string): Promise<void>
formatCode(code: string, language: string): Promise<string>
```

## Supabase集成API

Onlook使用Supabase作为后端服务，以下是主要的Supabase API接口：

### 认证API

```typescript
// 使用OAuth登录
const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
        redirectTo: redirectUrl,
        scopes: provider === 'github' ? 'user:email' : 'email profile',
    },
});

// 设置会话
const { data, error } = await supabase.auth.setSession({
    access_token: authTokens.accessToken,
    refresh_token: authTokens.refreshToken,
});

// 登出
await supabase.auth.signOut();
```

### 数据存储API

```typescript
// 获取用户项目
const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('user_id', userId);

// 更新项目
const { data, error } = await supabase
    .from('projects')
    .update({ name, description })
    .eq('id', projectId);
```

## 状态管理API

Onlook使用MobX进行状态管理，以下是主要的Store和API：

### AuthManager

```typescript
class AuthManager {
    authenticated: boolean;
    userMetadata: UserMetadata | null;
    isAuthEnabled: boolean;
    
    // 方法
    async fetchUserMetadata(): Promise<void>
    setUserMetadata(user: any): void
    hasPermission(permission: string): boolean
}
```

### ProjectsManager

```typescript
class ProjectsManager {
    projectsTab: ProjectTabs;
    _project: Project | null;
    _projects: Project[];
    
    // 方法
    createProject(name: string, url: string, folderPath: string, commands: object): Project
    updateProject(newProject: Project): void
    deleteProject(project: Project, deleteProjectFolder?: boolean): void
}
```

### RouteManager

```typescript
class RouteManager {
    route: Route;
    
    // 方法
    navigate(route: Route): void
}
```

## 插件API

Onlook提供插件API用于扩展功能：

```typescript
interface Plugin {
    id: string;
    name: string;
    version: string;
    activate(context: PluginContext): void;
    deactivate?(): void;
}

interface PluginContext {
    subscriptions: Disposable[];
    editorEngine: EditorEngine;
    projectsManager: ProjectsManager;
    commands: CommandRegistry;
}
```

## 工具和实用函数API

```typescript
// 调用主进程方法
async function invokeMainChannel(channel: string, ...args: any[]): Promise<any>

// 发送分析事件
function sendAnalytics(event: string, data?: Record<string, any>): void

// 文件操作
async function readFileContent(path: string): Promise<string>
async function writeFileContent(path: string, content: string): Promise<void>
``` 