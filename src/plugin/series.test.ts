import { beforeEach, expect, test } from "vitest"
import { domainRoute, ok, view } from "../testing/helpers.ts"
import { installStub, type Route } from "../testing/stub.ts"
import type { Program, Season } from "../types.ts"
import "../NpoScript.ts"
import { LIVE_CHANNEL_URL } from "./links.ts"
import { channelContents, channelOf, channelPlaylists, newestFirst, playlistOf, seasonPlaylist } from "./series.ts"

const SERIES = "https://npo.nl/start/serie/s"
const ref = { guid: "series-1", slug: "s", title: "S", type: "timeless_series" }
const item = (slug: string) => ({ guid: slug, slug, productId: "P_" + slug, title: slug }) as Program
const season = (key: string) => ({ guid: "season-" + key, slug: "seizoen-" + key, seasonKey: key }) as Season

let stub: ReturnType<typeof installStub>
/** A series with its newest episodes and its episodes per season. */
function start(newest: string[], bySeason: Record<string, string[]>, extra: Record<string, Route> = {}) {
    stub = installStub({
        routes: {
            [domainRoute("series-detail")]: ok(ref),
            [domainRoute("programs-by-series")]: ok(newest.map(item)),
            [domainRoute("series-seasons")]: ok(Object.keys(bySeason).map(season)),
            [domainRoute("programs-by-season")]: (url) => ok((bySeason[new URL(url).searchParams.get("guid")!.replace("season-", "")] ?? []).map(item)),
            [domainRoute("guide-channels")]: ok([
                { title: "NPO1", livestream: { guid: "1", slug: "npo1", productId: "LI_1", title: "NPO 1" } },
                { title: "Radio", livestream: null },
                { title: "NPO2", livestream: { guid: "2", slug: "npo2", productId: "LI_2", title: "NPO 2" } },
            ]),
            ...extra,
        },
    })
}
const slugs = (pager: { results: unknown[] }) => pager.results.map((entry) => view(entry).url.split("/").at(-1))

beforeEach(() => start(["a", "b"], { "1": ["d"], "2": ["b", "c"] }))

const keys = (list: string[]) => newestFirst(list.map(season)).map((entry) => entry.seasonKey)
test("seasons with a year come first", () => expect(keys(["344", "26_9", "2", "26_10", "10"])).toEqual(["26_10", "26_9", "344", "10", "2"]))

test("the feed starts with the newest episodes and shows none twice", () => {
    const pager = channelContents(SERIES)
    expect(slugs(pager)).toEqual(["a", "b"])
    expect(pager.hasMorePagers()).toBe(true)
    expect(slugs(pager.nextPage())).toEqual(["c"])
    expect(slugs(pager.nextPage())).toEqual(["d"])
    expect(pager.hasMore).toBe(false)
})
test("a season with only known episodes is passed over", () => {
    start(["a", "b"], { "1": ["c"], "2": ["a", "b"] })
    expect(slugs(channelContents(SERIES).nextPage())).toEqual(["c"])
})
test("the first page asks only for the newest episodes", () => {
    channelContents(SERIES)
    expect(stub.requests.map((request) => new URL(request.url).pathname.split("/").at(-1))).toEqual(["series-detail", "programs-by-series"])
    expect(stub.requests[1]?.url).toContain("seriesGuid=series-1&limit=20&sort=-firstBroadcastDate")
})
test("a season that fails can load again", () => {
    let fails = true
    start(
        [],
        {},
        {
            [domainRoute("series-seasons")]: ok([season("1")]),
            [domainRoute("programs-by-season")]: () => (fails ? { code: 500, body: "" } : ok([item("x")])),
        },
    )
    const pager = channelContents(SERIES)
    expect(() => pager.nextPage()).toThrow("500")
    fails = false
    expect(slugs(pager.nextPage())).toEqual(["x"])
})
test("an episode without a series gets the author of the channel", () => {
    expect(view(channelContents(SERIES).results[0]).author).toMatchObject({ name: "S", url: SERIES })
})
test("the playlists of a series are its seasons, newest first", () => {
    expect(channelPlaylists(SERIES).results.map((entry) => view(entry).name)).toEqual(["S: Seizoen 2", "S: Seizoen 1"])
    expect(stub.requests.at(-1)?.url).toContain("type=timeless_series")
})
test("a season playlist plays from the first episode", () => {
    start([], { "1": ["second", "first"] })
    const playlist = seasonPlaylist(SERIES + "/afleveringen/seizoen-1")
    expect(slugs(playlist.contents)).toEqual(["first", "second"])
    expect(view(playlist)).toMatchObject({ name: "S: Seizoen 1", videoCount: 2 })
})
test("a series playlist has all seasons, from the first episode of the first season", () => {
    start([], { "2": ["d", "c"], "3": [], "1": ["b", "a"], "4": ["e"] })
    const playlist = playlistOf(SERIES + "#playlist")
    expect(view(playlist)).toMatchObject({ name: "S", url: SERIES + "#playlist" })
    expect(slugs(playlist.contents)).toEqual(["a", "b"])
    expect(slugs(playlist.contents.nextPage())).toEqual(["c", "d"])
    expect(slugs(playlist.contents.nextPage())).toEqual(["e"])
    expect(playlist.contents.hasMorePagers()).toBe(false)
})
test("a season link still opens the playlist of that season", () => {
    expect(view(playlistOf(SERIES + "/afleveringen/seizoen-1")).name).toBe("S: Seizoen 1")
})
test("a season that does not exist gives a clear message", () => {
    expect(() => seasonPlaylist(SERIES + "/afleveringen/seizoen-9")).toThrow("NPO Start did not find this season.")
})
test("NPO Live lists the live channels", () => {
    expect(channelOf(LIVE_CHANNEL_URL)).toMatchObject({ name: "NPO Live" })
    expect(slugs(channelContents(LIVE_CHANNEL_URL))).toEqual(["npo1", "npo2"])
    expect(channelPlaylists(LIVE_CHANNEL_URL).results).toEqual([])
})
test("the script knows channel and playlist links", () => {
    expect(source.isChannelUrl!(SERIES)).toBe(true)
    expect(source.isChannelUrl!(LIVE_CHANNEL_URL)).toBe(true)
    expect(source.isChannelUrl!(SERIES + "/afleveringen/seizoen-1")).toBe(false)
    expect(source.isPlaylistUrl!(SERIES + "/afleveringen/seizoen-1")).toBe(true)
    expect(source.isPlaylistUrl!(SERIES)).toBe(false)
    expect(source.isPlaylistUrl!(SERIES + "#playlist")).toBe(true)
    expect(source.isChannelUrl!(SERIES + "#playlist")).toBe(false)
    expect(() => channelOf("https://npo.nl/start/afspelen/a")).toThrow("This link is not a series of NPO Start.")
})
test("episodes follow their broadcast date, because NPO sorts by episode number", () => {
    const dated = (slug: string, date: number) => ({ ...item(slug), firstBroadcastDate: date })
    start(
        [],
        {},
        {
            [domainRoute("series-seasons")]: ok([season("1")]),
            [domainRoute("programs-by-season")]: ok([
                dated("july", 700),
                dated("june", 600),
                dated("december-b", 1200),
                dated("december-a", 1200),
                dated("november", 1100),
            ]),
        },
    )
    expect(slugs(channelContents(SERIES).nextPage())).toEqual(["december-b", "december-a", "november", "july", "june"])
    expect(slugs(seasonPlaylist(SERIES + "/afleveringen/seizoen-1").contents)).toEqual(["june", "july", "november", "december-a", "december-b"])
})
