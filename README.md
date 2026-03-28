<p align="center">
  <img width="830" src="https://user-images.githubusercontent.com/41476809/227160125-c2fdc601-9e32-431c-9ecf-fb0046041c4f.png" />
</p>

A powerful Premier League dashboard presenting the current relative performance of each Premier League team. 

The dashboard includes interactive visualizations, curated metrics and score predictions for upcoming games. Throughout the dashboard, long-term performance and short-term form have been blended where appropriate, aiming to give a balanced and accurate view of each team's current state and expected performance in the near future.

Built with Python, Pandas, SvelteKit, TypeScript, Plotly, MongoDB, with real-time data provided by <a href="https://www.football-data.org/">football-data.org</a>. 

Hosted at: https://pldashboard.com

## Lite Local Version (recommended first run)

If you want a smaller version of this project for local development, use the new `lite` route.
It includes:
- Real-time score prediction simulation
- Basic analytics dashboard
- Team comparison dashboard

Steps:
1. Open terminal in `dashboard`
2. Install dependencies (`npm install` or `pnpm install`)
3. Start dev server (`npm run dev` or `pnpm dev`)
4. Open `http://localhost:5173/lite`

This route is self-contained and does not require MongoDB or updater services.

### Live real-world fixtures/stats in `/lite`

To use real upcoming fixtures and team stats (instead of fallback sample data), create:

- `dashboard/.env`

With:

```bash
FOOTBALL_DATA_API_TOKEN=your_token_here
```

Get a token from [football-data.org](https://www.football-data.org/).  
Then restart `npm run dev` and open `/lite`.

<p align="center">
  <img src="https://user-images.githubusercontent.com/41476809/193349259-57712d5f-085b-4376-9b67-2e817756772d.png"/>
</p>
<br>
<p align="center">
  <img src="https://user-images.githubusercontent.com/41476809/207646620-e3b2ab27-879c-4926-b91c-75a7e435be17.png"/>
</p>

## Contributions

If you find value in my work consider supporting me.

Buy Me a Coffee: https://www.buymeacoffee.com/tomdraper<br>
PayPal: https://www.paypal.com/paypalme/tomdraper
