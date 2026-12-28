import { describe, expect, it } from 'vitest'
import { parseColor, parseFloats } from '../../src/utils/parsing.js'

describe('parseFloats', () => {
  it('returns an empty array when the input contains no numbers', () => {
    expect(parseFloats('')).toEqual([])
  })

  it('parses comma-, whitespace-, and sign-separated numbers', () => {
    expect(parseFloats('10, 20 30-40+50')).toEqual([10, 20, 30, -40, 50])
  })

  it('parses integers, decimal forms, and scientific notation', () => {
    expect(parseFloats('1.5 .25 2. 1e3 -2.5E-2 +4e+1')).toEqual([1.5, 0.25, 2, 1000, -0.025, 40])
  })

  it('has linear runtime complexity', { timeout: 100 }, () => {
    expect(parseFloats('1'.repeat(10000) + '!')).to.toHaveLength(1)
  })
})

describe('parseColor', () => {
  it('parses color(srgb r g b) with numeric channels', () => {
    const red = parseColor('color(srgb 1 0 0)', null)
    expect(red.ok).toBe(true)
    expect([red.r, red.g, red.b]).toEqual([255, 0, 0])
    expect(red.a).toBeUndefined()

    const mid = parseColor('color(srgb 0.2 0.4 0.6)', null)
    expect(mid.ok).toBe(true)
    expect([mid.r, mid.g, mid.b]).toEqual([51, 102, 153])
    expect(mid.a).toBeUndefined()
  })

  it('parses color(srgb ...) with percentage, mixed, and scientific notation channels', () => {
    const pct = parseColor('color(srgb 100% 50% 0%)', null)
    expect(pct.ok).toBe(true)
    expect([pct.r, pct.g, pct.b]).toEqual([255, 128, 0])

    const mixed = parseColor('color(srgb 1 50% 5e-1)', null)
    expect(mixed.ok).toBe(true)
    expect([mixed.r, mixed.g, mixed.b]).toEqual([255, 128, 128])
  })

  it('parses color(srgb ...) with optional alpha and clamps out-of-range values', () => {
    const alphaNum = parseColor('color(srgb 1 0 0 / 0.5)', null)
    expect(alphaNum.ok).toBe(true)
    expect([alphaNum.r, alphaNum.g, alphaNum.b, alphaNum.a]).toEqual([255, 0, 0, 0.5])

    const alphaPct = parseColor('color(srgb 1 0 0/50%)', null)
    expect(alphaPct.ok).toBe(true)
    expect([alphaPct.r, alphaPct.g, alphaPct.b, alphaPct.a]).toEqual([255, 0, 0, 0.5])

    const clamped = parseColor('color(srgb -0.2 1.5 0 / 1.5)', null)
    expect(clamped.ok).toBe(true)
    expect([clamped.r, clamped.g, clamped.b, clamped.a]).toEqual([0, 255, 0, 1])

    const clampedAlphaLow = parseColor('color(srgb 0 0 1 / -0.5)', null)
    expect(clampedAlphaLow.ok).toBe(true)
    expect([clampedAlphaLow.r, clampedAlphaLow.g, clampedAlphaLow.b, clampedAlphaLow.a]).toEqual([
      0, 0, 255, 0
    ])
  })

  it('handles none keyword, case-insensitivity, and surrounding whitespace', () => {
    const withNone = parseColor('color(srgb none 0.5 none / none)', null)
    expect(withNone.ok).toBe(true)
    expect([withNone.r, withNone.g, withNone.b, withNone.a]).toEqual([0, 128, 0, 0])

    const spaced = parseColor('  COLOR( SRGB  1  0  0 )  ', null)
    expect(spaced.ok).toBe(true)
    expect([spaced.r, spaced.g, spaced.b]).toEqual([255, 0, 0])
    expect(spaced.a).toBeUndefined()
  })

  it('returns ok=false for malformed or unsupported color() expressions', () => {
    expect(parseColor('color(srgb 1 0)', null).ok).toBe(false)
    expect(parseColor('color(srgb 1 0 0 1)', null).ok).toBe(false)
    expect(parseColor('color(srgb 1 0 0 /)', null).ok).toBe(false)
    expect(parseColor('color(display-p3 1 0 0)', null).ok).toBe(false)
    expect(parseColor('color(srgb foo 0 0)', null).ok).toBe(false)
  })
})
