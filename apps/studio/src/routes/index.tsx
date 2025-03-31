import { useAuthManager, useProjectsManager, useRouteManager } from '@/components/Context';
import { Route } from '@/lib/routes';
import { observer } from 'mobx-react-lite';
import { ProjectEditor } from './editor';
import { Projects } from './projects';
import { SignIn } from './signin';

// 开发模式下是否跳过登录
const DEV_SKIP_AUTH = true;

export const Routes = observer(() => {
    const routeManager = useRouteManager();
    const authManager = useAuthManager();
    const projectsManager = useProjectsManager();

    // 在开发环境中自动设置认证状态
    if (process.env.NODE_ENV === 'development' && DEV_SKIP_AUTH) {
        authManager.authenticated = true;

        // 如果还没有项目，直接进入项目列表页面
        if (!projectsManager.project) {
            routeManager.route = Route.PROJECTS;
        } else {
            routeManager.route = Route.EDITOR;
        }
    } else if (!authManager.authenticated && authManager.isAuthEnabled) {
        routeManager.route = Route.SIGN_IN;
    } else if (projectsManager.project) {
        routeManager.route = Route.EDITOR;
    } else {
        routeManager.route = Route.PROJECTS;
    }

    switch (routeManager.route) {
        case Route.EDITOR:
            return <ProjectEditor />;
        case Route.SIGN_IN:
            return <SignIn />;
        case Route.PROJECTS:
            return <Projects />;
        default:
            return <div>404: Unknown route</div>;
    }
});
