// Calls to the NPO service.

import { state } from "./state.ts"

export const NPO = "https://npo.nl/start"
const DOMAIN = NPO + "/api/domain/"

export type Query = Record<string, string | number | boolean>

/** A call that NPO answered with an error code. */
export class HttpError extends ScriptException {
    readonly code: number
    constructor(path: string, code: number) {
        super("NPO Start request failed: " + path + " (" + code + ")")
        this.code = code
    }
}

type Response = { code: number; isOk: boolean; body: string }

/** True for the codes that NPO can give to an expired login. */
export const isLoginRefusal = (code: number): boolean => code === 401 || code === 403

/** Remembers that there is no usable login. The message shows once. */
export function expireLogin(): void {
    if (state.profile === null) return
    state.profile = null
    ;(bridge as NpoBridge).toast("Your NPO login expired. Sign in again.")
}

/** Sends a call with the login. If NPO refuses the login, the call goes again without it, so that free content works. */
function send(call: (useLogin: boolean) => Response): Response {
    const response = call(bridge.isLoggedIn())
    if (!bridge.isLoggedIn() || !isLoginRefusal(response.code)) return response
    const open = call(false)
    // A refusal of both calls has another cause than the login.
    if (!open.isOk) return response
    expireLogin()
    return open
}

function read<T>(path: string, response: Response): T {
    if (!response.isOk) throw new HttpError(path, response.code)
    let value: unknown
    try {
        value = JSON.parse(response.body)
    } catch {
        throw new ScriptException("NPO Start gave an answer that the plugin cannot read.")
    }
    // NPO answers a missing item with code 200 and an empty text.
    if (value === "" || value === null) throw new UnavailableException("NPO Start did not find this item.")
    return value as T
}

/** Reads an address of npo.nl. The login goes with it, so this must never get another host. */
export function npoGet<T>(path: string, query: Query = {}): T {
    const text = Object.entries(query)
        .map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(String(value)))
        .join("&")
    const url = NPO + path + (text === "" ? "" : "?" + text)
    return read(
        path,
        send((useLogin) => http.GET(url, { Accept: "application/json" }, useLogin)),
    )
}

/** Reads from the NPO domain service. */
export function domain<T>(path: string, query: Query = {}): T {
    return npoGet("/api/domain/" + path, query)
}

export function domainPost<T>(path: string, body: unknown): T {
    const headers = { Accept: "application/json", "Content-Type": "application/json" }
    return read(
        path,
        send((useLogin) => http.POST(DOMAIN + path, JSON.stringify(body), headers, useLogin)),
    )
}

/** The random visitor id that the service asks for, in the form that the NPO website uses. */
export function partyId(): string {
    if (state.partyId === "") {
        const random = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("")
        state.partyId = "1:" + Date.now().toString(36) + ":" + random
    }
    return state.partyId
}
