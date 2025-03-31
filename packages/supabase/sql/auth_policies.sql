-- 为用户表启用RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- 用户只能查看和编辑自己的数据
CREATE POLICY "用户可以查看自己的数据" ON public.users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "用户可以更新自己的数据" ON public.users
  FOR UPDATE USING (auth.uid() = id);

-- 组织成员权限策略
ALTER TABLE public.users_on_organization ENABLE ROW LEVEL SECURITY;

-- 所有用户都可以查看组织成员
CREATE POLICY "所有用户可以查看组织成员" ON public.users_on_organization
  FOR SELECT USING (true);

-- 只有组织owner可以管理成员
CREATE POLICY "组织owner可以添加成员" ON public.users_on_organization
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users_on_organization
      WHERE 
        organization_id = NEW.organization_id AND 
        user_id = auth.uid() AND 
        membership_role = 'owner'
    )
  );

CREATE POLICY "组织owner可以更新成员" ON public.users_on_organization
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.users_on_organization
      WHERE 
        organization_id = OLD.organization_id AND 
        user_id = auth.uid() AND 
        membership_role = 'owner'
    )
  );

CREATE POLICY "组织owner可以删除成员" ON public.users_on_organization
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.users_on_organization
      WHERE 
        organization_id = OLD.organization_id AND 
        user_id = auth.uid() AND 
        membership_role = 'owner'
    )
  );

-- 组织表策略
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

-- 所有人都可以查看组织
CREATE POLICY "所有人可以查看组织" ON public.organizations
  FOR SELECT USING (true);

-- 只有组织owner可以修改组织
CREATE POLICY "组织owner可以修改组织" ON public.organizations
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.users_on_organization
      WHERE 
        organization_id = id AND 
        user_id = auth.uid() AND 
        membership_role = 'owner'
    )
  );

-- 任何已登录用户都可以创建组织
CREATE POLICY "已登录用户可以创建组织" ON public.organizations
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- 只有组织owner可以删除组织
CREATE POLICY "组织owner可以删除组织" ON public.organizations
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.users_on_organization
      WHERE 
        organization_id = id AND 
        user_id = auth.uid() AND 
        membership_role = 'owner'
    )
  );

-- 项目表策略
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- 用户可以查看自己的项目和组织项目
CREATE POLICY "用户可以查看自己的项目" ON public.projects
  FOR SELECT USING (
    created_by = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.users_on_organization
      WHERE 
        organization_id = projects.organization_id AND 
        user_id = auth.uid()
    )
  );

-- 用户可以更新自己的项目或有写权限的组织项目
CREATE POLICY "用户可以更新项目" ON public.projects
  FOR UPDATE USING (
    created_by = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.users_on_organization
      WHERE 
        organization_id = projects.organization_id AND 
        user_id = auth.uid() AND 
        membership_role IN ('owner', 'write')
    )
  );

-- 用户可以创建项目
CREATE POLICY "用户可以创建项目" ON public.projects
  FOR INSERT WITH CHECK (
    auth.role() = 'authenticated' AND (
      NEW.created_by = auth.uid() OR 
      (
        NEW.organization_id IS NOT NULL AND
        EXISTS (
          SELECT 1 FROM public.users_on_organization
          WHERE 
            organization_id = NEW.organization_id AND 
            user_id = auth.uid() AND 
            membership_role IN ('owner', 'write')
        )
      )
    )
  );

-- 用户可以删除自己的项目或组织项目(如果有权限)
CREATE POLICY "用户可以删除项目" ON public.projects
  FOR DELETE USING (
    created_by = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.users_on_organization
      WHERE 
        organization_id = projects.organization_id AND 
        user_id = auth.uid() AND 
        membership_role = 'owner'
    )
  ); 