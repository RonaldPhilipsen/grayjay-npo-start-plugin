import { expect, test } from "vitest"
import { fixture, streamRoutes } from "../testing/helpers.ts"
import { installStub } from "../testing/stub.ts"
import { playableOf } from "./sources.ts"

const start = (platform: "android" | "desktop" = "android") => installStub({ platform, routes: streamRoutes() })
const refuse = (code: number, body: string) => installStub({ routes: streamRoutes({ code, body }) })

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
test("a protected live channel warns on Desktop only", () => {
    const desktop = start("desktop")
    expect(playableOf("LI_2", 0, "free", true).source).toBeInstanceOf(DashWidevineSource)
    expect(desktop.toasts).toEqual(["Grayjay Desktop cannot play this protected live channel yet. It works on Android."])
    const android = start("android")
    playableOf("LI_2", 0, "free", true)
    expect(android.toasts).toEqual([])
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
