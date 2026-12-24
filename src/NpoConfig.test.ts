import { readFileSync } from "node:fs"
import { expect, test } from "vitest"

const config = JSON.parse(readFileSync(new URL("./NpoConfig.json", import.meta.url), "utf-8"))

test("the configuration limits the hosts", () => expect(config.allowUrls).toEqual(["npo.nl", "prod.npoplayer.nl", "cdn.npoplayer.nl", ".npox.nl"]))

test("the login ends at a request that needs a login", () => {
    for (const auth of [config.authentication, config.authenticationDesktop]) {
        expect(new URL(auth.loginUrl).searchParams.get("callbackUrl")).toBe("https://npo.nl/start/live?grayjay=1")
        expect(auth.completionUrl).toBe("https://npo.nl/start/api/domain/user-profiles?*")
        expect(auth.allowedDomains).toEqual(["npo.nl"])
        expect(auth.cookiesExclOthers).toBe(false)
    }
})
