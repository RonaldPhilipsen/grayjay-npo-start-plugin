import { expect, test } from "vitest"
import { installStub } from "../testing/stub.ts"
import { domain, domainPost, partyId } from "./api.ts"

test("a call sends its query and the login", () => {
    const stub = installStub({ routes: { "GET /start/api/domain/program-detail": { code: 200, body: { title: "A" } } } })
    expect(domain("program-detail", { slug: "a b&c", premium: true })).toEqual({ title: "A" })
    expect(stub.requests[0]).toMatchObject({ url: "https://npo.nl/start/api/domain/program-detail?slug=a%20b%26c&premium=true", auth: true })
})
test("a call without login does not ask for it", () => {
    const stub = installStub({ loggedIn: false, routes: { "GET /start/api/domain/guide-channels": { code: 200, body: [] } } })
    domain("guide-channels")
    expect(stub.requests[0]?.auth).toBe(false)
})
test("a POST call sends JSON", () => {
    const stub = installStub({ routes: { "POST /start/api/domain/user-stream-progress": { code: 200, body: { content: [] } } } })
    expect(domainPost("user-stream-progress", { item_ids: ["A"] })).toEqual({ content: [] })
    expect(stub.requests[0]?.body).toBe('{"item_ids":["A"]}')
})
test("a missing item gives a clear message", () => {
    installStub({ routes: { "GET /start/api/domain/program-detail": { code: 200, body: '""' } } })
    expect(() => domain("program-detail", { slug: "x" })).toThrow("NPO Start did not find this item.")
})
test("a failed call keeps its code", () => {
    installStub({ routes: { "GET /start/api/domain/user-profiles": { code: 403, body: "{}" } } })
    expect(() => domain("user-profiles")).toThrow(expect.objectContaining({ code: 403 }))
})
test("a reply that is not JSON gives a clear message", () => {
    installStub({ routes: { "GET /start/api/domain/guide-channels": { code: 200, body: "<html>" } } })
    expect(() => domain("guide-channels")).toThrow("NPO Start gave an answer that the plugin cannot read.")
})
test("the party id stays the same", () => {
    expect(partyId()).toMatch(/^1:[a-z0-9]+:[a-z0-9]+$/)
    expect(partyId()).toBe(partyId())
})
