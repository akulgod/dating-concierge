import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

type Sections = Record<string, Record<string, string>>

function parse(text: string): Sections {
  const out: Sections = {}
  let cur: Record<string, string> | null = null
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const header = /^\[([^\]]+)\]$/.exec(line)
    if (header) {
      cur = out[header[1]] ??= {}
      continue
    }
    if (!cur || line.startsWith('#')) continue
    const kv = /^([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line)
    if (kv) cur[kv[1]] = kv[2].trim()
  }
  return out
}

const cfg = parse(readFileSync(join(process.cwd(), 'supabase/config.toml'), 'utf8'))

describe('supabase auth config', () => {
  it('AT7: sign-up closed by the hook', () => {
    const h = cfg['auth.hook.before_user_created']
    expect(h?.enabled).toBe('true')
    expect(h?.uri).toBe('"pg-functions://postgres/public/hook_before_user_created"')
  })

  it('AT7: no other way in', () => {
    expect(cfg['auth'].enable_anonymous_sign_ins).toBe('false')
    expect(cfg['auth'].enable_manual_linking).toBe('false')
    expect(cfg['auth.sms'].enabled).toBe('false')
    for (const [name, s] of Object.entries(cfg)) {
      if (name.startsWith('auth.external.') && name !== 'auth.external.google') {
        expect(s.enabled, name).toBe('false')
      }
    }
    expect(cfg['auth.web3.solana'].enabled).toBe('false')
  })

  it('AT24: no email sending', () => {
    expect(cfg['auth.email.smtp']?.enabled).not.toBe('true')
    expect(cfg['auth.email'].enable_confirmations).toBe('false')
  })

  it('A12: minimum password length', () => {
    expect(cfg['auth'].minimum_password_length).toBe('12')
  })

  it('R40/R9: callback allowed', () => {
    expect(cfg['auth'].additional_redirect_urls).toContain('http://localhost:3000/account/google/callback')
  })

  it('AT27: no session time-box or inactivity timeout', () => {
    const s = cfg['auth.sessions']
    for (const k of ['timebox', 'inactivity_timeout']) {
      expect([undefined, '', '""', '"0"', '0']).toContain(s?.[k])
    }
  })

  it('R14: Google secret from env', () => {
    expect(cfg['auth.external.google']?.secret.startsWith('"env(')).toBe(true)
  })
})
