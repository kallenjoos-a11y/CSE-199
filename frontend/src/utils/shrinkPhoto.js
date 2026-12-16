// Shrinks a phone photo in the browser before it is sent to the schedule
// reader. A 12-megapixel photo is 3 to 12 MB; at 2,000 pixels on the long
// side it is a few hundred KB, which uploads faster, costs fewer tokens and
// is still sharp enough to read small print. Browsers that can open HEIC
// (Safari) convert iPhone photos to JPEG along the way.
//
// Anything that can't be opened as an image (a PDF, or HEIC in Chrome) is
// returned unchanged, and the usual file checks explain what to do.

export const MAX_PHOTO_SIDE = 2000
const JPEG_QUALITY = 0.85
// Small photos are left alone: re-encoding them gains nothing.
const SMALL_PHOTO_BYTES = 1_500_000

// The size that fits within maxSide on the long side, keeping the shape.
export function fitWithin(width, height, maxSide = MAX_PHOTO_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

const isHeic = (file) => /\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type)

export function needsShrinking(file, width, height) {
  return isHeic(file) || Math.max(width, height) > MAX_PHOTO_SIDE || file.size > SMALL_PHOTO_BYTES
}

async function openImage(file) {
  // createImageBitmap also applies the photo's rotation (EXIF orientation).
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // Fall through to an <img>, which some browsers decode more formats with.
    }
  }
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return null
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function shrinkPhoto(file) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return file

  const image = await openImage(file)
  if (!image) return file
  const width = image.width ?? image.naturalWidth
  const height = image.height ?? image.naturalHeight
  if (!width || !height || !needsShrinking(file, width, height)) return file

  const size = fitWithin(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) return file
  context.drawImage(image, 0, 0, size.width, size.height)
  image.close?.()

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
  if (!blob) return file
  const name = file.name.replace(/\.[^.]+$/, '') + '.jpg'
  return new File([blob], name, { type: 'image/jpeg' })
}
