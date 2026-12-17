import { resolveRelative } from "../util/path"
import { QuartzPluginData } from "../plugins/vfile"
import { Date, getDate, ValidDateType } from "./Date"
import { QuartzComponent, QuartzComponentProps } from "./types"
import { GlobalConfiguration } from "../cfg"

export type SortFn = (f1: QuartzPluginData, f2: QuartzPluginData) => number

// TAGDATE (v1.410.2): a listing may name the date it shows. The tag pages pass "modified", the page's
// own last commit (lastmod.ts), which is the date its "Last updated" line, its JSON-LD dateModified and
// its sitemap <lastmod> print. Without it the listing used `getDate` (defaultDateType "created"), and
// `created` is only ever the source file's BIRTH TIME in the build's checkout: every listed date was the
// build's day (all 266 of them, in every capture), and every list was in the checkout's write order.
//
// THE ORDER IS A STRICT TOTAL ORDER: newest first, then the title (lower case, compared by code unit,
// not localeCompare, so no ICU or locale can reorder it), then the slug, which is unique. Pages from one
// commit share one time to the millisecond, and Array#sort is stable, so a comparator that returned 0
// there handed the order to the input order. At v1.410.2 every tag-listed page comes from one commit,
// so every tag list is ordered by this tiebreak alone.
//
// Gated by scripts/check_sitemap_dates.py (TAG_* checks) in both deploys and e2e-full.
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export function byDateAndAlphabetical(cfg: GlobalConfiguration, dateType?: ValidDateType): SortFn {
  const dateOf = (f: QuartzPluginData) => (dateType ? f.dates?.[dateType] : getDate(cfg, f))
  return (f1, f2) => {
    const d1 = dateOf(f1)
    const d2 = dateOf(f2)
    if (d1 && d2) {
      // sort descending
      const byTime = d2.getTime() - d1.getTime()
      if (byTime !== 0) return byTime
    } else if (d1 && !d2) {
      // prioritize files with dates
      return -1
    } else if (!d1 && d2) {
      return 1
    }

    // otherwise (and on equal times), by title, then by slug
    const f1Title = (f1.frontmatter?.title ?? "").toLowerCase()
    const f2Title = (f2.frontmatter?.title ?? "").toLowerCase()
    return byText(f1Title, f2Title) || byText(f1.slug ?? "", f2.slug ?? "")
  }
}

type Props = {
  limit?: number
  sort?: SortFn
  dateType?: ValidDateType
} & QuartzComponentProps

export const PageList: QuartzComponent = ({
  cfg,
  fileData,
  allFiles,
  limit,
  sort,
  dateType,
}: Props) => {
  const sorter = sort ?? byDateAndAlphabetical(cfg, dateType)
  let list = allFiles.sort(sorter)
  if (limit) {
    list = list.slice(0, limit)
  }

  return (
    <ul class="section-ul">
      {list.map((page) => {
        const title = page.frontmatter?.title
        const date = dateType ? page.dates?.[dateType] : page.dates && getDate(cfg, page)

        return (
          <li class="section-li">
            <div class="section">
              <div>
                {date && (
                  <p class="meta">
                    <Date date={date} locale={cfg.locale} />
                  </p>
                )}
              </div>
              <div class="desc">
                <h3>
                  <a href={resolveRelative(fileData.slug!, page.slug!)} class="internal">
                    {title}
                  </a>
                </h3>
              </div>
              {/* Tags hidden - kept in frontmatter for internal use only
              <ul class="tags">
                {tags.map((tag) => (
                  <li>
                    <a
                      class="internal tag-link"
                      href={resolveRelative(fileData.slug!, `tags/${tag}` as FullSlug)}
                    >
                      {tag}
                    </a>
                  </li>
                ))}
              </ul>
              */}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

PageList.css = `
.section h3 {
  margin: 0;
}

.section > .tags {
  margin: 0;
}
`
