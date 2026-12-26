import { expect, test } from "vitest"
import { domainRoute, ok, view } from "../testing/helpers.ts"
import { installStub, type Route } from "../testing/stub.ts"
import type { Program } from "../types.ts"
import "../NpoScript.ts"
import { partyId } from "./api.ts"
import { homeFeed } from "./home.ts"
import { resetState } from "./state.ts"

const item = (slug: string) => ({ guid: slug, slug, productId: "P_" + slug, title: slug }) as Program
type Row = { id: string; type: string; items?: string[] | null; code?: number }

/** A home page with these rows. */
function start(rows: Row[]) {
    const collection: Route = (url) => {
        const row = rows.find((entry) => entry.id === new URL(url).searchParams.get("collectionId"))!
        return { code: row.code ?? 200, body: { items: row.items === undefined ? [] : (row.items?.map(item) ?? null) } }
    }
    return installStub({
        loggedIn: false,
        routes: {
            [domainRoute("recommendation-layout")]: ok({ collections: rows.map(({ id, type }) => ({ collectionId: id, type })) }),
            [domainRoute("recommendation-collection")]: collection,
        },
    })
}
const asked = (stub: ReturnType<typeof installStub>, name: string) =>
    stub.requests.flatMap(({ url }) => (url.includes("/recommendation-collection?") ? [new URL(url).searchParams.get(name)] : []))
const slugs = (pager: { results: unknown[] }) => pager.results.map((entry) => view(entry).url.split("/").at(-1))

test("home uses programme, live and series rows only", () => {
    const stub = start([
        { id: "s", type: "SERIES", items: ["x"] },
        { id: "p1", type: "PROGRAM", items: ["a"] },
        { id: "g", type: "PAGE", items: ["y"] },
        { id: "l1", type: "LIVESTREAM", items: ["npo1"] },
    ])
    const pager = homeFeed()
    expect(pager.results[0]).toBeInstanceOf(PlatformPlaylist)
    expect(view(pager.results[0])).toMatchObject({ name: "x", url: "https://npo.nl/start/serie/x#playlist" })
    expect(pager.hasMorePagers()).toBe(true)
    expect(slugs(pager.nextPage())).toEqual(["a"])
    pager.nextPage()
    expect(view(pager.results[0])).toMatchObject({ url: "https://npo.nl/start/live/npo1", isLive: true })
    expect(pager.hasMore).toBe(false)
    expect(asked(stub, "collectionId")).toEqual(["s", "p1", "l1"])
    expect(asked(stub, "collectionType")).toEqual(["SERIES", "PROGRAM", "LIVESTREAM"])
    expect(new Set(asked(stub, "partyId"))).toEqual(new Set([partyId()]))
})
test("home passes over a row that fails or is empty", () => {
    start([
        { id: "p1", type: "PROGRAM", code: 500 },
        { id: "p2", type: "PROGRAM", items: [] },
        { id: "p3", type: "PROGRAM", items: null },
        { id: "p4", type: "PROGRAM", items: ["a"] },
    ])
    expect(homeFeed().results).toHaveLength(1)
})
test("home shows a video once", () => {
    start([
        { id: "p1", type: "PROGRAM", items: ["a", "b"] },
        { id: "p2", type: "PROGRAM", items: ["b"] },
        { id: "p3", type: "PROGRAM", items: ["b", "c"] },
    ])
    expect(slugs(homeFeed().nextPage())).toEqual(["c"])
})
test("home fails if all rows fail", () => {
    start([
        { id: "p1", type: "PROGRAM", code: 500 },
        { id: "p2", type: "PROGRAM", code: 403 },
    ])
    expect(() => homeFeed()).toThrow("NPO Start could not load the home page.")
})
test("a failed row after the first page ends the feed", () => {
    start([
        { id: "p1", type: "PROGRAM", items: ["a"] },
        { id: "p2", type: "PROGRAM", code: 500 },
    ])
    const pager = homeFeed().nextPage()
    expect(pager.results).toEqual([])
    expect(pager.hasMore).toBe(false)
})
test("the party id survives a restart", () => {
    const id = partyId()
    const saved = source.saveState!()
    resetState()
    source.enable!({ id: "x" }, {}, saved)
    expect(partyId()).toBe(id)
})
test("the saved state holds only the party id", () => expect(Object.keys(JSON.parse(source.saveState!()))).toEqual(["partyId"]))
test.each(["", "{", "null", '{"partyId":5}', null, undefined])("a bad saved state %j is ignored", (saved) => {
    source.enable!({ id: "x" }, {}, saved as string)
    expect(partyId()).toMatch(/^1:/)
})
