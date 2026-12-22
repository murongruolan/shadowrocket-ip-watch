# Shadowrocket 出口 IPv4 变化提醒 v1.1

每次有效探测拿到的 IPv4 跟上次不一样，就请求本地通知；换回旧 IP 也会提醒。第一次有效结果只建立基线；超时、HTTP 错误、无效 IP 不覆盖记录。脚本只查 [ipify 的 IPv4 接口](https://www.ipify.org/)，不需要账号、密钥或 HTTPS 解密。

## 用「配置 → 模块 → ＋」安装

1. 下载 [IP-Watch.srmodule](IP-Watch.srmodule) 的 **Raw 链接**（建议固定提交），把链接粘贴到小火箭「配置 → 模块 → ＋」。不要在这里粘贴 `.js`。模块已配置每 5 分钟运行，不用另建 cron。刚导入时探测默认关闭。
2. 全局路由选「配置」，在当前配置的规则里新增下面这一条，将策略选择为**固定家宽节点**，不要选自动切换组。放在可能先匹配这个域名的宽泛规则之前：

   ```ini
   DOMAIN,api.ipify.org,你的固定节点名
   ```

   这条规则会影响所有访问该域名的请求；模块不会自行更改你的分流，不含 MITM。
3. 点进模块「编辑参数」，将 **Enabled** 从 `false` 改为 `true`，保存并启用模块。iOS 设置允许小火箭发通知。若你的版本没有「编辑参数」，先保持未启用；可新建本地模块粘贴原文，并在脚本行把 `enabled={{{Enabled}}}` 改成 `enabled=true`，不要启用远程、本地两份。
4. 等第一次定时检查，确认请求记录中 `api.ipify.org` 确实走指定家宽节点，再锁屏 30–60 分钟看日志是否持续。第一次通常日志为 `BASELINE set silently`（有旧基线时也可能是 `UNCHANGED` 或 `CHANGED`）。`INCONCLUSIVE` 说明没有读到有效结果，不等于没变。

如果导入后没看到定时任务，可用当前版本的脚本编辑页手动创建 cron，填 [固定版本的脚本链接](https://raw.githubusercontent.com/murongruolan/shadowrocket-ip-watch/eb48fb8259a8bbf4c30f979db03da9f7be0e3ea8/ip-watch.js)、每 5 分钟、超时 20 秒、参数 `enabled=true&id=home`。在正确分流后再开，且与模块二选一。

## 升级和停用

先停掉同名旧任务。若曾为 v1.0 设置 `api4.ipify.org`、`ipv4.icanhazip.com` 的监控规则，替换为上述新域名规则。监测对象不变、同一小火箭存储可读且同一 `id` 时沿用旧基线。换线路请先禁用旧任务，使用新的 `id`，不要拿不同线路的读数互比。

停用模块/任务并删除专用域名规则即可停止监测。查询结果只代表 ipify 所见的 IPv4；两次检查之间的变化可能漏掉，iOS 锁屏调度和通知展示没有做过你的设备实测。
