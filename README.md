# GitHub-DSHOS-Linux-ISO-street

dsh OS Live ISO 构建工程（WorkBuddy 项目 `dsh-os-linux`）。

基于 Debian 12 (bookworm) 的最小可启动 Live ISO，内置 dsh OS 前端界面与本地桥接服务，
支持 BIOS + UEFI 双启动。构建由 GitHub Actions 在 Ubuntu 24.04 runner 上完成。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `build.sh` | 构建脚本：debootstrap rootfs → squashfs → 生成可启动 ISO |
| `inject_bridge.py` | 把桥接脚本注入前端页面 |
| `bridge/` | `dsh-bridge`（Python 本地桥接服务）与前端桥接 JS |
| `www/` | dsh OS 前端（index.html / css / js / icons） |
| `overlay/` | 覆盖进 rootfs 的系统文件（systemd 服务、autologin、kiosk 启动项） |
| `.github/workflows/build-iso.yml` | GitHub Actions：推送 main 或手动触发时构建 ISO 并上传 artifact |

## 构建流程（build.sh 八步）

1. 安装构建工具：debootstrap / squashfs-tools / xorriso / mtools / dosfstools / grub
2. `debootstrap` 生成最小 Debian 12 rootfs（含 Xorg、openbox、chromium、NetworkManager、bluetooth 等）
3. 配置 hostname、用户、locale，启用 `NetworkManager`、`bluetooth`、`dsh-bridge`、`getty@tty1`
4. 拷贝 dsh OS 前端、桥接与 overlay 覆盖层
5. 提取内核与 initrd
6. `mksquashfs` 生成 `filesystem.squashfs`
7. 准备 BIOS（isolinux）+ UEFI（GRUB）双启动链
8. `xorriso` 打包输出 `out/dsh-os-live.iso` 并生成 sha256

## 本地构建

需要 Ubuntu 24.04（或同系 Debian 发行版）+ sudo：

```bash
sudo bash build.sh
# 产物: out/dsh-os-live.iso  out/dsh-os-live.iso.sha256
```

## CI 构建

- 推送到 `main` 分支自动触发，或在 Actions 页面手动 `workflow_dispatch`
- 构建完成后在 Actions run 的 Artifacts 里下载 `dsh-os-live-iso`（保留 30 天）

## 默认登录

Live 系统自动以 `dsh` 用户登录 kiosk 会话（Xorg + openbox + chromium 全屏打开 `http://127.0.0.1:8765/`）。
root / dsh 的密码在构建时通过环境变量 `DSH_ROOT_PASSWORD` 设置；未设置时 `chpasswd` 保持
rootfs 默认（镜像不可免密登录，建议正式发布时务必设置）。

## 说明

- 仓库由 DSH 从 WorkBuddy 项目 `C:\Users\yhd67\WorkBuddy\2026-11-30-20-17-00\dsh-os-linux` 导入。
- 构建脚本中已移除硬编码密码，改为环境变量注入。

## 故障排查

若 Actions 的 `Build minimal bootable ISO` 步骤失败（build.sh 报 apt-get 安装失败）：

- 查看该 step 日志中失败的具体包（apt 输出通常带 `Unable to locate package` / `E:` 行）；
- 常见原因：`PKGS` 里包含不在 Debian bookworm main 中的软件包，或 debootstrap 的 `--include` 中有拼写错误。
- 修正 `build.sh` 的 `PKGS` 后推送到 main 即可重新触发构建，或在 Actions 页面手动 `Run workflow`。
