import { readFileSync } from "node:fs"
import { expect, test } from "vitest"
import { assertPlainScript, pluginVersion, renderConfig, scriptName } from "./build.ts"

const template = readFileSync(new URL("../NpoConfig.json", import.meta.url), "utf-8")

test("scriptName has the version", () => expect(scriptName(1002)).toBe("NpoScript-1002.js"))

test("pluginVersion reads a release", () => {
    expect(pluginVersion("0.1.2", 1)).toBe(1002)
    expect(pluginVersion("1.2.3", 1)).toBe(1002003)
    expect(pluginVersion(undefined, 7)).toBe(7)
})

test.each(["1.2", "v1.2.3", "0.1000.0"])("pluginVersion refuses %s", (bad) => expect(() => pluginVersion(bad, 1)).toThrow("RELEASE_VERSION"))

test("renderConfig sets the version and the script", () => {
    const config = JSON.parse(renderConfig(template, 1002))
    expect(config.version).toBe(1002)
    expect(config.scriptUrl).toBe("./NpoScript-1002.js")
})

test("assertPlainScript refuses a module", () => {
    expect(() => assertPlainScript('import x from "y"')).toThrow("import line")
    expect(() => assertPlainScript("export { x }")).toThrow("export line")
    expect(() => assertPlainScript("const x = 1")).not.toThrow()
})
