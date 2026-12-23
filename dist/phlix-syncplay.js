// src/messages.ts
var e = {
	GROUP_CREATE: "syncplay_group_create",
	GROUP_JOIN: "syncplay_group_join",
	GROUP_LEAVE: "syncplay_group_leave",
	GROUP_STATE: "syncplay_group_state",
	GROUP_LIST: "syncplay_group_list",
	PLAYBACK_PLAY: "syncplay_playback_play",
	PLAYBACK_PAUSE: "syncplay_playback_pause",
	PLAYBACK_SEEK: "syncplay_playback_seek",
	PLAYBACK_QUEUE: "syncplay_playback_queue",
	PLAYBACK_SYNC: "syncplay_playback_sync",
	CHAT: "syncplay_chat",
	TYPING: "syncplay_typing",
	HOST_TRANSFER: "syncplay_host_transfer",
	HOST_ELECT: "syncplay_host_elect",
	TIME_PING: "syncplay_time_ping",
	TIME_PONG: "syncplay_time_pong",
	TIME_SYNC: "syncplay_time_sync",
	ERROR: "syncplay_error",
	INFO: "syncplay_info"
}, t = 1, n = Object.freeze([
	e.GROUP_CREATE,
	e.GROUP_JOIN,
	e.GROUP_LEAVE,
	e.GROUP_STATE,
	e.GROUP_LIST,
	e.PLAYBACK_PLAY,
	e.PLAYBACK_PAUSE,
	e.PLAYBACK_SEEK,
	e.PLAYBACK_QUEUE,
	e.PLAYBACK_SYNC,
	e.CHAT,
	e.TYPING,
	e.HOST_TRANSFER,
	e.HOST_ELECT,
	e.TIME_PING,
	e.TIME_PONG,
	e.TIME_SYNC,
	e.ERROR,
	e.INFO
]);
function r(e) {
	return n.includes(e);
}
var i = Object.freeze([
	"UNKNOWN_MESSAGE",
	"HANDLER_ERROR",
	"NOT_AUTHENTICATED",
	"NOT_IN_GROUP",
	"NOT_HOST",
	"INVALID_NEW_HOST",
	"MEMBER_NOT_FOUND",
	"SAME_HOST",
	"CREATE_FAILED",
	"JOIN_FAILED",
	"LEAVE_FAILED",
	"PROTOCOL_VERSION_MISMATCH",
	"syncplay.create_failed",
	"syncplay.join_failed",
	"syncplay.leave_failed",
	"syncplay.group_limit_reached",
	"syncplay.group_not_found",
	"syncplay.invalid_password",
	"syncplay.group_full",
	"syncplay.queue_limit_exceeded"
]);
function a(e) {
	return i.includes(e);
}
// \0@oxc-project+runtime@0.163.0/helpers/esm/typeof.js
function o(e) {
	"@babel/helpers - typeof";
	return o = typeof Symbol == "function" && typeof Symbol.iterator == "symbol" ? function(e) {
		return typeof e;
	} : function(e) {
		return e && typeof Symbol == "function" && e.constructor === Symbol && e !== Symbol.prototype ? "symbol" : typeof e;
	}, o(e);
}
// \0@oxc-project+runtime@0.163.0/helpers/esm/toPrimitive.js
function s(e, t) {
	if (o(e) != "object" || !e) return e;
	var n;
	if (typeof Symbol < "u" && (n = e[Symbol.toPrimitive]) !== void 0) {
		var r = n.call(e, t || "default");
		if (o(r) != "object") return r;
		throw TypeError("@@toPrimitive must return a primitive value.");
	}
	return (t === "string" ? String : Number)(e);
}
// \0@oxc-project+runtime@0.163.0/helpers/esm/defineProperty.js
function c(e, t, n) {
	return (t = function(e) {
		var t = s(e, "string");
		return o(t) == "symbol" ? t : t + "";
	}(t)) in e ? Object.defineProperty(e, t, {
		value: n,
		enumerable: !0,
		configurable: !0,
		writable: !0
	}) : e[t] = n, e;
}
// \0@oxc-project+runtime@0.163.0/helpers/esm/objectSpread2.js
function l(e, t) {
	var n = Object.keys(e);
	if (Object.getOwnPropertySymbols) {
		var r = Object.getOwnPropertySymbols(e);
		t && (r = r.filter(function(t) {
			return Object.getOwnPropertyDescriptor(e, t).enumerable;
		})), n.push.apply(n, r);
	}
	return n;
}
function u(e) {
	for (var t = 1; t < arguments.length; t++) {
		var n = arguments[t] == null ? {} : arguments[t];
		t % 2 ? l(Object(n), !0).forEach(function(t) {
			c(e, t, n[t]);
		}) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(n)) : l(Object(n)).forEach(function(t) {
			Object.defineProperty(e, t, Object.getOwnPropertyDescriptor(n, t));
		});
	}
	return e;
}
// src/framing.ts
function d(e, t, n) {
	return u(u({}, t), {}, {
		type: e,
		protocol_version: 1,
		timestamp: n()
	});
}
function f(e) {
	let t = e;
	if (typeof e == "string") try {
		t = JSON.parse(e);
	} catch (e) {
		return null;
	}
	if (typeof t != "object" || !t || Array.isArray(t)) return null;
	let n = t;
	if (typeof n.type != "string") return null;
	let r = n.data, i = !("protocol_version" in n) && typeof r == "object" && r && !Array.isArray(r) ? (() => {
		let e = {};
		for (let t of Object.keys(n)) t !== "data" && Object.defineProperty(e, t, {
			value: n[t],
			enumerable: !0,
			writable: !0,
			configurable: !0
		});
		return u(u({}, r), e);
	})() : n;
	return p(i), i;
}
function p(e) {
	return typeof e.type == "string" && r(e.type);
}
function m(e) {
	return JSON.stringify(e);
}
// src/time-sync.ts
var h = 5, g = 1e3, _ = 50, v = .1, y = .99, b = 1.01, x = class {
	constructor(e) {
		c(this, "samples", []), c(this, "driftRate", 1), c(this, "now", void 0), c(this, "samplesVersion", 0), c(this, "cacheVersion", -1), c(this, "cachedOffset", 0), c(this, "cachedLatency", 0), c(this, "cachedIsStable", !1), this.now = e;
	}
	addSample(e, t, n, r) {
		if (!Number.isFinite(e) || !Number.isFinite(t) || !Number.isFinite(n) || !Number.isFinite(r)) return !1;
		let i = r - e - (n - t);
		if (i < 0 || i > 1e3) return !1;
		let a = i / 2, o = t - e - Math.trunc(a);
		return this.samples.push({
			offset: o,
			rtt: i,
			timestamp: this.now() / 1e3
		}), this.samples.length > 10 && this.samples.shift(), this.samplesVersion++, this.updateDriftRate(), !0;
	}
	ensureWindowCache() {
		this.cacheVersion !== this.samplesVersion && (this.cachedOffset = this.computeOffset(), this.cachedLatency = this.computeLatency(), this.cachedIsStable = this.computeIsStable(), this.cacheVersion = this.samplesVersion);
	}
	getOffset() {
		return this.ensureWindowCache(), this.cachedOffset;
	}
	computeOffset() {
		if (this.samples.length === 0) return 0;
		let e = this.samples.slice(-5), t = 0, n = 0;
		for (let r of e) {
			let e = 1 / Math.max(1, r.rtt);
			t += r.offset * e, n += e;
		}
		return n === 0 ? 0 : Math.round(t / n);
	}
	getLatency() {
		return this.ensureWindowCache(), this.cachedLatency;
	}
	computeLatency() {
		if (this.samples.length === 0) return 0;
		let e = this.samples.slice(-5), t = 0;
		for (let n of e) t += n.rtt / 2;
		return Math.trunc(t / Math.max(1, e.length));
	}
	isStable() {
		return this.ensureWindowCache(), this.cachedIsStable;
	}
	computeIsStable() {
		if (this.samples.length < 5) return !1;
		let e = this.samples.slice(-5).map((e) => e.offset), t = e.reduce((e, t) => e + t, 0) / e.length, n = 0;
		for (let r of e) {
			let e = r - t;
			n += e * e;
		}
		return n / e.length < 50;
	}
	updateDriftRate() {
		if (this.samples.length < 2) return;
		let e = this.samples.slice(-5);
		if (e.length < 2) return;
		let t = e[0], n = e[e.length - 1];
		if (t === void 0 || n === void 0) return;
		let r = n.timestamp - t.timestamp;
		if (r <= 0) return;
		let i = (n.offset - t.offset) / r;
		this.driftRate = 1 + v * i / 1e3, this.driftRate = Math.min(b, Math.max(y, this.driftRate));
	}
	getDriftRate() {
		return this.driftRate;
	}
	getSampleCount() {
		return this.samples.length;
	}
	getSynchronizedTime(e) {
		return e + this.getOffset();
	}
	getAdjustedPosition(e, t, n) {
		let r = this.getSynchronizedTime(n);
		return e + Math.max(0, r - t) * this.driftRate;
	}
	reset() {
		this.samples = [], this.driftRate = 1, this.samplesVersion++;
	}
	getSampleAgeMs() {
		let e = this.samples[this.samples.length - 1];
		return e === void 0 ? null : Math.max(0, this.now() - e.timestamp * 1e3);
	}
	getStatus() {
		return {
			offset: this.getOffset(),
			latency: this.getLatency(),
			driftRate: this.driftRate,
			isStable: this.isStable(),
			sampleCount: this.samples.length
		};
	}
}, S = 3e4;
function C(e, t) {
	if (e === null) return !0;
	let n = t - e;
	return !(n >= 0 && n <= 1e3);
}
function w(e) {
	var t;
	let { schedule: n, cancel: r, ping: i, now: a } = e;
	if (typeof n != "function" || typeof r != "function" || typeof i != "function" || typeof a != "function") throw TypeError("startPinger requires schedule, cancel, ping and now functions");
	let o = (t = e.intervalMs) == null ? S : t;
	if (!Number.isInteger(o) || o < 1) throw RangeError(`startPinger intervalMs must be an integer >= 1, got ${String(o)}`);
	let s = !1, c = null, l = null, u = () => {
		if (s) return;
		let e = Math.trunc(a());
		C(l, e) && (l = e, i()), s || (c = n(u, o));
	};
	return u(), { stop() {
		if (s) return;
		s = !0;
		let e = c;
		c = null, e !== null && r(e);
	} };
}
// src/client.ts
var T = 250, E = 2e3, D = 2, O = 2e3, k = 4e12, A = 4e12, j = .5, M = 2, N = 256, P = 2048, F = 512, I = class t {
	constructor(e) {
		var n;
		c(this, "send", void 0), c(this, "now", void 0), c(this, "memberId", void 0), c(this, "memberName", void 0), c(this, "options", void 0), c(this, "timeSync", void 0), c(this, "seekThrottleMs", void 0), c(this, "seekWindowOpen", !1), c(this, "pendingSeek", null), c(this, "seekFlushTimer", null), c(this, "seekWindowDeadlineMs", 0), c(this, "group", null), c(this, "clampDuration", null), c(this, "stateFoldStamp", null), c(this, "intendsMembership", !0), c(this, "destroyed", !1), c(this, "lastPingSendTime", null), c(this, "connectionEpoch", 0), c(this, "pingEpoch", 0), c(this, "consecutiveSyncRejections", 0), c(this, "consecutiveUnansweredPings", 0), this.options = e, this.send = e.send, this.now = e.now, this.memberId = e.memberId, this.memberName = (n = e.memberName) == null ? "Host" : n, this.timeSync = new x(e.now), this.seekThrottleMs = t.parseSeekThrottleMs(e.seekThrottleMs);
	}
	static parseSeekThrottleMs(e) {
		if (e === void 0) return T;
		if (typeof e != "number" || !Number.isFinite(e) || e < 0 || e > 0x7fffffff) throw TypeError(`SyncPlayClient: seekThrottleMs must be a finite number in [0, 2147483647] (0 disables the seek coalescing throttle), got ${String(e)}`);
		return e;
	}
	static parsePasswordHash(e) {
		if (e !== void 0) {
			if (typeof e != "string" || !/^([0-9a-f]{64})$/.test(e)) throw TypeError(`SyncPlayClient: passwordHash must be undefined or 64 lowercase hex characters (unsalted SHA-256 hex; SPEC §4/§8.2, canonical form of the server gate SyncPlayManager::groupPasswordGate) — this library ships canonical form only: a present-but-malformed value is refused as a local fail-fast (stricter than the server, whose gate case-folds before matching) and is never shipped or coerced. Got a ${typeof e}.`);
			return e;
		}
	}
	static assertPosition(e, t) {
		if (typeof t != "number" || !Number.isFinite(t) || t < 0) throw TypeError(`SyncPlayClient: ${e} must be a finite number >= 0, got ${typeof t == "number" ? String(t) : typeof t}`);
	}
	getTimeSync() {
		return this.timeSync;
	}
	getGroup() {
		return this.group;
	}
	getMemberId() {
		return this.memberId;
	}
	isHost() {
		return this.group !== null && this.group.host_id === this.memberId;
	}
	adoptServerIdentity(e) {
		if (typeof e != "string" || e === "") throw TypeError("SyncPlayClient: adoptServerIdentity requires the server-stamped `your_id` as a non-empty string (SPEC §9.2 — it arrives via onState/onIdentityMismatch), got " + (typeof e == "string" ? "an empty string" : `a ${typeof e}`) + ".");
		return this.destroyed || e === this.memberId ? !1 : (this.memberId = e, !0);
	}
	getSynchronizedTime() {
		return this.timeSync.getSynchronizedTime(this.now());
	}
	isSyncReady() {
		return this.timeSync.getSampleCount() > 0;
	}
	createGroup(n, r) {
		let i = t.parsePasswordHash(r);
		if (this.destroyed) return;
		let a = {
			group_name: n,
			member_id: this.memberId,
			member_name: this.memberName
		};
		i !== void 0 && (a.password_hash = i), this.intendsMembership = !0, this.dispatch(e.GROUP_CREATE, a);
	}
	joinGroup(n, r) {
		let i = t.parsePasswordHash(r);
		if (this.destroyed) return;
		let a = {
			group_id: n,
			member_id: this.memberId,
			member_name: this.memberName
		};
		i !== void 0 && (a.password_hash = i), this.intendsMembership = !0, this.dispatch(e.GROUP_JOIN, a);
	}
	leaveGroup() {
		if (this.group === null) return !1;
		this.cancelSeekCoalescing();
		let t = this.group.group_id;
		return this.group = null, this.clampDuration = null, this.intendsMembership = !1, this.dispatch(e.GROUP_LEAVE, {
			group_id: t,
			member_id: this.memberId
		}), !0;
	}
	sendPlay(n) {
		return t.assertPosition("position", n), this.group !== null && (this.dispatch(e.PLAYBACK_PLAY, u({
			group_id: this.group.group_id,
			member_id: this.memberId,
			position: n
		}, this.isSyncReady() ? { server_time: this.getSynchronizedTime() } : {})), !0);
	}
	sendPause(n) {
		return t.assertPosition("position", n), this.group !== null && (this.dispatch(e.PLAYBACK_PAUSE, u({
			group_id: this.group.group_id,
			member_id: this.memberId,
			position: n
		}, this.isSyncReady() ? { server_time: this.getSynchronizedTime() } : {})), !0);
	}
	sendSeek(e, n) {
		return t.assertPosition("fromPosition", e), t.assertPosition("toPosition", n), this.group === null ? !1 : this.seekWindowOpen ? (this.pendingSeek = {
			from: e,
			to: n,
			stampedAtMs: Math.trunc(this.now()),
			windowDeadlineMs: this.seekWindowDeadlineMs
		}, !0) : (this.dispatchSeek(e, n), this.seekThrottleMs > 0 && !this.seekWindowOpen && this.openSeekWindow(), !0);
	}
	seekTo(e) {
		if (t.assertPosition("toPosition", e), this.group === null) return !1;
		let n = this.group.playback_position;
		return !Number.isFinite(n) || n < 0 ? !1 : this.sendSeek(n, e);
	}
	dispatchSeek(t, n) {
		this.group !== null && this.dispatch(e.PLAYBACK_SEEK, u({
			group_id: this.group.group_id,
			member_id: this.memberId,
			from_position: t,
			to_position: n
		}, this.isSyncReady() ? { server_time: this.getSynchronizedTime() } : {}));
	}
	openSeekWindow() {
		this.seekWindowOpen = !0, this.seekWindowDeadlineMs = Math.trunc(this.now()) + this.seekThrottleMs, this.seekFlushTimer = setTimeout(() => {
			try {
				this.closeSeekWindow();
			} catch (n) {
				try {
					var e, t;
					(e = (t = this.options).onFrameDropped) == null || e.call(t, "send-failed", null);
				} catch (e) {}
			}
		}, this.seekThrottleMs);
	}
	closeSeekWindow() {
		this.seekWindowOpen = !1, this.seekFlushTimer = null;
		let e = this.pendingSeek;
		e !== null && (this.pendingSeek = null, this.group !== null && (Math.trunc(this.now()) - e.stampedAtMs > this.seekThrottleMs + E || (this.dispatchSeek(e.from, e.to), !this.destroyed && this.group !== null && this.seekThrottleMs > 0 && !this.seekWindowOpen && this.openSeekWindow())));
	}
	cancelSeekCoalescing() {
		this.pendingSeek = null, this.seekFlushTimer !== null && (clearTimeout(this.seekFlushTimer), this.seekFlushTimer = null), this.seekWindowOpen = !1;
	}
	reportPosition(n, r) {
		return t.assertPosition("position", n), this.group !== null && (this.dispatch(e.PLAYBACK_SYNC, u({
			group_id: this.group.group_id,
			member_id: this.memberId,
			position: n,
			is_playing: r
		}, this.isSyncReady() ? { server_time: this.getSynchronizedTime() } : {})), !0);
	}
	listGroups() {
		return !this.destroyed && (this.dispatch(e.GROUP_LIST, {}), !0);
	}
	sendQueue(t) {
		if (!Array.isArray(t)) throw TypeError("SyncPlayClient: queue must be an array");
		let n = [];
		for (let e of t) {
			if (typeof e != "object" || !e || typeof e.media_id != "string") throw TypeError("SyncPlayClient: every queue item needs a string media_id");
			let t = { media_id: e.media_id };
			e.media_info !== void 0 && (t.media_info = e.media_info), n.push(t);
		}
		return this.group !== null && (this.dispatch(e.PLAYBACK_QUEUE, {
			group_id: this.group.group_id,
			queue: n
		}), !0);
	}
	transferHost(t) {
		if (typeof t != "string" || t === "") throw TypeError("SyncPlayClient: newHostId must be a non-empty string");
		return this.group !== null && (this.dispatch(e.HOST_TRANSFER, {
			group_id: this.group.group_id,
			current_host_id: this.memberId,
			new_host_id: t
		}), !0);
	}
	sendChat(t) {
		return this.group !== null && (this.dispatch(e.CHAT, {
			group_id: this.group.group_id,
			member_id: this.memberId,
			message: t
		}), !0);
	}
	sendTyping(t) {
		return this.group !== null && (this.dispatch(e.TYPING, {
			group_id: this.group.group_id,
			member_id: this.memberId,
			is_typing: t
		}), !0);
	}
	pingTime() {
		if (this.destroyed) return;
		let t = Math.trunc(this.now());
		if (C(this.lastPingSendTime, t)) {
			if (this.lastPingSendTime !== null && (this.consecutiveUnansweredPings += 1, this.consecutiveUnansweredPings === D)) {
				var n, r;
				(n = (r = this.options).onSyncDegraded) == null || n.call(r, this.consecutiveUnansweredPings, "unanswered_ping");
			}
			this.lastPingSendTime = t, this.pingEpoch = this.connectionEpoch, this.dispatch(e.TIME_PING, { client_time: t });
		}
	}
	requestTimeSync() {
		return !this.destroyed && (this.dispatch(e.TIME_SYNC, {}), !0);
	}
	onDisconnect() {
		var e, t;
		this.destroyed || (this.cancelSeekCoalescing(), this.connectionEpoch += 1, this.timeSync.reset(), this.consecutiveSyncRejections = 0, this.consecutiveUnansweredPings = 0, this.group = null, this.clampDuration = null, this.lastPingSendTime = null, (e = (t = this.options).onDisconnect) == null || e.call(t));
	}
	destroy() {
		this.destroyed = !0, this.cancelSeekCoalescing(), this.timeSync.reset(), this.group = null, this.clampDuration = null, this.lastPingSendTime = null;
	}
	handleIncoming(t) {
		if (this.destroyed) return;
		let n = f(t);
		if (n === null) {
			var r, i;
			(r = (i = this.options).onFrameDropped) == null || r.call(i, "undecodable", t);
			return;
		}
		if (!p(n)) {
			var a, o;
			(a = (o = this.options).onUnknownFrame) == null || a.call(o, n);
			return;
		}
		let s = n;
		if ("protocol_version" in s) {
			let e = s.protocol_version;
			if (typeof e != "number" || !Number.isInteger(e) || e < 1 || e > 1) {
				var c, l;
				(c = (l = this.options).onFrameDropped) == null || c.call(l, "malformed", s);
				return;
			}
		}
		switch (s.type) {
			case e.TIME_PONG:
				this.handleTimePong(s);
				break;
			case e.GROUP_STATE:
				this.handleGroupState(s);
				break;
			case e.PLAYBACK_PLAY:
				this.handlePlayback("play", s);
				break;
			case e.PLAYBACK_PAUSE:
				this.handlePlayback("pause", s);
				break;
			case e.PLAYBACK_SEEK:
				this.handleSeek(s);
				break;
			case e.HOST_ELECT:
				this.handleHostElect(s);
				break;
			case e.INFO:
				this.handleInfo(s);
				break;
			case e.ERROR:
				this.handleError(s);
				break;
			case e.TYPING:
				this.handleTyping(s);
				break;
			case e.HOST_TRANSFER:
				this.handleHostTransfer(s);
				break;
			case e.PLAYBACK_SYNC:
				this.handlePlaybackSync(s);
				break;
			case e.TIME_SYNC:
				this.handleTimeSync(s);
				break;
			case e.GROUP_LIST:
				this.handleGroupList(s);
				break;
			case e.CHAT:
				this.handleChat(s);
				break;
			case e.PLAYBACK_QUEUE:
				this.handlePlaybackQueueBroadcast(s);
				break;
			default:
				var u, d;
				(u = (d = this.options).onUnknownFrame) == null || u.call(d, s);
		}
	}
	handleTimePong(e) {
		let n = this.lastPingSendTime;
		if (n === null) return;
		let r = e, i = typeof r.client_time == "number" && Number.isFinite(r.client_time) ? r.client_time : null;
		if (i !== null && i !== n || this.pingEpoch !== this.connectionEpoch) return;
		this.consecutiveUnansweredPings = 0;
		let a = Math.trunc(this.now()), o = i == null ? n : i;
		if (i === null && !t.pongFallbackRoundOk(o, r.server_time, a)) {
			var s, c;
			this.consecutiveSyncRejections += 1, (s = (c = this.options).onSyncDegraded) == null || s.call(c, this.consecutiveSyncRejections, "rejected_pong");
			return;
		}
		this.lastPingSendTime = null;
		let l = typeof r.server_time == "number" && Number.isFinite(r.server_time) ? t.pongServerTimeOrReject(o, r.server_time) : null;
		if (l === null) {
			var u, d;
			this.consecutiveSyncRejections += 1, (u = (d = this.options).onSyncDegraded) == null || u.call(d, this.consecutiveSyncRejections, "rejected_pong");
		} else if (this.timeSync.addSample(o, l, l, a)) {
			var f, p;
			this.consecutiveSyncRejections = 0, (f = (p = this.options).onSync) == null || f.call(p, {
				offset: this.timeSync.getOffset(),
				latency: this.timeSync.getLatency(),
				isStable: this.timeSync.isStable()
			});
		} else {
			var m, h;
			this.consecutiveSyncRejections += 1, (m = (h = this.options).onSyncDegraded) == null || m.call(h, this.consecutiveSyncRejections, "rejected_pong");
		}
	}
	static logCapFired(e, t, n) {
		console.warn(`[phlix/syncplay] ${e} cardinality ${n} exceeds protocol ceiling ${t} — frame refused whole (S-sp-017)`);
	}
	static normalizeMembers(e, t) {
		let n;
		if (Array.isArray(e)) {
			let t = e.filter((e) => typeof e == "object" && !!e && typeof e.id == "string");
			t.length < e.length && console.warn(`[phlix/syncplay] members array: ${e.length - t.length} row(s) skipped (non-object or non-string id) — no '' mint (S-sp-017)`), n = t;
		} else n = e && typeof e == "object" ? Object.entries(e).filter(([, e]) => typeof e == "object" && !!e).map(([e, t]) => u(u({}, t), {}, { id: e })) : [];
		return n.map((e) => ({
			id: e.id,
			name: typeof e.name == "string" ? e.name : "",
			is_host: e.id === t,
			joined_at: typeof e.joined_at == "number" && Number.isFinite(e.joined_at) ? e.joined_at : 0
		}));
	}
	static freezeGroup(e) {
		for (let t of e.members) Object.freeze(t);
		if (Object.freeze(e.members), e.queue !== void 0) {
			for (let t of e.queue) Object.freeze(t);
			Object.freeze(e.queue);
		}
		return Object.freeze(e);
	}
	static foldHostId(e, n) {
		return t.freezeGroup(u(u({}, e), {}, {
			host_id: n,
			members: e.members.map((e) => u(u({}, e), {}, { is_host: e.id === n }))
		}));
	}
	static serverTimeToMs(e) {
		return e < 1e12 ? e * 1e3 : e;
	}
	static saneServerStamp(e) {
		if (!(typeof e != "number" || !Number.isFinite(e) || e < 1e3)) return e >= 1e12 && e < k || e >= 1e9 && e < 4e9 ? t.serverTimeToMs(e) : void 0;
	}
	static serverTimeOrNow(e, n) {
		var r;
		return (r = t.saneServerStamp(e)) == null ? n() : r;
	}
	static pongRoundIsRealClock(e) {
		return e >= 1e12 || e >= 1e9 && e < 4e9;
	}
	static pongFallbackRoundOk(e, n, r) {
		if (!t.pongRoundIsRealClock(e) || typeof n != "number" || !Number.isFinite(n)) return !0;
		let i = t.pongServerTimeOrReject(e, n);
		return i === null || i >= e && i <= r;
	}
	static pongServerTimeOrReject(e, n) {
		if (t.pongRoundIsRealClock(e)) {
			var r;
			return (r = t.saneServerStamp(n)) == null ? null : r;
		}
		return n;
	}
	static normalizeQueue(e) {
		if (Array.isArray(e)) return e.filter((e) => typeof e == "object" && !!e).map((e) => {
			let t = { media_id: typeof e.media_id == "string" ? e.media_id : "" };
			return typeof e.media_info == "object" && e.media_info !== null && (t.media_info = e.media_info), typeof e.added_at == "number" && Number.isFinite(e.added_at) && (t.added_at = e.added_at), (typeof e.added_by == "string" || e.added_by === null) && (t.added_by = e.added_by), t;
		});
	}
	static normalizeNudge(e) {
		if (typeof e != "object" || !e) return;
		let n = e, r = {}, i = t.finiteOrUndefined(n.drift_ms);
		i !== void 0 && (r.drift_ms = i), (n.direction === "behind" || n.direction === "ahead") && (r.direction = n.direction);
		let a = t.nudgeRateOrUndefined(n.suggested_rate);
		a !== void 0 && (r.suggested_rate = a);
		let o = t.nonnegOrUndefined(n.tolerance_ms);
		o !== void 0 && (r.tolerance_ms = o);
		let s = t.nonnegOrUndefined(n.cooldown_ms);
		return s !== void 0 && (r.cooldown_ms = s), r;
	}
	static strOr(e, t) {
		return typeof e == "string" ? e : t;
	}
	static strOrNull(e) {
		return typeof e == "string" ? e : null;
	}
	static finiteOr(e, t) {
		return typeof e == "number" && Number.isFinite(e) ? e : t;
	}
	static finiteOrUndefined(e) {
		return typeof e == "number" && Number.isFinite(e) ? e : void 0;
	}
	static flagOrReject(e, t) {
		return e === void 0 ? t : typeof e == "boolean" ? e : void 0;
	}
	static nudgeRateOrUndefined(e) {
		if (!(typeof e != "number" || !Number.isFinite(e) || e < .9 || e > 1.1)) return e;
	}
	static nonnegOrUndefined(e) {
		if (!(typeof e != "number" || !Number.isFinite(e) || e < 0)) return e;
	}
	static nonnegOrNull(e) {
		return typeof e != "number" || !Number.isFinite(e) || e < 0 ? null : e;
	}
	positionOrDrop(e, t) {
		if (typeof e != "number" || !Number.isFinite(e) || e < 0) return null;
		let n = this.clampDuration;
		return n !== null && e > n.duration && (typeof t != "string" || t === n.mediaId) ? n.duration : e;
	}
	static clampedPosition(e, n) {
		let r = t.finiteOr(e, 0);
		return r < 0 ? 0 : n !== null && n > 0 && r > n ? n : r;
	}
	static playbackState(e) {
		return e === "playing" || e === "paused" || e === "buffering" || e === "stopped" ? e : "stopped";
	}
	handleGroupState(e) {
		var n, r, i, a;
		if (!this.intendsMembership) {
			var o, s;
			(o = (s = this.options).onFrameDropped) == null || o.call(s, "malformed", e);
			return;
		}
		let c = e, l = c.group;
		if (typeof l != "object" || !l) {
			var u, d;
			(u = (d = this.options).onFrameDropped) == null || u.call(d, "malformed", e);
			return;
		}
		if (typeof l.group_id != "string") {
			var f, p;
			(f = (p = this.options).onFrameDropped) == null || f.call(p, "malformed", e);
			return;
		}
		let m = l.members, h = Array.isArray(m) ? m.length : typeof m == "object" && m ? Object.keys(m).length : -1;
		if (h < 0) {
			var g, _;
			(g = (_ = this.options).onFrameDropped) == null || g.call(_, "malformed", e);
			return;
		}
		if (h > 256) {
			var v, y;
			t.logCapFired("members", 256, h), (v = (y = this.options).onFrameDropped) == null || v.call(y, "malformed", e);
			return;
		}
		if (Array.isArray(l.queue) && l.queue.length > 2048) {
			var b, x;
			t.logCapFired("queue", P, l.queue.length), (b = (x = this.options).onFrameDropped) == null || b.call(x, "malformed", e);
			return;
		}
		let S = l.group_id, C = t.strOrNull(l.host_id), w = t.saneServerStamp(e.timestamp);
		if (w !== void 0 && this.stateFoldStamp !== null && this.stateFoldStamp.groupId === S && this.stateFoldStamp.stampMs - w > O) {
			var T, E;
			(T = (E = this.options).onFrameDropped) == null || T.call(E, "malformed", e);
			return;
		}
		this.group !== null && this.group.group_id !== S && (this.cancelSeekCoalescing(), this.clampDuration = null);
		let D = this.group, k = t.normalizeMembers(l.members, C), A = t.strOrNull(l.current_media_id), j = t.nonnegOrNull(l.current_media_duration);
		j !== null && j > 0 ? this.clampDuration = {
			mediaId: A,
			duration: j
		} : (this.clampDuration === null || this.clampDuration.mediaId !== A) && (this.clampDuration = null);
		let M = {
			group_id: S,
			group_name: t.strOr(l.group_name, ""),
			members: k,
			host_id: C,
			current_media_id: A,
			current_media_duration: j,
			playback_position: t.clampedPosition(l.playback_position, (n = (r = this.clampDuration) == null ? void 0 : r.duration) == null ? null : n),
			playback_state: t.playbackState(l.playback_state)
		}, N = t.finiteOrUndefined(l.member_count);
		N !== void 0 && (M.member_count = N);
		let F = t.normalizeQueue(l.queue);
		F !== void 0 && (M.queue = F);
		let I = t.finiteOrUndefined(l.created_at);
		I !== void 0 && (M.created_at = I);
		let L = t.finiteOrUndefined(l.last_activity_at);
		L !== void 0 && (M.last_activity_at = L), this.group = t.freezeGroup(M);
		let R = this.pendingSeek;
		if (R !== null) {
			let e = this.group.playback_position;
			(R.to >= R.from ? e >= R.to : e <= R.to) && this.cancelSeekCoalescing();
		}
		if (w === void 0 ? this.stateFoldStamp !== null && this.stateFoldStamp.groupId !== S && (this.stateFoldStamp = null) : this.stateFoldStamp = {
			groupId: S,
			stampMs: w
		}, D !== null && D.group_id === S) {
			let e = new Set(k.map((e) => e.id));
			for (let t of D.members) if (!e.has(t.id)) {
				var z, B;
				(z = (B = this.options).onMemberLeft) == null || z.call(B, {
					id: t.id,
					name: t.name
				});
			}
		}
		(i = (a = this.options).onState) == null || i.call(a, this.group, typeof c.your_id == "string" ? c.your_id : void 0);
		let V = c.your_id;
		if (typeof V == "string" && V !== this.memberId) {
			var H, U;
			(H = (U = this.options).onIdentityMismatch) == null || H.call(U, V, this.memberId);
		}
	}
	handlePlayback(e, n) {
		var r, i;
		if (this.group === null) {
			var a, o;
			(a = (o = this.options).onFrameDropped) == null || a.call(o, "malformed", n);
			return;
		}
		if (typeof n.member_id != "string") {
			var s, c;
			(s = (c = this.options).onFrameDropped) == null || s.call(c, "malformed", n);
			return;
		}
		if (n.member_id === this.memberId) return;
		let l = this.positionOrDrop(n.position, n.current_media_id);
		if (l === null) {
			var u, d;
			(u = (d = this.options).onFrameDropped) == null || u.call(d, "malformed", n);
			return;
		}
		let f = t.serverTimeOrNow(n.server_time, () => this.getSynchronizedTime());
		(r = (i = this.options).onPlaybackCommand) == null || r.call(i, {
			type: e,
			position: l,
			serverTime: f
		});
	}
	handleSeek(e) {
		var n, r;
		if (this.group === null) {
			var i, a;
			(i = (a = this.options).onFrameDropped) == null || i.call(a, "malformed", e);
			return;
		}
		if (typeof e.member_id != "string") {
			var o, s;
			(o = (s = this.options).onFrameDropped) == null || o.call(s, "malformed", e);
			return;
		}
		if (e.member_id === this.memberId) return;
		let c = this.positionOrDrop(e.to_position, e.current_media_id);
		if (c === null) {
			var l, u;
			(l = (u = this.options).onFrameDropped) == null || l.call(u, "malformed", e);
			return;
		}
		let d = t.serverTimeOrNow(e.server_time, () => this.getSynchronizedTime());
		(n = (r = this.options).onPlaybackCommand) == null || n.call(r, {
			type: "seek",
			position: c,
			serverTime: d
		});
	}
	handleHostElect(e) {
		var n, r;
		let i = e, a = t.strOrNull(i.elected_id);
		if (this.group !== null) {
			let e = typeof i.elected_by == "string" && i.elected_by !== "" ? i.elected_by : null, n = this.group, r = e !== null && e !== this.memberId ? n.members.filter((t) => t.id !== e) : n.members;
			if (r.length !== n.members.length) {
				var o, s;
				let i = n.members.find((t) => t.id === e);
				if (n = u(u({}, n), {}, { members: r }), this.group = t.foldHostId(n, a), i !== void 0) {
					var c, l;
					(c = (l = this.options).onMemberLeft) == null || c.call(l, {
						id: i.id,
						name: i.name
					});
				}
				(o = (s = this.options).onHostChanged) == null || o.call(s, a);
				return;
			}
			if (a === n.host_id) return;
			this.group = t.foldHostId(n, a);
		}
		(n = (r = this.options).onHostChanged) == null || n.call(r, a);
	}
	handleInfo(e) {
		let t = e;
		if (this.group !== null && typeof t.member_id == "string" && typeof t.member_name == "string") {
			var n, r;
			(n = (r = this.options).onMemberJoined) == null || n.call(r, {
				id: t.member_id,
				name: t.member_name
			});
		}
		if (typeof t.message == "string") {
			var i, a;
			(i = (a = this.options).onInfo) == null || i.call(a, t.message);
		}
	}
	handleError(e) {
		var t, n;
		let r = e, i = typeof r.error_code == "string" ? r.error_code : typeof r.code == "string" ? r.code : "UNKNOWN", a = typeof r.message == "string" ? r.message : "Unknown error", o = typeof r.details == "object" && r.details !== null && !Array.isArray(r.details) ? r.details : void 0;
		(t = (n = this.options).onError) == null || t.call(n, i, a, o);
	}
	handleTyping(e) {
		var n, r;
		let i = e;
		if (typeof i.member_id != "string") {
			var a, o;
			(a = (o = this.options).onFrameDropped) == null || a.call(o, "malformed", e);
			return;
		}
		let s = t.flagOrReject(i.is_typing, !1);
		if (s === void 0) {
			var c, l;
			(c = (l = this.options).onFrameDropped) == null || c.call(l, "malformed", e);
		} else (n = (r = this.options).onMemberTyping) == null || n.call(r, i.member_id, s);
	}
	handleChat(e) {
		var n, r;
		let i = e;
		if (typeof i.member_id != "string" || typeof i.message != "string") {
			var a, o;
			(a = (o = this.options).onFrameDropped) == null || a.call(o, "malformed", e);
			return;
		}
		let s = typeof i.member_name == "string" ? i.member_name : "", c = t.saneServerStamp(e.timestamp);
		(n = (r = this.options).onChat) == null || n.call(r, i.member_id, s, i.message, c);
	}
	handlePlaybackQueueBroadcast(e) {
		var n, r;
		let i = this.group;
		if (i === null) {
			var a, o;
			(a = (o = this.options).onFrameDropped) == null || a.call(o, "malformed", e);
			return;
		}
		let s = e;
		if (Array.isArray(s.queue) && s.queue.length > 2048) {
			var c, l;
			t.logCapFired("queue", P, s.queue.length), (c = (l = this.options).onFrameDropped) == null || c.call(l, "malformed", e);
			return;
		}
		let d = t.normalizeQueue(s.queue);
		if (d === void 0) {
			var f, p;
			(f = (p = this.options).onFrameDropped) == null || f.call(p, "malformed", e);
		} else this.group = t.freezeGroup(u(u({}, i), {}, { queue: d })), (n = (r = this.options).onQueueChanged) == null || n.call(r, d);
	}
	handleHostTransfer(e) {
		var n, r;
		if (this.group === null) {
			var i, a;
			(i = (a = this.options).onFrameDropped) == null || i.call(a, "malformed", e);
			return;
		}
		let o = e;
		if (typeof o.current_host_id != "string" || typeof o.new_host_id != "string") {
			var s, c;
			(s = (c = this.options).onFrameDropped) == null || s.call(c, "malformed", e);
		} else this.group = t.foldHostId(this.group, o.new_host_id), (n = (r = this.options).onHostTransfer) == null || n.call(r, o.current_host_id, o.new_host_id);
	}
	handlePlaybackSync(e) {
		var n, r;
		if (this.group === null) {
			var i, a;
			(i = (a = this.options).onFrameDropped) == null || i.call(a, "malformed", e);
			return;
		}
		if (typeof e.member_id != "string") {
			var o, s;
			(o = (s = this.options).onFrameDropped) == null || o.call(s, "malformed", e);
			return;
		}
		let c = e.member_id, l = this.positionOrDrop(e.position, e.current_media_id);
		if (l === null) {
			var u, d;
			(u = (d = this.options).onFrameDropped) == null || u.call(d, "malformed", e);
			return;
		}
		let f = t.flagOrReject(e.is_playing, !1);
		if (f === void 0) {
			var p, m;
			(p = (m = this.options).onFrameDropped) == null || p.call(m, "malformed", e);
			return;
		}
		let h = t.serverTimeOrNow(e.server_time, () => this.getSynchronizedTime()), g = c === this.memberId ? t.normalizeNudge(e.nudge) : void 0;
		if ((n = (r = this.options).onPlaybackSync) == null || n.call(r, c, l, f, h, g), g !== void 0) {
			var _, v;
			(_ = (v = this.options).onNudge) == null || _.call(v, c, g);
		}
	}
	handleTimeSync(e) {
		var t, n;
		let r = e;
		if (typeof r.member_id != "string" || typeof r.group_id != "string" || !(typeof r.server_time == "number" && Number.isFinite(r.server_time)) || !(typeof r.offset_ms == "number" && Number.isFinite(r.offset_ms)) || !(typeof r.latency_ms == "number" && Number.isFinite(r.latency_ms)) || !(typeof r.drift_rate == "number" && Number.isFinite(r.drift_rate)) || typeof r.is_stable != "boolean") {
			var i, a;
			(i = (a = this.options).onFrameDropped) == null || i.call(a, "malformed", e);
		} else if (Math.abs(r.offset_ms) > A || r.latency_ms < 0 || r.latency_ms > 1e3 || r.drift_rate < j || r.drift_rate > M) {
			var o, s;
			(o = (s = this.options).onFrameDropped) == null || o.call(s, "malformed", e);
		} else (t = (n = this.options).onTimeSync) == null || t.call(n, {
			memberId: r.member_id,
			groupId: r.group_id,
			serverTimeSec: r.server_time,
			offsetMs: r.offset_ms,
			latencyMs: r.latency_ms,
			driftRate: r.drift_rate,
			isStable: r.is_stable
		});
	}
	handleGroupList(e) {
		var n, r;
		let i = e.groups;
		if (!Array.isArray(i)) {
			var a, o;
			(a = (o = this.options).onFrameDropped) == null || a.call(o, "malformed", e);
			return;
		}
		if (i.length > 512) {
			var s, c;
			t.logCapFired("group_list", 512, i.length), (s = (c = this.options).onFrameDropped) == null || s.call(c, "malformed", e);
			return;
		}
		let l = i.filter((e) => typeof e == "object" && !!e && typeof e.id == "string").map((e) => ({
			id: e.id,
			name: typeof e.name == "string" ? e.name : "",
			member_count: t.finiteOr(e.member_count, 0),
			has_password: typeof e.has_password == "boolean" && e.has_password,
			current_media: typeof e.current_media == "string" ? e.current_media : null,
			is_playing: typeof e.is_playing == "boolean" && e.is_playing
		}));
		(n = (r = this.options).onGroupList) == null || n.call(r, l);
	}
	dispatch(e, t) {
		this.send(d(e, t, this.now));
	}
};
export { n as ALL_MESSAGE_TYPES, i as ALL_SYNCPLAY_ERROR_CODES, v as DRIFT_CORRECTION_FACTOR, b as DRIFT_RATE_MAX, y as DRIFT_RATE_MIN, g as MAX_ACCEPTABLE_RTT, F as MAX_GROUP_LIST_ROWS, N as MAX_MEMBERS_PER_FRAME, P as MAX_QUEUE_ITEMS_PER_FRAME, h as OFFSET_SAMPLE_COUNT, S as PING_INTERVAL_MS, t as PROTOCOL_VERSION, _ as STABILITY_VARIANCE_THRESHOLD, e as SYNCPLAY_MESSAGE_TYPES, I as SyncPlayClient, x as TimeSync, f as decodeMessage, d as encodeMessage, p as isCanonicalFrame, a as isSyncPlayErrorCode, r as isValidMessageType, m as serializeMessage, w as startPinger, C as timePingAllowed };

//# sourceMappingURL=phlix-syncplay.js.map