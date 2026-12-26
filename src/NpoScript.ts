// The entry file. Grayjay loads the bundle of this file as a plain script.
// It only sets the functions of `source`. The modules in `plugin/` do the work.

import { partyId } from "./plugin/api.ts"
import { contentChapters, contentDetails } from "./plugin/details.ts"
import { userHistory } from "./plugin/history.ts"
import { homeFeed } from "./plugin/home.ts"
import { parseLink } from "./plugin/links.ts"
import { searchPlaylists, searchSeries, searchVideos } from "./plugin/search.ts"
import { channelContents, channelOf, channelPlaylists, playlistOf } from "./plugin/series.ts"
import { resetState, state } from "./plugin/state.ts"

source.enable = (_config, settings, savedState) => {
    resetState()
    state.settings = (settings ?? {}) as Record<string, unknown>
    try {
        const saved = JSON.parse(savedState ?? "null") as { partyId?: unknown } | null
        if (typeof saved?.partyId === "string") state.partyId = saved.partyId
    } catch {
        // A saved state that does not parse is ignored.
    }
}
source.saveState = () => JSON.stringify({ partyId: partyId() })

source.getHome = homeFeed
;(source as NpoSource).getUserHistory = userHistory

source.getSearchCapabilities = () => new ResultCapabilities([Type.Feed.Videos], [], [])
// Android calls this without a test that it exists.
source.searchSuggestions = () => []
source.search = (query) => searchVideos(query)
source.searchChannels = searchSeries
source.searchPlaylists = searchPlaylists

source.isContentDetailsUrl = (url) => {
    const kind = parseLink(url)?.kind
    return kind === "video" || kind === "live"
}
source.getContentDetails = contentDetails
// Desktop 25 asks for chapters only here, not at the video.
;(source as NpoSource).getContentChapters = contentChapters

source.isChannelUrl = (url) => {
    const kind = parseLink(url)?.kind
    return kind === "series" || kind === "liveChannel"
}
source.getChannel = channelOf
source.getChannelCapabilities = () => new ResultCapabilities([Type.Feed.Videos], [Type.Order.Chronological], [])
source.getChannelContents = (url) => channelContents(url)
source.getChannelPlaylists = channelPlaylists

source.isPlaylistUrl = (url) => {
    const kind = parseLink(url)?.kind
    return kind === "season" || kind === "seriesPlaylist"
}
source.getPlaylist = playlistOf
