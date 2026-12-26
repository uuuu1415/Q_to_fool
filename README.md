# Q_to_fool

面向个人学习的 Windows 桌面应用。已接入 SQLite 学习记录、结构化作品、二分查找分项判定与历史回放。当前仅提供 Rust 用例，桌面窗口暂时留空。旧客户端和旧数据库不接入本项目。

[开发进度](docs/progress.md) · [工程结构](docs/architecture.md) · [开发路线](docs/roadmap.md) · [研究目录](docs/README.md) · [协作规范](AGENTS.md)

## 本地开发

在 Windows 上准备 Rust stable MSVC 工具链、Visual Studio C++ 构建工具、Windows SDK、WebView2、Node.js 22.12+ 和 npm。在仓库根目录运行 `npm ci` 安装前端依赖。首次构建需获取 Cargo 依赖。

| 命令 | 用途 |
| --- | --- |
| `npm run dev:desktop` | 打开 Tauri 开发窗口，自动启动 Vite |
| `npm run dev` | 仅启动前端预览，地址为 http://127.0.0.1:1420 |
| `npm run build:web` | 严格类型检查并生成 `dist/` |
| `npm run test:core` | 只运行学习内核测试，不启动 Tauri |
| `npm run test:rust` | 测试两个 Rust 库，不打开窗口 |
| `npm run build:debug` | 构建调试版 `src-tauri/target/debug/q-to-fool.exe` |
| `npm run build` | 构建发布版 `src-tauri/target/release/q-to-fool.exe`，不生成安装包 |

只改内核时无需安装前端依赖，可直接运行 `cargo test --locked --manifest-path src-tauri/Cargo.toml -p learning-core`。依赖已缓存时可加 `--offline`。修改 Rust 后使用 `cargo fmt --manifest-path src-tauri/Cargo.toml --all` 格式化。

Windows 学习库位于 `%LOCALAPPDATA%\com.uuuu1415.qtofool.learning\learning.sqlite3`。运行 `npm run test:rust` 使用独立临时库，不向本机学习库写入样例。

应用版本以 [Cargo.toml](src-tauri/Cargo.toml) 的宿主包为准。构建目录不提交。协议见 [MIT](LICENSE)。
