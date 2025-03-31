# 本地PostgreSQL开发环境设置

本文档介绍如何使用Docker设置本地PostgreSQL数据库，以便在开发环境中使用。

## 前提条件

- 安装 [Docker](https://www.docker.com/products/docker-desktop/)
- 安装 [Docker Compose](https://docs.docker.com/compose/install/)（通常Docker Desktop已包含）

## 启动本地PostgreSQL服务器

1. 在项目根目录中，运行以下命令启动PostgreSQL容器：

```bash
docker-compose up -d
```

这将会启动一个PostgreSQL 14服务器，在端口5432上可访问。

2. 验证容器是否正在运行：

```bash
docker ps
```

你应该能看到一个名为`onlook-postgres`的容器正在运行。

## 数据库连接信息

- **主机**: localhost
- **端口**: 5432
- **用户名**: postgres
- **密码**: postgres
- **数据库名**: onlook

## 连接到PostgreSQL数据库

### 使用命令行工具 (psql)

1. 通过Docker直接连接到容器内的PostgreSQL:

```bash
docker exec -it onlook-postgres psql -U postgres -d onlook
```

2. 如果本地已安装PostgreSQL客户端，可以使用:

```bash
psql -h localhost -p 5432 -U postgres -d onlook
```

系统会提示输入密码，输入`postgres`即可。

### 使用图形界面工具

#### pgAdmin

1. 下载并安装 [pgAdmin](https://www.pgadmin.org/download/)
2. 启动pgAdmin
3. 右键点击"Servers" > "Register" > "Server..."
4. 在"General"选项卡中，输入一个名称，如"Onlook Local"
5. 在"Connection"选项卡中，填写以下信息:
   - Host: localhost
   - Port: 5432
   - Maintenance database: postgres
   - Username: postgres
   - Password: postgres
6. 点击"Save"

#### DBeaver

1. 下载并安装 [DBeaver](https://dbeaver.io/download/)
2. 启动DBeaver
3. 点击"New Database Connection"
4. 选择PostgreSQL
5. 填写以下信息:
   - Host: localhost
   - Port: 5432
   - Database: onlook
   - Username: postgres
   - Password: postgres
6. 点击"Test Connection"确认连接成功
7. 点击"Finish"

### 使用VS Code扩展

1. 安装VS Code扩展 [PostgreSQL](https://marketplace.visualstudio.com/items?itemName=ckolkman.vscode-postgres)
2. 在VS Code左侧栏点击PostgreSQL图标
3. 点击"+"添加新连接
4. 填写连接信息:
   - Host: localhost
   - Port: 5432
   - User: postgres
   - Password: postgres
   - Database: onlook
5. 保存连接配置

## 配置应用程序使用本地数据库

项目已经配置为使用本地PostgreSQL数据库。配置在`apps/studio/.env`文件中：

```
VITE_SUPABASE_API_URL=http://localhost:54321
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0
```

## 初始化后端脚本

为了确保数据库结构一致并方便开发，建议创建初始化脚本。这些脚本可以自动创建表、索引、权限和初始数据。

### 创建初始化脚本目录

首先，创建一个专门存放数据库脚本的目录结构：

```bash
mkdir -p db/scripts/migrations
mkdir -p db/scripts/seeds
touch db/init.sh
chmod +x db/init.sh
```

### 编写数据库结构脚本

在`db/scripts/migrations`目录中创建数据库结构脚本，按版本号命名：

**db/scripts/migrations/001_create_tables.sql**:
```sql
-- 创建用户表
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 创建项目表
CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  user_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 添加索引
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
```

### 编写种子数据脚本

在`db/scripts/seeds`目录中创建用于填充初始数据的脚本：

**db/scripts/seeds/001_seed_users.sql**:
```sql
-- 插入初始用户数据
INSERT INTO users (name, email) VALUES 
('测试用户1', 'user1@example.com'),
('测试用户2', 'user2@example.com')
ON CONFLICT (email) DO NOTHING;
```

**db/scripts/seeds/002_seed_projects.sql**:
```sql
-- 插入初始项目数据
INSERT INTO projects (name, description, user_id)
SELECT '示例项目1', '这是一个用于测试的示例项目', id
FROM users WHERE email = 'user1@example.com'
ON CONFLICT DO NOTHING;

INSERT INTO projects (name, description, user_id)
SELECT '示例项目2', '另一个示例项目', id
FROM users WHERE email = 'user2@example.com'
ON CONFLICT DO NOTHING;
```

### 编写初始化脚本

创建一个主初始化脚本`db/init.sh`，用于自动运行所有迁移和种子脚本：

```bash
#!/bin/bash

# 数据库连接信息
DB_HOST="localhost"
DB_PORT="5432"
DB_USER="postgres"
DB_PASSWORD="postgres"
DB_NAME="onlook"

# 颜色输出
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # 无颜色

echo -e "${YELLOW}正在初始化数据库...${NC}"

# 确保数据库存在
echo -e "${YELLOW}确保数据库存在...${NC}"
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -tc "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'" | grep -q 1 || PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -c "CREATE DATABASE $DB_NAME"

# 应用迁移脚本
echo -e "${YELLOW}应用数据库迁移...${NC}"
for migration_file in $(ls db/scripts/migrations/*.sql | sort); do
  echo -e "${GREEN}执行迁移: ${migration_file}${NC}"
  PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f $migration_file
done

# 应用种子数据
echo -e "${YELLOW}填充初始数据...${NC}"
for seed_file in $(ls db/scripts/seeds/*.sql | sort); do
  echo -e "${GREEN}执行种子脚本: ${seed_file}${NC}"
  PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f $seed_file
done

echo -e "${GREEN}数据库初始化完成!${NC}"
```

### 执行初始化脚本

在项目根目录执行初始化脚本：

```bash
./db/init.sh
```

这将自动创建数据库结构并填充初始数据。

### 自动化初始化

为了方便开发，可以在`docker-compose.yml`中添加一个service来自动运行初始化脚本：

```yaml
services:
  # ... 现有的postgres服务配置 ...
  
  db-init:
    image: postgres:14
    depends_on:
      - postgres
    volumes:
      - ./db:/db
    working_dir: /db
    command: >
      bash -c "
        sleep 5 &&
        ./init.sh
      "
    environment:
      PGHOST: postgres
      PGPORT: 5432
      PGUSER: postgres
      PGPASSWORD: postgres
      PGDATABASE: onlook
```

然后运行：

```bash
docker-compose up -d db-init
```

### 数据库迁移管理

对于更复杂的项目，考虑使用专业的数据库迁移工具：

1. **Flyway**: Java-based数据库迁移工具
   ```bash
   # 安装Flyway CLI
   wget -qO- https://repo1.maven.org/maven2/org/flywaydb/flyway-commandline/8.2.0/flyway-commandline-8.2.0-linux-x64.tar.gz | tar xvz
   sudo ln -s `pwd`/flyway-8.2.0/flyway /usr/local/bin
   ```

2. **Liquibase**: 另一个流行的数据库变更管理工具
   ```bash
   # 安装Liquibase
   mkdir -p ~/liquibase
   cd ~/liquibase
   wget https://github.com/liquibase/liquibase/releases/download/v4.7.1/liquibase-4.7.1.tar.gz
   tar -xf liquibase-4.7.1.tar.gz
   sudo ln -s ~/liquibase/liquibase /usr/local/bin/
   ```

3. **Node-pg-migrate**: 基于Node.js的PostgreSQL迁移工具
   ```bash
   # 安装Node-pg-migrate
   npm install -g node-pg-migrate pg
   ```

## 设置本地Supabase环境（可选）

如果你需要完整的Supabase功能，你可以设置本地Supabase环境：

1. 安装Supabase CLI：

```bash
npm install -g supabase
```

2. 初始化本地Supabase项目：

```bash
supabase init
```

3. 启动本地Supabase服务：

```bash
supabase start
```

这将启动一个完整的Supabase堆栈，包括PostgreSQL、Auth、Storage等服务。Supabase会输出本地URL和密钥，你可以将它们更新到`.env`文件中。

## 数据库管理

### 创建数据库表结构

你可以连接到数据库后执行SQL脚本来创建表结构。例如：

```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

### 导入示例数据

可以使用以下方法导入示例数据：

1. 通过psql导入SQL文件：

```bash
docker exec -i onlook-postgres psql -U postgres -d onlook < path/to/your/data.sql
```

2. 或者在psql命令行中执行：

```sql
INSERT INTO users (name, email) VALUES 
('测试用户1', 'user1@example.com'),
('测试用户2', 'user2@example.com');
```

## 故障排除

### 数据库连接失败

如果遇到"No backend connected"错误，请确保：

1. 本地PostgreSQL容器正在运行（`docker ps`）
2. 环境变量设置正确（检查`.env`文件）
3. 如果使用本地Supabase，确保Supabase服务正在运行

### 常见连接问题

- **端口冲突**: 如果本地已有PostgreSQL服务占用5432端口，可修改`docker-compose.yml`中的端口映射，例如改为`"5433:5432"`
- **容器未启动**: 检查容器日志 `docker logs onlook-postgres`
- **权限问题**: 确保数据卷目录有正确的权限

### 重置数据库

如需重置数据库，可以运行：

```bash
docker-compose down -v
docker-compose up -d
```

这将删除现有数据并重新创建数据库。 