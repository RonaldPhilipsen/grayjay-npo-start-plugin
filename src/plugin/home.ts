// The home feed: the programme rows, the series rows and the live rows of the NPO Start home page.

import type { Collection, Livestream, Program, Series } from "../types.ts"
import { profileQuery } from "./account.ts"
import { domain, partyId } from "./api.ts"
import { toLiveVideo, toSeriesPlaylist, toVideo } from "./mapping.ts"

type Item = Program | Livestream | (Series & { productId: string })
type Row = { collectionId: string; type: string }

/** The items of one collection, for the active profile. */
export function itemsOf<T = Item>(row: Row): T[] {
    const query = { collectionId: row.collectionId, collectionType: row.type, partyId: partyId(), ...profileQuery() }
    return domain<Collection<T>>("recommendation-collection", query).items ?? []
}

/** One row of the home page per page. A row that fails, or that adds nothing, is passed over. */
class HomePager extends ContentPager {
    private readonly rows: Row[]
    private readonly known = new Set<string>()

    constructor(rows: Row[]) {
        super([], true)
        this.rows = rows
        const total = rows.length
        const failures = this.load()
        if (total > 0 && failures === total) throw new ScriptException("NPO Start could not load the home page.")
    }

    /** Loads the next row that adds an item, and returns how many rows failed. */
    private load(): number {
        let failures = 0
        this.results = []
        while (this.results.length === 0) {
            const row = this.rows.shift()
            if (row === undefined) break
            try {
                this.results = this.contentOf(row)
            } catch {
                failures++
            }
        }
        this.hasMore = this.rows.length > 0
        return failures
    }

    private contentOf(row: Row): (PlatformVideo | PlatformPlaylist)[] {
        const added = itemsOf(row).filter((item) => !this.known.has(item.productId))
        for (const item of added) this.known.add(item.productId)
        return added.map((item) => {
            if (row.type === "SERIES") return toSeriesPlaylist(item as Series)
            return row.type === "LIVESTREAM" ? toLiveVideo(item) : toVideo(item as Program)
        })
    }

    override nextPage(): this {
        this.load()
        return this
    }
}

export function homeFeed(): ContentPager {
    const { collections } = domain<{ collections?: Row[] }>("recommendation-layout", { layoutId: "home", partyId: partyId(), ...profileQuery() })
    return new HomePager((collections ?? []).filter(({ type }) => ["PROGRAM", "SERIES", "LIVESTREAM"].includes(type)))
}
