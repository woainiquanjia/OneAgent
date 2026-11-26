# OneAgnt 界面维护记录

## 本轮完成
- 恢复智能体入口；新增模型与账号、工具与连接器、消息渠道、维护日志直达菜单。
- 恢复前台终端执行在进程面板中的展示、退出码错误提示，避免与后台作业重复显示。
- 员工创建和派活弹窗支持 Esc；页面切换时清理遮罩与键盘监听。
- 帮助指南延迟打开前核对当前路由，避免覆盖其他模态表单；切换页面关闭旧指南。
- 工作流不再把正常横向排列误判为未初始化布局，保留节点坐标和视口。

## 已验证
- 12 个主要页面加载检查：任务、工作流、员工、智能体、自动化、知识库、资产、应用、模型、渠道、设置、日志。
- 6 个创建/配置入口独立打开检查，没有页面脚本异常；未向业务数据提交创建。
- 构建产物真实浏览器操作：员工弹窗 Esc 后遮罩数量为 0；切换路由后遮罩数量为 0。
- 42 项专项测试通过：进程状态、弹窗生命周期、工作流画布、语音唤醒。

## 尚不能视为全部通过
- 首次全量前端测试：1748 通过、91 失败，另有 18 个运行错误；不是全部真实产品缺陷。
- 已识别旧测试传入 ref 而实现接收 snapshot、测试清理函数未定义、模拟 HTTP 响应缺少方法、预期旧文案等情况，未为制造全绿而放宽断言。
- 流式消息顺序/去重、任务状态筛选、工具审批、语音队列等失败项仍需独立复现和核实。
- 本轮没有验证全部真实外部服务、账号权限、平台消息推送，也没有逐一执行所有可能有副作用的业务按钮。

测试日志：D:\aigant-build-tools\maintenance-targeted.log
首次全量日志：D:\aigant-build-tools\maintenance-tests.log
页面巡检记录：D:\aigant-build-tools\maintenance-pages.json

## 第二轮维护
- 任务状态筛选命中子任务时自动展开祖先，使筛选结果实际可见。
- 审批面板不再拦截 Tab 导航；在默认权限复选框按 Enter 不会误提交当前工具审批。
- 默认权限保存失败显示错误并恢复原选择，保存中提供状态提示。
- 对应 9 项测试通过。审批测试中的旧「本项目」文案按当前实际的「本会话」作用域更新。
- 对话相关剩余失败仍在核实；本轮没有更改消息流合并和权限默认值。

## 第三轮维护：工具结果保留
- 修复短工具结果被无条件清空的问题：8192 字符以内的结果直接保留，大结果继续按需加载。
- 恢复简短命令输出、失败原因和历史工具结果的显示，并保持累积输出合并。
- 12 项专项/相邻回归通过；原有历史结果、累积输出两项失败用例复核通过（共 14 项）。
- 其余全量失败与外部业务功能尚未全部核实，不能据此声明所有功能已修复。

## 最新全量验证（2026-11-14）
- 前端已配置测试：206 个文件，176 个通过、30 个失败；1851 项测试中 1764 通过、87 失败，另有 16 个运行错误。
- 账号退出、Codex 流式/推理、员工能力、本地语音及桌面标准输入输出后端专项：14 项通过。
- 修复员工创建加载期间切换页面仍弹出旧表单、连续点击重复加载弹窗；帮助面板替换时释放旧键盘监听。
- 本次新修复通过 JS 语法检查。尚未完成全部用户流程验收，不能宣称所有功能无缺失。
- 完整前端日志：D:\aigant-build-tools\full-verification-latest.log
- 后端日志：D:\aigant-build-tools\backend-verification-latest.log

## 语音队列修复（2026-11-14）
- 修复一两个字的最终回复被长度阈值过滤、文字可见但不播报的问题；字母和数字短回复同样保留，纯标点仍忽略。
- 明确 finalFlush 返回值为有新内容或已有待播内容，保留结束阶段重新启动播放的行为。
- 队列测试改用隔离的网络替身和暂停播放，避免测试请求真实语音接口；15 项专项测试全部通过。
- 测试日志：D:\aigant-build-tools\speech-queue-verification.log。未进行真人麦克风/扬声器验收，未重新执行全量测试，以上全量基线仍保留。

## 2026-11-17 — Skill picker recovery and shared palette
- User confirmed failure occurs in the workbench/chat skill button.
- Catalog retries transient transport failures, rejects malformed responses, and prevents stale forced requests from replacing newer results.
- Skill picker reloads when opened, exposes Refresh Skills, and displays errors separately from a genuinely empty list.
- Four targeted catalog checks passed: recovery, malformed response, concurrent request deduplication, and stale-response protection.
- Production browser fault injection: first skill GET deliberately aborted; picker recovered and rendered 86 skills; manual refresh issued a new request. The injected failure emitted a Failed to fetch page error; baseline run without injection recorded no page errors.
- Persisted dark theme and common graphite/ivory/amber tokens for routes, cards, forms and portals. Checked 12 navigation destinations plus the skill and tools dialogs for large visible white panels; none found in tested states.
- Build completed in 6m29s; 2336 files hash-verified into the desktop web-update directory.
- Screenshots: D:/aigant-build-tools/skills-recovery-final.png and D:/aigant-build-tools/theme-final-other-menus.png.
- This checks skill loading and theme states, not execution of every skill or all application functionality.


## 2026-11-18 UI and startup follow-up
Verified startup failure retains the opening screen and Retry recovers after restoring the skills endpoint. Manual help remains available; automatic full-page guides are disabled by default. Sidebar collapses to 64px and expands to 218px. Workbench hidden-role polling measured 0 calls over 16s versus 1 call while visible. Tested navigation has no horizontal overflow, including 1024px width; last menu item reachable. Knowledge palette now follows shared tokens. Removed duplicate workbench sidebar brand; brand still visible on other routes. Added finite panel entry and hover/press/state motion; reduced-motion check returns animation none. Fixed negative-margin clipping and send-button contrast (rgb32,33,33). Latest production screenshot D:/aigant-build-tools/workbench-motion-final.png. These are scoped UI checks, not exhaustive functional or native-window testing.
