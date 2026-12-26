// src/plugin/state.ts
const state = {
	settings: {},
	partyId: "",
	profile: void 0
};
/** Clears all state. The tests call this. */
function resetState() {
	state.settings = {};
	state.partyId = "";
	state.profile = void 0;
}

// src/plugin/api.ts
const NPO = "https://npo.nl/start";
const DOMAIN = NPO + "/api/domain/";
/** A call that NPO answered with an error code. */
var HttpError = class extends ScriptException {
	code;
	constructor(path, code) {
		super("NPO Start request failed: " + path + " (" + code + ")");
		this.code = code;
	}
};
/** True for the codes that NPO can give to an expired login. */
const isLoginRefusal = (code) => code === 401 || code === 403;
/** Remembers that there is no usable login. The message shows once. */
function expireLogin() {
	if (state.profile === null) return;
	state.profile = null;
	bridge.toast("Your NPO login expired. Sign in again.");
}
/** Sends a call with the login. If NPO refuses the login, the call goes again without it, so that free content works. */
function send(call) {
	const response = call(bridge.isLoggedIn());
	if (!bridge.isLoggedIn() || !isLoginRefusal(response.code)) return response;
	const open = call(false);
	if (!open.isOk) return response;
	expireLogin();
	return open;
}
function read(path, response) {
	if (!response.isOk) throw new HttpError(path, response.code);
	let value;
	try {
		value = JSON.parse(response.body);
	} catch {
		throw new ScriptException("NPO Start gave an answer that the plugin cannot read.");
	}
	if (value === "" || value === null) throw new UnavailableException("NPO Start did not find this item.");
	return value;
}
/** Reads an address of npo.nl. The login goes with it, so this must never get another host. */
function npoGet(path, query = {}) {
	const text = Object.entries(query).map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(String(value))).join("&");
	const url = NPO + path + (text === "" ? "" : "?" + text);
	return read(path, send((useLogin) => http.GET(url, { Accept: "application/json" }, useLogin)));
}
/** Reads from the NPO domain service. */
function domain(path, query = {}) {
	return npoGet("/api/domain/" + path, query);
}
function domainPost(path, body) {
	const headers = {
		Accept: "application/json",
		"Content-Type": "application/json"
	};
	return read(path, send((useLogin) => http.POST(DOMAIN + path, JSON.stringify(body), headers, useLogin)));
}
/** The random visitor id that the service asks for, in the form that the NPO website uses. */
function partyId() {
	if (state.partyId === "") {
		const random = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
		state.partyId = "1:" + Date.now().toString(36) + ":" + random;
	}
	return state.partyId;
}

// src/plugin/account.ts
/** The active profile, or null without a usable login. */
function currentProfile() {
	if (!bridge.isLoggedIn()) return null;
	if (state.profile !== void 0) return state.profile;
	try {
		const { profile, hasSubscription } = npoGet("/api/auth/session");
		if (profile) state.profile = {
			guid: profile.guid,
			targetGroup: profile.targetGroup,
			hasSubscription: hasSubscription === true
		};
		else expireLogin();
	} catch (error) {
		if (error instanceof HttpError && isLoginRefusal(error.code)) expireLogin();
	}
	return state.profile ?? null;
}
/** The profile values that the home page takes. Empty without a profile. */
function profileQuery() {
	const profile = currentProfile();
	if (!profile) return {};
	return {
		profileGuid: profile.guid,
		targetGroup: profile.targetGroup,
		subscriptionType: profile.hasSubscription ? "premium" : "free"
	};
}
/** How far the active profile watched each product. A product that the user did not start can be absent. */
function progressOf(productIds) {
	const body = {
		item_ids: productIds,
		partyId: partyId(),
		profileGuid: currentProfile()?.guid
	};
	return domainPost("user-stream-progress", body).content ?? [];
}
/** A line such as "Watched: 40%", or an empty text. */
function progressLine(productId) {
	if (!currentProfile()) return "";
	try {
		const entry = progressOf([productId]).find((item) => item.item_id === productId);
		const percentage = Math.round((entry?.fraction_watched ?? 0) * 100);
		return percentage > 0 ? "Watched: " + percentage + "%" : "";
	} catch {
		return "";
	}
}

// src/plugin/links.ts
const PLAYLIST_MARK = "#playlist";
const LIVE_CHANNEL_URL = NPO + "/live";
const videoUrl = (slug) => NPO + "/afspelen/" + slug;
const liveUrl = (slug) => NPO + "/live/" + slug;
const seriesUrl = (slug) => NPO + "/serie/" + slug;
/** All seasons of a series as one playlist. NPO has no such page, so the mark keeps the link apart from the channel. A browser opens the series. */
const seriesPlaylistUrl = (slug) => seriesUrl(slug) + PLAYLIST_MARK;
const seasonUrl = (slug, season) => NPO + "/serie/" + slug + "/afleveringen/" + season;
function parseLink(url) {
	const [section, a, b, c] = (/^https?:\/\/(?:www\.)?npo\.nl\/start\/([^?#]+)/i.exec(url)?.[1] ?? "").split("/").filter((part) => part !== "");
	if (section === "live") return a === void 0 ? { kind: "liveChannel" } : {
		kind: "live",
		slug: a
	};
	if (a === void 0) return null;
	if (section === "afspelen" || section === "video") return {
		kind: "video",
		slug: a
	};
	if (section !== "serie") return null;
	if (b === void 0) return {
		kind: url.endsWith(PLAYLIST_MARK) ? "seriesPlaylist" : "series",
		slug: a
	};
	if (b === "afleveringen") return c === void 0 ? {
		kind: "series",
		slug: a
	} : {
		kind: "season",
		slug: a,
		season: c
	};
	return c === void 0 ? {
		kind: "season",
		slug: a,
		season: b
	} : {
		kind: "video",
		slug: c
	};
}

// src/plugin/mapping.ts
const PLATFORM = "NPO Start";
const nowSeconds = () => Math.floor(Date.now() / 1e3);
const idOf = (value) => new PlatformID(PLATFORM, value, plugin.config.id);
function isActive({ isStreamReady, available }, now) {
	return isStreamReady && (available.from ?? 0) <= now && (available.till === null || available.till > now);
}
/** Who can watch an item now. */
function accessOf(restrictions, now) {
	const active = (restrictions ?? []).filter((entry) => isActive(entry, now)).map((entry) => entry.subscriptionType);
	if (active.includes("free")) return "free";
	return active.includes("premium") ? "premium" : "none";
}
const accessNow = (program) => accessOf(program.restrictions, nowSeconds());
function imageOf(images) {
	const byRole = (role) => images?.find((image) => image.role === role)?.url;
	return byRole("default") ?? byRole("collection_item") ?? "";
}
const thumbnailsOf = (images) => {
	const url = imageOf(images);
	return new Thumbnails(url === "" ? [] : [new Thumbnail(url, 0)]);
};
/**
* The broadcast date. Some programmes are available before their broadcast. They get the date of their release,
* because Grayjay shows a video with a date in the future as not available yet.
*/
function dateOf(program, now) {
	const date = program.firstBroadcastDate ?? program.publishedDateTime ?? 0;
	if (date <= now) return date;
	const releases = (program.restrictions ?? []).filter((entry) => isActive(entry, now)).map((entry) => entry.available.from ?? now);
	return releases.length === 0 ? date : Math.min(...releases);
}
function authorOf(series) {
	if (!series) return new PlatformAuthorLink(idOf("npo"), PLATFORM, NPO, "");
	return new PlatformAuthorLink(idOf(series.guid), series.title, seriesUrl(series.slug), imageOf(series.images));
}
/** The title with the episode number before it, because Grayjay has no field for the number and cuts long titles at the end. */
const titleOf = ({ programKey, title }) => (/^\d+$/.test(programKey ?? "") ? "Afl. " + programKey + ": " : "") + title;
/** The fields that a programme has in a list and in its details. `series` is for lists that leave it out. */
function videoFields(program, series) {
	const now = nowSeconds();
	const url = videoUrl(program.slug);
	return {
		id: idOf(program.productId),
		name: titleOf(program) + (accessOf(program.restrictions, now) === "premium" ? " (NPO Plus)" : ""),
		thumbnails: thumbnailsOf(program.images),
		author: authorOf(program.series ?? series),
		datetime: dateOf(program, now),
		duration: program.durationInSeconds ?? 0,
		viewCount: 0,
		url,
		shareUrl: url,
		isLive: false
	};
}
function liveFields(live) {
	const url = liveUrl(live.slug);
	return {
		id: idOf(live.productId),
		name: live.title,
		thumbnails: thumbnailsOf(live.images),
		author: new PlatformAuthorLink(idOf("live"), "NPO Live", LIVE_CHANNEL_URL, ""),
		datetime: nowSeconds(),
		duration: 0,
		viewCount: 0,
		url,
		shareUrl: url,
		isLive: true
	};
}
const toVideo = (program, series) => new PlatformVideo(videoFields(program, series));
const toLiveVideo = (live) => new PlatformVideo(liveFields(live));
function toChannel(series) {
	const image = imageOf(series.images);
	return new PlatformChannel({
		id: idOf(series.guid),
		name: series.title,
		thumbnail: image,
		banner: image,
		subscribers: 0,
		description: series.synopsis ?? "",
		url: seriesUrl(series.slug),
		links: {}
	});
}
/** The fields that a season has in a list and in its details. */
function playlistFields(series, season) {
	return {
		id: idOf(season.guid),
		name: series.title + ": " + (season.label ? season.label : "Seizoen " + season.seasonKey),
		author: authorOf(series),
		datetime: 0,
		url: seasonUrl(series.slug, season.slug),
		thumbnail: imageOf(season.images) || imageOf(series.images),
		videoCount: -1
	};
}
const toPlaylist = (series, season) => new PlatformPlaylist(playlistFields(series, season));
/** The fields that a whole series has as a playlist. */
function seriesPlaylistFields(series) {
	return {
		id: idOf(series.guid),
		name: series.title,
		author: authorOf(series),
		datetime: 0,
		url: seriesPlaylistUrl(series.slug),
		thumbnail: imageOf(series.images),
		videoCount: -1
	};
}
const toSeriesPlaylist = (series) => new PlatformPlaylist(seriesPlaylistFields(series));

// src/plugin/sources.ts
const STREAM_LINK = "https://prod.npoplayer.nl/stream-link";
function refusal(reply, code, access) {
	if (access === "premium" && !currentProfile()?.hasSubscription) return new UnavailableException("This programme needs NPO Plus. Sign in with an account that has NPO Plus.");
	const reason = typeof reply?.body === "string" && reply.body !== "" ? reply.body : "code " + code;
	return new UnavailableException("NPO Start refused this video: " + reason);
}
/** Asks the player service for a stream. The token is its only proof, so the login stays with npo.nl. */
function streamOf(token, profileName, access) {
	const body = JSON.stringify({
		profileName,
		drmType: "widevine",
		referrerUrl: NPO
	});
	const response = http.POST(STREAM_LINK, body, {
		Authorization: token,
		"Content-Type": "application/json"
	}, false);
	let reply = null;
	try {
		reply = JSON.parse(response.body);
	} catch {}
	const stream = reply?.stream;
	if (!response.isOk || !stream) throw refusal(reply, response.code, access);
	return {
		url: stream.streamURL,
		licenseUri: stream.drmType ? stream.drm?.licenseUrl ?? "" : null,
		subtitles: (reply?.assets?.subtitles ?? []).map(({ name, location }) => ({
			name,
			url: location,
			format: "text/vtt"
		}))
	};
}
const isDesktop = () => bridge.buildPlatform !== "android";
/**
* Desktop 29 removes the XML declaration of a manifest but keeps the comment after it, and then its player cannot read the text.
* A byte range that starts at the root element leaves both out.
*/
function withReadableManifest(source, url) {
	const first = http.GET(url, {}, false).body.indexOf("<MPD");
	if (first < 0) throw new UnavailableException("NPO Start sent no readable live stream.");
	const modifyRequest = (address, headers) => {
		if (!/\.mpd(\?|$)/.test(address)) return {
			url: address,
			headers
		};
		return {
			url: address,
			headers: {
				...headers,
				Range: `bytes=${first}-`,
				"Accept-Encoding": "identity"
			},
			options: { impersonateTarget: "chrome136" }
		};
	};
	return Object.assign(source, { getRequestModifier: () => ({ modifyRequest }) });
}
function playableOf(productId, duration, access, live = false) {
	const token = domain("player-token", { productId }).jwt;
	const { url, licenseUri, subtitles } = streamOf(token, "dash", access);
	const fields = {
		name: "NPO Start",
		duration,
		url
	};
	if (licenseUri !== null) {
		const definition = {
			...fields,
			licenseUri
		};
		const source = new DashWidevineSource(definition);
		if (live && isDesktop()) return {
			source: withReadableManifest(source, url),
			subtitles
		};
		return {
			source,
			subtitles
		};
	}
	if (live && isDesktop()) return {
		source: new HLSSource({
			...fields,
			url: streamOf(token, "hls", access).url
		}),
		subtitles
	};
	return {
		source: new DashSource(fields),
		subtitles
	};
}

// src/plugin/details.ts
function contentDetails(url) {
	const link = parseLink(url);
	if (link?.kind === "video") return programDetails(link.slug);
	if (link?.kind === "live") return liveDetails(link.slug);
	throw new ScriptException("This link is not a video of NPO Start.");
}
function programDetails(slug) {
	const program = domain("program-detail", { slug });
	const { source, subtitles } = playableOf(program.productId, program.durationInSeconds ?? 0, accessNow(program));
	const { long, short, brief } = program.synopsis ?? {};
	return new PlatformVideoDetails({
		...videoFields(program),
		description: [progressLine(program.productId), long || short || brief || ""].filter((text) => text !== "").join("\n\n"),
		video: new VideoSourceDescriptor([source]),
		rating: new RatingLikes(0),
		subtitles
	});
}
function liveDetails(slug) {
	const live = domain("livestream", { slug });
	const { source, subtitles } = playableOf(live.productId, 0, "free", true);
	return new PlatformVideoDetails({
		...liveFields(live),
		description: "",
		video: new VideoSourceDescriptor([source]),
		live: source,
		rating: new RatingLikes(0),
		subtitles
	});
}
/**
* Desktop starts a protected live channel at the oldest point of the window, 3 hours ago for NPO 1.
* Grayjay skips this chapter once, and its player does not seek past the live point.
* The times are clock times, as the positions of these channels are. The other channels count from zero, so the chapter does not touch them.
* The chapter ends in a year, because Desktop keeps the chapters of a link for as long as it runs.
*/
function contentChapters(url) {
	if (!isDesktop() || parseLink(url)?.kind !== "live") return [];
	const now = Math.floor(Date.now() / 1e3);
	const year = 31536e3;
	return [{
		name: "Live",
		type: Type.Chapter.SKIPONCE,
		timeStart: now - year,
		timeEnd: now + year
	}];
}

// src/plugin/home.ts
/** The items of one collection, for the active profile. */
function itemsOf(row) {
	const query = {
		collectionId: row.collectionId,
		collectionType: row.type,
		partyId: partyId(),
		...profileQuery()
	};
	return domain("recommendation-collection", query).items ?? [];
}
/** One row of the home page per page. A row that fails, or that adds nothing, is passed over. */
var HomePager = class extends ContentPager {
	rows;
	known = /* @__PURE__ */ new Set();
	constructor(rows) {
		super([], true);
		this.rows = rows;
		const total = rows.length;
		const failures = this.load();
		if (total > 0 && failures === total) throw new ScriptException("NPO Start could not load the home page.");
	}
	/** Loads the next row that adds an item, and returns how many rows failed. */
	load() {
		let failures = 0;
		this.results = [];
		while (this.results.length === 0) {
			const row = this.rows.shift();
			if (row === void 0) break;
			try {
				this.results = this.contentOf(row);
			} catch {
				failures++;
			}
		}
		this.hasMore = this.rows.length > 0;
		return failures;
	}
	contentOf(row) {
		const added = itemsOf(row).filter((item) => !this.known.has(item.productId));
		for (const item of added) this.known.add(item.productId);
		return added.map((item) => {
			if (row.type === "SERIES") return toSeriesPlaylist(item);
			return row.type === "LIVESTREAM" ? toLiveVideo(item) : toVideo(item);
		});
	}
	nextPage() {
		this.load();
		return this;
	}
};
function homeFeed() {
	const { collections } = domain("recommendation-layout", {
		layoutId: "home",
		partyId: partyId(),
		...profileQuery()
	});
	return new HomePager((collections ?? []).filter(({ type }) => [
		"PROGRAM",
		"SERIES",
		"LIVESTREAM"
	].includes(type)));
}

// src/plugin/history.ts
/**
* The programmes that the user started and did not finish.
* NPO gives no date, and Grayjay ignores a video without one. So the date is the time of the import, one second apart to keep the order.
*/
function userHistory() {
	if (!currentProfile()) return new VideoPager([], false);
	const programs = itemsOf({
		collectionId: "continue-watching-v0",
		type: "PROGRAM"
	});
	const progress = programs.length === 0 ? [] : progressOf(programs.map(({ productId }) => productId));
	const now = Math.floor(Date.now() / 1e3);
	const videos = programs.flatMap((program, index) => {
		const playbackTime = Math.floor(progress.find(({ item_id }) => item_id === program.productId)?.seconds_watched ?? 0);
		if (playbackTime <= 0) return [];
		const fields = {
			...videoFields(program),
			playbackTime,
			playbackDate: now - index
		};
		return [new PlatformVideo(fields)];
	});
	return new VideoPager(videos, false);
}

// src/plugin/series.ts
const NEWEST = "-firstBroadcastDate";
const NOT_A_SERIES = "This link is not a series of NPO Start.";
const keyParts = (season) => season.seasonKey.split("_").map((part) => Number(part) || 0);
/** Sorts seasons. NPO gives them in no useful order. A key such as "26_10" has a year and is newer than a plain number. */
function newestFirst(seasons) {
	return seasons.toSorted((left, right) => {
		const [a, b] = [keyParts(left), keyParts(right)];
		return b.length - a.length || (b[0] ?? 0) - (a[0] ?? 0) || (b[1] ?? 0) - (a[1] ?? 0);
	});
}
const seasonsOf = (series) => newestFirst(domain("series-seasons", {
	slug: series.slug,
	type: series.type,
	includePremiumContent: true
}));
/** The episodes of a season, newest first. NPO sorts them by episode number, and that is not always the order of the dates. */
function episodesOf(season) {
	return domain("programs-by-season", {
		guid: season.guid,
		sort: NEWEST,
		includePremiumContent: true
	}).toSorted((a, b) => (b.firstBroadcastDate ?? 0) - (a.firstBroadcastDate ?? 0));
}
/** The newest episodes of a series, and then one season per page. The seasons load when the user asks for page two. */
var EpisodePager = class extends VideoPager {
	series;
	known = /* @__PURE__ */ new Set();
	seasons;
	constructor(series) {
		super([], true);
		this.series = series;
		this.results = this.unknownOf(domain("programs-by-series", {
			seriesGuid: series.guid,
			limit: 20,
			sort: NEWEST
		}));
	}
	/** The videos that no earlier page had. */
	unknownOf(programs) {
		const added = programs.filter((program) => !this.known.has(program.productId));
		for (const program of added) this.known.add(program.productId);
		return added.map((program) => toVideo(program, this.series));
	}
	nextPage() {
		this.seasons ??= seasonsOf(this.series);
		this.results = [];
		while (this.results.length === 0 && this.seasons[0] !== void 0) {
			this.results = this.unknownOf(episodesOf(this.seasons[0]));
			this.seasons.shift();
		}
		this.hasMore = this.seasons.length > 0;
		return this;
	}
};
function seriesOf(url) {
	const link = parseLink(url);
	if (link?.kind !== "series") throw new ScriptException(NOT_A_SERIES);
	return domain("series-detail", { slug: link.slug });
}
const isLiveChannel = (url) => parseLink(url)?.kind === "liveChannel";
/** The channel that holds the live channels. */
function liveChannel() {
	return new PlatformChannel({
		id: idOf("live"),
		name: "NPO Live",
		thumbnail: "",
		banner: "",
		subscribers: 0,
		description: "The live channels of NPO Start.",
		url: LIVE_CHANNEL_URL,
		links: {}
	});
}
function channelOf(url) {
	return isLiveChannel(url) ? liveChannel() : toChannel(seriesOf(url));
}
function channelContents(url) {
	if (!isLiveChannel(url)) return new EpisodePager(seriesOf(url));
	const channels = domain("guide-channels");
	return new VideoPager(channels.flatMap(({ livestream }) => livestream ? [toLiveVideo(livestream)] : []), false);
}
function channelPlaylists(url) {
	if (isLiveChannel(url)) return new PlaylistPager([], false);
	const series = seriesOf(url);
	return new PlaylistPager(seasonsOf(series).map((season) => toPlaylist(series, season)), false);
}
/** The episodes of a series from the first to the last, one season per page. */
var SeriesPlaylistPager = class extends VideoPager {
	series;
	seasons;
	constructor(series) {
		super([], true);
		this.series = series;
		this.seasons = seasonsOf(series).toReversed();
		this.nextPage();
	}
	nextPage() {
		this.results = [];
		while (this.results.length === 0 && this.seasons[0] !== void 0) {
			this.results = firstToLast(this.series, this.seasons[0]);
			this.seasons.shift();
		}
		this.hasMore = this.seasons.length > 0;
		return this;
	}
};
const firstToLast = (series, season) => episodesOf(season).toReversed().map((program) => toVideo(program, series));
/** The playlist of a link: a whole series or one season. */
function playlistOf(url) {
	const link = parseLink(url);
	if (link?.kind !== "seriesPlaylist") return seasonPlaylist(url);
	const series = domain("series-detail", { slug: link.slug });
	return new PlatformPlaylistDetails({
		...seriesPlaylistFields(series),
		contents: new SeriesPlaylistPager(series)
	});
}
/** A season as a playlist, from its first episode to its last. */
function seasonPlaylist(url) {
	const link = parseLink(url);
	if (link?.kind !== "season") throw new ScriptException("This link is not a season of NPO Start.");
	const series = domain("series-detail", { slug: link.slug });
	const season = seasonsOf(series).find((entry) => entry.slug === link.season);
	if (!season) throw new UnavailableException("NPO Start did not find this season.");
	const videos = firstToLast(series, season);
	return new PlatformPlaylistDetails({
		...playlistFields(series, season),
		videoCount: videos.length,
		contents: new VideoPager(videos, false)
	});
}

// src/plugin/search.ts
function find(searchType, text) {
	const searchQuery = text.trim();
	if (searchQuery === "") return [];
	const subscriptionType = bridge.isLoggedIn() ? "premium" : "anonymous";
	return domain("search-collection-items", {
		searchType,
		searchQuery,
		subscriptionType,
		partyId: partyId()
	}).items ?? [];
}
function searchVideos(query) {
	const programs = find("broadcasts", query);
	return new VideoPager(programs.map((program) => toVideo(program)), false);
}
/** Grayjay Desktop does not open a pasted channel link, so this search is the way to the channel "NPO Live". */
function searchSeries(query) {
	const live = /\b(?:npo|live)\b/i.test(query) ? [liveChannel()] : [];
	return new ChannelPager([...live, ...find("series", query).map(toChannel)], false);
}
const searchPlaylists = (query) => new PlaylistPager(find("series", query).map(toSeriesPlaylist), false);

// src/NpoScript.ts
source.enable = (_config, settings, savedState) => {
	resetState();
	state.settings = settings ?? {};
	try {
		const saved = JSON.parse(savedState ?? "null");
		if (typeof saved?.partyId === "string") state.partyId = saved.partyId;
	} catch {}
};
source.saveState = () => JSON.stringify({ partyId: partyId() });
source.getHome = homeFeed;
source.getUserHistory = userHistory;
source.getSearchCapabilities = () => new ResultCapabilities([Type.Feed.Videos], [], []);
source.searchSuggestions = () => [];
source.search = (query) => searchVideos(query);
source.searchChannels = searchSeries;
source.searchPlaylists = searchPlaylists;
source.isContentDetailsUrl = (url) => {
	const kind = parseLink(url)?.kind;
	return kind === "video" || kind === "live";
};
source.getContentDetails = contentDetails;
source.getContentChapters = contentChapters;
source.isChannelUrl = (url) => {
	const kind = parseLink(url)?.kind;
	return kind === "series" || kind === "liveChannel";
};
source.getChannel = channelOf;
source.getChannelCapabilities = () => new ResultCapabilities([Type.Feed.Videos], [Type.Order.Chronological], []);
source.getChannelContents = (url) => channelContents(url);
source.getChannelPlaylists = channelPlaylists;
source.isPlaylistUrl = (url) => {
	const kind = parseLink(url)?.kind;
	return kind === "season" || kind === "seriesPlaylist";
};
source.getPlaylist = playlistOf;
