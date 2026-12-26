import { beforeEach, expect, test } from "vitest"
import { domainRoute, ok, program, programPlus, series, view } from "../testing/helpers.ts"
import { installStub } from "../testing/stub.ts"
import "../NpoScript.ts"
import { searchPlaylists, searchSeries, searchVideos } from "./search.ts"

let stub: ReturnType<typeof installStub>
function start(loggedIn: boolean, items?: unknown) {
    stub = installStub({
        loggedIn,
        routes: {
            [domainRoute("search-collection-items")]: (url) =>
                ok({ items: items === undefined ? (url.includes("searchType=series") ? [series] : [program, programPlus]) : items }),
        },
    })
}
const lastUrl = () => stub.requests.at(-1)?.url
beforeEach(() => start(false))

test("search finds episodes", () => {
    expect(searchVideos("penoza").results).toHaveLength(2)
    expect(lastUrl()).toContain("searchType=broadcasts&searchQuery=penoza&subscriptionType=anonymous")
})
test("series search gives channels", () => {
    const [channel] = searchSeries(" penoza ").results
    expect(channel).toBeInstanceOf(PlatformChannel)
    expect(view(channel).url).toBe("https://npo.nl/start/serie/penoza")
    expect(lastUrl()).toContain("searchType=series&searchQuery=penoza&")
})
test("playlist search gives each series as one playlist", () => {
    const [playlist] = searchPlaylists("penoza").results
    expect(playlist).toBeInstanceOf(PlatformPlaylist)
    expect(view(playlist)).toMatchObject({ name: "PENOZA", url: "https://npo.nl/start/serie/penoza#playlist" })
    expect(stub.requests).toHaveLength(1)
    expect(lastUrl()).toContain("searchType=series&searchQuery=penoza&")
})
test("a search without results is empty", () => {
    start(false, null)
    expect(searchVideos("zzz").results).toEqual([])
})
test("a blank search makes no request", () => {
    expect(searchVideos("  ").results).toEqual([])
    expect(searchSeries("").results).toEqual([])
    expect(stub.requests).toEqual([])
})
test("the script offers all searches", () => {
    expect(source.search!("penoza", null, null, null).results).toHaveLength(2)
    expect(source.searchChannels!("penoza").results).toHaveLength(1)
    expect(source.searchPlaylists!("penoza").results).toHaveLength(1)
    expect(source.getSearchCapabilities!()).toBeInstanceOf(ResultCapabilities)
})
test.each(["npo", "NPO 1", "live", "npo live"])("a series search for %j starts with the live channels", (query) => {
    expect(searchSeries(query).results.map((channel) => view(channel).name)).toEqual(["NPO Live", "PENOZA"])
})
test("other searches do not have the live channels", () => expect(searchSeries("oliver").results).toHaveLength(1))
test("there are no search suggestions, and Android can ask for them", () => {
    expect(source.searchSuggestions?.("pen")).toEqual([])
    expect(stub.requests).toEqual([])
})
