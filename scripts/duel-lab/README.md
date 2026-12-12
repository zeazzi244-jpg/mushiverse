# Two-player duel lab

Run `node --test tests/duel-lab.test.mjs` from the repository root. The test starts an HTTP server on a temporary loopback port, plays a match with two independent player tokens, reads the standings with a third simulated player, and closes the server.

For interactive development, import `startLab` from `./scripts/duel-lab/server.mjs`. It returns the loopback URL and a stop function. All players, invitations and results live in memory for the current run. The Web and iOS builds exclude this directory.

1. Each client posts to `/players` to create a synthetic player. Keep its key in the client and use it as a bearer token on subsequent requests.
2. The host posts to `/invite` and shares the returned room ID and single-use invite with the second client.
3. The second client posts to `/{room}/join/{invite}`. Both clients read `/{room}/state`.
4. Each client posts to `/{room}/play/{round}-{card}` once per round. Round and card indices start at zero. Each synthetic card can be played once. The lab evaluates both moves together with the app’s habitat scoring function.
5. Read `/rank` for the synthetic players’ wins across rooms. Restarting the lab clears all records.

Capacity is 64 players and 32 rooms per run. This fixture uses three public test cards and basic moves. Real-account matchmaking, internet deployment and production rankings are outside this lab.
