export type TeamForm = {
	name: string;
	points: number;
	xg: number;
	xga: number;
	avgGoals: number;
	winRate: number;
};

export type MatchState = {
	home: string;
	away: string;
	homeScore: number;
	awayScore: number;
	minute: number;
	homeProb: number;
	drawProb: number;
	awayProb: number;
};

export const teamForm: TeamForm[] = [
	{ name: 'Liverpool', points: 65, xg: 2.1, xga: 0.9, avgGoals: 2.2, winRate: 0.72 },
	{ name: 'Arsenal', points: 63, xg: 2.0, xga: 0.8, avgGoals: 2.0, winRate: 0.69 },
	{ name: 'Manchester City', points: 62, xg: 2.2, xga: 1.0, avgGoals: 2.3, winRate: 0.68 },
	{ name: 'Aston Villa', points: 53, xg: 1.7, xga: 1.2, avgGoals: 1.8, winRate: 0.58 },
	{ name: 'Tottenham', points: 50, xg: 1.9, xga: 1.4, avgGoals: 1.9, winRate: 0.54 }
];

export const initialMatch: MatchState = {
	home: 'Arsenal',
	away: 'Liverpool',
	homeScore: 0,
	awayScore: 0,
	minute: 1,
	homeProb: 0.35,
	drawProb: 0.33,
	awayProb: 0.32
};

