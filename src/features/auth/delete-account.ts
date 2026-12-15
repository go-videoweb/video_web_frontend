import { z } from 'zod'
import { ApiError, request } from '@/lib/api/client'
import { ErrorCode } from '@/lib/api/error-codes'
import type { components } from '@/lib/api/generated'
import { removeUploadDraft } from '@/features/upload/draft-storage'
import { session } from './session'

type DeleteAccountRequest = components['schemas']['gateway.api.v1.user.id.DeleteAccountRequest']
const success = z.object({ statusCode: z.literal(200) })

/** 仅用网关已确认的信息区分注销结果。 */
export type DeletionOutcome =
  'completed' | 'scheduled' | 'not-scheduled' | 'failed' | 'session-unavailable' | 'unknown'

function classifyFailure(error: unknown): DeletionOutcome {
  if (!(error instanceof ApiError)) return 'unknown'
  if (error.authentication) return 'session-unavailable'
  if (error.code === ErrorCode.AccountDeletionFailed) return 'failed'
  if (error.metadata.account_deleting === 'true') {
    if (
      error.code === ErrorCode.AccountDeletionRetryScheduled &&
      error.metadata.retry_scheduled === 'true'
    )
      return 'scheduled'
    return 'not-scheduled'
  }
  return 'unknown'
}

/** 密码只随当前请求发送。前置拒绝可重新确认，未知结果交给界面处理。 */
export async function deleteAccount(password: string): Promise<DeletionOutcome> {
  const identity = session.get()
  if (!identity) return 'session-unavailable'
  const generation = session.generation()
  let outcome: DeletionOutcome
  try {
    const body: DeleteAccountRequest = { password }
    const response = await request('/user/account/delete', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(60_000),
    })
    outcome = success.safeParse(response).success ? 'completed' : 'unknown'
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.code === ErrorCode.UserPasswordError ||
        error.code === ErrorCode.UserPasswordEmpty ||
        error.code === ErrorCode.AccountDeletionConflict)
    )
      throw error
    outcome = classifyFailure(error)
  }
  if (outcome === 'completed') removeUploadDraft(identity.userId)
  if (outcome !== 'unknown' && session.generation() === generation) session.set(null)
  return outcome
}
