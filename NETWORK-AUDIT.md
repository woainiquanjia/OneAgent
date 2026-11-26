# Aigant 外联检查（2026-11-09）
范围：D:\aigant 前端 src 与 backend/app 静态 HTTP(S) 字面量；D:\aigant* 可执行文件当前 TCP 连接采样。

- 源码确有外部地址：微信接口/CDN、模型提供商、GitHub、上游官网、cdn.evoflow.ai MCP 市场等。完整定位见 external-urls-audit.txt。
- 目前采样到的项目进程已建立连接均为 127.0.0.1。该采样不包含所有 WebView 子进程、瞬时请求、DNS/UDP 和代理转发，不能证明无外联。
- 本机无凭据 HEAD 连通性测试：github.com 200；api.openai.com 421；www.evovexai.com 403。后两项仅说明收到 HTTP 响应，不能说明 API 可用，更不代表模型调用已验证。
- 定制产品更新编排已隔离上游更新；仍需逐条核查直接更新调用、MCP 市场和遥测路径。
- 静态 URL 既可能是运行时请求，也可能是文档链接、样例或注释，不应一概视为上传行为。