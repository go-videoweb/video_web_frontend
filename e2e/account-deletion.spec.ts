import { expect, test } from '@playwright/test'

for (const scenario of [
  { key: 'completed', title: '账号已注销' },
  { key: 'scheduled', title: '已安排后台重试' },
  { key: 'not-scheduled', title: '注销尚未完成' },
  { key: 'unknown', title: '暂无法确认注销结果' },
]) {
  test(`账号注销：${scenario.title}`, async ({ page }) => {
    await page.addInitScript((key) => {
      sessionStorage.setItem('vw.demo.deletionOutcome', key)
    }, scenario.key)
    await page.goto('/settings?mode=demo')
    await page.getByRole('button', { name: '账户安全' }).click()
    const requests: unknown[] = []
    page.on('request', (request) => {
      if (request.url().endsWith('/user/account/delete')) requests.push(request.postDataJSON())
    })

    await page.getByRole('button', { name: '注销账号', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '确认注销账号' })
    await dialog.getByLabel('当前密码').fill('demo-password')
    await dialog.getByRole('button', { name: '取消' }).click()
    await expect(dialog).toBeHidden()
    expect(requests).toEqual([])

    await page.getByRole('button', { name: '注销账号', exact: true }).click()
    await expect(dialog.getByLabel('当前密码')).toHaveValue('')
    await dialog.getByLabel('当前密码').fill('demo-password')
    await dialog.getByRole('button', { name: '确认注销' }).click()
    await expect(dialog.getByRole('checkbox')).toBeFocused()
    expect(requests).toEqual([])
    await dialog.getByRole('checkbox').check()
    await dialog.getByRole('button', { name: '确认注销' }).click()
    await expect(page.getByRole('heading', { name: scenario.title })).toBeVisible()
    expect(requests).toEqual([{ password: 'demo-password' }])
    expect(await page.evaluate(() => !!sessionStorage.getItem('vw.demo.session'))).toBe(
      scenario.key === 'unknown',
    )
  })
}
