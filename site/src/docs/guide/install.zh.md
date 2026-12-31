---
title: 安装 Imbo，接上编程工具
nav: 安装与登录
tab: 安装并连接 Claude Code 和 Codex — Imbo
description: 在 Mac 上登录 Imbo，连接 Claude Code 或 Codex，再用同一邮箱登录手机。也可以在 Windows 和 Linux 上用命令行安装。
updated: 2026-12-31
---

先在运行编程工具的电脑上装好 Imbo，再用手机查看这台电脑上的会话。

## 1. 在 Mac 上安装

[下载 Mac 版 Imbo](/zh/download)，解压后把 Imbo 拖进**应用程序**，再打开它。Mac 需要配备 Apple 芯片，系统为 macOS 12 或更新版本。

Windows、Linux 用户和习惯用终端的人可以直接看[命令行安装方法](#install-from-the-command-line)。

## 2. 登录 Imbo

输入邮箱，点**继续**，再填入邮件里的验证码。第一次用这个邮箱登录时，Imbo 会自动创建账号。如果手机上已经登录过，点**扫码登录**，用手机上的 Imbo 扫码。

![Mac 登录页可以填写邮箱，也可以选择扫码登录](shot:sign-in)

## 3. 选择要连接的工具

在**连接这台 Mac** 页面上，打开要用的工具旁的开关。同一个工具有多个配置文件夹时，每个文件夹单列一项。展开**涉及文件**，检查 Imbo 会改哪些文件。

![连接列表下方展开了各工具的配置文件和插件清单](shot:files)

点右下角的连接按钮。按钮上的数字随选择变化，图里是**连接 5 个**。等每一项显示**已连接**或**重启后生效**，再点**继续设置**。

![Imbo 逐个连接五个工具，Cursor 提示重启后生效](shot:connect)

Claude Code 需要 2.1.248 或更新版本，Codex 需要 0.149.0 或更新版本。[官网首页](/zh/#tools)列出了所有支持的工具。

## 4. 重开已有的会话

把连接前就开着的会话关掉再打开一次，Imbo 才能在里面收发消息。如果 ChatGPT 正开着，也要退出再打开一次。

## 5. 选好这台 Mac 的设置

按需要打开下面三项，再点**完成**。以后可以在**设置**里改。

- 打开**允许手机新建会话**，就能[用手机在这台 Mac 上开会话](/zh/docs/start-from-phone)。
- 打开**消息提醒**，有提问或有人提到你时才会收到通知。
- 想让 Imbo 在你登录 Mac 后自动收信，就选**开机后台启动**。

![本机设置里已打开消息提醒和开机后台启动，手机新建会话仍关闭](shot:prefs)

## 6. 登录手机 App

在自己的 Mac 上看到**安装手机 App** 时，用手机扫屏幕上的二维码，或在手机上打开[下载页](/zh/download)。

- iPhone 通过 TestFlight 安装，需要 iOS 16.4 或更新版本。
- 安卓手机下载并安装 APK，需要 64 位设备和 Android 9 或更新版本。

打开 Imbo，点**邮箱登录**，用和电脑上一样的邮箱登录。想以后再装就点**暂不**，之后在**设置** → **电脑** → **安装手机 App** 里还能找到二维码。

![Mac 上显示了手机安装二维码和暂不安装的选项](shot:get-phone)

## 7. 查看会话

在 Mac 上点**自行浏览**，从左侧**会话**里选一个项目。带蓝色气泡的会话正在忙。

![设置完成后，左侧按项目列出这台 Mac 上的 13 个会话](shot:ready)

## 怎么用命令行安装？

### macOS 和 Linux

在终端运行下面的命令。Mac 上装过桌面端就已经有命令行了。

```sh
curl -fsSL https://imbo.dev/install | sh
```

### Windows 预览版

在 PowerShell 里运行下面的命令，或从[下载页](/zh/download)获取桌面端安装包。两种方式目前都支持 Claude Code、Codex 和 Antigravity 的 App。

```powershell
irm https://imbo.dev/install.ps1 | iex
```

桌面端安装包还没签名，Windows 会发出警告。Windows 11 开着**智能应用控制**时，两种方式都可能被拦下。

### 登录并选择工具

安装命令会自动运行 `imbo setup`。输入邮箱验证码登录后，Imbo 会启动后台服务，再让你勾选要连接的工具。连接后重开已有的会话。

以后要接别的工具，再运行一次。

```sh
imbo setup
```

如果同一个工具有多个配置文件夹，默认只接当前终端用的那个。要全部接上，运行下面的命令。

```sh
imbo setup --all-folders
```

### Linux 服务器和 WSL 2

在 Linux 服务器上运行一次下面的命令，让 Imbo 在你退出登录后保持在线。否则，退出最后一个登录会话约 10 秒后，Imbo 就会离线。

```sh
sudo loginctl enable-linger $USER
```

在 WSL 2 里用上面的 Linux 命令安装，再到 **WSL Settings** 打开 **Keep WSL running**。否则，关掉最后一个窗口约 15 秒后，WSL 会关闭，Imbo 也会离线。
