import type { PageServerLoad } from './$types';
import { FOOTBALL_DATA_API_TOKEN } from '$env/static/private';
import { env } from '$env/dynamic/private';

type Fixture = {
	id: number;
	utcDate: string;
	homeTeam: { id: number; name: string };
	awayTeam: { id: number; name: string };
	status: string;
};

type TeamOption = {
	id: number;
	name: string;
};

type TeamRecentStats = {
	teamId: number;
	teamName: string;
	matches: number;
	scoredPerMatch: number;
	concededPerMatch: number;
	wins: number;
	draws: number;
	losses: number;
	recentMatches: Array<{
		opponent: string;
		homeOrAway: 'H' | 'A';
		gf: number;
		ga: number;
		result: 'W' | 'D' | 'L';
		utcDate: string;
	}>;
	homeSplit: { matches: number; scoredPerMatch: number; concededPerMatch: number };
	awaySplit: { matches: number; scoredPerMatch: number; concededPerMatch: number };
};

type StandingRow = {
	teamId: number;
	teamName: string;
	position: number;
	points: number;
	playedGames: number;
	goalsFor: number;
	goalsAgainst: number;
	goalDifference: number;
};

type Prediction = {
	homeWin: number;
	draw: number;
	awayWin: number;
	homeGoals: number;
	awayGoals: number;
	topScorelines: Array<{ score: string; probability: number }>;
};

type PlayerStat = {
	name: string;
	teamId: number;
	teamName: string;
	goals: number;
	assists: number;
	playedMatches: number;
	photoUrl?: string | null;
};

const API_BASE = 'https://api.football-data.org/v4';
const COMPETITION = 'PL';

type CachedValue<T> = { expiresAt: number; value: T };
const cache = new Map<string, CachedValue<unknown>>();
const CACHE_TTL_MS = 15 * 60 * 1000; // default 15 minutes

function getCached<T>(key: string): T | undefined {
	const hit = cache.get(key) as CachedValue<T> | undefined;
	if (!hit) return undefined;
	if (Date.now() > hit.expiresAt) return undefined;
	return hit.value;
}

function setCached<T>(key: string, value: T) {
	cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

function setCachedWithTTL<T>(key: string, value: T, ttlMs: number) {
	cache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

class RateLimitError extends Error {
	status = 429 as const;
	retryAfterSeconds?: number;
	constructor(message: string, retryAfterSeconds?: number) {
		super(message);
		this.name = 'RateLimitError';
		this.retryAfterSeconds = retryAfterSeconds;
	}
}

const poisson = (lambda: number, k: number): number =>
	Math.exp(-lambda) * Math.pow(lambda, k) / factorial(k);

const factorial = (n: number): number => {
	if (n <= 1) return 1;
	let result = 1;
	for (let i = 2; i <= n; i++) result *= i;
	return result;
};

const round = (value: number, places = 3): number => {
	const m = 10 ** places;
	return Math.round(value * m) / m;
};

async function fdFetch(path: string) {
	const response = await fetch(`${API_BASE}${path}`, {
		headers: {
			'X-Auth-Token': FOOTBALL_DATA_API_TOKEN
		}
	});
	if (!response.ok) {
		if (response.status === 429) {
			const retryAfter = Number(response.headers.get('retry-after') ?? '0') || undefined;
			throw new RateLimitError(`football-data API error: 429 (rate limited)`, retryAfter);
		}
		throw new Error(`football-data API error: ${response.status} ${response.statusText}`);
	}
	return response.json();
}

function buildPrediction(home: TeamRecentStats, away: TeamRecentStats): Prediction {
	// Basic model: expected goals from each team's recent attack and opponent recent defence.
	const homeExpected = clamp((home.scoredPerMatch * away.concededPerMatch) ** 0.5, 0.3, 3.2);
	const awayExpected = clamp((away.scoredPerMatch * home.concededPerMatch) ** 0.5, 0.3, 3.2);

	let homeWin = 0;
	let draw = 0;
	let awayWin = 0;
	const scorelines: Array<{ score: string; probability: number }> = [];

	for (let h = 0; h <= 5; h++) {
		for (let a = 0; a <= 5; a++) {
			const p = poisson(homeExpected, h) * poisson(awayExpected, a);
			scorelines.push({ score: `${h}-${a}`, probability: p });
			if (h > a) homeWin += p;
			else if (h === a) draw += p;
			else awayWin += p;
		}
	}

	scorelines.sort((x, y) => y.probability - x.probability);

	return {
		homeWin: round(homeWin * 100, 1),
		draw: round(draw * 100, 1),
		awayWin: round(awayWin * 100, 1),
		homeGoals: round(homeExpected, 2),
		awayGoals: round(awayExpected, 2),
		topScorelines: scorelines.slice(0, 5).map((s) => ({
			score: s.score,
			probability: round(s.probability * 100, 2)
		}))
	};
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

function buildFallback() {
	const teamOptions: TeamOption[] = [
		{ id: 65, name: 'Manchester City' },
		{ id: 61, name: 'Chelsea' },
		{ id: 57, name: 'Arsenal' },
		{ id: 64, name: 'Liverpool' }
	];

	const fixtures: Fixture[] = [
		{
			id: 1,
			utcDate: new Date().toISOString(),
			homeTeam: { id: 65, name: 'Manchester City' },
			awayTeam: { id: 61, name: 'Chelsea' },
			status: 'SCHEDULED'
		},
		{
			id: 2,
			utcDate: new Date(Date.now() + 86400000).toISOString(),
			homeTeam: { id: 57, name: 'Arsenal' },
			awayTeam: { id: 64, name: 'Liverpool' },
			status: 'SCHEDULED'
		}
	];

	const selectedTeam = teamOptions[0];
	const selectedFixture = fixtures[0];

	const homeStats: TeamRecentStats = {
		teamId: 65,
		teamName: 'Manchester City',
		matches: 8,
		scoredPerMatch: 2.3,
		concededPerMatch: 0.9,
		wins: 6,
		draws: 1,
		losses: 1,
		recentMatches: [],
		homeSplit: { matches: 4, scoredPerMatch: 2.4, concededPerMatch: 0.8 },
		awaySplit: { matches: 4, scoredPerMatch: 2.2, concededPerMatch: 1.0 }
	};
	const awayStats: TeamRecentStats = {
		teamId: 61,
		teamName: 'Chelsea',
		matches: 8,
		scoredPerMatch: 1.8,
		concededPerMatch: 1.2,
		wins: 4,
		draws: 2,
		losses: 2,
		recentMatches: [],
		homeSplit: { matches: 4, scoredPerMatch: 1.9, concededPerMatch: 1.1 },
		awaySplit: { matches: 4, scoredPerMatch: 1.7, concededPerMatch: 1.3 }
	};
	const prediction = buildPrediction(homeStats, awayStats);

	const standings: StandingRow[] = [
		{
			teamId: 65,
			teamName: 'Manchester City',
			position: 2,
			points: 62,
			playedGames: 29,
			goalsFor: 64,
			goalsAgainst: 29,
			goalDifference: 35
		},
		{
			teamId: 61,
			teamName: 'Chelsea',
			position: 7,
			points: 43,
			playedGames: 29,
			goalsFor: 49,
			goalsAgainst: 43,
			goalDifference: 6
		}
	];

	return {
		apiLive: false,
		apiMessage:
			'Using fallback sample data. Add FOOTBALL_DATA_API_TOKEN in dashboard/.env for live fixtures and stats.',
		teamOptions,
		selectedTeam,
		fixtures,
		selectedFixture,
		homeCrest: null as string | null,
		awayCrest: null as string | null,
		homeStats,
		awayStats,
		homeTopPlayers: [
			{ name: 'Erling Haaland', teamId: 65, teamName: 'Manchester City', goals: 22, assists: 5, playedMatches: 26 },
			{ name: 'Phil Foden', teamId: 65, teamName: 'Manchester City', goals: 12, assists: 7, playedMatches: 25 },
			{ name: 'Julian Alvarez', teamId: 65, teamName: 'Manchester City', goals: 8, assists: 6, playedMatches: 24 }
		] as PlayerStat[],
		awayTopPlayers: [
			{ name: 'Cole Palmer', teamId: 61, teamName: 'Chelsea', goals: 16, assists: 8, playedMatches: 25 },
			{ name: 'Nicolas Jackson', teamId: 61, teamName: 'Chelsea', goals: 9, assists: 3, playedMatches: 23 },
			{ name: 'Raheem Sterling', teamId: 61, teamName: 'Chelsea', goals: 7, assists: 5, playedMatches: 22 }
		] as PlayerStat[],
		prediction,
		standings
	};
}

async function fetchTeamRecentStats(teamId: number, teamName: string): Promise<TeamRecentStats> {
	const cacheKey = `recent:${teamId}`;
	const cached = getCached<TeamRecentStats>(cacheKey);
	if (cached) return cached;

	const data = await fdFetch(`/teams/${teamId}/matches?competitions=${COMPETITION}&status=FINISHED&limit=8`);
	const matches = (data.matches ?? []) as Array<{
		utcDate: string;
		homeTeam: { id: number; name: string };
		awayTeam: { id: number; name: string };
		score: { fullTime: { home: number | null; away: number | null } };
	}>;

	let scored = 0;
	let conceded = 0;
	let wins = 0;
	let draws = 0;
	let losses = 0;

	let homeScored = 0;
	let homeConceded = 0;
	let homeWins = 0;
	let homeDraws = 0;
	let homeLosses = 0;
	let homeMatches = 0;

	let awayScored = 0;
	let awayConceded = 0;
	let awayWins = 0;
	let awayDraws = 0;
	let awayLosses = 0;
	let awayMatches = 0;

	const recentMatches: TeamRecentStats['recentMatches'] = [];

	for (const m of matches) {
		const isHome = m.homeTeam.id === teamId;
		const gf = isHome ? m.score.fullTime.home : m.score.fullTime.away;
		const ga = isHome ? m.score.fullTime.away : m.score.fullTime.home;
		if (gf === null || ga === null) continue;

		scored += gf;
		conceded += ga;
		if (gf > ga) wins++;
		else if (gf === ga) draws++;
		else losses++;

		const opponent = isHome ? m.awayTeam.name : m.homeTeam.name;
		const result: 'W' | 'D' | 'L' = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
		recentMatches.push({
			opponent,
			homeOrAway: isHome ? 'H' : 'A',
			gf,
			ga,
			result,
			utcDate: m.utcDate
		});

		if (isHome) {
			homeMatches += 1;
			homeScored += gf;
			homeConceded += ga;
			if (gf > ga) homeWins++;
			else if (gf === ga) homeDraws++;
			else homeLosses++;
		} else {
			awayMatches += 1;
			awayScored += gf;
			awayConceded += ga;
			if (gf > ga) awayWins++;
			else if (gf === ga) awayDraws++;
			else awayLosses++;
		}
	}

	// Keep recent matches ordered oldest -> newest for graphs.
	const recentSortedDesc = recentMatches
		.slice()
		.sort((a, b) => new Date(b.utcDate).getTime() - new Date(a.utcDate).getTime());
	const recentLast = recentSortedDesc.slice(0, 8);
	recentLast.sort((a, b) => new Date(a.utcDate).getTime() - new Date(b.utcDate).getTime());

	const validMatches = Math.max(wins + draws + losses, 1);
	const homeValid = Math.max(homeMatches, 1);
	const awayValid = Math.max(awayMatches, 1);

	const computed: TeamRecentStats = {
		teamId,
		teamName,
		matches: validMatches,
		scoredPerMatch: round(scored / validMatches, 2),
		concededPerMatch: round(conceded / validMatches, 2),
		wins,
		draws,
		losses,
		recentMatches: recentLast,
		homeSplit: {
			matches: homeMatches,
			scoredPerMatch: round(homeScored / homeValid, 2),
			concededPerMatch: round(homeConceded / homeValid, 2)
		},
		awaySplit: {
			matches: awayMatches,
			scoredPerMatch: round(awayScored / awayValid, 2),
			concededPerMatch: round(awayConceded / awayValid, 2)
		}
	};

	setCached(cacheKey, computed);
	return computed;
}

async function fetchStandings() {
	const cached = getCached<unknown>('standings');
	if (cached) return cached as unknown as { standings: Array<{ table: unknown[] }> };

	const data = await fdFetch(`/competitions/${COMPETITION}/standings`);
	// Standings change slowly; cache longer.
	setCachedWithTTL('standings', data, 60 * 60 * 1000);
	return data as unknown as { standings: Array<{ table: unknown[] }> };
}

async function fetchNextFixtureForTeam(teamId: number): Promise<Fixture | undefined> {
	const cacheKey = `next:${teamId}`;
	const cached = getCached<Fixture | undefined>(cacheKey);
	if (cached !== undefined) return cached;

	// Avoid per-team scheduled calls (rate-limit heavy). Fetch a wider fixture window once,
	// then select the next match for the team.
	const fixturesKey = 'fixturesWindow';
	const cachedWindow = getCached<Fixture[]>(fixturesKey);
	let fixtures: Fixture[] | undefined = cachedWindow;
	if (!fixtures) {
		const today = new Date();
		const toDate = new Date(today.getTime() + 60 * 86400000);
		const from = today.toISOString().slice(0, 10);
		const to = toDate.toISOString().slice(0, 10);
		const data = await fdFetch(
			`/competitions/${COMPETITION}/matches?status=SCHEDULED&dateFrom=${from}&dateTo=${to}`
		);
		fixtures = (data.matches ?? []) as Fixture[];
		setCachedWithTTL(fixturesKey, fixtures, 30 * 60 * 1000);
	}

	const next = fixtures
		.filter((m) => m.homeTeam.id === teamId || m.awayTeam.id === teamId)
		.sort((a, b) => new Date(a.utcDate).getTime() - new Date(b.utcDate).getTime())[0];

	// Next fixture can be cached moderately.
	setCachedWithTTL(cacheKey, next, 30 * 60 * 1000);
	return next;
}

async function fetchScorers(): Promise<PlayerStat[]> {
	const cacheKey = 'scorers';
	const cached = getCached<PlayerStat[]>(cacheKey);
	if (cached) return cached;

	const data = await fdFetch(`/competitions/${COMPETITION}/scorers?limit=60`);
	const scorers = (data.scorers ?? []) as Array<{
		player: { name: string };
		team: { id: number; name: string };
		goals: number | null;
		assists: number | null;
		playedMatches: number | null;
	}>;

	const mapped: PlayerStat[] = scorers.map((s) => ({
		name: s.player.name,
		teamId: s.team.id,
		teamName: s.team.name,
		goals: s.goals ?? 0,
		assists: s.assists ?? 0,
		playedMatches: s.playedMatches ?? 0,
		photoUrl: null
	}));
	// Scorers list updates slowly; cache longer.
	setCachedWithTTL(cacheKey, mapped, 6 * 60 * 60 * 1000);
	return mapped;
}

async function fetchWikipediaPlayerPhoto(name: string): Promise<string | null> {
	const cacheKey = `playerPhoto:${name.toLowerCase()}`;
	const cached = getCached<string | null>(cacheKey);
	if (cached !== undefined) return cached;

	try {
		const query = encodeURIComponent(`${name} footballer`);
		const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${query}&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=160`;
		const res = await fetch(url, {
			headers: {
				'User-Agent': 'pldashboard-lite/1.0 (local development)'
			}
		});

		if (!res.ok) {
			setCachedWithTTL(cacheKey, null, 12 * 60 * 60 * 1000);
			return null;
		}

		const data = (await res.json()) as {
			query?: { pages?: Record<string, { thumbnail?: { source?: string } }> };
		};
		const pages = data.query?.pages ? Object.values(data.query.pages) : [];
		const photo = pages[0]?.thumbnail?.source ?? null;
		setCachedWithTTL(cacheKey, photo, 7 * 24 * 60 * 60 * 1000);
		return photo;
	} catch {
		setCachedWithTTL(cacheKey, null, 12 * 60 * 60 * 1000);
		return null;
	}
}

function normalizeName(value: string): string {
	return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function fetchSportsDbTeamPlayers(
	teamName: string
): Promise<Array<{ name: string; photoUrl: string | null }>> {
	const cacheKey = `sportsdb:team:${teamName.toLowerCase()}`;
	const cached = getCached<Array<{ name: string; photoUrl: string | null }>>(cacheKey);
	if (cached) return cached;

	try {
		const apiKey = env.THESPORTSDB_API_KEY || '3';
		const url = `https://www.thesportsdb.com/api/v1/json/${apiKey}/searchplayers.php?t=${encodeURIComponent(teamName)}`;
		const res = await fetch(url);
		if (!res.ok) {
			setCachedWithTTL(cacheKey, [], 30 * 60 * 1000);
			return [];
		}

		const data = (await res.json()) as {
			player?: Array<{ strPlayer?: string; strCutout?: string; strThumb?: string }>;
		};
		const players =
			data.player?.map((p) => ({
				name: p.strPlayer ?? '',
				photoUrl: p.strCutout ?? p.strThumb ?? null
			})) ?? [];

		setCachedWithTTL(cacheKey, players, 12 * 60 * 60 * 1000);
		return players;
	} catch {
		setCachedWithTTL(cacheKey, [], 30 * 60 * 1000);
		return [];
	}
}

function pickSportsDbPhoto(
	playerName: string,
	teamPlayers: Array<{ name: string; photoUrl: string | null }>
): string | null {
	const norm = normalizeName(playerName);
	const direct = teamPlayers.find((p) => normalizeName(p.name) === norm && p.photoUrl);
	if (direct?.photoUrl) return direct.photoUrl;

	// Fuzzy fallback: surname match.
	const parts = playerName.split(' ').filter(Boolean);
	const surname = normalizeName(parts[parts.length - 1] ?? playerName);
	const fuzzy = teamPlayers.find((p) => normalizeName(p.name).includes(surname) && p.photoUrl);
	return fuzzy?.photoUrl ?? null;
}

async function enrichPlayersWithPhotos(
	players: PlayerStat[],
	teamName: string
): Promise<PlayerStat[]> {
	const teamPlayers = await fetchSportsDbTeamPlayers(teamName);
	return Promise.all(
		players.map(async (p) => {
			const sportsDbPhoto = pickSportsDbPhoto(p.name, teamPlayers);
			if (sportsDbPhoto) {
				return { ...p, photoUrl: sportsDbPhoto };
			}
			// Backup source if no photo in TheSportsDB
			return { ...p, photoUrl: await fetchWikipediaPlayerPhoto(p.name) };
		})
	);
}

async function fetchTeamCrest(teamId: number): Promise<string | null> {
	const cacheKey = `crest:${teamId}`;
	const cached = getCached<string | null>(cacheKey);
	if (cached !== undefined) return cached;

	const data = await fdFetch(`/teams/${teamId}`);
	const crest = (data.crest ?? data.crestUrl ?? null) as string | null;
	// Crests are stable; cache for a day.
	setCachedWithTTL(cacheKey, crest, 24 * 60 * 60 * 1000);
	return crest;
}

export const load: PageServerLoad = async ({ url }) => {
	if (!FOOTBALL_DATA_API_TOKEN) {
		return buildFallback();
	}

	try {
		const standingsRes = await fetchStandings();
		const table = (standingsRes.standings?.[0]?.table ?? []) as Array<{
			position: number;
			team: { id: number; name: string };
			points: number;
			playedGames: number;
			goalsFor: number;
			goalsAgainst: number;
			goalDifference: number;
		}>;

		const teamOptions: TeamOption[] = table.map((row) => ({
			id: row.team.id,
			name: row.team.name
		}));

		const selectedTeamId = Number(url.searchParams.get('teamId')) || teamOptions[0]?.id;
		const selectedTeam = teamOptions.find((t) => t.id === selectedTeamId) ?? teamOptions[0];

		const selectedFixture = await fetchNextFixtureForTeam(selectedTeam.id);
		if (!selectedFixture) {
			return {
				...buildFallback(),
				apiLive: true,
				apiMessage: `Could not find a scheduled next match for ${selectedTeam.name}. Try again later.`
			};
		}

		const [homeStats, awayStats] = await Promise.all([
			fetchTeamRecentStats(selectedFixture.homeTeam.id, selectedFixture.homeTeam.name),
			fetchTeamRecentStats(selectedFixture.awayTeam.id, selectedFixture.awayTeam.name)
		]);

		const prediction = buildPrediction(homeStats, awayStats);

		// Player endpoints can be rate-limited; keep the rest of the dashboard working.
		let homeTopPlayers: PlayerStat[] = [];
		let awayTopPlayers: PlayerStat[] = [];
		try {
			const scorers = await fetchScorers();
			homeTopPlayers = scorers
				.filter((p) => p.teamId === selectedFixture.homeTeam.id)
				.sort((a, b) => b.goals + b.assists - (a.goals + a.assists))
				.slice(0, 5);
			awayTopPlayers = scorers
				.filter((p) => p.teamId === selectedFixture.awayTeam.id)
				.sort((a, b) => b.goals + b.assists - (a.goals + a.assists))
				.slice(0, 5);
			homeTopPlayers = await enrichPlayersWithPhotos(
				homeTopPlayers,
				selectedFixture.homeTeam.name
			);
			awayTopPlayers = await enrichPlayersWithPhotos(
				awayTopPlayers,
				selectedFixture.awayTeam.name
			);
		} catch (e) {
			console.error(e);
		}

		const standingRows = table
			.filter(
				(row) =>
					row.team.id === selectedFixture.homeTeam.id || row.team.id === selectedFixture.awayTeam.id
			)
			.map((row) => ({
				teamId: row.team.id,
				teamName: row.team.name,
				position: row.position,
				points: row.points,
				playedGames: row.playedGames,
				goalsFor: row.goalsFor,
				goalsAgainst: row.goalsAgainst,
				goalDifference: row.goalDifference
			})) as StandingRow[];

		let homeCrest: string | null = null;
		let awayCrest: string | null = null;
		try {
			[homeCrest, awayCrest] = await Promise.all([
				fetchTeamCrest(selectedFixture.homeTeam.id),
				fetchTeamCrest(selectedFixture.awayTeam.id)
			]);
		} catch (e) {
			console.error(e);
		}

		const payload = {
			apiLive: true,
			apiMessage: 'Live fixture and stats from football-data.org.',
			teamOptions,
			selectedTeam,
			fixtures: [selectedFixture],
			selectedFixture,
			homeCrest,
			awayCrest,
			homeStats,
			awayStats,
			homeTopPlayers,
			awayTopPlayers,
			prediction,
			standings: standingRows
		};
		setCachedWithTTL('lastLivePayload', payload, 2 * 60 * 60 * 1000);
		return payload;
	} catch (error) {
		console.error(error);
		// If we were rate-limited, prefer showing the last successful live payload (stale) instead of fallback.
		if (error instanceof RateLimitError) {
			const last = getCached<unknown>('lastLivePayload');
			if (last) {
				const retry = error.retryAfterSeconds ? ` Retry after ~${error.retryAfterSeconds}s.` : '';
				return {
					...(last as Record<string, unknown>),
					apiLive: true,
					apiMessage: `Rate limited by football-data.org (429). Showing cached live data.${retry}`
				};
			}
		}
		return {
			...buildFallback(),
			apiMessage:
				'Failed to fetch live API data, showing fallback sample. Check FOOTBALL_DATA_API_TOKEN and network.'
		};
	}
};

