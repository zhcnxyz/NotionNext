import { siteConfig } from '@/lib/config'
import Head from 'next/head'
import { useCallback, useEffect, useRef, useState } from 'react'

const getTargetImageWidth = (width, maxWidth) => {
  const parsedWidth = Number(width)
  const parsedMaxWidth = Number(maxWidth)

  if (Number.isFinite(parsedWidth) && parsedWidth > 0) {
    return Number.isFinite(parsedMaxWidth) && parsedMaxWidth > 0
      ? Math.min(parsedWidth, parsedMaxWidth)
      : parsedWidth
  }

  return maxWidth
}

/**
 * 图片懒加载
 * @param {*} param0
 * @returns
 */
export default function LazyImage({
  priority,
  id,
  src,
  alt,
  fallbackSrc,
  placeholderSrc,
  className,
  width,
  height,
  title,
  onLoad,
  onClick,
  style,
  loading,
  responsiveSizes
}) {
  // 全宽封面图响应式规格：srcSet 与 preload 的 imageSrcSet 必须一致，
  // 否则预加载会下错规格造成双下载
  const responsiveSrcSet = responsiveSizes ? buildResponsiveSrcSet(src) : null
  const maxWidth = siteConfig('IMAGE_COMPRESS_WIDTH')
  const targetImageWidth = getTargetImageWidth(width, maxWidth)
  const defaultPlaceholderSrc = siteConfig('IMG_LAZY_LOAD_PLACEHOLDER')
  const imageRef = useRef(null)
  const [currentSrc, setCurrentSrc] = useState(
    priority && src
      ? adjustImgSize(src, targetImageWidth)
      : placeholderSrc || defaultPlaceholderSrc
  )
  const [imageLoaded, setImageLoaded] = useState(Boolean(priority && src))

  /**
   * 占位图加载成功
   */
  const handleThumbnailLoaded = () => {
    if (typeof onLoad === 'function') {
      // onLoad() // 触发传递的onLoad回调函数
    }
  }

  const handleImageError = useCallback(() => {
    if (imageRef.current) {
      // 优先回退 fallbackSrc，再尝试 placeholderSrc，最后 defaultPlaceholderSrc
      if (imageRef.current.src !== fallbackSrc && fallbackSrc) {
        imageRef.current.src = fallbackSrc
      } else if (imageRef.current.src !== placeholderSrc && placeholderSrc) {
        imageRef.current.src = placeholderSrc
      } else {
        imageRef.current.src = defaultPlaceholderSrc
      }
      setImageLoaded(true)
      imageRef.current.classList.remove('lazy-image-placeholder')
    }
  }, [defaultPlaceholderSrc, fallbackSrc, placeholderSrc])

  useEffect(() => {
    const adjustedImageSrc =
      adjustImgSize(src, targetImageWidth) || defaultPlaceholderSrc
    const imageElement = imageRef.current
    const handleImageLoaded = () => {
      if (typeof onLoad === 'function') {
        onLoad()
      }
      setImageLoaded(true)
      if (imageRef.current) {
        imageRef.current.classList.remove('lazy-image-placeholder')
      }
    }

    // 响应式封面由浏览器按 srcSet 选规格，不要再用 JS 预加载单规格图覆盖，
    // 否则会和 preload/srcSet 选中的规格重复下载
    if (priority && responsiveSrcSet) {
      setImageLoaded(true)
      return
    }

    // 如果是优先级图片，直接加载
    if (priority) {
      const img = new Image()
      img.src = adjustedImageSrc
      img.onload = () => {
        setCurrentSrc(adjustedImageSrc)
        handleImageLoaded(adjustedImageSrc)
      }
      img.onerror = handleImageError
      return
    }

    // 检查浏览器是否支持IntersectionObserver
    if (!window.IntersectionObserver) {
      // 降级处理：直接加载图片
      const img = new Image()
      img.src = adjustedImageSrc
      img.onload = () => {
        setCurrentSrc(adjustedImageSrc)
        handleImageLoaded(adjustedImageSrc)
      }
      img.onerror = handleImageError
      return
    }

    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            // 预加载图片
            const img = new Image()
            // 设置图片解码优先级
            if ('decoding' in img) {
              img.decoding = 'async'
            }
            img.src = adjustedImageSrc
            img.onload = () => {
              setCurrentSrc(adjustedImageSrc)
              handleImageLoaded(adjustedImageSrc)
            }
            img.onerror = handleImageError

            observer.unobserve(entry.target)
          }
        })
      },
      {
        rootMargin: siteConfig('LAZY_LOAD_THRESHOLD', '200px'),
        threshold: 0.1
      }
    )

    if (imageElement) {
      observer.observe(imageElement)
    }

    return () => {
      if (imageElement) {
        observer.unobserve(imageElement)
      }
    }
  }, [
    src,
    targetImageWidth,
    priority,
    responsiveSrcSet,
    defaultPlaceholderSrc,
    fallbackSrc,
    handleImageError,
    onLoad,
    placeholderSrc
  ])

  // 动态添加width、height和className属性，仅在它们为有效值时添加
  const imgProps = {
    ref: imageRef,
    src: currentSrc,
    'data-src': src, // 存储原始图片地址
    alt: alt || 'Lazy loaded image',
    onLoad: handleThumbnailLoaded,
    onError: handleImageError,
    className: `${className || ''}${imageLoaded ? '' : ' lazy-image-placeholder'}`,
    style: {
      aspectRatio: width && height ? `${width} / ${height}` : undefined,
      containIntrinsicSize: width || height ? undefined : '300px 200px',
      ...style
    },
    onClick,
    // 性能优化属性
    loading: priority ? 'eager' : loading || 'lazy',
    ...(responsiveSrcSet && {
      srcSet: responsiveSrcSet,
      sizes: responsiveSizes
    }),
    decoding: 'async',
    // 现代图片格式支持
    ...(siteConfig('WEBP_SUPPORT') && { 'data-webp': true }),
    ...(siteConfig('AVIF_SUPPORT') && { 'data-avif': true })
  }

  if (id) imgProps.id = id
  if (title) imgProps.title = title
  if (width) imgProps.width = width
  if (height) imgProps.height = height
  if (priority) imgProps.fetchpriority = 'high'

  if (!src) {
    return null
  }

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt={imgProps.alt} {...imgProps} />
      {/* 预加载 */}
      {priority && (
        <Head>
          <link
            rel='preload'
            as='image'
            href={
              responsiveSrcSet
                ? setImageWidthParam(src, 1080)
                : adjustImgSize(src, targetImageWidth)
            }
            {...(responsiveSrcSet && {
              imageSrcSet: responsiveSrcSet,
              imageSizes: responsiveSizes
            })}
            fetchpriority='high'
          />
        </Head>
      )}
    </>
  )
}

/**
 * 把 Notion 图片代理 URL 的 width 参数改成指定规格，只动 width，
 * 不碰 table/id/t 等签名参数
 */
const setImageWidthParam = (src, width) =>
  src.replace(/([?&]width=)\d+/, `$1${width}`)

/**
 * 全宽封面的响应式 srcSet。Notion 图片代理的 width 是规格档位而非实际像素：
 * 实测 width=640 返回 1024px（约 49KB）、width=1080 返回 1920px（约 154KB），
 * 描述符按实际像素写，浏览器按 sizes×DPR 选档才不会选错。
 * 原图规格不足 1080 时不生成，避免无谓放大请求。
 */
const buildResponsiveSrcSet = src => {
  const match = src?.match(/[?&]width=(\d+)/)
  if (!match || Number(match[1]) < 1080) {
    return null
  }
  return [
    [640, 1024],
    [1080, 1920]
  ]
    .map(
      ([width, actualWidth]) =>
        `${setImageWidthParam(src, width)} ${actualWidth}w`
    )
    .join(', ')
}

/**
 * 根据窗口尺寸决定压缩图片宽度
 * @param {*} src
 * @param {*} maxWidth
 * @returns
 */
const adjustImgSize = (src, maxWidth) => {
  if (!src) {
    return null
  }
  const screenWidth =
    (typeof window !== 'undefined' && window?.screen?.width) || maxWidth
  const parsedMaxWidth = Number(maxWidth)
  const targetWidth =
    Number.isFinite(parsedMaxWidth) && parsedMaxWidth > 0
      ? Math.min(screenWidth, parsedMaxWidth)
      : screenWidth

  // 屏幕尺寸大于默认图片尺寸，没必要再压缩
  if (!targetWidth) {
    return src
  }

  // 正则表达式，用于匹配 URL 中的 width 参数
  const widthRegex = /width=\d+/
  // 正则表达式，用于匹配 URL 中的 w 参数
  const wRegex = /w=\d+/

  // 使用正则表达式替换 width/w 参数
  return src
    .replace(widthRegex, `width=${targetWidth}`)
    .replace(wRegex, `w=${targetWidth}`)
}
