import { describe, expect, it } from 'vitest'
import { fitWithin, needsShrinking, shrinkPhoto } from './shrinkPhoto'

describe('shrinking photos before reading', () => {
  it('fits the long side within 2,000 pixels and keeps the shape', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2000, height: 1500 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1500, height: 2000 })
    expect(fitWithin(1200, 900)).toEqual({ width: 1200, height: 900 })
  })

  it('shrinks big or HEIC photos and leaves small ones alone', () => {
    expect(needsShrinking({ name: 'a.jpg', type: 'image/jpeg', size: 4_000_000 }, 4032, 3024)).toBe(true)
    expect(needsShrinking({ name: 'IMG_1.HEIC', type: '', size: 900_000 }, 1500, 1000)).toBe(true)
    expect(needsShrinking({ name: 'a.png', type: 'image/png', size: 300_000 }, 1200, 900)).toBe(false)
  })

  it('returns PDFs and files the browser cannot open unchanged', async () => {
    const pdf = new File(['%PDF'], 'heat-sheet.pdf', { type: 'application/pdf' })
    const unreadable = new File(['not an image'], 'photo.jpg', { type: 'image/jpeg' })

    expect(await shrinkPhoto(pdf)).toBe(pdf)
    expect(await shrinkPhoto(unreadable)).toBe(unreadable)
  })
})
