import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { build as rolldown } from "rolldown"

/**
 * Turns a release version such as "0.2.0" into the whole number that Grayjay needs:
 * major * 1000000 + minor * 1000 + patch. Without a release version, it returns `fallback`.
 */
export function pluginVersion(release: string | undefined, fallback: number): number {
    if (!release) return fallback
    const match = /^(\d+)\.(\d{1,3})\.(\d{1,3})$/.exec(release)
    if (!match) throw new Error(`RELEASE_VERSION "${release}" is not a version such as 1.2.3 with parts below 1000`)
    const [, major, minor, patch] = match.map(Number) as [number, number, number, number]
    return major * 1_000_000 + minor * 1000 + patch
}

/**
 * The file name of the plugin script for a version. Each version has its own name, so that a new
 * configuration never points to an old script that a cache or an upload in progress still serves.
 */
export function scriptName(version: number): string {
    return `NpoScript-${version}.js`
}

/** Sets the version and the script name of the configuration. */
export function renderConfig(template: string, version: number): string {
    const config = JSON.parse(template) as Record<string, unknown>
    config["version"] = version
    config["scriptUrl"] = `./${scriptName(version)}`
    return JSON.stringify(config, null, 2) + "\n"
}

/** Throws if the text has an import or export line. Grayjay loads the script as a plain script, not as a module. */
export function assertPlainScript(text: string): void {
    if (/^import /m.test(text)) throw new Error("The plugin script has an import line")
    if (/^export /m.test(text)) throw new Error("The plugin script has an export line")
}

/**
 * Bundles the script and its modules into one file in `outDir` and returns its path.
 * The bundle is not minified and keeps the syntax of the source, because Grayjay runs a current V8.
 */
export async function bundleScript(outDir: string, name: string): Promise<string> {
    const file = join(outDir, name)
    await rolldown({
        input: fileURLToPath(new URL("../NpoScript.ts", import.meta.url)),
        platform: "neutral",
        tsconfig: fileURLToPath(new URL("../../tsconfig.json", import.meta.url)),
        transform: { target: "esnext" },
        output: { file, format: "esm", minify: false },
    })
    assertPlainScript(readFileSync(file, "utf-8"))
    return file
}

async function build(): Promise<void> {
    rmSync("build", { recursive: true, force: true })
    const template = readFileSync("src/NpoConfig.json", "utf-8")
    // The release workflow sets RELEASE_VERSION. Other builds keep the version of the template.
    const version = pluginVersion(process.env["RELEASE_VERSION"], (JSON.parse(template) as { version: number }).version)
    await bundleScript("build", scriptName(version))
    // The release workflow reads the script name from this file.
    writeFileSync("build/SCRIPT_NAME", scriptName(version))
    writeFileSync("build/NpoConfig.json", renderConfig(template, version))
    copyFileSync("assets/NpoIcon.png", "build/NpoIcon.png")
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build()
