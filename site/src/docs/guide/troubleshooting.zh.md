---
title: 排查会话离线、消息发送和安装问题
nav: 常见问题
tab: 排查 Claude Code 和 Codex 会话离线与手机审批问题 — Imbo
description: 按提示排查会话离线、消息发不出去、手机收不到审批或开不了会话等问题，也可以查各系统的安装、更新和卸载方法。
updated: 2026-12-31
---

先对照屏幕上的提示试一遍表里的办法，问题还在就点相应的症状看详细步骤。

## 先试什么？

| 看到什么 | 先试什么 |
| --- | --- |
| [会话离线，无法收信](#sessions-offline) | 连接工具，重开会话。 |
| [无法连接电脑](#computer-unreachable) | 唤醒电脑，检查网络。 |
| [请在电脑上处理](#action-needed-on-computer) | 到提示里的那台电脑上操作。 |
| [消息没发出去](#messages-queued-or-failed) | 小钟表示还在排队，出现**重发**再手动发。 |
| [手机开不了会话](#mobile-session-wont-start) | 检查电脑上的开关、文件夹和工具版本。 |
| [手机没有审批卡片](#no-approval-card) | 打开 App，核对工具和启动参数。 |
| [Linux 或 WSL 掉线](#linux-or-wsl-goes-offline) | 检查退出登录或关窗后系统是否还在运行。 |
| [Windows 装不上](#windows-installation-fails) | 查看**智能应用控制**是否开启。 |

## 会话离线，无法收信

点提示旁的**连接**，确认正在用的工具已经接上，再关掉会话重开一次。刚安装 Imbo 时，原本开着的会话可能还没读到新设置。如果用的是 ChatGPT 里的 Codex，退出并重开 ChatGPT。

![会话列表底部提示会话离线，右侧有连接按钮](shot:offline)

## 无法连接电脑

唤醒提示里那台电脑，确认它能上网。消息会排队等着，电脑重新连上就会送达。

![工作室 Mac mini 上次在线是 13:20，消息会在它上线后发出](shot:lost)

在那台电脑的终端里查看后台服务和连接状态。

```sh
imbo status
```

## 请在电脑上处理

回到卡片写明的电脑，按提示操作。图里需要在工作室 Mac mini 上重新登录 opencode，这一步只能在那台电脑上做。

![对话提示需要在工作室 Mac mini 重新登录 opencode](shot:stuck)

## 发送过快、消息排队或发送失败

消息旁边是小钟时，Imbo 会自动重试，不用再发一遍。如果出现红色的**重发**，先按提示处理，再点**重发**。图里的第一条要等 40 秒再重发，第二条还在排队。

![两条消息中，上一条提示发送过快并显示重发，下一条带小钟](shot:queued)

## 手机上新建会话失败

- 确认电脑醒着、连着网，手机和电脑登录了同一个账号。
- 在那台电脑的**设置** → **电脑**里打开**允许手机新建会话**。
- 试一个用过的文件夹。首次使用的文件夹需要[到电脑上批准](/zh/docs/start-from-phone#what-if-ive-never-used-the-folder-before)。
- 核对[支持的工具和版本](/zh/docs/start-from-phone#which-tools-can-i-start-from-my-phone)。Codex 从手机新建会话需要 0.156.0 或更新版本。

## 手机上没有审批卡片

打开 App 查看对应会话，安卓没有推送。如果已经在终端答过，手机上的卡片会收起。

[手机审批](/zh/docs/approve-from-phone)支持 Claude Code、Codex、GitHub Copilot CLI、opencode、DeepSeek Harness 和 Oh My Pi。其他工具要在终端批准。

用 `-c` 或 `--no-daemon` 启动的 Codex 只在终端请求批准。把需要的设置写进 `~/.codex/config.toml`，去掉这些参数后重开 Codex。

## Linux 或 WSL 过一会儿就离线

如果退出最后一个登录会话约 10 秒后 Imbo 就离线，在 Linux 服务器上运行一次下面的命令。

```sh
sudo loginctl enable-linger $USER
```

WSL 2 里请用 [Linux 安装命令](/zh/docs/install#macos-and-linux)，再到 **WSL Settings** 打开 **Keep WSL running**。否则，关掉最后一个窗口约 15 秒后，WSL 会关闭，Imbo 也会离线。

## Windows 装不上

检查 Windows 11 的**智能应用控制**是否开启。开启时，桌面端和命令行预览版都可能被拦截。桌面端安装包还没签名，Windows 也会为此显示警告。

## 怎么更新或卸载？

### 更新

Mac 和 Windows 桌面端会自动更新。单独安装的命令行用下面的命令更新，更新后重开已有的会话。

```sh
imbo update
```

早于 0.2.11 的版本要重新运行[安装命令](/zh/docs/install#install-from-the-command-line)。

### 卸载

Windows 上先关掉已打开的会话。要断开工具、停止后台服务并在这台电脑上退出登录，运行下面的命令。

```sh
imbo uninstall
```

终端会打印删除程序和 `~/.imbo` 的命令。确认不再需要本机文件后再执行，Imbo 账号会保留。

## 问题还没解决？

写信给 [support@imbo.dev](mailto:support@imbo.dev)，说明在哪一步看到了什么提示，附上下面这条命令的输出。发信前先读一遍，删去不想分享的内容。

```sh
imbo status
```
