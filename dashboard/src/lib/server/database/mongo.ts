import { MongoClient } from 'mongodb';
import { MONGO_URL, MAIN_DB, PREDICTIONS_DB } from '$env/static/private';

if (!MONGO_URL) throw new Error("MONGO_URL missing");
if (!MAIN_DB) throw new Error("MAIN_DB missing");
if (!PREDICTIONS_DB) throw new Error("PREDICTIONS_DB missing");

const client = new MongoClient(MONGO_URL);

let connected = false;

export async function startMongo() {
	if (!connected) {
		await client.connect();
		connected = true;
	}
}

// Lazy DB access (safe)
export function getMainDB() {
	return client.db(MAIN_DB);
}

export function getPredictionsDB() {
	return client.db(PREDICTIONS_DB);
}