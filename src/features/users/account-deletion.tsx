import { Link } from '@tanstack/react-router'
import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/states'
import { deleteAccount, type DeletionOutcome } from '@/features/auth/delete-account'
import { session } from '@/features/auth/session'
import { errorMessage } from '@/lib/api/client'
import { config } from '@/lib/config'

const copy: Record<DeletionOutcome, { title: string; description: string }> = {
  completed: {
    title: '账号已注销',
    description: '账号和关联数据已处理完成。',
  },
  scheduled: {
    title: '已安排后台重试',
    description: '账号已进入注销流程，关联数据仍待清理。可以离开此页面。',
  },
  'not-scheduled': {
    title: '注销尚未完成',
    description: '账号已进入注销流程，后台重试未确认。如需确认结果，请联系网站管理人员。',
  },
  failed: {
    title: '注销需要人工处理',
    description: '账号清理未完成，请联系网站管理人员。',
  },
  'session-unavailable': {
    title: '当前会话不可用',
    description: '当前会话已结束，无法确认本次注销结果。',
  },
  unknown: {
    title: '暂无法确认注销结果',
    description: '请求可能已到达服务器。请先确认账号状态，避免重复提交。',
  },
}

/** 设置页在会话结束之后继续展示本次注销结果。 */
export function AccountDeletionResult({ outcome }: { outcome: DeletionOutcome }) {
  return (
    <div role="status">
      <EmptyState
        {...copy[outcome]}
        action={
          <Button asChild variant="outline">
            <Link to="/" search={{ category: config.categories[0] || '科技', page: 1 }}>
              返回首页
            </Link>
          </Button>
        }
      />
    </div>
  )
}

/** 先确认后提交，提交期间拦截重复操作。密码不进入查询缓存。 */
export function AccountDeletionSettings({
  onResult,
}: {
  onResult: (outcome: DeletionOutcome) => void
}) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const password = fields.get('password')
    if (typeof password !== 'string' || !password || !fields.has('confirm')) return
    form.reset()
    submitting.current = true
    setPending(true)
    setError('')
    const generation = session.generation()
    try {
      const outcome = await deleteAccount(password)
      if (!session.get() || session.generation() === generation) onResult(outcome)
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <section className="settings-section">
      <h2>注销账号</h2>
      <p className="mb-4 text-sm text-muted-foreground">注销后将无法使用此账号，操作不可撤销。</p>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        注销账号
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (submitting.current) return
          setError('')
          setOpen(next)
        }}
        title="确认注销账号"
        description="注销会删除你的账号、发布的视频及相关数据。你在其他视频下的评论可能保留。"
      >
        <form className="form-stack mt-4" onSubmit={submit}>
          <label>
            当前密码
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={pending}
            />
          </label>
          <div className="account-deletion-confirm flex items-center gap-2">
            <input
              id="deletion-confirm"
              name="confirm"
              type="checkbox"
              required
              disabled={pending}
            />
            <label htmlFor="deletion-confirm">我确认注销账号，了解此操作不可撤销</label>
          </div>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setError('')
                setOpen(false)
              }}
            >
              取消
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? '正在提交…' : '确认注销'}
            </Button>
          </div>
        </form>
      </Dialog>
    </section>
  )
}
