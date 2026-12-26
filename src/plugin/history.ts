// The watch history. Grayjay imports it when it starts, so a programme resumes where another NPO app stopped.

import type { Program } from "../types.ts"
import { currentProfile, progressOf } from "./account.ts"
import { itemsOf } from "./home.ts"
import { videoFields } from "./mapping.ts"

/**
 * The programmes that the user started and did not finish.
 * NPO gives no date, and Grayjay ignores a video without one. So the date is the time of the import, one second apart to keep the order.
 */
export function userHistory(): VideoPager {
    if (!currentProfile()) return new VideoPager([], false)
    const programs = itemsOf<Program>({ collectionId: "continue-watching-v0", type: "PROGRAM" })
    const progress = programs.length === 0 ? [] : progressOf(programs.map(({ productId }) => productId))
    const now = Math.floor(Date.now() / 1000)
    const videos = programs.flatMap((program, index) => {
        const playbackTime = Math.floor(progress.find(({ item_id }) => item_id === program.productId)?.seconds_watched ?? 0)
        if (playbackTime <= 0) return []
        const fields: NpoHistoryVideoDef = { ...videoFields(program), playbackTime, playbackDate: now - index }
        return [new PlatformVideo(fields)]
    })
    return new VideoPager(videos, false)
}
