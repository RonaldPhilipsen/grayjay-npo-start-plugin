import { createServer } from "node:http"
import { readFileSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { networkInterfaces } from "node:os"
import { execFileSync } from "node:child_process"

// Set PORT to use another port, for example when another program uses 8080.
const PORT = Number(process.env["PORT"] ?? 8080)
const FILES: Record<string, string> = {
    "NpoConfig.json": "application/json",
    "NpoIcon.png": "image/png",
}

/** The IPv4 addresses of this computer. A computer with a VPN or virtual machines has more than one. */
function localAddresses(): string[] {
    const found = Object.values(networkInterfaces()).flatMap((list) => list ?? [])
    return found.filter((item) => item.family === "IPv4" && !item.internal).map((item) => item.address)
}

execFileSync("node", ["src/utilities/build.ts"], { stdio: "inherit" })
// The script has a name per version. The build writes that name to build/SCRIPT_NAME.
FILES[readFileSync("build/SCRIPT_NAME", "utf-8")] = "application/javascript"

createServer(async (req, res) => {
    const name = new URL(req.url ?? "/", "http://x").pathname.replace(/^\/+|\/+$/g, "")
    const type = Object.hasOwn(FILES, name) ? FILES[name] : undefined
    if (type === undefined) {
        res.writeHead(404)
        res.end("File not found")
        return
    }
    res.writeHead(200, { "Content-Type": type })
    res.end(await readFile(`build/${name}`))
}).listen(PORT, () => {
    console.log("Install the plugin from the address that your device can reach:")
    for (const address of [...localAddresses(), "localhost"]) console.log(`http://${address}:${PORT}/NpoConfig.json`)
})
