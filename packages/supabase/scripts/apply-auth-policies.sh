#!/bin/bash

# 确保变量已设置
if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_KEY" ]; then
  echo "错误: 请设置 SUPABASE_URL 和 SUPABASE_KEY 环境变量"
  exit 1
fi

echo "应用 Supabase Row Level Security 策略..."

# 获取当前脚本的目录
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"

# 执行SQL文件
cat "$SCRIPT_DIR/../sql/auth_policies.sql" | curl -X POST \
  -H "apikey: $SUPABASE_KEY" \
  -H "Authorization: Bearer $SUPABASE_KEY" \
  -H "Content-Type: text/plain" \
  --data-binary @- \
  "$SUPABASE_URL/rest/v1/rpc/exec_sql"

# 检查执行结果
if [ $? -eq 0 ]; then
  echo "✅ 授权策略已成功应用到 Supabase 数据库"
else
  echo "❌ 应用授权策略失败"
  exit 1
fi

echo "创建默认用户角色..."

# 创建角色触发器SQL
cat <<EOF | curl -X POST \
  -H "apikey: $SUPABASE_KEY" \
  -H "Authorization: Bearer $SUPABASE_KEY" \
  -H "Content-Type: text/plain" \
  --data-binary @- \
  "$SUPABASE_URL/rest/v1/rpc/exec_sql"

-- 创建触发器函数，为新用户分配默认角色
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- 设置默认用户角色为'user'
  UPDATE auth.users
  SET raw_user_meta_data = jsonb_set(
    coalesce(raw_user_meta_data, '{}'::jsonb),
    '{role}',
    '"user"'
  )
  WHERE id = NEW.id;
  
  -- 返回新记录
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 删除触发器(如果存在)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 创建触发器
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
EOF

echo "设置完成! Supabase 授权系统现已配置完毕" 