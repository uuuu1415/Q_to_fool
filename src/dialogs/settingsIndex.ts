import type { SettingsPage } from '../contracts/desktop.ts'
import { settings } from './labels.ts'

function option(
  page: SettingsPage,
  title: string,
  keywords = '',
  fallback?: 'dbType' | 'local' | 'service',
) {
  return { page, title, keywords, fallback }
}

// 只索引静态描述，不读取用户输入。条件字段尚未显示时定位到对应的入口。
const options = {
  avatar: option('account', '头像', '图片 上传 随机 哈希 更换 移除 avatar'),
  name: option('account', '名字', '名称 姓名 用户名 昵称 个人资料 name'),
  expand: option('general', '展开左栏', '收起 折叠 侧边栏 导航 sidebar'),
  theme: option('general', '深色主题', '外观 浅色 暗色 黑暗 夜间 模式 配色 theme dark'),
  width: option('general', '左栏宽度', '侧边栏 导航 恢复默认 sidebar'),
  autoMistakes: option('general', '答错时自动加入错题本', '练习 错题 自动收录 mistakes'),
  groups: option('sidebar', '分类名称与顺序', '重命名 移除 排序 分组 侧边栏'),
  addGroup: option('sidebar', '添加分类', '新增 新建 分组 侧边栏'),
  resetGroups: option('sidebar', '恢复默认布局', '重置 侧边栏 分类'),
  local: option('database', '本地', '个人 直连'),
  service: option('database', '连接远程服务端', '登录 服务器'),
  serviceAddress: option('database', '服务端地址', '远程 服务器 URL', 'service'),
  serviceAccount: option('database', '服务端账号', '远程 登录 账户', 'service'),
  servicePassword: option('database', '服务端密码', '远程 登录', 'service'),
  dbType: option('database', '数据库类型', '本地 SQLite MySQL PostgreSQL pgsql 切换 连接', 'local'),
  host: option('database', '主机', '地址 host', 'dbType'),
  port: option('database', '端口', 'port', 'dbType'),
  dbName: option('database', '数据库名', '库名 database', 'dbType'),
  username: option('database', '数据库账号', '用户名 username', 'dbType'),
  password: option('database', '数据库密码', 'password', 'dbType'),
  remember: option('database', '记住密码', '凭据管理器 保存密码', 'dbType'),
  testConnection: option('database', '测试连接', '连接测试', 'dbType'),
  esc: option('keys', '关闭浮窗或聊天', 'esc escape'),
  send: option('keys', '发送消息', 'enter 回车'),
  newline: option('keys', '换行', 'shift enter 回车'),
  find: option('keys', '搜索设置', 'ctrl f 查找'),
  api: option('agent', '接口类型', '协议 Chat Completions OpenAI Responses API'),
  base: option('agent', 'API 地址', '服务商 端点 base url endpoint OpenAI'),
  model: option('agent', '模型', '模型名称 model'),
  key: option('agent', 'API Key', '密钥 令牌 凭据 移除 apikey token'),
  tools: option('agent', '允许模型提议操作', '工具 确认 tools'),
  testAgent: option('agent', '保存并测试', '连接测试 保存配置'),
}

export type SettingId = keyof typeof options
export function settingTarget(id: SettingId) {
  return { 'data-setting': id }
}

const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s/g, '')
const index = (Object.keys(options) as SettingId[]).map((id) => {
  const item = options[id]
  const title = normalize(item.title)
  const terms = [settings[item.page], item.title, ...item.keywords.split(' '), id]
    .map(normalize)
    .join(' ')
  return { id, ...item, terms, name: title }
})
export type SettingMatch = (typeof index)[number]

export function searchSettings(query: string) {
  const words = query.trim().split(/\s+/).map(normalize)
  if (!words[0]) return []
  const exact = words.join('')
  function score(item: SettingMatch) {
    if (item.name === exact) return 0
    if (item.name.startsWith(exact)) return 1
    if (item.name.includes(exact)) return 2
    return 3
  }
  return index
    .filter((item) => words.every((word) => item.terms.includes(word)))
    .sort((a, b) => score(a) - score(b))
}

export function locateSetting(container: HTMLElement, match: SettingMatch) {
  let id: SettingId | undefined = match.id
  while (id) {
    const target = container.querySelector<HTMLElement>('[data-setting="' + id + '"]')
    if (target) return target
    id = options[id].fallback
  }
  return null
}
