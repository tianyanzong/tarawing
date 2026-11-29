# Tarawing 自动部署（192.168.0.99）

站点：`https://tarawing.loonger.com.au`

做法与同机的其他项目一致：服务器 crontab 每 2 分钟检查 `origin/main`，有新提交就
拉取、测试、构建、原子切换目录、重启 PM2、健康检查，失败自动回滚。

> 状态：**已在服务器上启用**（2026-11-28 起）。首次发布约 4 分钟（含安装依赖、
> 测试和构建）。

## 日常发布

```powershell
git push origin main
```

约几分钟后生效。切换并重启的瞬间站点可能短暂返回 502。
**推送到 `main` 就是发布到线上。**

## 服务器布局

| 项 | 值 |
|---|---|
| 构建仓库 | `/var/www/tarawing-auto`（公开仓库，HTTPS 克隆，无需 Deploy Key） |
| 线上目录 | `/var/www/tarawing`（`server/` 与 `client/`） |
| PM2 进程 | `tarawing-server`（3301）、`tarawing-client`（3300），均为 `npm start` |
| nginx | `/` → 3300，`/api/` → 3301；配置不随发布更新 |
| 健康检查 | `:3301/api/health`、`:3300/`、`:3300/api/health` |
| 日志 | `~/.pm2/logs/tarawing-auto-deploy.log` |
| 备份 | 最近 5 份 `/var/www/tarawing.backup-*` |

## 发布流程

1. `git fetch`；线上版本（`.deploy-version`）已是最新就退出。
2. `merge --ff-only`；锁文件变化或缺少 `node_modules` 时 `npm ci`。
3. 服务端测试与构建、前端单测与 `next build`。任一步失败，线上不动。
   服务器上不设置 `TEST_DATABASE_URL`，数据库集成测试会跳过；浏览器测试不在发布流程里。
   `next build` 会从 Google Fonts 下载字体，服务器连不上 `fonts.googleapis.com` 或
   `fonts.gstatic.com` 时构建失败，线上保持原版本。
4. 组装发布目录，**只复制**线上的 `server/.env`（以及 `client/.env*`），从不修改。
5. 原子切换、重启两个 PM2 进程、健康检查；失败则换回上一版并重启。

失败的提交记录在 `/var/www/tarawing.failed-version`，之后的定时任务会跳过它，
避免反复构建和重启。推送新提交即可继续；要重试同一提交，见下面的手动命令。

## 手动操作（在服务器上）

重试或立即发布：

```bash
cd /var/www/tarawing-auto && DEPLOY_FORCE=true node scripts/pm2-auto-deploy.mjs
```

看日志和当前版本：

```bash
tail -n 100 ~/.pm2/logs/tarawing-auto-deploy.log
cat /var/www/tarawing/.deploy-version
```

手动回滚（把时间戳换成要恢复的备份；先停掉定时任务，否则会再次发布 `main`）：

```bash
crontab -e   # 注释掉 tarawing-auto-deploy 那一行
mv /var/www/tarawing /var/www/tarawing.manual-$(date +%s)
mv /var/www/tarawing.backup-<时间戳> /var/www/tarawing
pm2 restart tarawing-server tarawing-client
```

回滚只换回代码。服务启动时执行的建表和数据迁移不会撤销，所以迁移必须能与旧代码并存。

## 重装

```bash
git clone https://github.com/tianyanzong/tarawing.git /var/www/tarawing-auto
cd /var/www/tarawing-auto
node scripts/pm2-auto-deploy.mjs          # 首次发布
node scripts/install-pm2-auto-deploy.mjs  # 写入 crontab（会先备份现有 crontab）
```

## 环境变量

`server/.env` 只存在于服务器上。`.env.example` 里的值是公开的占位值，
线上必须使用自己生成的 `JWT_SECRET`、`ADMIN_TOKEN`、`SETTINGS_ENCRYPTION_KEY`
和数据库密码。
