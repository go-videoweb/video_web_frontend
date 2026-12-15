import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ErrorCode } from '@/lib/api/error-codes'
import { draftKey } from '@/features/upload/draft-storage'
import { deleteAccount } from './delete-account'
import { session } from './session'

const user = { userId: '9007199254740993', accessToken: 'access', refreshToken: 'refresh' }
const draft = draftKey(user.userId)
const otherDraft = draftKey('42')

beforeEach(() => {
  session.set(user)
  localStorage.setItem(draft, '{}')
  localStorage.setItem(otherDraft, '{}')
})

afterEach(() => {
  session.set(null)
  localStorage.removeItem(draft)
  localStorage.removeItem(otherDraft)
  vi.unstubAllGlobals()
})

it('只发送当前密码，确认成功后清除会话和本账号的投稿恢复记录', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ statusCode: 200, msg: '成功' }))
  vi.stubGlobal('fetch', fetch)
  await expect(deleteAccount('current password')).resolves.toBe('completed')
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0]?.[0]).toBe('/api/v1/user/account/delete')
  const options = fetch.mock.calls[0]?.[1] as RequestInit
  expect(options.method).toBe('POST')
  expect(options.body).toBe(JSON.stringify({ password: 'current password' }))
  expect(new Headers(options.headers).get('Refresh-Token')).toBe('Bearer refresh')
  expect(session.get()).toBeNull()
  expect(localStorage.getItem(draft)).toBeNull()
  expect(localStorage.getItem(otherDraft)).toBe('{}')
})

it.each([
  [ErrorCode.AccountDeletionRetryScheduled, 'true', 'scheduled'],
  [ErrorCode.AccountDeletionRetryPublishFailed, 'false', 'not-scheduled'],
  [ErrorCode.AccountDeletionFailed, undefined, 'failed'],
])('注销未完成时使用 %s 的真实结果并结束会话', async (code, scheduled, outcome) => {
  const metadata = scheduled && { account_deleting: 'true', retry_scheduled: scheduled }
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json({ code, reason: 'ACCOUNT_DELETION', metadata })),
  )
  await expect(deleteAccount('password')).resolves.toBe(outcome)
  expect(session.get()).toBeNull()
  expect(localStorage.getItem(draft)).toBe('{}')
})

it.each([ErrorCode.UserPasswordError, ErrorCode.AccountDeletionConflict])(
  '前置拒绝 %s 保留会话，可重新确认',
  async (code) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ code, reason: 'REJECTED' })))
    await expect(deleteAccount('password')).rejects.toMatchObject({ code })
    expect(session.get()).toEqual(user)
  },
)

it.each(['network', 'invalid response'])('结果未知时不重发请求或清理会话 (%s)', async (kind) => {
  const fetch =
    kind === 'network'
      ? vi.fn().mockRejectedValue(new TypeError('network failed'))
      : vi.fn().mockResolvedValue(Response.json({}))
  vi.stubGlobal('fetch', fetch)
  await expect(deleteAccount('password')).resolves.toBe('unknown')
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(session.get()).toEqual(user)
  expect(localStorage.getItem(draft)).toBe('{}')
})

it('切换身份后，旧注销结果不会清理新会话', async () => {
  const next = { ...user, userId: '42' }
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async () => {
      session.set(next)
      return Response.json({
        code: ErrorCode.AccountDeletionRetryScheduled,
        reason: 'ACCOUNT_DELETION_RETRY_SCHEDULED',
        metadata: { account_deleting: 'true', retry_scheduled: 'true' },
      })
    }),
  )
  await expect(deleteAccount('password')).resolves.toBe('scheduled')
  expect(session.get()).toEqual(next)
})
