// The home feed: the programme rows and the live rows of the NPO Start home page.

import type { Collection, Livestream, Program } from "../types.ts"
import { profileQuery } from "./account.ts"
import { domain, partyId } from "./api.ts"
import { toLiveVideo, toVideo } from "./mapping.ts"

type Row = { collectionId: string; type: string }

function itemsOf(row: Row): (Program | Livestream)[] {
    const query = { collectionId: row.collectionId, collectionType: row.type, partyId: partyId(), ...profileQuery() }
    return domain<Collection<Program | Livestream>>("recommendation-collection", query).items ?? []
}

/** One row of the home page per page. A row that fails, or that adds nothing, is passed over. */
class HomePager extends VideoPager {
    private readonly rows: Row[]
    private readonly known = new Set<string>()

    constructor(rows: Row[]) {
        super([], true)
        this.rows = rows
        const total = rows.length
        const failures = this.load()
        if (total > 0 && failures === total) throw new ScriptException("NPO Start could not load the home page.")
    }

    /** Loads the next row that adds a video, and returns how many rows failed. */
    private load(): number {
        let failures = 0
        this.results = []
        while (this.results.length === 0) {
            const row = this.rows.shift()
            if (row === undefined) break
            try {
                this.results = this.videosOf(row)
            } catch {
                failures++
            }
        }
        this.hasMore = this.rows.length > 0
        return failures
    }

    private videosOf(row: Row): PlatformVideo[] {
        const added = itemsOf(row).filter((item) => !this.known.has(item.productId))
        for (const item of added) this.known.add(item.productId)
        return added.map((item) => (row.type === "LIVESTREAM" ? toLiveVideo(item) : toVideo(item)))
    }

    override nextPage(): this {
        this.load()
        return this
    }
}

export function homeFeed(): VideoPager {
    const { collections } = domain<{ collections?: Row[] }>("recommendation-layout", { layoutId: "home", partyId: partyId(), ...profileQuery() })
    return new HomePager((collections ?? []).filter(({ type }) => type === "PROGRAM" || type === "LIVESTREAM"))
}
