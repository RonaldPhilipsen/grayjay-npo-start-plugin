import { expect, test, vi } from "vitest"
import { fixture, MANIFEST, ok, streamRoutes } from "../testing/helpers.ts"
import { installStub } from "../testing/stub.ts"
import { playableOf } from "./sources.ts"

const start = (platform: "android" | "desktop" = "android") => installStub({ platform, routes: streamRoutes() })
const refuse = (code: number, body: string) => installStub({ routes: streamRoutes({ code, body }) })

const liveRoutes = (manifest: string) => ({ ...streamRoutes(), "GET /dash.mpd": ok(manifest) })

test("a protected stream uses Widevine", () => {
    start()
    const { source } = playableOf("KN_1", 60, "free")
    expect(source).toBeInstanceOf(DashWidevineSource)
    expect(source).toMatchObject({ url: "https://stream.test/dash.mpd", licenseUri: "https://stream.test/license", duration: 60 })
})
test("an open stream is a plain DASH source", () => {
    start()
    expect(playableOf("LI_1", 0, "free").source).toMatchObject({ plugin_type: "DashSource", url: "https://stream.test/dash.mpd" })
})
test("an open live channel uses HLS on Desktop, which starts at the live point", () => {
    const stub = start("desktop")
    expect(playableOf("LI_1", 0, "free", true).source).toMatchObject({ plugin_type: "HLSSource", url: "https://stream.test/live.m3u8" })
    expect(stub.toasts).toEqual([])
})
test("an open live channel uses DASH on Android", () => {
    start("android")
    expect(playableOf("LI_1", 0, "free", true).source).toMatchObject({ plugin_type: "DashSource" })
})
type Modified = { url: string; headers: Record<string, string>; options?: { impersonateTarget?: string } }
type WithModifier = { url: string; getRequestModifier?: () => { modifyRequest(url: string, headers: Record<string, string>): Modified } }
/** The source, with the parts that the type package lacks. */
const sourceOf = (productId: string, live: boolean) => playableOf(productId, 0, "free", live).source as unknown as WithModifier

test("a protected live channel on Desktop jumps once to the live point", () => {
    vi.useFakeTimers({ now: 1_800_000_000_000 })
    const stub = start("desktop")
    const { source, chapters } = playableOf("LI_2", 0, "free", true)
    vi.useRealTimers()
    expect(source).toBeInstanceOf(DashWidevineSource)
    expect(chapters).toEqual([{ name: "Live", type: Type.Chapter.SKIPONCE, timeStart: 0, timeEnd: 1_831_536_000 }])
    expect(stub.toasts).toEqual([])
})
test("Desktop gets the live manifest without the comment before its root element", () => {
    installStub({ platform: "desktop", routes: liveRoutes(MANIFEST) })
    const source = sourceOf("LI_2", true)
    const modifier = source.getRequestModifier?.()
    const manifest = modifier?.modifyRequest(source.url, { "X-Test": "1" })
    expect(manifest).toMatchObject({ url: source.url, headers: { "X-Test": "1", "Accept-Encoding": "identity" } })
    const first = Number(/^bytes=(\d+)-$/.exec(manifest?.headers["Range"] ?? "")?.[1])
    expect(MANIFEST.slice(first)).toBe('<MPD type="dynamic"></MPD>')
    // Grayjay's normal client always asks for compression, which breaks a partial reply.
    expect(manifest?.options?.impersonateTarget).toBe("chrome136")
    const segment = "https://stream.test/dash/video-1.dash"
    expect(modifier?.modifyRequest(segment, { "X-Test": "1" })).toEqual({ url: segment, headers: { "X-Test": "1" } })
})
test("an unreadable live manifest is an error", () => {
    installStub({ platform: "desktop", routes: liveRoutes("Forbidden") })
    expect(() => playableOf("LI_2", 0, "free", true)).toThrow("NPO Start sent no readable live stream.")
})
test("a protected live channel on Android, and a protected programme, stay as NPO sends them", () => {
    start("android")
    const live = sourceOf("LI_2", true)
    start("desktop")
    const programme = sourceOf("KN_1", false)
    for (const source of [live, programme]) {
        expect(source.url).toBe("https://stream.test/dash.mpd")
        expect(source.getRequestModifier).toBeUndefined()
    }
})
test("the login goes only to npo.nl, and the token goes to the stream call", () => {
    const stub = start("desktop")
    playableOf("LI_1", 0, "free", true)
    expect(stub.requests).toHaveLength(3)
    for (const request of stub.requests) expect(request.auth).toBe(request.url.startsWith("https://npo.nl/"))
    expect(stub.requests[1]?.headers).toMatchObject({ Authorization: "token-1" })
})
test("a Plus refusal names NPO Plus", () => {
    refuse(412, "Dit programma mag nog niet of niet meer bekeken worden.")
    expect(() => playableOf("POW_1", 60, "premium")).toThrow("This programme needs NPO Plus. Sign in with an account that has NPO Plus.")
})
test("a refusal for an account with NPO Plus shows the text of NPO", () => {
    const session = { code: 200, body: fixture("session") }
    installStub({ routes: { ...streamRoutes({ code: 451, body: "Niet beschikbaar in jouw land." }), "GET /start/api/auth/session": session } })
    expect(() => playableOf("POW_1", 60, "premium")).toThrow("NPO Start refused this video: Niet beschikbaar in jouw land.")
})
test("another refusal shows the text of NPO", () => {
    refuse(451, "Niet beschikbaar in jouw land.")
    expect(() => playableOf("POW_1", 60, "free")).toThrow("NPO Start refused this video: Niet beschikbaar in jouw land.")
})
test("a refusal without a readable text shows its code", () => {
    installStub({ routes: { ...streamRoutes(), "POST /stream-link": { code: 500, body: "Internal error" } } })
    expect(() => playableOf("KN_1", 60, "free")).toThrow("NPO Start refused this video: code 500")
})
test("subtitles come from NPO", () => {
    start()
    expect(playableOf("KN_1", 60, "free").subtitles).toEqual([{ name: "Nederlands", url: "https://stream.test/nl.vtt", format: "text/vtt" }])
    expect(playableOf("LI_1", 60, "free").subtitles).toEqual([])
})
