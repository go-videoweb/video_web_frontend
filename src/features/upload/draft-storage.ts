import { config } from '@/lib/config'

/** 真实模式和演示模式分别按账号存储投稿恢复记录。 */
export const draftKey = (userId: string) => `vw.${config.demo ? 'demo.' : ''}upload.${userId}`

/** 存储被浏览器禁用时，仍保留已确认的服务端操作结果。 */
export function removeUploadDraft(userId: string) {
  try {
    localStorage.removeItem(draftKey(userId))
  } catch {
    // 浏览器可能限制本地存储访问。
  }
}
