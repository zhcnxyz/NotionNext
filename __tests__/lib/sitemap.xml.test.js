import fs from 'fs'
import { generateSitemapXml } from '@/lib/utils/sitemap.xml'
import { siteConfig } from '@/lib/config'

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, defaultVal, extendConfig = {}) => {
    if (key === 'LINK' && extendConfig?.LINK) {
      return extendConfig.LINK
    }
    return defaultVal
  })
}))

describe('generateSitemapXml', () => {
  beforeEach(() => {
    siteConfig.mockClear()
  })

  it('does not generate invalid duplicated-domain URLs for external links', () => {
    const writeSpy = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => {})

    generateSitemapXml({
      NOTION_CONFIG: {
        LINK: 'https://example.com/'
      },
      allPages: [
        {
          slug: '/hello-world',
          publishDay: '2026-02-20'
        },
        {
          slug: 'https://external.com/landing',
          publishDay: '2026-02-20'
        },
        {
          slug: 'https://example.com/internal/page',
          publishDay: 'invalid-date'
        }
      ]
    })

    expect(writeSpy).toHaveBeenCalledTimes(2)

    const xml = writeSpy.mock.calls[0][1]
    expect(xml).toContain('<loc>https://example.com/hello-world</loc>')
    expect(xml).toContain('<loc>https://example.com/internal/page</loc>')
    expect(xml).not.toContain('<loc>https://external.com/landing</loc>')
    expect(xml).not.toContain('https://example.com/https://external.com/landing')
    expect(xml).not.toContain('Invalid Date')

    writeSpy.mockRestore()
  })

  it('deduplicates colliding slugs, keeping the newest lastmod per loc', () => {
    const writeSpy = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => {})

    generateSitemapXml({
      NOTION_CONFIG: {
        LINK: 'https://example.com/'
      },
      allPages: [
        {
          slug: '',
          publishDay: '2023-03-23'
        },
        {
          slug: 'archive',
          publishDay: '2021-07-02'
        },
        {
          slug: 'links',
          publishDay: '2023-03-23'
        },
        {
          slug: 'links',
          publishDay: '2022-04-08'
        },
        {
          slug: 'hello-world',
          publishDay: '2026-02-20'
        }
      ]
    })

    expect(writeSpy).toHaveBeenCalledTimes(2)

    const xml = writeSpy.mock.calls[0][1]
    const countLoc = loc =>
      xml.split(`<loc>${loc}</loc>`).length - 1
    // 空 slug 撞首页、archive 撞内置路由、同名 links：各只出现一次
    expect(countLoc('https://example.com')).toBe(1)
    expect(countLoc('https://example.com/archive')).toBe(1)
    expect(countLoc('https://example.com/links')).toBe(1)
    expect(countLoc('https://example.com/hello-world')).toBe(1)
    // 同名 slug 保留最新 lastmod
    expect(xml).toContain(
      '<loc>https://example.com/links</loc>\n    <lastmod>2023-03-23</lastmod>'
    )

    writeSpy.mockRestore()
  })
})
