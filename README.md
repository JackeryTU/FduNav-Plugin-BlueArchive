# 蔚蓝校园 UI

蔚蓝档案风格的 FduNav 整窗主题，提供底部导航、浅蓝设置面板和点击光效。

## 安装

在设置 → 插件 → 安装插件 → 从压缩包安装中选择 package.zip，核对权限后启用并点击「使用整窗界面」。可在插件管理中点击「恢复默认界面」。插件复用宿主业务页面，需要账号、邮件、聊天、插件管理等权限，完整列表见 plugin.json。请仅安装可信来源的包。

## 构建与校验

使用 Node 24、Python 3 和 PowerShell。将本项目与 [FduNav-Desktop](https://github.com/CPJiNan/FduNav-Desktop) 放在同一父目录，宿主测试版本为 da0a099896dc5b92ed1383811c59a75700052b71。在宿主目录运行 npm ci --ignore-scripts，再回到本目录执行以下命令。

~~~powershell
npm run build
python -m zipfile -c package.zip (Get-ChildItem dist).FullName
node scripts/verify.mjs
~~~

校验脚本调用宿主的解压、清单解析和入口检查代码。dist 可直接从文件夹安装。预览使用模拟服务，离线提示来自测试数据。

## 来源与许可

采用 AGPL-3.0-only。2026-12-13 基于 [RhineLabUI](https://github.com/CPJiNan/FduNav-Plugin-RhineLabUI/tree/0d21841af891eefc65006c94960cb83e55541c20) 的服务桥接、窗口、设置和页面路由改编，移除三维档案架，重写导航和样式。构建时引入 FduNav-Desktop 的 React 组件及 SDK。

视觉资源来自 [ba-frontend-style](https://github.com/Tommhy0/ba-frontend-style) v3.3.3。头图由用户提供。点击效果使用 CialloKing/ba-click-fx 1.3.9。许可见 public 下的 style-license.txt、logo-license.txt 和 vendor/ba-click-fx 内的声明。


