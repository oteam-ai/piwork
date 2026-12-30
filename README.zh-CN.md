# piwork

基于 oteam 精简而来，用来快速搭建行业应用 Agent。

piwork 保留多用户对话、工作区与 bubblewrap 沙箱，去掉知识库、MCP、用量统计和终端。模型与技能由管理员在后台配置；普通用户可以按名称选择技能，但看不到技能详情。

## 源码启动

需要 Node.js >= 20 与 pnpm >= 9。Linux 上需要可用的 `bwrap`。

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm db:push
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

前端默认 `http://localhost:5080`，API 为 `5081`。第一个注册用户会成为管理员。

## 管理员配置

1. 在设置中配置模型供应商与 API Key。对话使用已启用的默认模型，界面不提供模型切换。
2. 在设置 → 技能中上传 `.zip` 技能包。安装后的技能对团队可见，并发布到全部 Agent。
3. 沙箱优先使用 `bwrap`。允许在宿主上直接运行工具，默认模式为 `auto`：沙箱不可用时回退到宿主并给出警告。

## 相对 oteam 的裁剪

- 去掉知识库、MCP、用量与配额、终端
- 去掉对话中的模型选择
- 技能改为管理员后台安装；普通用户只能选择名称
