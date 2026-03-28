<script lang="ts">
	import type { PageData } from './$types';

	type RecentMatch = {
		opponent: string;
		homeOrAway: 'H' | 'A';
		gf: number;
		ga: number;
		result: 'W' | 'D' | 'L';
		utcDate: string;
	};

	type TeamRecentStatsLite = {
		teamId: number;
		teamName: string;
		matches: number;
		scoredPerMatch: number;
		concededPerMatch: number;
		wins: number;
		draws: number;
		losses: number;
		recentMatches: RecentMatch[];
		homeSplit: { matches: number; scoredPerMatch: number; concededPerMatch: number };
		awaySplit: { matches: number; scoredPerMatch: number; concededPerMatch: number };
	};

	type PlayerLite = {
		name: string;
		teamId: number;
		teamName: string;
		goals: number;
		assists: number;
		playedMatches: number;
		photoUrl?: string | null;
	};

	type StandingLite = {
		teamId: number;
		teamName: string;
		position: number;
		points: number;
		playedGames: number;
		goalsFor: number;
		goalsAgainst: number;
		goalDifference: number;
	};

	type LitePageData = {
		apiLive: boolean;
		apiMessage: string;
		teamOptions: Array<{ id: number; name: string }>;
		selectedTeam: { id: number; name: string };
		fixtures: unknown[];
		selectedFixture: {
			id: number;
			utcDate: string;
			homeTeam: { id: number; name: string };
			awayTeam: { id: number; name: string };
			status: string;
		};
		homeCrest: string | null;
		awayCrest: string | null;
		homeStats: TeamRecentStatsLite;
		awayStats: TeamRecentStatsLite;
		homeTopPlayers: PlayerLite[];
		awayTopPlayers: PlayerLite[];
		prediction: {
			homeWin: number;
			draw: number;
			awayWin: number;
			homeGoals: number;
			awayGoals: number;
			topScorelines: Array<{ score: string; probability: number }>;
		};
		standings: StandingLite[];
	};

	let { data: raw }: { data: PageData } = $props();
	const data = $derived(raw as LitePageData);

	let formEl: HTMLFormElement | null = $state(null);

	function onTeamChange() {
		formEl?.requestSubmit();
	}

	function asLocal(utcDate: string): string {
		return new Date(utcDate).toLocaleString(undefined, {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
		const toRad = (deg: number) => (deg * Math.PI) / 180;
		const start = toRad(startDeg);
		const end = toRad(endDeg);
		const x1 = cx + r * Math.cos(start);
		const y1 = cy + r * Math.sin(start);
		const x2 = cx + r * Math.cos(end);
		const y2 = cy + r * Math.sin(end);
		const large = endDeg - startDeg > 180 ? 1 : 0;
		return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
	}

	function formPct(wins: number, draws: number, losses: number): number {
		const t = wins + draws + losses;
		if (!t) return 0;
		return Math.round(((wins * 3 + draws) / (t * 3)) * 100);
	}

	function cleanSheetPct(matches: RecentMatch[]): number {
		if (!matches.length) return 0;
		const cs = matches.filter((m: RecentMatch) => m.ga === 0).length;
		return Math.round((cs / matches.length) * 100);
	}

	function avatarUrl(p: { photoUrl?: string | null }): string | undefined {
		return p.photoUrl ?? undefined;
	}

	function binGoals(matches: Array<{ gf: number }>, cap: number): number[] {
		const counts = Array.from({ length: cap + 1 }, () => 0);
		for (const m of matches) {
			const i = Math.min(m.gf, cap);
			counts[i]++;
		}
		return counts;
	}

	function heatmapCells(
		matches: Array<{ gf: number; ga: number }>,
		size: number
	): number[][] {
		const grid: number[][] = Array.from({ length: size }, () =>
			Array.from({ length: size }, () => 0)
		);
		for (const m of matches) {
			const i = Math.min(m.gf, size - 1);
			const j = Math.min(m.ga, size - 1);
			grid[i][j]++;
		}
		return grid;
	}

	function radarPolygon(
		values: number[],
		cx: number,
		cy: number,
		r: number
	): string {
		const n = values.length;
		const pts = values.map((v, i) => {
			const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
			const vr = (Math.min(100, Math.max(0, v)) / 100) * r;
			return [cx + vr * Math.cos(angle), cy + vr * Math.sin(angle)];
		});
		return pts.map((p) => p.join(',')).join(' ');
	}

	const homeStanding = $derived(
		data.standings.find((s) => s.teamId === data.selectedFixture.homeTeam.id)
	);
	const awayStanding = $derived(
		data.standings.find((s) => s.teamId === data.selectedFixture.awayTeam.id)
	);

	const confidence = $derived(
		Math.round(Math.max(data.prediction.homeWin, data.prediction.draw, data.prediction.awayWin))
	);

	const pie = $derived.by(() => {
		const total =
			data.prediction.homeWin + data.prediction.draw + data.prediction.awayWin || 1;
		const homeP = (data.prediction.homeWin / total) * 360;
		const drawP = (data.prediction.draw / total) * 360;
		const awayP = 360 - homeP - drawP;
		return { total, homeP, drawP, awayP };
	});

	const maxGoals = $derived(
		Math.max(0.01, data.homeStats.scoredPerMatch, data.awayStats.scoredPerMatch, 0.1)
	);
	const maxConcede = $derived(
		Math.max(0.01, data.homeStats.concededPerMatch, data.awayStats.concededPerMatch, 0.1)
	);

	const maxRecentGFGA = $derived.by(() => {
		const all = [
			...data.homeStats.recentMatches.map((m) => m.gf),
			...data.homeStats.recentMatches.map((m) => m.ga),
			...data.awayStats.recentMatches.map((m) => m.gf),
			...data.awayStats.recentMatches.map((m) => m.ga)
		];
		return Math.max(1, ...all, 1);
	});

	const histHome = $derived(binGoals(data.homeStats.recentMatches, 5));
	const histAway = $derived(binGoals(data.awayStats.recentMatches, 5));
	const histMax = $derived(Math.max(1, ...histHome, ...histAway));

	const heatHome = $derived(heatmapCells(data.homeStats.recentMatches, 5));
	const heatAway = $derived(heatmapCells(data.awayStats.recentMatches, 5));
	const heatMax = $derived(
		Math.max(1, ...heatHome.flat(), ...heatAway.flat())
	);

	const radarHomeVals = $derived.by(() => {
		const h: TeamRecentStatsLite = data.homeStats;
		return [
			Math.min(100, h.scoredPerMatch * 28),
			Math.min(100, (3.5 - h.concededPerMatch) * 28),
			formPct(h.wins, h.draws, h.losses),
			Math.min(100, h.homeSplit.scoredPerMatch * 30),
			Math.min(100, h.awaySplit.scoredPerMatch * 30),
			cleanSheetPct(h.recentMatches)
		];
	});

	const radarAwayVals = $derived.by(() => {
		const a: TeamRecentStatsLite = data.awayStats;
		return [
			Math.min(100, a.scoredPerMatch * 28),
			Math.min(100, (3.5 - a.concededPerMatch) * 28),
			formPct(a.wins, a.draws, a.losses),
			Math.min(100, a.homeSplit.scoredPerMatch * 30),
			Math.min(100, a.awaySplit.scoredPerMatch * 30),
			cleanSheetPct(a.recentMatches)
		];
	});

	const radarLabels = ['Attack', 'Defense', 'Form', 'Home att', 'Away att', 'Clean sheets'];
</script>

<svelte:head>
	<title>PL Lite — {data.selectedFixture.homeTeam.name} vs {data.selectedFixture.awayTeam.name}</title>
</svelte:head>

<div class="page">
	<header class="hero">
		<div class="hero-bg" aria-hidden="true"></div>
		<div class="hero-inner">
			<p class="eyebrow">Match focus</p>
			<h1 class="title">
				<span class="crest-wrap">
					{#if data.homeCrest}
						<img class="crest" src={data.homeCrest} alt="" />
					{:else}
						<span class="crest-fallback">{data.selectedFixture.homeTeam.name.slice(0, 2)}</span>
					{/if}
				</span>
				<span class="vs">{data.selectedFixture.homeTeam.name}</span>
				<span class="vs muted">vs</span>
				<span class="vs">{data.selectedFixture.awayTeam.name}</span>
				<span class="crest-wrap">
					{#if data.awayCrest}
						<img class="crest" src={data.awayCrest} alt="" />
					{:else}
						<span class="crest-fallback">{data.selectedFixture.awayTeam.name.slice(0, 2)}</span>
					{/if}
				</span>
			</h1>
			<p class="kickoff">Kickoff · {asLocal(data.selectedFixture.utcDate)}</p>
			<p class="api" class:live={data.apiLive}>{data.apiMessage}</p>
		</div>
	</header>

	<section class="panel controls">
		<form method="GET" bind:this={formEl} class="team-form">
			<label class="label" for="teamId">Your team</label>
			<select id="teamId" name="teamId" onchange={onTeamChange} class="select">
				{#each data.teamOptions as team}
					<option value={team.id} selected={team.id === data.selectedTeam.id}>{team.name}</option>
				{/each}
			</select>
			<button type="submit" class="btn">Show next match</button>
		</form>
	</section>

	<section class="grid2">
		<div class="panel predict">
			<h2>Outcome model</h2>
			<p class="sub">Poisson-style blend from recent attack vs defence</p>
			<div class="prob-row">
				<div class="prob home">
					<span class="pct">{data.prediction.homeWin}%</span>
					<span class="lbl">Home</span>
				</div>
				<div class="prob draw">
					<span class="pct">{data.prediction.draw}%</span>
					<span class="lbl">Draw</span>
				</div>
				<div class="prob away">
					<span class="pct">{data.prediction.awayWin}%</span>
					<span class="lbl">Away</span>
				</div>
			</div>
			<p class="confidence">Peak confidence · <strong>{confidence}%</strong></p>
			<div class="pie-wrap">
				<svg width="200" height="200" viewBox="0 0 200 200" class="pie">
					<g transform="translate(100,100)">
						<circle r="88" class="pie-bg" />
						<path
							d={arcPath(0, 0, 88, -90, -90 + pie.homeP)}
							class="slice slice-home"
						/>
						<path
							d={arcPath(0, 0, 88, -90 + pie.homeP, -90 + pie.homeP + pie.drawP)}
							class="slice slice-draw"
						/>
						<path
							d={arcPath(0, 0, 88, -90 + pie.homeP + pie.drawP, 270)}
							class="slice slice-away"
						/>
					</g>
				</svg>
				<ul class="legend">
					<li><span class="dot home"></span> Home {data.prediction.homeWin}%</li>
					<li><span class="dot draw"></span> Draw {data.prediction.draw}%</li>
					<li><span class="dot away"></span> Away {data.prediction.awayWin}%</li>
				</ul>
			</div>
			<h3 class="h3">Expected goals</h3>
			<p class="xga">
				{data.selectedFixture.homeTeam.name.slice(0, 3)} · {data.prediction.homeGoals} — {data.prediction.awayGoals}
				· {data.selectedFixture.awayTeam.name.slice(0, 3)}
			</p>
			<h3 class="h3">Likely scorelines</h3>
			<ol class="scores">
				{#each data.prediction.topScorelines as row}
					<li><span class="sc">{row.score}</span> <span class="pr">{row.probability}%</span></li>
				{/each}
			</ol>
		</div>

		<div class="panel compare">
			<h2>Team comparison</h2>
			<div class="bar-block">
				<p class="bar-title">Goals scored / game</p>
				<div class="bar-track">
					<div
						class="bar home"
						style="width: {(data.homeStats.scoredPerMatch / maxGoals) * 100}%"
					></div>
				</div>
				<div class="bar-track">
					<div
						class="bar away"
						style="width: {(data.awayStats.scoredPerMatch / maxGoals) * 100}%"
					></div>
				</div>
				<div class="bar-labels">
					<span>{data.homeStats.scoredPerMatch.toFixed(2)}</span>
					<span>{data.awayStats.scoredPerMatch.toFixed(2)}</span>
				</div>
			</div>
			<div class="bar-block">
				<p class="bar-title">Goals conceded / game</p>
				<div class="bar-track">
					<div
						class="bar home dim"
						style="width: {(data.homeStats.concededPerMatch / maxConcede) * 100}%"
					></div>
				</div>
				<div class="bar-track">
					<div
						class="bar away dim"
						style="width: {(data.awayStats.concededPerMatch / maxConcede) * 100}%"
					></div>
				</div>
				<div class="bar-labels">
					<span>{data.homeStats.concededPerMatch.toFixed(2)}</span>
					<span>{data.awayStats.concededPerMatch.toFixed(2)}</span>
				</div>
			</div>
			<div class="standings">
				<h3 class="h3">Table snapshot</h3>
				<table>
					<thead>
						<tr>
							<th>#</th>
							<th>Team</th>
							<th>Pts</th>
							<th>GD</th>
						</tr>
					</thead>
					<tbody>
						{#if homeStanding}
							<tr>
								<td>{homeStanding.position}</td>
								<td>{homeStanding.teamName}</td>
								<td>{homeStanding.points}</td>
								<td>{homeStanding.goalDifference > 0 ? '+' : ''}{homeStanding.goalDifference}</td>
							</tr>
						{/if}
						{#if awayStanding}
							<tr>
								<td>{awayStanding.position}</td>
								<td>{awayStanding.teamName}</td>
								<td>{awayStanding.points}</td>
								<td>{awayStanding.goalDifference > 0 ? '+' : ''}{awayStanding.goalDifference}</td>
							</tr>
						{/if}
					</tbody>
				</table>
			</div>
		</div>
	</section>

	<section class="grid2">
		<div class="panel">
			<h2>Recent form — {data.homeStats.teamName}</h2>
			<p class="sub">
				{data.homeStats.wins}W {data.homeStats.draws}D {data.homeStats.losses}L · form {formPct(
					data.homeStats.wins,
					data.homeStats.draws,
					data.homeStats.losses
				)}%
			</p>
			{#if data.homeStats.recentMatches.length}
				<div class="form-strip">
					{#each data.homeStats.recentMatches as m}
						<div
							class="pill"
							class:w={m.result === 'W'}
							class:d={m.result === 'D'}
							class:l={m.result === 'L'}
							title="{m.opponent} ({m.homeOrAway}) {m.gf}-{m.ga}"
						>
							{m.result}
						</div>
					{/each}
				</div>
				<div class="spark">
					<svg viewBox="0 0 320 80" class="spark-svg">
						{#each data.homeStats.recentMatches as m, i}
							{@const x = 20 + (i * (280 / Math.max(1, data.homeStats.recentMatches.length - 1)))}
							{@const yg = 70 - (m.gf / maxRecentGFGA) * 55}
							{@const ya = 70 - (m.ga / maxRecentGFGA) * 55}
							<circle cx={x} cy={yg} r="3" class="gf" />
							<circle cx={x} cy={ya} r="3" class="ga" />
						{/each}
					</svg>
					<p class="spark-key"><span class="gf">GF</span> · <span class="ga">GA</span> last matches</p>
				</div>
			{:else}
				<p class="empty">No recent finished matches in sample — live data fills this.</p>
			{/if}
		</div>
		<div class="panel">
			<h2>Recent form — {data.awayStats.teamName}</h2>
			<p class="sub">
				{data.awayStats.wins}W {data.awayStats.draws}D {data.awayStats.losses}L · form {formPct(
					data.awayStats.wins,
					data.awayStats.draws,
					data.awayStats.losses
				)}%
			</p>
			{#if data.awayStats.recentMatches.length}
				<div class="form-strip">
					{#each data.awayStats.recentMatches as m}
						<div
							class="pill"
							class:w={m.result === 'W'}
							class:d={m.result === 'D'}
							class:l={m.result === 'L'}
							title="{m.opponent} ({m.homeOrAway}) {m.gf}-{m.ga}"
						>
							{m.result}
						</div>
					{/each}
				</div>
				<div class="spark">
					<svg viewBox="0 0 320 80" class="spark-svg">
						{#each data.awayStats.recentMatches as m, i}
							{@const x = 20 + (i * (280 / Math.max(1, data.awayStats.recentMatches.length - 1)))}
							{@const yg = 70 - (m.gf / maxRecentGFGA) * 55}
							{@const ya = 70 - (m.ga / maxRecentGFGA) * 55}
							<circle cx={x} cy={yg} r="3" class="gf" />
							<circle cx={x} cy={ya} r="3" class="ga" />
						{/each}
					</svg>
					<p class="spark-key"><span class="gf">GF</span> · <span class="ga">GA</span> last matches</p>
				</div>
			{:else}
				<p class="empty">No recent finished matches in sample — live data fills this.</p>
			{/if}
		</div>
	</section>

	<section class="grid2">
		<div class="panel">
			<h2>Top contributors — {data.selectedFixture.homeTeam.name}</h2>
			<ul class="players">
				{#each data.homeTopPlayers as p, i}
					<li class="player">
						<span class="rank">{i + 1}</span>
						{#if avatarUrl(p)}
							<img class="ph" src={avatarUrl(p)} alt="" />
						{:else}
							<div class="ph fallback">{p.name.slice(0, 1)}</div>
						{/if}
						<div class="meta">
							<p class="nm">{p.name}</p>
							<p class="st">{p.goals}G · {p.assists}A · {p.playedMatches} apps</p>
						</div>
					</li>
				{/each}
			</ul>
		</div>
		<div class="panel">
			<h2>Top contributors — {data.selectedFixture.awayTeam.name}</h2>
			<ul class="players">
				{#each data.awayTopPlayers as p, i}
					<li class="player">
						<span class="rank">{i + 1}</span>
						{#if avatarUrl(p)}
							<img class="ph" src={avatarUrl(p)} alt="" />
						{:else}
							<div class="ph fallback">{p.name.slice(0, 1)}</div>
						{/if}
						<div class="meta">
							<p class="nm">{p.name}</p>
							<p class="st">{p.goals}G · {p.assists}A · {p.playedMatches} apps</p>
						</div>
					</li>
				{/each}
			</ul>
		</div>
	</section>

	<section class="grid2">
		<div class="panel">
			<h2>Radar — style profile</h2>
			<p class="sub">Scaled 0–100 (illustrative)</p>
			<div class="radar-row">
				<div>
					<p class="radar-cap">{data.homeStats.teamName}</p>
					<svg viewBox="0 0 220 220" class="radar-svg">
						<g transform="translate(110,110)">
							{#each [20, 40, 60, 80, 100] as ring}
								<circle r={ring * 0.9} class="radar-ring" />
							{/each}
							{#each radarLabels as _, i}
								{@const angle = -Math.PI / 2 + (2 * Math.PI * i) / radarLabels.length}
								<line
									x1="0"
									y1="0"
									x2={90 * Math.cos(angle)}
									y2={90 * Math.sin(angle)}
									class="radar-axis"
								/>
							{/each}
							<polygon
								points={radarPolygon(radarHomeVals, 0, 0, 90)}
								class="radar-fill home"
							/>
						</g>
					</svg>
				</div>
				<div>
					<p class="radar-cap">{data.awayStats.teamName}</p>
					<svg viewBox="0 0 220 220" class="radar-svg">
						<g transform="translate(110,110)">
							{#each [20, 40, 60, 80, 100] as ring}
								<circle r={ring * 0.9} class="radar-ring" />
							{/each}
							{#each radarLabels as _, i}
								{@const angle = -Math.PI / 2 + (2 * Math.PI * i) / radarLabels.length}
								<line
									x1="0"
									y1="0"
									x2={90 * Math.cos(angle)}
									y2={90 * Math.sin(angle)}
									class="radar-axis"
								/>
							{/each}
							<polygon
								points={radarPolygon(radarAwayVals, 0, 0, 90)}
								class="radar-fill away"
							/>
						</g>
					</svg>
				</div>
			</div>
			<ul class="radar-legend">
				{#each radarLabels as lab, i}
					<li>{lab}: {Math.round(radarHomeVals[i])} vs {Math.round(radarAwayVals[i])}</li>
				{/each}
			</ul>
		</div>
		<div class="panel">
			<h2>Goals scored — distribution</h2>
			<p class="sub">Bins: 0,1,2,3,4,5+ goals in recent matches</p>
			<div class="hist-row">
				<div>
					<p class="hist-cap">{data.homeStats.teamName}</p>
					<div class="hist">
						{#each histHome as c, g}
							<div class="hist-col">
								<div class="hist-bar" style="height: {(c / histMax) * 100}%"></div>
								<span class="hist-x">{g >= 5 ? '5+' : g}</span>
							</div>
						{/each}
					</div>
				</div>
				<div>
					<p class="hist-cap">{data.awayStats.teamName}</p>
					<div class="hist">
						{#each histAway as c, g}
							<div class="hist-col">
								<div class="hist-bar away" style="height: {(c / histMax) * 100}%"></div>
								<span class="hist-x">{g >= 5 ? '5+' : g}</span>
							</div>
						{/each}
					</div>
				</div>
			</div>
		</div>
	</section>

	<section class="panel">
		<h2>GF vs GA heatmap</h2>
		<p class="sub">Recent matches bucketed (5×5, capped)</p>
		<div class="heat-row">
			<div>
				<p class="heat-cap">{data.homeStats.teamName}</p>
				<div class="heat-grid">
					{#each heatHome as row, gf}
						{#each row as cell, ga}
							<div
								class="heat-cell"
								style="opacity: {0.15 + (cell / heatMax) * 0.85}"
								title="GF {gf}, GA {ga}: {cell}"
							></div>
						{/each}
					{/each}
				</div>
			</div>
			<div>
				<p class="heat-cap">{data.awayStats.teamName}</p>
				<div class="heat-grid">
					{#each heatAway as row, gf}
						{#each row as cell, ga}
							<div
								class="heat-cell away"
								style="opacity: {0.15 + (cell / heatMax) * 0.85}"
								title="GF {gf}, GA {ga}: {cell}"
							></div>
						{/each}
					{/each}
				</div>
			</div>
		</div>
	</section>
</div>

<style>
	.page {
		--bg: #0c0f14;
		--panel: #141a24;
		--text: #e8edf5;
		--muted: #8b98ab;
		--home: #22c55e;
		--away: #3b82f6;
		--draw: #f59e0b;
		--line: #243044;
		max-width: 1120px;
		margin: 0 auto;
		padding: 1.5rem 1.25rem 3rem;
		color: var(--text);
		font-family: ui-sans-serif, system-ui, sans-serif;
		background: var(--bg);
		min-height: 100vh;
	}

	.hero {
		position: relative;
		border-radius: 16px;
		overflow: hidden;
		margin-bottom: 1.5rem;
		border: 1px solid var(--line);
	}

	.hero-bg {
		position: absolute;
		inset: 0;
		background:
			radial-gradient(ellipse 80% 60% at 20% 20%, rgba(34, 197, 94, 0.18), transparent 55%),
			radial-gradient(ellipse 70% 50% at 80% 80%, rgba(59, 130, 246, 0.15), transparent 50%),
			linear-gradient(160deg, #0f1520, #0a0d12);
	}

	.hero-inner {
		position: relative;
		padding: 2rem 1.5rem;
	}

	.eyebrow {
		text-transform: uppercase;
		letter-spacing: 0.12em;
		font-size: 0.75rem;
		color: var(--muted);
		margin: 0 0 0.5rem;
	}

	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
		font-size: clamp(1.25rem, 3vw, 1.75rem);
		font-weight: 700;
		margin: 0 0 0.75rem;
		line-height: 1.25;
	}

	.vs.muted {
		color: var(--muted);
		font-weight: 500;
		font-size: 0.9em;
	}

	.crest-wrap {
		display: inline-flex;
		align-items: center;
	}

	.crest {
		width: 48px;
		height: 48px;
		object-fit: contain;
	}

	.crest-fallback {
		display: inline-flex;
		width: 48px;
		height: 48px;
		align-items: center;
		justify-content: center;
		background: var(--panel);
		border-radius: 10px;
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--muted);
		border: 1px solid var(--line);
	}

	.kickoff {
		margin: 0;
		color: var(--muted);
		font-size: 0.95rem;
	}

	.api {
		margin: 1rem 0 0;
		font-size: 0.9rem;
		color: #fca5a5;
	}

	.api.live {
		color: #86efac;
	}

	.panel {
		background: var(--panel);
		border: 1px solid var(--line);
		border-radius: 14px;
		padding: 1.25rem 1.35rem;
	}

	.controls {
		margin-bottom: 1.25rem;
	}

	.team-form {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 0.75rem 1rem;
	}

	.label {
		width: 100%;
		font-size: 0.8rem;
		color: var(--muted);
	}

	.select {
		min-width: 220px;
		padding: 0.55rem 0.75rem;
		border-radius: 8px;
		border: 1px solid var(--line);
		background: #0c121c;
		color: var(--text);
	}

	.btn {
		padding: 0.55rem 1rem;
		border-radius: 8px;
		border: 1px solid var(--home);
		background: rgba(34, 197, 94, 0.12);
		color: var(--text);
		cursor: pointer;
		font-weight: 600;
	}

	.btn:hover {
		background: rgba(34, 197, 94, 0.22);
	}

	.grid2 {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1.25rem;
		margin-bottom: 1.25rem;
	}

	@media (min-width: 900px) {
		.grid2 {
			grid-template-columns: 1fr 1fr;
		}
	}

	h2 {
		margin: 0 0 0.35rem;
		font-size: 1.15rem;
	}

	.sub {
		margin: 0 0 1rem;
		color: var(--muted);
		font-size: 0.9rem;
	}

	.prob-row {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}

	.prob {
		text-align: center;
		padding: 0.75rem 0.5rem;
		border-radius: 10px;
		background: #0c121c;
		border: 1px solid var(--line);
	}

	.prob .pct {
		display: block;
		font-size: 1.35rem;
		font-weight: 700;
	}

	.prob.home .pct {
		color: var(--home);
	}
	.prob.draw .pct {
		color: var(--draw);
	}
	.prob.away .pct {
		color: var(--away);
	}

	.prob .lbl {
		font-size: 0.75rem;
		color: var(--muted);
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.confidence {
		margin: 0 0 1rem;
		font-size: 0.95rem;
		color: var(--muted);
	}

	.pie-wrap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1.25rem;
		margin-bottom: 1rem;
	}

	.pie-bg {
		fill: #0c121c;
	}

	.slice-home {
		fill: var(--home);
	}
	.slice-draw {
		fill: var(--draw);
	}
	.slice-away {
		fill: var(--away);
	}

	.legend {
		list-style: none;
		padding: 0;
		margin: 0;
		font-size: 0.9rem;
	}

	.legend li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.35rem;
	}

	.dot {
		width: 10px;
		height: 10px;
		border-radius: 999px;
		display: inline-block;
	}
	.dot.home {
		background: var(--home);
	}
	.dot.draw {
		background: var(--draw);
	}
	.dot.away {
		background: var(--away);
	}

	.h3 {
		font-size: 0.95rem;
		margin: 1rem 0 0.35rem;
	}

	.xga {
		margin: 0 0 0.75rem;
		font-weight: 600;
	}

	.scores {
		margin: 0;
		padding-left: 1.1rem;
	}

	.scores li {
		display: flex;
		justify-content: space-between;
		max-width: 220px;
		margin-bottom: 0.25rem;
	}

	.sc {
		font-variant-numeric: tabular-nums;
	}

	.pr {
		color: var(--muted);
	}

	.bar-block {
		margin-bottom: 1.25rem;
	}

	.bar-title {
		margin: 0 0 0.35rem;
		font-size: 0.85rem;
		color: var(--muted);
	}

	.bar-track {
		height: 10px;
		background: #0c121c;
		border-radius: 999px;
		overflow: hidden;
		margin-bottom: 0.25rem;
	}

	.bar {
		height: 100%;
		border-radius: 999px;
	}

	.bar.home {
		background: linear-gradient(90deg, var(--home), #16a34a);
	}

	.bar.away {
		background: linear-gradient(90deg, var(--away), #2563eb);
	}

	.bar.dim {
		opacity: 0.85;
	}

	.bar-labels {
		display: flex;
		justify-content: space-between;
		font-size: 0.8rem;
		color: var(--muted);
	}

	.standings table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}

	.standings th,
	.standings td {
		padding: 0.4rem 0.5rem;
		text-align: left;
		border-bottom: 1px solid var(--line);
	}

	.form-strip {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-bottom: 0.75rem;
	}

	.pill {
		width: 28px;
		height: 28px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: 6px;
		font-size: 0.75rem;
		font-weight: 700;
		background: #0c121c;
		border: 1px solid var(--line);
	}

	.pill.w {
		background: rgba(34, 197, 94, 0.2);
		color: var(--home);
		border-color: rgba(34, 197, 94, 0.45);
	}
	.pill.d {
		background: rgba(245, 158, 11, 0.15);
		color: var(--draw);
	}
	.pill.l {
		background: rgba(239, 68, 68, 0.15);
		color: #f87171;
	}

	.spark-svg {
		width: 100%;
		height: auto;
		background: #0c121c;
		border-radius: 8px;
		border: 1px solid var(--line);
	}

	.spark-svg .gf {
		fill: var(--home);
	}
	.spark-svg .ga {
		fill: #f87171;
	}

	.spark-key {
		margin: 0.35rem 0 0;
		font-size: 0.8rem;
		color: var(--muted);
	}

	.spark-key .gf {
		color: var(--home);
	}
	.spark-key .ga {
		color: #f87171;
	}

	.empty {
		color: var(--muted);
		font-size: 0.9rem;
	}

	.players {
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.player {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--line);
	}

	.player:last-child {
		border-bottom: none;
	}

	.rank {
		font-size: 0.85rem;
		color: var(--muted);
		width: 1.25rem;
	}

	.ph {
		width: 40px;
		height: 40px;
		border-radius: 999px;
		object-fit: cover;
		background: #0c121c;
	}

	.ph.fallback {
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
		color: var(--muted);
		border: 1px solid var(--line);
	}

	.nm {
		margin: 0;
		font-weight: 600;
	}

	.st {
		margin: 0.15rem 0 0;
		font-size: 0.85rem;
		color: var(--muted);
	}

	.radar-row {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1rem;
	}

	@media (min-width: 700px) {
		.radar-row {
			grid-template-columns: 1fr 1fr;
		}
	}

	.radar-cap {
		margin: 0 0 0.35rem;
		font-size: 0.85rem;
		color: var(--muted);
	}

	.radar-svg {
		width: 100%;
		max-width: 280px;
		height: auto;
	}

	.radar-ring {
		fill: none;
		stroke: var(--line);
		stroke-width: 1;
	}

	.radar-axis {
		stroke: var(--line);
		stroke-width: 1;
	}

	.radar-fill {
		fill-opacity: 0.35;
		stroke-width: 2;
		fill-rule: nonzero;
	}

	.radar-fill.home {
		fill: var(--home);
		stroke: var(--home);
	}

	.radar-fill.away {
		fill: var(--away);
		stroke: var(--away);
	}

	.radar-legend {
		margin: 1rem 0 0;
		padding-left: 1.1rem;
		font-size: 0.85rem;
		color: var(--muted);
	}

	.hist-row {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1rem;
	}

	@media (min-width: 600px) {
		.hist-row {
			grid-template-columns: 1fr 1fr;
		}
	}

	.hist-cap {
		margin: 0 0 0.5rem;
		font-size: 0.85rem;
		color: var(--muted);
	}

	.hist {
		display: flex;
		align-items: flex-end;
		gap: 0.35rem;
		height: 120px;
		padding: 0 0.25rem;
	}

	.hist-col {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		height: 100%;
	}

	.hist-bar {
		width: 100%;
		min-height: 2px;
		background: var(--home);
		border-radius: 4px 4px 0 0;
		margin-top: auto;
	}

	.hist-bar.away {
		background: var(--away);
	}

	.hist-x {
		font-size: 0.7rem;
		color: var(--muted);
		margin-top: 0.35rem;
	}

	.heat-row {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1.25rem;
	}

	@media (min-width: 700px) {
		.heat-row {
			grid-template-columns: 1fr 1fr;
		}
	}

	.heat-cap {
		margin: 0 0 0.5rem;
		font-size: 0.85rem;
		color: var(--muted);
	}

	.heat-grid {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 4px;
		aspect-ratio: 1;
		max-width: 220px;
	}

	.heat-cell {
		border-radius: 4px;
		background: var(--home);
	}

	.heat-cell.away {
		background: var(--away);
	}
</style>
